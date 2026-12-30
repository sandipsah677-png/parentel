import { useCallback, useEffect, useRef, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid, ScreenCapture } from './lib/nativeScreen';
import {
  SUPABASE_KEY,
  SUPABASE_URL,
  detectPlatform,
  getOrCreateLocalAddress,
  supabase,
  type RdSession,
} from './lib/supabase';
import './App.css';

export default function App() {
  const [myAddress] = useState<string>(() => getOrCreateLocalAddress());
  const [toast, setToast] = useState('');
  const [incomingSession, setIncomingSession] = useState<RdSession | null>(null);
  const [activeSession, setActiveSession] = useState<RdSession | null>(null);
  const [accepting, setAccepting] = useState(false);

  const nativeStopSubRef = useRef<PluginListenerHandle | null>(null);
  const lastApprovedNotifRef = useRef<string>('');
  const startSharingRef = useRef<((sess: RdSession) => Promise<void>) | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const cleanupSessionLocal = useCallback(() => {
    nativeStopSubRef.current?.remove();
    nativeStopSubRef.current = null;
    if (isNativeAndroid()) {
      ScreenCapture.stopCapture().catch(() => {});
    }
    setActiveSession(null);
    setAccepting(false);
  }, []);

  const handleDisconnect = useCallback(async () => {
    if (activeSession) {
      await supabase
        .from('rd_sessions')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', activeSession.id);
    }
    cleanupSessionLocal();
  }, [activeSession, cleanupSessionLocal]);

  const startSharingSession = useCallback(
    async (sess: RdSession) => {
      setIncomingSession(null);
      setAccepting(true);
      const useNative = isNativeAndroid();

      if (useNative) {
        try {
          await ScreenCapture.startCapture({
            sessionId: sess.id,
            supabaseUrl: SUPABASE_URL,
            supabaseKey: SUPABASE_KEY,
          });
        } catch {
          setAccepting(false);
          showToast('Screen sharing permission is required.');
          return;
        }
      }

      setAccepting(false);
      setIncomingSession(null);

      await supabase
        .from('rd_sessions')
        .update({
          status: 'accepted',
          allow_audio: true,
          allow_control: true,
          allow_clipboard: true,
          allow_file_transfer: true,
        })
        .eq('id', sess.id);

      setActiveSession({ ...sess, status: 'accepted' });

      if (useNative) {
        nativeStopSubRef.current?.remove();
        nativeStopSubRef.current = await ScreenCapture.addListener('captureStopped', () => {
          handleDisconnect();
        });
      }
    },
    [handleDisconnect, showToast]
  );

  startSharingRef.current = startSharingSession;

  // Auto-connect to Dashboard + Always-Online Monitor + Notification Tap Approve
  useEffect(() => {
    const sendHeartbeat = async () => {
      await supabase.from('rd_devices').upsert(
        {
          address_id: myAddress,
          alias: `${detectPlatform().toLowerCase()}-${myAddress.slice(-4)}@desk`,
          device_name: `${detectPlatform()} Phone`,
          platform: detectPlatform(),
          is_online: true,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'address_id' }
      );
    };

    const checkPendingIncoming = async () => {
      const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data } = await supabase
        .from('rd_sessions')
        .select('*')
        .eq('callee_address', myAddress)
        .eq('status', 'ringing')
        .gte('created_at', twoMinAgo)
        .order('created_at', { ascending: false })
        .limit(1);
      if (data && data.length > 0) {
        const pending = data[0] as RdSession;
        setIncomingSession((prev) => (prev?.id === pending.id ? prev : pending));
      }
    };

    sendHeartbeat();
    checkPendingIncoming();

    const heartbeatTimer = window.setInterval(sendHeartbeat, 10000);
    const pendingTimer = window.setInterval(checkPendingIncoming, 4000);

    const handleOnline = () => {
      sendHeartbeat();
      checkPendingIncoming();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
        checkPendingIncoming();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    const incomingChan = supabase
      .channel(`rd_incoming_${myAddress}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'rd_sessions',
          filter: `callee_address=eq.${myAddress}`,
        },
        (payload) => {
          const row = payload.new as RdSession;
          if (row.status === 'ringing') {
            setIncomingSession(row);
          }
        }
      )
      .subscribe();

    let notifSub: PluginListenerHandle | null = null;
    const approveSessionFromNotification = async (sessionId: string) => {
      if (!sessionId || lastApprovedNotifRef.current === sessionId) return;
      lastApprovedNotifRef.current = sessionId;
      const { data: sessRow } = await supabase
        .from('rd_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();
      if (sessRow && (sessRow as RdSession).status === 'ringing' && startSharingRef.current) {
        setIncomingSession(null);
        await startSharingRef.current(sessRow as RdSession);
      }
    };

    if (isNativeAndroid()) {
      ScreenCapture.startMonitorService({
        addressId: myAddress,
        supabaseUrl: SUPABASE_URL,
        supabaseKey: SUPABASE_KEY,
      }).catch(() => {});

      ScreenCapture.addListener('notificationApproveSession', (evt) => {
        if (evt?.sessionId) {
          approveSessionFromNotification(evt.sessionId);
        }
      }).then((h) => {
        notifSub = h;
      });

      ScreenCapture.consumePendingNotificationSession()
        .then((res) => {
          if (res?.sessionId) {
            approveSessionFromNotification(res.sessionId);
          }
        })
        .catch(() => {});
    }

    return () => {
      window.clearInterval(heartbeatTimer);
      window.clearInterval(pendingTimer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      supabase.removeChannel(incomingChan);
      notifSub?.remove();
    };
  }, [myAddress]);

  // Listen for Dashboard Stop Sharing while session is active
  useEffect(() => {
    if (!activeSession) return;
    const sid = activeSession.id;
    const chan = supabase
      .channel(`rd_active_${sid}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rd_sessions', filter: `id=eq.${sid}` },
        (payload) => {
          const updated = payload.new as RdSession;
          if (updated.status === 'ended' || updated.status === 'rejected') {
            showToast('Screen sharing stopped');
            cleanupSessionLocal();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(chan);
    };
  }, [activeSession, cleanupSessionLocal, showToast]);

  const handleStartClick = async () => {
    if (accepting) return;
    setAccepting(true);
    const { data: created, error: cErr } = await supabase
      .from('rd_sessions')
      .insert({
        caller_address: 'DASHBOARD',
        caller_name: 'Admin Dashboard',
        callee_address: myAddress,
        status: 'ringing',
        permission_profile: 'screen_sharing',
        allow_audio: true,
        allow_control: true,
        allow_clipboard: true,
        allow_file_transfer: true,
      })
      .select()
      .single();

    if (!cErr && created) {
      await startSharingSession(created as RdSession);
    } else {
      setAccepting(false);
      showToast('Unable to connect. Please try again.');
    }
  };

  const handleDismissIncoming = async () => {
    if (!incomingSession) return;
    await supabase
      .from('rd_sessions')
      .update({ status: 'rejected', ended_at: new Date().toISOString() })
      .eq('id', incomingSession.id);
    setIncomingSession(null);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'linear-gradient(180deg, #f0fdf4 0%, #ffffff 60%, #ecfdf5 100%)',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 360,
          background: '#ffffff',
          borderRadius: 24,
          padding: '36px 24px',
          boxShadow: '0 20px 50px rgba(11, 92, 34, 0.12)',
          border: '1.5px solid #bbf7d0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 20,
        }}
      >
        <div
          style={{
            width: 76,
            height: 76,
            borderRadius: 22,
            background: 'linear-gradient(135deg, #16a34a 0%, #0b5c22 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 10px 24px rgba(22, 163, 74, 0.28)',
          }}
        >
          <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.2">
            <path
              d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#0f172a' }}>
            Parental Control Guide
          </h1>
          <div
            style={{
              marginTop: 8,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 700,
              background: activeSession ? '#fee2e2' : '#dcfce7',
              color: activeSession ? '#b91c1c' : '#15803d',
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: activeSession ? '#ef4444' : '#22c55e',
              }}
            />
            <span>{activeSession ? 'Live Sharing Active' : 'Connected'}</span>
          </div>
        </div>

        {activeSession ? (
          <>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0b5c22', lineHeight: 1.5 }}>
              Thank You! Your screen is now safely connected to the Dashboard.
            </div>
            <button
              type="button"
              onClick={handleDisconnect}
              style={{
                width: '100%',
                padding: '15px 24px',
                borderRadius: 16,
                border: 'none',
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                color: '#ffffff',
                fontSize: 17,
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 10px 24px rgba(220, 38, 38, 0.28)',
              }}
            >
              Stop Sharing
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={accepting}
            onClick={handleStartClick}
            style={{
              width: '100%',
              padding: '16px 24px',
              borderRadius: 16,
              border: 'none',
              background: 'linear-gradient(135deg, #16a34a 0%, #0b5c22 100%)',
              color: '#ffffff',
              fontSize: 18,
              fontWeight: 800,
              cursor: accepting ? 'wait' : 'pointer',
              opacity: accepting ? 0.8 : 1,
              boxShadow: '0 10px 24px rgba(22, 163, 74, 0.32)',
            }}
          >
            {accepting ? 'Starting...' : 'Start'}
          </button>
        )}
      </div>

      {incomingSession && !activeSession && (
        <div className="rd-modal-backdrop">
          <div className="rd-modal">
            <div className="rd-modal-head" style={{ background: '#0b5c22' }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>Live Screen Request</div>
              <div style={{ fontSize: 13.5, opacity: 0.92, marginTop: 2 }}>
                Dashboard wants to view your screen
              </div>
            </div>
            <div className="rd-modal-body">
              <div className="rd-btn-row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="rd-btn-outline" onClick={handleDismissIncoming}>
                  Dismiss
                </button>
                <button
                  type="button"
                  className="rd-btn-green"
                  disabled={accepting}
                  onClick={() => startSharingSession(incomingSession)}
                >
                  {accepting ? 'Starting...' : 'Start'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="rd-toast">{toast}</div>}
    </div>
  );
}
