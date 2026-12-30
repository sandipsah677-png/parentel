import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import type { RealtimeChannel, User } from '@supabase/supabase-js';
import { isNativeAndroid, ScreenCapture } from './lib/nativeScreen';
import {
  SUPABASE_KEY,
  SUPABASE_URL,
  detectPlatform,
  formatAddress,
  getOrCreateLocalAddress,
  normalizeAddress,
  supabase,
  type RdAddressBookItem,
  type RdChatMessage,
  type RdDevice,
  type RdFileTransfer,
  type RdSession,
  type RdSettings,
} from './lib/supabase';
import { RemoteDeskPeer, type RemotePointerEvent } from './lib/webrtc';
import './App.css';

type Screen = 'home' | 'session' | 'address_book' | 'account' | 'settings' | 'setup' | 'logs';

export default function App() {
  const [myAddress] = useState<string>(() => getOrCreateLocalAddress());
  const [screen, setScreen] = useState<Screen>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [homeTab, setHomeTab] = useState<'recent' | 'favorites' | 'online'>('recent');
  const [remoteInput, setRemoteInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [toast, setToast] = useState('');

  // Auth state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Supabase data
  const [recentSessions, setRecentSessions] = useState<RdSession[]>([]);
  const [onlineDevices, setOnlineDevices] = useState<RdDevice[]>([]);
  const [addressBook, setAddressBook] = useState<RdAddressBookItem[]>([]);
  const [abAlias, setAbAlias] = useState('');
  const [abTarget, setAbTarget] = useState('');
  const [abTag, setAbTag] = useState('Favorites');
  const [abFilter, setAbFilter] = useState('');

  // Settings
  const [settings, setSettings] = useState<RdSettings>({
    address_id: myAddress,
    alias: `${detectPlatform().toLowerCase()}-${myAddress.slice(-4)}@desk`,
    video_quality: 'balanced',
    audio_enabled: true,
    input_mode: 'touch',
    auto_record: false,
    privacy_mode: false,
    lan_discovery: true,
    unattended_access: false,
  });

  // Incoming & Active Session State
  const [incomingSession, setIncomingSession] = useState<RdSession | null>(null);
  const [incPerms, setIncPerms] = useState({
    allow_audio: true,
    allow_control: true,
    allow_clipboard: true,
    allow_file_transfer: true,
  });
  const [activeSession, setActiveSession] = useState<RdSession | null>(null);
  const [sessionRole, setSessionRole] = useState<'caller' | 'callee' | null>(null);
  const [rtcState, setRtcState] = useState<string>('idle');
  const [sessionDrawer, setSessionDrawer] = useState<'none' | 'chat' | 'files' | 'info' | 'keyboard'>('none');
  const [chatMessages, setChatMessages] = useState<RdChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [fileTransfers, setFileTransfers] = useState<RdFileTransfer[]>([]);
  const [receivedFiles, setReceivedFiles] = useState<{ name: string; size: number; blobUrl: string }[]>([]);
  const [remotePointer, setRemotePointer] = useState<RemotePointerEvent | null>(null);
  const [keyInputText, setKeyInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [liveFrameUrl, setLiveFrameUrl] = useState<string | null>(null);
  const [hasWebRtcVideo, setHasWebRtcVideo] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  const peerRef = useRef<RemoteDeskPeer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const frameChannelRef = useRef<RealtimeChannel | null>(null);
  const nativeFrameSubRef = useRef<PluginListenerHandle | null>(null);
  const nativeStopSubRef = useRef<PluginListenerHandle | null>(null);

  const pushLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${ts}] ${msg}`, ...prev.slice(0, 149)]);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  // Load initial Auth, Device Registration, Settings, Recent Sessions, Address Book, Online Devices
  const loadWorkspaceData = useCallback(async () => {
    const [devRes, sessRes, abRes, setRes] = await Promise.all([
      supabase.from('rd_devices').select('*').eq('is_online', true).order('last_seen_at', { ascending: false }).limit(20),
      supabase
        .from('rd_sessions')
        .select('*')
        .or(`caller_address.eq.${myAddress},callee_address.eq.${myAddress}`)
        .order('started_at', { ascending: false })
        .limit(15),
      supabase.from('rd_address_book').select('*').eq('owner_address', myAddress).order('created_at', { ascending: false }),
      supabase.from('rd_settings').select('*').eq('address_id', myAddress).maybeSingle(),
    ]);

    if (devRes.data) setOnlineDevices(devRes.data as RdDevice[]);
    if (sessRes.data) setRecentSessions(sessRes.data as RdSession[]);
    if (abRes.data) setAddressBook(abRes.data as RdAddressBookItem[]);
    if (setRes.data) setSettings(setRes.data as RdSettings);
  }, [myAddress]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAuthUser(data.user ?? null));
    const { data: authSub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setAuthUser(s?.user ?? null);
    });

    // Register + 10s auto-heartbeat & auto-reconnect on network recovery
    const sendHeartbeat = async () => {
      const { data: u } = await supabase.auth.getUser();
      await supabase.from('rd_devices').upsert(
        {
          address_id: myAddress,
          user_id: u.user?.id ?? null,
          alias: `${detectPlatform().toLowerCase()}-${myAddress.slice(-4)}@desk`,
          device_name: `${detectPlatform()} Phone`,
          platform: detectPlatform(),
          is_online: true,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'address_id' }
      );
    };

    const registerDevice = async () => {
      await sendHeartbeat();
      pushLog(`Auto-connected to Dashboard (${formatAddress(myAddress)})`);
      await loadWorkspaceData();
    };
    registerDevice();

    const heartbeatTimer = window.setInterval(sendHeartbeat, 10000);
    const handleOnline = () => {
      pushLog('Internet restored — auto-reconnecting to Dashboard...');
      sendHeartbeat();
      loadWorkspaceData();
    };
    window.addEventListener('online', handleOnline);

    // Listen for incoming Dashboard or Peer connection requests to myAddress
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
            pushLog(`Incoming connection request from ${row.caller_name}`);
            setIncomingSession(row);
          }
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('online', handleOnline);
      authSub.subscription.unsubscribe();
      supabase.removeChannel(incomingChan);
    };
  }, [myAddress, loadWorkspaceData, pushLog]);

  // Listen to active session status updates & chat messages
  useEffect(() => {
    if (!activeSession) return;
    const sid = activeSession.id;

    supabase
      .from('rd_chat_messages')
      .select('*')
      .eq('session_id', sid)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) setChatMessages(data as RdChatMessage[]);
      });

    supabase
      .from('rd_file_transfers')
      .select('*')
      .eq('session_id', sid)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setFileTransfers(data as RdFileTransfer[]);
      });

    const chan = supabase
      .channel(`rd_active_${sid}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rd_sessions', filter: `id=eq.${sid}` },
        (payload) => {
          const updated = payload.new as RdSession;
          setActiveSession(updated);
          if (updated.status === 'rejected') {
            pushLog('Remote peer declined the session request');
            showToast('Connection request was declined');
            cleanupSessionLocal();
          } else if (updated.status === 'ended') {
            pushLog('Session ended by remote peer');
            showToast('Remote session disconnected');
            cleanupSessionLocal();
          } else if (updated.status === 'accepted') {
            pushLog('Remote peer accepted connection — negotiating WebRTC media...');
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'rd_chat_messages', filter: `session_id=eq.${sid}` },
        (payload) => {
          const msg = payload.new as RdChatMessage;
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'rd_file_transfers', filter: `session_id=eq.${sid}` },
        (payload) => {
          const ft = payload.new as RdFileTransfer;
          setFileTransfers((prev) => [ft, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(chan);
    };
  }, [activeSession?.id, pushLog, showToast]);

  const cleanupSessionLocal = () => {
    if (isNativeAndroid()) {
      ScreenCapture.stopCapture().catch(() => {});
    }
    if (nativeFrameSubRef.current) {
      nativeFrameSubRef.current.remove().catch(() => {});
      nativeFrameSubRef.current = null;
    }
    if (nativeStopSubRef.current) {
      nativeStopSubRef.current.remove().catch(() => {});
      nativeStopSubRef.current = null;
    }
    if (frameChannelRef.current) {
      supabase.removeChannel(frameChannelRef.current);
      frameChannelRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    remoteStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLiveFrameUrl(null);
    setHasWebRtcVideo(false);
    setActiveSession(null);
    setSessionRole(null);
    setRtcState('idle');
    setSessionDrawer('none');
    setScreen('home');
    loadWorkspaceData();
  };

  const handleConnect = async (targetRaw: string) => {
    const target = normalizeAddress(targetRaw);
    if (target.length !== 9) {
      showToast('Please enter a valid 9-digit Remote Address');
      return;
    }
    if (target === myAddress) {
      showToast('Cannot connect to your own Address. Open another tab/device to test!');
      return;
    }

    setConnecting(true);
    const { data, error } = await supabase
      .from('rd_sessions')
      .insert({
        caller_address: myAddress,
        caller_name: authUser?.email || settings.alias || 'RemoteDesk User',
        callee_address: target,
        status: 'ringing',
        permission_profile: 'default',
      })
      .select()
      .single();

    setConnecting(false);
    if (error || !data) {
      showToast(`Connection failed: ${error?.message || 'Unknown error'}`);
      return;
    }

    const sess = data as RdSession;
    setActiveSession(sess);
    setSessionRole('caller');
    setScreen('session');
    setRtcState('connecting');
    pushLog(`Dialing remote address ${formatAddress(target)} (session ${sess.id.slice(0, 8)})`);

    // Subscribe to Realtime live screen frame relay (works reliably across Android 5G/NATs)
    const fChan = supabase
      .channel(`rd_frames_${sess.id}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'frame' }, ({ payload }) => {
        if (payload?.dataUrl) {
          setLiveFrameUrl(String(payload.dataUrl));
          setRtcState('live');
        }
      })
      .subscribe();
    frameChannelRef.current = fChan;

    const peer = new RemoteDeskPeer(sess.id, myAddress, 'caller', {
      onRemoteStream: (stream) => {
        remoteStreamRef.current = stream;
        setHasWebRtcVideo(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      },
      onConnectionStateChange: (st) => setRtcState(st),
      onRemoteControlEvent: () => {},
      onFileReceived: (f) => {
        setReceivedFiles((prev) => [{ name: f.name, size: f.size, blobUrl: f.blobUrl }, ...prev]);
        showToast(`Received file: ${f.name}`);
      },
      onLog: pushLog,
    });
    peerRef.current = peer;
    await peer.start(null);
  };

  const handleAcceptIncoming = async () => {
    if (!incomingSession || accepting) return;
    setAccepting(true);

    const sess = incomingSession;
    let displayStream: MediaStream | null = null;
    const useNative = isNativeAndroid();

    if (useNative) {
      try {
        pushLog('Requesting Android full-screen MediaProjection permission...');
        await ScreenCapture.startCapture({
          sessionId: sess.id,
          supabaseUrl: SUPABASE_URL,
          supabaseKey: SUPABASE_KEY,
        });
        pushLog('Android full-screen MediaProjection started cleanly!');
      } catch (err) {
        setAccepting(false);
        showToast('Screen capture permission denied. Tap Start now to share screen.');
        pushLog(`Android capture error: ${String(err)}`);
        return;
      }
    } else if (typeof navigator.mediaDevices?.getDisplayMedia === 'function') {
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: incPerms.allow_audio,
        });
      } catch {
        setAccepting(false);
        showToast('Screen capture permission is required to accept session');
        return;
      }
    }

    setAccepting(false);
    setIncomingSession(null);

    await supabase
      .from('rd_sessions')
      .update({
        status: 'accepted',
        ...incPerms,
      })
      .eq('id', sess.id);

    setActiveSession({ ...sess, status: 'accepted', ...incPerms });
    setSessionRole('callee');
    setScreen('session');
    setRtcState(useNative ? 'live' : 'connecting');

    if (useNative) {
      // Native ScreenCaptureService broadcasts directly to Supabase Realtime in the background
      // even when user switches to Home Screen, WhatsApp, Chrome, Settings, or Gallery!
      nativeFrameSubRef.current = await ScreenCapture.addListener('screenFrame', (evt) => {
        setLiveFrameUrl(evt.dataUrl);
      });

      nativeStopSubRef.current = await ScreenCapture.addListener('captureStopped', () => {
        handleDisconnect();
      });
    } else if (displayStream) {
      setHasWebRtcVideo(true);
      displayStream.getVideoTracks()[0].onended = () => {
        handleDisconnect();
      };
      if (videoRef.current) {
        videoRef.current.srcObject = displayStream;
      }
    }

    const peer = new RemoteDeskPeer(sess.id, myAddress, 'callee', {
      onRemoteStream: () => {},
      onConnectionStateChange: (st) => {
        if (!useNative) setRtcState(st);
      },
      onRemoteControlEvent: (evt) => {
        setRemotePointer(evt);
        if (evt.text) {
          pushLog(`Remote keyboard input received: "${evt.text}"`);
          showToast(`Remote typed: ${evt.text}`);
        }
        setTimeout(() => setRemotePointer(null), 1500);
      },
      onFileReceived: (f) => {
        setReceivedFiles((prev) => [{ name: f.name, size: f.size, blobUrl: f.blobUrl }, ...prev]);
        showToast(`Received file: ${f.name}`);
      },
      onLog: pushLog,
    });
    peerRef.current = peer;
    await peer.start(displayStream);
  };

  const handleDismissIncoming = async () => {
    if (!incomingSession) return;
    await supabase
      .from('rd_sessions')
      .update({ status: 'rejected', ended_at: new Date().toISOString() })
      .eq('id', incomingSession.id);
    pushLog(`Dismissed incoming request from ${formatAddress(incomingSession.caller_address)}`);
    setIncomingSession(null);
  };

  const handleDisconnect = async () => {
    if (activeSession) {
      await supabase
        .from('rd_sessions')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', activeSession.id);
    }
    cleanupSessionLocal();
  };

  const handleVideoClick = (e: React.MouseEvent<HTMLVideoElement>) => {
    if (sessionRole !== 'caller' || !peerRef.current || !activeSession?.allow_control) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    peerRef.current.sendControlEvent({ x, y, action: 'click' });
    pushLog(`Sent remote click at (${Math.round(x * 100)}%, ${Math.round(y * 100)}%)`);
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSession || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText('');
    await supabase.from('rd_chat_messages').insert({
      session_id: activeSession.id,
      sender_address: myAddress,
      sender_name: authUser?.email || settings.alias || formatAddress(myAddress),
      message: text,
    });
  };

  const handleSendFile = async (file: File | null) => {
    if (!file || !peerRef.current) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Max P2P file size in browser mode is 2 MB');
      return;
    }
    const ok = await peerRef.current.sendFile(file);
    if (ok) {
      showToast(`Sent ${file.name} via WebRTC DataChannel`);
    } else {
      showToast('Wait for WebRTC DataChannel to connect before sending files');
    }
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    const stream = remoteStreamRef.current || (videoRef.current?.srcObject as MediaStream | null);
    if (!stream) {
      showToast('No active video stream to record');
      return;
    }
    recordedChunksRef.current = [];
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `remotedesk-session-${Date.now()}.webm`;
      a.click();
      showToast('Session recording saved (.webm)');
    };
    rec.start();
    recorderRef.current = rec;
    setIsRecording(true);
    pushLog('Started WebM session recording');
  };

  const handleAddAddressBook = async (e: FormEvent) => {
    e.preventDefault();
    const target = normalizeAddress(abTarget);
    if (target.length !== 9 || !abAlias.trim()) {
      showToast('Enter a valid 9-digit Address and Alias');
      return;
    }
    const { error } = await supabase.from('rd_address_book').insert({
      owner_address: myAddress,
      target_address: target,
      alias: abAlias.trim(),
      tag: abTag,
    });
    if (!error) {
      setAbAlias('');
      setAbTarget('');
      showToast('Saved to Address Book');
      loadWorkspaceData();
    }
  };

  const handleDeleteAddressBook = async (id: string) => {
    await supabase.from('rd_address_book').delete().eq('id', id);
    loadWorkspaceData();
  };

  const handleSaveSettings = async (next: RdSettings) => {
    setSettings(next);
    await supabase.from('rd_settings').upsert({
      ...next,
      address_id: myAddress,
      updated_at: new Date().toISOString(),
    });
    if (next.alias) {
      await supabase.from('rd_devices').update({ alias: next.alias }).eq('address_id', myAddress);
    }
    showToast('Settings saved to database');
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    if (authMode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email: authEmail.trim().toLowerCase(),
        password: authPass,
      });
      if (error) setAuthError(error.message);
      else showToast('Logged in successfully');
    } else {
      const { error } = await supabase.auth.signUp({
        email: authEmail.trim().toLowerCase(),
        password: authPass,
        options: { data: { full_name: authName.trim() || 'RemoteDesk User' } },
      });
      if (error) setAuthError(error.message);
      else showToast('Account created and linked to this device');
    }
    setAuthBusy(false);
  };

  return (
    <div className="rd-shell">
      {/* Top Bar */}
      <header className="rd-topbar">
        <div className="rd-topbar-left">
          <button
            type="button"
            className="rd-icon-btn"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="Toggle Menu"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
            </svg>
          </button>
          <div className="rd-brand">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <rect x="2" y="3" width="14" height="12" rx="2.5" stroke="#ffffff" strokeWidth="2.2" />
              <rect x="8" y="9" width="14" height="12" rx="2.5" fill="#ffffff" />
              <path d="M12 15h6M16 12.5L18.5 15 16 17.5" stroke="#ef443b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>RemoteDesk</span>
          </div>
        </div>

        <div className="rd-status-pill">
          <span className="rd-dot-online" />
          <span>{activeSession ? 'Screen Sharing Active' : 'Dashboard Connected'}</span>
        </div>
      </header>

      <div className="rd-body">
        {/* Navigation Drawer */}
        <aside className={`rd-drawer ${drawerOpen ? '' : 'closed-mobile'}`}>
          {[
            { id: 'home', label: 'Home & Connect' },
            { id: 'address_book', label: 'Address Book' },
            { id: 'account', label: authUser ? 'My Account' : 'Login / Sign Up' },
            { id: 'settings', label: 'Settings' },
            { id: 'setup', label: 'Permissions & Setup' },
            { id: 'logs', label: 'Diagnostic Logs' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rd-nav-btn ${screen === item.id ? 'active' : ''}`}
              onClick={() => {
                setScreen(item.id as Screen);
                setDrawerOpen(false);
              }}
            >
              <span>{item.label}</span>
            </button>
          ))}

          {activeSession && (
            <button
              type="button"
              className={`rd-nav-btn ${screen === 'session' ? 'active' : ''}`}
              onClick={() => {
                setScreen('session');
                setDrawerOpen(false);
              }}
            >
              <span>Active Session (Live)</span>
            </button>
          )}

          <div className="rd-drawer-footer">
            <strong>Your Address</strong>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#ef443b', marginTop: 2 }}>
              {formatAddress(myAddress)}
            </div>
            <div style={{ marginTop: 4 }}>WebRTC + Supabase Realtime v1.0</div>
          </div>
        </aside>

        {/* Main Screen Container */}
        <main className="rd-main">
          {/* HOME SCREEN */}
          {screen === 'home' && (
            <>
              <section className="rd-card">
                <div className="rd-card-title">Your Address</div>
                <div className="rd-address-row">
                  <div>
                    <div className="rd-address-number">{formatAddress(myAddress)}</div>
                    <div className="rd-address-alias">
                      Alias: {settings.alias || 'Not set'} • Status: Online &amp; Ready
                    </div>
                  </div>
                  <div className="rd-btn-row">
                    <button
                      type="button"
                      className="rd-btn-outline"
                      onClick={() => {
                        navigator.clipboard?.writeText(myAddress);
                        showToast(`Copied Address: ${formatAddress(myAddress)}`);
                      }}
                    >
                      Copy Address
                    </button>
                    <button
                      type="button"
                      className="rd-btn-outline"
                      onClick={async () => {
                        const shareMsg = `Connect to my RemoteDesk Address: ${formatAddress(myAddress)}`;
                        if (isNativeAndroid()) {
                          await ScreenCapture.shareText({
                            text: shareMsg,
                            title: 'Share RemoteDesk Address',
                          });
                        } else if (navigator.share) {
                          await navigator.share({ title: 'RemoteDesk Address', text: shareMsg }).catch(() => {});
                        } else {
                          navigator.clipboard?.writeText(shareMsg);
                          showToast('Share text copied to clipboard');
                        }
                      }}
                    >
                      Share
                    </button>
                    <button
                      type="button"
                      className="rd-btn-outline"
                      onClick={() => loadWorkspaceData()}
                    >
                      Refresh Peers
                    </button>
                  </div>
                </div>
              </section>

              <section className="rd-card">
                <div className="rd-card-title">Remote Address</div>
                <form
                  className="rd-connect-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleConnect(remoteInput);
                  }}
                >
                  <input
                    className="rd-input"
                    type="text"
                    placeholder="Enter 9-digit Remote Address (e.g. 482 910 374)"
                    value={remoteInput}
                    onChange={(e) => setRemoteInput(formatAddress(e.target.value))}
                  />
                  <button type="submit" className="rd-btn-primary" disabled={connecting}>
                    <span>{connecting ? 'Connecting...' : 'Connect →'}</span>
                  </button>
                </form>
              </section>

              <section className="rd-card">
                <div className="rd-tabs">
                  <button
                    type="button"
                    className={`rd-tab ${homeTab === 'recent' ? 'active' : ''}`}
                    onClick={() => setHomeTab('recent')}
                  >
                    Recent Sessions ({recentSessions.length})
                  </button>
                  <button
                    type="button"
                    className={`rd-tab ${homeTab === 'favorites' ? 'active' : ''}`}
                    onClick={() => setHomeTab('favorites')}
                  >
                    Favorites ({addressBook.length})
                  </button>
                  <button
                    type="button"
                    className={`rd-tab ${homeTab === 'online' ? 'active' : ''}`}
                    onClick={() => setHomeTab('online')}
                  >
                    Online Devices ({onlineDevices.filter((d) => d.address_id !== myAddress).length})
                  </button>
                </div>

                <div className="rd-tile-grid">
                  {homeTab === 'recent' &&
                    (recentSessions.length === 0 ? (
                      <div className="rd-peer-meta">No recent sessions yet. Enter a 9-digit Remote Address above to start.</div>
                    ) : (
                      recentSessions.map((s) => {
                        const peerAddr = s.caller_address === myAddress ? s.callee_address : s.caller_address;
                        return (
                          <div key={s.id} className="rd-peer-tile">
                            <div className="rd-peer-head">
                              <span className="rd-peer-addr">{formatAddress(peerAddr)}</span>
                              <span className="rd-tag-pill">{s.status}</span>
                            </div>
                            <div className="rd-peer-meta">
                              {new Date(s.started_at).toLocaleString()}
                            </div>
                            <button
                              type="button"
                              className="rd-btn-primary"
                              style={{ justifyContent: 'center', padding: '8px 12px' }}
                              onClick={() => handleConnect(peerAddr)}
                            >
                              Reconnect
                            </button>
                          </div>
                        );
                      })
                    ))}

                  {homeTab === 'favorites' &&
                    (addressBook.length === 0 ? (
                      <div className="rd-peer-meta">No favorites yet. Add contacts in Address Book.</div>
                    ) : (
                      addressBook.map((item) => (
                        <div key={item.id} className="rd-peer-tile">
                          <div className="rd-peer-head">
                            <strong>{item.alias}</strong>
                            <span className="rd-tag-pill green">{item.tag}</span>
                          </div>
                          <div className="rd-peer-addr">{formatAddress(item.target_address)}</div>
                          <button
                            type="button"
                            className="rd-btn-primary"
                            style={{ justifyContent: 'center', padding: '8px 12px' }}
                            onClick={() => handleConnect(item.target_address)}
                          >
                            Connect
                          </button>
                        </div>
                      ))
                    ))}

                  {homeTab === 'online' &&
                    onlineDevices
                      .filter((d) => d.address_id !== myAddress)
                      .map((d) => (
                        <div key={d.id} className="rd-peer-tile">
                          <div className="rd-peer-head">
                            <strong>{d.alias || d.device_name}</strong>
                            <span className="rd-tag-pill green">{d.platform}</span>
                          </div>
                          <div className="rd-peer-addr">{formatAddress(d.address_id)}</div>
                          <button
                            type="button"
                            className="rd-btn-primary"
                            style={{ justifyContent: 'center', padding: '8px 12px' }}
                            onClick={() => handleConnect(d.address_id)}
                          >
                            Connect
                          </button>
                        </div>
                      ))}
                </div>
              </section>
            </>
          )}

          {/* ACTIVE REMOTE SESSION SCREEN */}
          {screen === 'session' && activeSession && (
            <section className="rd-session-wrap">
              <div className="rd-session-bar">
                <div>
                  <strong>
                    {sessionRole === 'caller'
                      ? `Viewing ${formatAddress(activeSession.callee_address)}`
                      : `Sharing Screen with ${formatAddress(activeSession.caller_address)}`}
                  </strong>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Session: {activeSession.status.toUpperCase()} • WebRTC: {rtcState}
                  </div>
                </div>
                <button type="button" className="rd-tool-btn danger" onClick={handleDisconnect}>
                  Disconnect
                </button>
              </div>

              <div className="rd-session-stage">
                {liveFrameUrl && !hasWebRtcVideo ? (
                  <img
                    src={liveFrameUrl}
                    alt="Live Remote Screen"
                    className="rd-session-video"
                    onClick={(e) => {
                      if (sessionRole !== 'caller' || !peerRef.current || !activeSession?.allow_control) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = (e.clientX - rect.left) / rect.width;
                      const y = (e.clientY - rect.top) / rect.height;
                      peerRef.current.sendControlEvent({ x, y, action: 'click' });
                    }}
                  />
                ) : (
                  <video
                    ref={videoRef}
                    className="rd-session-video"
                    autoPlay
                    playsInline
                    muted={sessionRole === 'callee' || audioMuted}
                    onClick={handleVideoClick}
                  />
                )}
                {!liveFrameUrl && !hasWebRtcVideo && (
                  <div style={{ position: 'absolute', color: '#cbd5e1', fontSize: 14, fontWeight: 600, textAlign: 'center', padding: 16 }}>
                    {activeSession.status === 'ringing'
                      ? 'Waiting for remote device to accept screen sharing...'
                      : 'Connecting live screen stream...'}
                  </div>
                )}
                {remotePointer && (
                  <div
                    className="rd-pointer-dot"
                    style={{
                      left: `${remotePointer.x * 100}%`,
                      top: `${remotePointer.y * 100}%`,
                    }}
                  />
                )}
              </div>

              <div className="rd-session-toolbar">
                <button
                  type="button"
                  className={`rd-tool-btn ${sessionDrawer === 'chat' ? 'active' : ''}`}
                  onClick={() => setSessionDrawer((d) => (d === 'chat' ? 'none' : 'chat'))}
                >
                  Chat ({chatMessages.length})
                </button>
                <button
                  type="button"
                  className={`rd-tool-btn ${sessionDrawer === 'files' ? 'active' : ''}`}
                  onClick={() => setSessionDrawer((d) => (d === 'files' ? 'none' : 'files'))}
                >
                  File Transfer
                </button>
                <button
                  type="button"
                  className={`rd-tool-btn ${sessionDrawer === 'keyboard' ? 'active' : ''}`}
                  onClick={() => setSessionDrawer((d) => (d === 'keyboard' ? 'none' : 'keyboard'))}
                >
                  Keyboard
                </button>
                <button
                  type="button"
                  className={`rd-tool-btn ${audioMuted ? 'active' : ''}`}
                  onClick={() => setAudioMuted((m) => !m)}
                >
                  {audioMuted ? 'Audio Muted' : 'Audio On'}
                </button>
                <button
                  type="button"
                  className={`rd-tool-btn ${isRecording ? 'active' : ''}`}
                  onClick={handleToggleRecord}
                >
                  {isRecording ? 'Stop Recording' : 'Record Session'}
                </button>
                <button
                  type="button"
                  className={`rd-tool-btn ${sessionDrawer === 'info' ? 'active' : ''}`}
                  onClick={() => setSessionDrawer((d) => (d === 'info' ? 'none' : 'info'))}
                >
                  Session Info
                </button>
              </div>

              {sessionDrawer === 'chat' && (
                <div className="rd-session-drawer">
                  <div style={{ maxHeight: 180, overflowY: 'auto', marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {chatMessages.map((m) => (
                      <div key={m.id} style={{ fontSize: 13.5 }}>
                        <strong>{m.sender_name}:</strong> {m.message}
                      </div>
                    ))}
                  </div>
                  <form className="rd-connect-form" onSubmit={handleSendChat}>
                    <input
                      className="rd-input"
                      placeholder="Type a message..."
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                    />
                    <button type="submit" className="rd-btn-primary">Send</button>
                  </form>
                </div>
              )}

              {sessionDrawer === 'files' && (
                <div className="rd-session-drawer">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
                    <strong>P2P File Manager (WebRTC DataChannel)</strong>
                    <input
                      type="file"
                      onChange={(e) => handleSendFile(e.target.files?.[0] || null)}
                    />
                  </div>
                  {receivedFiles.map((f, i) => (
                    <div key={i} className="rd-check-row" style={{ marginBottom: 6 }}>
                      <span>{f.name} ({Math.round(f.size / 1024)} KB)</span>
                      <a href={f.blobUrl} download={f.name} style={{ color: '#ef443b', fontWeight: 700 }}>
                        Download
                      </a>
                    </div>
                  ))}
                  {fileTransfers.map((ft) => (
                    <div key={ft.id} style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>
                      ✓ {ft.file_name} ({Math.round(ft.file_size / 1024)} KB) — {ft.status}
                    </div>
                  ))}
                </div>
              )}

              {sessionDrawer === 'keyboard' && (
                <div className="rd-session-drawer">
                  <form
                    className="rd-connect-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!keyInputText.trim()) return;
                      peerRef.current?.sendControlEvent({ x: 0.5, y: 0.5, action: 'click', text: keyInputText });
                      setKeyInputText('');
                      showToast('Sent remote keyboard input');
                    }}
                  >
                    <input
                      className="rd-input"
                      placeholder="Send text to remote peer..."
                      value={keyInputText}
                      onChange={(e) => setKeyInputText(e.target.value)}
                    />
                    <button type="submit" className="rd-btn-primary">Send Keys</button>
                  </form>
                </div>
              )}

              {sessionDrawer === 'info' && (
                <div className="rd-session-drawer">
                  <div className="rd-form-grid">
                    <div><strong>Session ID:</strong> {activeSession.id}</div>
                    <div><strong>Role:</strong> {sessionRole}</div>
                    <div><strong>Audio Allowed:</strong> {activeSession.allow_audio ? 'Yes' : 'No'}</div>
                    <div><strong>Remote Control:</strong> {activeSession.allow_control ? 'Yes' : 'No'}</div>
                    <div><strong>File Transfer:</strong> {activeSession.allow_file_transfer ? 'Yes' : 'No'}</div>
                    <div><strong>WebRTC State:</strong> {rtcState}</div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ADDRESS BOOK SCREEN */}
          {screen === 'address_book' && (
            <section className="rd-card">
              <div className="rd-card-title">Address Book</div>
              <form className="rd-form-grid" onSubmit={handleAddAddressBook} style={{ marginBottom: 18 }}>
                <div className="rd-field">
                  <label>Contact Alias</label>
                  <input className="rd-input" placeholder="Office PC / Mom's Phone" value={abAlias} onChange={(e) => setAbAlias(e.target.value)} required />
                </div>
                <div className="rd-field">
                  <label>9-Digit Address</label>
                  <input className="rd-input" placeholder="482 910 374" value={abTarget} onChange={(e) => setAbTarget(formatAddress(e.target.value))} required />
                </div>
                <div className="rd-field">
                  <label>Tag</label>
                  <select className="rd-input" value={abTag} onChange={(e) => setAbTag(e.target.value)}>
                    <option value="Favorites">Favorites</option>
                    <option value="Family">Family</option>
                    <option value="Work">Work</option>
                    <option value="Support">Support</option>
                  </select>
                </div>
                <div className="rd-field" style={{ justifyContent: 'flex-end' }}>
                  <button type="submit" className="rd-btn-primary" style={{ justifyContent: 'center', height: 46 }}>
                    + Save Contact
                  </button>
                </div>
              </form>

              <input
                className="rd-input"
                style={{ width: '100%', marginBottom: 14 }}
                placeholder="Search contacts by alias, tag, or address..."
                value={abFilter}
                onChange={(e) => setAbFilter(e.target.value)}
              />

              <div className="rd-tile-grid">
                {addressBook
                  .filter(
                    (c) =>
                      c.alias.toLowerCase().includes(abFilter.toLowerCase()) ||
                      c.tag.toLowerCase().includes(abFilter.toLowerCase()) ||
                      c.target_address.includes(normalizeAddress(abFilter))
                  )
                  .map((c) => (
                    <div key={c.id} className="rd-peer-tile">
                      <div className="rd-peer-head">
                        <strong>{c.alias}</strong>
                        <span className="rd-tag-pill green">{c.tag}</span>
                      </div>
                      <div className="rd-peer-addr">{formatAddress(c.target_address)}</div>
                      <div className="rd-btn-row">
                        <button type="button" className="rd-btn-primary" style={{ flex: 1, justifyContent: 'center', padding: '7px 10px' }} onClick={() => handleConnect(c.target_address)}>
                          Connect
                        </button>
                        <button type="button" className="rd-btn-outline" style={{ padding: '7px 10px' }} onClick={() => handleDeleteAddressBook(c.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* ACCOUNT SCREEN */}
          {screen === 'account' && (
            <section className="rd-card" style={{ maxWidth: 480 }}>
              <div className="rd-card-title">RemoteDesk Account</div>
              {authUser ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div><strong>Signed in as:</strong> {authUser.email}</div>
                  <div><strong>Linked Address:</strong> {formatAddress(myAddress)}</div>
                  <button
                    type="button"
                    className="rd-btn-primary"
                    onClick={async () => {
                      await supabase.auth.signOut();
                      showToast('Logged out');
                    }}
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="rd-tabs">
                    <button type="button" className={`rd-tab ${authMode === 'login' ? 'active' : ''}`} onClick={() => setAuthMode('login')}>Login</button>
                    <button type="button" className={`rd-tab ${authMode === 'signup' ? 'active' : ''}`} onClick={() => setAuthMode('signup')}>Sign Up</button>
                  </div>
                  {authMode === 'signup' && (
                    <div className="rd-field">
                      <label>Full Name</label>
                      <input className="rd-input" value={authName} onChange={(e) => setAuthName(e.target.value)} required />
                    </div>
                  )}
                  <div className="rd-field">
                    <label>Email ID</label>
                    <input className="rd-input" type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} required />
                  </div>
                  <div className="rd-field">
                    <label>Password</label>
                    <input className="rd-input" type="password" value={authPass} onChange={(e) => setAuthPass(e.target.value)} required />
                  </div>
                  {authError && <div style={{ color: '#dc2626', fontSize: 13.5, fontWeight: 600 }}>{authError}</div>}
                  <button type="submit" className="rd-btn-primary" style={{ justifyContent: 'center' }} disabled={authBusy}>
                    {authBusy ? 'Please wait...' : authMode === 'login' ? 'Login' : 'Create Account'}
                  </button>
                </form>
              )}
            </section>
          )}

          {/* SETTINGS SCREEN */}
          {screen === 'settings' && (
            <section className="rd-card">
              <div className="rd-card-title">Settings (Synced with Supabase)</div>
              <div className="rd-form-grid">
                <div className="rd-field">
                  <label>Custom Device Alias</label>
                  <input
                    className="rd-input"
                    value={settings.alias || ''}
                    onChange={(e) => setSettings({ ...settings, alias: e.target.value })}
                  />
                </div>
                <div className="rd-field">
                  <label>Video Quality</label>
                  <select
                    className="rd-input"
                    value={settings.video_quality}
                    onChange={(e) =>
                      handleSaveSettings({
                        ...settings,
                        video_quality: e.target.value as RdSettings['video_quality'],
                      })
                    }
                  >
                    <option value="best_quality">Best Audio / Video Quality</option>
                    <option value="balanced">Balanced</option>
                    <option value="optimize_speed">Optimize Reaction Time</option>
                  </select>
                </div>
                <div className="rd-field">
                  <label>Input Mode</label>
                  <select
                    className="rd-input"
                    value={settings.input_mode}
                    onChange={(e) =>
                      handleSaveSettings({
                        ...settings,
                        input_mode: e.target.value as RdSettings['input_mode'],
                      })
                    }
                  >
                    <option value="touch">Touch Mode</option>
                    <option value="touchpad">Touchpad Mode</option>
                    <option value="mouse">Mouse Pointer Mode</option>
                  </select>
                </div>
                <div className="rd-field" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="rd-btn-primary" style={{ justifyContent: 'center', height: 46 }} onClick={() => handleSaveSettings(settings)}>
                    Save Alias &amp; Settings
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                {[
                  { key: 'audio_enabled', label: 'Transmit Audio During Sessions' },
                  { key: 'auto_record', label: 'Auto-Record Incoming & Outgoing Sessions' },
                  { key: 'privacy_mode', label: 'Privacy Mode (Blank Host Screen When Supported)' },
                  { key: 'lan_discovery', label: 'Enable Local Network Peer Discovery' },
                  { key: 'unattended_access', label: 'Enable Unattended Access' },
                ].map((opt) => (
                  <label key={opt.key} className="rd-check-row">
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[opt.key as keyof RdSettings])}
                      onChange={(e) =>
                        handleSaveSettings({
                          ...settings,
                          [opt.key]: e.target.checked,
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* SETUP & PERMISSIONS SCREEN */}
          {screen === 'setup' && (
            <section className="rd-card">
              <div className="rd-card-title">System Capabilities &amp; Permissions Check</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="rd-check-row">
                  <span>WebRTC Peer-to-Peer Engine</span>
                  <span className="rd-tag-pill green">{typeof RTCPeerConnection !== 'undefined' ? 'Ready' : 'Unsupported'}</span>
                </div>
                <div className="rd-check-row">
                  <span>Screen Capture (getDisplayMedia / MediaProjection)</span>
                  <span className="rd-tag-pill green">{typeof navigator.mediaDevices?.getDisplayMedia === 'function' ? 'Available' : 'Android Native Only'}</span>
                </div>
                <div className="rd-check-row">
                  <span>Session Recording (MediaRecorder WebM)</span>
                  <span className="rd-tag-pill green">{typeof MediaRecorder !== 'undefined' ? 'Ready' : 'Unsupported'}</span>
                </div>
                <div className="rd-check-row">
                  <span>Clipboard Access</span>
                  <span className="rd-tag-pill green">{navigator.clipboard ? 'Available' : 'Restricted'}</span>
                </div>
              </div>
            </section>
          )}

          {/* DIAGNOSTIC TRACE LOGS SCREEN */}
          {screen === 'logs' && (
            <section className="rd-card">
              <div className="rd-card-title">Live Trace &amp; Signaling Logs</div>
              <div className="rd-log-box">
                {logs.length === 0 ? (
                  <div>No events logged yet.</div>
                ) : (
                  logs.map((l, i) => <div key={i}>{l}</div>)
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* INCOMING CONNECTION CONSENT POPUP */}
      {incomingSession && (
        <div className="rd-modal-backdrop">
          <div className="rd-modal">
            <div className="rd-modal-head">
              <div style={{ fontSize: 18, fontWeight: 800 }}>Incoming Connection Request</div>
              <div style={{ fontSize: 13.5, opacity: 0.92, marginTop: 2 }}>
                {incomingSession.caller_name} ({formatAddress(incomingSession.caller_address)}) wants to view your screen
              </div>
            </div>
            <div className="rd-modal-body">
              <label className="rd-check-row">
                <span>Allow Audio Transmission</span>
                <input
                  type="checkbox"
                  checked={incPerms.allow_audio}
                  onChange={(e) => setIncPerms({ ...incPerms, allow_audio: e.target.checked })}
                />
              </label>
              <label className="rd-check-row">
                <span>Allow Remote Pointer &amp; Keyboard</span>
                <input
                  type="checkbox"
                  checked={incPerms.allow_control}
                  onChange={(e) => setIncPerms({ ...incPerms, allow_control: e.target.checked })}
                />
              </label>
              <label className="rd-check-row">
                <span>Allow File Transfer</span>
                <input
                  type="checkbox"
                  checked={incPerms.allow_file_transfer}
                  onChange={(e) => setIncPerms({ ...incPerms, allow_file_transfer: e.target.checked })}
                />
              </label>

              <div className="rd-btn-row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="rd-btn-outline" onClick={handleDismissIncoming}>
                  Dismiss
                </button>
                <button type="button" className="rd-btn-green" disabled={accepting} onClick={handleAcceptIncoming}>
                  {accepting ? 'Starting Screen Share...' : 'Accept & Share Screen'}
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
