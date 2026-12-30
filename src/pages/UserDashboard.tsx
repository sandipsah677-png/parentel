import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { RealtimeChannel } from '@supabase/supabase-js';
import BackButton from '../components/BackButton';
import WhatsAppButton, { WHATSAPP_URL } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { supabase, type UserDeviceRow } from '../lib/supabase';
import './UserDashboard.css';

interface LiveMobileDevice {
  id: string;
  address_id: string;
  alias: string | null;
  device_name: string;
  platform: string;
  is_online: boolean;
  last_seen_at: string;
  created_at: string;
}

const MY_DEVICE_FEATURES = [
  'Live Screen',
  'Live SMS',
  'Gallery',
  'Call Logs',
  'Call Recording',
  'QR Code',
  'Keyboard Logger',
] as const;

type DeviceFeatureTab = (typeof MY_DEVICE_FEATURES)[number];

function isDeviceFreshOnline(d: LiveMobileDevice): boolean {
  if (!d.is_online) return false;
  const ageMs = Date.now() - new Date(d.last_seen_at).getTime();
  return ageMs < 45000;
}

const DEFAULT_DEVICE: UserDeviceRow = {
  id: 1,
  owner_name: 'Sandeep Sah',
  device_name: 'First Device',
  status: 'Online',
  device_type: 'Android Phone',
  added_on: '28 Dec 2027',
};

const FEATURE_INFO: Record<
  Exclude<DeviceFeatureTab, 'Live Screen' | 'QR Code'>,
  { badge: string; items: { label: string; value: string }[] }
> = {
  'Live SMS': {
    badge: 'Real-Time Sync Ready',
    items: [
      { label: 'School Bus Alert', value: 'Arriving in 10 mins • 08:15 AM' },
      { label: 'Tuition Teacher', value: 'Homework submitted • 04:40 PM' },
      { label: 'Total Synced Today', value: '14 Messages' },
    ],
  },
  Gallery: {
    badge: 'Protected Backup Ready',
    items: [
      { label: 'Recent Photos', value: '24 New Photos Today' },
      { label: 'Recent Videos', value: '3 Short Clips' },
      { label: 'Storage Sync', value: 'Up to Date' },
    ],
  },
  'Call Logs': {
    badge: 'Call History Ready',
    items: [
      { label: 'Incoming Calls', value: '12 Today' },
      { label: 'Outgoing Calls', value: '8 Today' },
      { label: 'Missed Calls', value: '1 Today' },
    ],
  },
  'Call Recording': {
    badge: 'Auto Recording Ready',
    items: [
      { label: 'Mom (Incoming)', value: '04m 18s • 02:10 PM' },
      { label: 'Dad (Outgoing)', value: '02m 45s • 05:30 PM' },
      { label: 'Saved Recordings', value: '38 Clips' },
    ],
  },
  'Keyboard Logger': {
    badge: 'Safe Search Monitor',
    items: [
      { label: 'Browser Search', value: 'science project solar system' },
      { label: 'Notes App', value: 'Math chapter 5 revision' },
      { label: 'Safety Status', value: 'No flagged keywords' },
    ],
  },
};

export default function UserDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, profile, accessState, loading, refreshAccessState, signOut } = useAuth();

  const initialFeature = (location.state as { feature?: string } | null)?.feature;
  const [activeNav, setActiveNav] = useState<string>(initialFeature ? 'My Devices' : 'Dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<DeviceFeatureTab>(
    initialFeature && MY_DEVICE_FEATURES.includes(initialFeature as DeviceFeatureTab)
      ? (initialFeature as DeviceFeatureTab)
      : 'Live Screen'
  );

  const [devices, setDevices] = useState<UserDeviceRow[]>([DEFAULT_DEVICE]);
  const [liveDevices, setLiveDevices] = useState<LiveMobileDevice[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceType, setNewDeviceType] = useState('Android Phone');
  const [savingDevice, setSavingDevice] = useState(false);

  // Live Mobile Screen Monitoring state
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const [liveConnStatus, setLiveConnStatus] = useState<string>('Ready to Connect');
  const [liveFrameUrl, setLiveFrameUrl] = useState<string | null>(null);
  const [lastFrameAt, setLastFrameAt] = useState<string | null>(null);
  const liveFrameChanRef = useRef<RealtimeChannel | null>(null);
  const liveSessChanRef = useRef<RealtimeChannel | null>(null);

  // Profile Edit State
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Settings State
  const [videoQuality, setVideoQuality] = useState<'best_quality' | 'balanced' | 'optimize_speed'>('balanced');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [autoRecord, setAutoRecord] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');

  const selectedLiveDevice = liveDevices[deviceIdx] || liveDevices[0] || null;
  const isLiveDeviceOnline = selectedLiveDevice ? isDeviceFreshOnline(selectedLiveDevice) : false;

  const device: UserDeviceRow = selectedLiveDevice
    ? {
        id: deviceIdx + 1,
        owner_name: profile?.full_name || 'Sandeep Sah',
        device_name: selectedLiveDevice.alias || selectedLiveDevice.device_name || 'First Device',
        status: isLiveDeviceOnline ? 'Online' : 'Offline',
        device_type: selectedLiveDevice.platform === 'Android' ? 'Android Phone' : selectedLiveDevice.platform,
        added_on: new Date(selectedLiveDevice.created_at).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      }
    : devices[deviceIdx] || DEFAULT_DEVICE;

  useEffect(() => {
    if (profile) {
      setEditName(profile.full_name || '');
      setEditMobile(profile.mobile_number || '');
    }
  }, [profile]);

  const fetchLiveDevices = useCallback(async () => {
    const { data } = await supabase
      .from('rd_devices')
      .select('*')
      .order('last_seen_at', { ascending: false })
      .limit(10);
    if (data && data.length > 0) {
      setLiveDevices(data as LiveMobileDevice[]);
    }
  }, []);

  const detachViewerChannels = useCallback(() => {
    if (liveFrameChanRef.current) {
      supabase.removeChannel(liveFrameChanRef.current);
      liveFrameChanRef.current = null;
    }
    if (liveSessChanRef.current) {
      supabase.removeChannel(liveSessChanRef.current);
      liveSessChanRef.current = null;
    }
  }, []);

  const attachToLiveSession = useCallback(
    (sid: string, initialStatusText: string) => {
      detachViewerChannels();
      setLiveSessionId(sid);
      setLiveConnStatus(initialStatusText);

      const fChan = supabase
        .channel(`rd_frames_${sid}`, { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'frame' }, ({ payload }) => {
          if (payload?.dataUrl) {
            setLiveFrameUrl(String(payload.dataUrl));
            setLastFrameAt(new Date().toLocaleTimeString());
            setLiveConnStatus('Live Screen Active');
          }
        })
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setLiveConnStatus('Reconnecting stream...');
          }
        });
      liveFrameChanRef.current = fChan;

      const sChan = supabase
        .channel(`rd_dash_sess_${sid}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'rd_sessions', filter: `id=eq.${sid}` },
          (payload) => {
            const st = (payload.new as { status: string }).status;
            if (st === 'accepted') {
              setLiveConnStatus('Connected — Waiting for first screen frame...');
            } else if (st === 'rejected') {
              setLiveConnStatus('User declined screen sharing request');
              setLiveSessionId(null);
            } else if (st === 'ended') {
              setLiveConnStatus('Screen sharing stopped');
              setLiveSessionId(null);
              setLiveFrameUrl(null);
            }
          }
        )
        .subscribe();
      liveSessChanRef.current = sChan;
    },
    [detachViewerChannels]
  );

  const stopLiveScreenSession = useCallback(async () => {
    if (liveSessionId) {
      await supabase
        .from('rd_sessions')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', liveSessionId);
    }
    detachViewerChannels();
    setLiveSessionId(null);
    setLiveFrameUrl(null);
    setLiveConnStatus('Stopped');
  }, [liveSessionId, detachViewerChannels]);

  const startLiveScreenSession = useCallback(async () => {
    if (!selectedLiveDevice) {
      setLiveConnStatus('No mobile app connected yet. Install & open the Parental Control Guide app on the phone.');
      return;
    }

    const { data: existingActive } = await supabase
      .from('rd_sessions')
      .select('id, status')
      .eq('callee_address', selectedLiveDevice.address_id)
      .eq('status', 'accepted')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingActive?.id) {
      attachToLiveSession(existingActive.id, 'Reconnected to active mobile live stream...');
      return;
    }

    await stopLiveScreenSession();
    setLiveConnStatus('Requesting live screen permission on mobile...');
    setLiveFrameUrl(null);

    const { data, error } = await supabase
      .from('rd_sessions')
      .insert({
        caller_address: 'DASHBOARD',
        caller_name: profile?.full_name || 'Admin Dashboard',
        callee_address: selectedLiveDevice.address_id,
        status: 'ringing',
        permission_profile: 'screen_sharing',
        allow_audio: audioEnabled,
        allow_control: true,
        allow_clipboard: true,
        allow_file_transfer: true,
      })
      .select()
      .single();

    if (error || !data) {
      setLiveConnStatus(`Connection failed: ${error?.message || 'Retry'}`);
      return;
    }
    const sid = (data as { id: string }).id;
    attachToLiveSession(sid, 'Request sent — Waiting for approval on phone...');
  }, [selectedLiveDevice, profile?.full_name, audioEnabled, stopLiveScreenSession, attachToLiveSession]);

  // Auto-attach Dashboard viewer whenever mobile device already has an active accepted stream
  useEffect(() => {
    if (!selectedLiveDevice || liveSessionId) return;
    let cancelled = false;
    const checkAndAttach = async () => {
      const { data: activeSess } = await supabase
        .from('rd_sessions')
        .select('id')
        .eq('callee_address', selectedLiveDevice.address_id)
        .eq('status', 'accepted')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled && activeSess?.id) {
        attachToLiveSession(activeSess.id, 'Auto-connected to active mobile live stream...');
      }
    };
    checkAndAttach();
    const timer = window.setInterval(checkAndAttach, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedLiveDevice, liveSessionId, attachToLiveSession]);

  // Divert any feature click (Live SMS, Gallery, Call Logs, Call Recording, QR Code, Keyboard Logger) directly to Live Screen
  const openDeviceFeature = (_feat: DeviceFeatureTab) => {
    setSelectedFeature('Live Screen');
    setActiveNav('My Devices');
  };

  // Enforce Login only (do not redirect new/unpaid signups away from Dashboard)
  useEffect(() => {
    if (loading) return;
    if (!session) {
      navigate('/login');
    }
  }, [loading, session, navigate]);

  useEffect(() => {
    let active = true;
    supabase
      .from('user_devices')
      .select('*')
      .order('id', { ascending: true })
      .then(({ data }) => {
        if (active && data && data.length > 0) {
          setDevices(data as UserDeviceRow[]);
        }
      });
    fetchLiveDevices();
    const poll = window.setInterval(fetchLiveDevices, 10000);
    const onOnline = () => fetchLiveDevices();
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener('online', onOnline);
    };
  }, [fetchLiveDevices]);

  if (loading || (session && !accessState)) {
    return (
      <div className="locked-account-screen">
        <div className="locked-account-card" style={{ borderColor: '#bbf7d0' }}>
          <img
            src={assetUrl('logo-shield.png')}
            alt="Loading"
            style={{ width: 64, height: 64, margin: '0 auto 12px' }}
          />
          <h1 style={{ color: '#0b6623' }}>Verifying Access...</h1>
          <p>Checking your subscription and device status securely.</p>
        </div>
      </div>
    );
  }

  if (accessState?.access_state === 'locked') {
    return (
      <div className="locked-account-screen">
        <div className="locked-account-card">
          <svg width="58" height="58" viewBox="0 0 24 24" fill="#dc2626" style={{ margin: '0 auto' }}>
            <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9a2 2 0 110-4 2 2 0 010 4zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
          </svg>
          <h1>Account Locked</h1>
          <p>
            Your profile has been locked by the Administrator.
            {profile?.locked_reason ? ` Reason: ${profile.locked_reason}.` : ''}{' '}
            Contact support on WhatsApp for help.
          </p>
          <button
            type="button"
            className="btn-renew-membership"
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
          >
            Logout
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile?.full_name || 'Sandeep Sah';
  const planBadgeText =
    accessState?.access_state === 'admin' ? 'Admin Access' : 'Family Plan';

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    const { error } = await supabase.rpc('update_my_profile', {
      p_full_name: editName.trim(),
      p_mobile_number: editMobile.trim(),
    });
    setProfileSaving(false);
    if (error) {
      setProfileMsg(`Error: ${error.message}`);
    } else {
      await refreshAccessState();
      setProfileMsg('Profile updated successfully!');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    if (selectedLiveDevice) {
      await supabase.from('rd_settings').upsert({
        address_id: selectedLiveDevice.address_id,
        video_quality: videoQuality,
        audio_enabled: audioEnabled,
        auto_record: autoRecord,
        privacy_mode: privacyMode,
        updated_at: new Date().toISOString(),
      });
    }
    if (newPassword.trim().length >= 6) {
      const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
      if (error) {
        setSettingsMsg(`Password error: ${error.message}`);
        return;
      }
      setNewPassword('');
    }
    setSettingsMsg('Settings saved successfully!');
  };

  const handleAddDevice = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newDeviceName.trim();
    if (!trimmed) return;
    setSavingDevice(true);
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const { data, error } = await supabase
      .from('user_devices')
      .insert({
        owner_name: displayName,
        device_name: trimmed,
        status: 'Online',
        device_type: newDeviceType,
        added_on: today,
      })
      .select()
      .single();

    setSavingDevice(false);
    if (!error && data) {
      setDevices((prev) => {
        const next = [...prev, data as UserDeviceRow];
        setDeviceIdx(next.length - 1);
        return next;
      });
      setNewDeviceName('');
      setShowAddModal(false);
    }
  };

  const navItems = [
    {
      label: 'Dashboard',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3z" />
        </svg>
      ),
    },
    {
      label: 'My Devices',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
          <rect x="6" y="2.5" width="12" height="19" rx="2.2" />
          <circle cx="12" cy="18" r="1" fill="currentColor" />
        </svg>
      ),
    },
    {
      label: 'Gallery',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21 5v14H3V5h18zm0-2H3a2 2 0 00-2 2v14a2 2 0 002 2h18a2 2 0 002-2V5a2 2 0 00-2-2zm-5 5.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM5 17l4.5-6 3.5 4.5 2.5-3L19 17H5z" />
        </svg>
      ),
    },
    {
      label: 'Call Logs',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
        </svg>
      ),
    },
    {
      label: 'Profile',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
        </svg>
      ),
    },
    {
      label: 'Subscription',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="#facc15">
          <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z" />
        </svg>
      ),
    },
    {
      label: 'Settings',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7.03 7.03 0 00-1.62-.94l-.36-2.54a.49.49 0 00-.49-.42h-3.84a.49.49 0 00-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 00-.6.22L2.74 8.84a.5.5 0 00.12.64l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.5.5 0 00-.12.64l1.92 3.32a.5.5 0 00.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96a.5.5 0 00.6-.22l1.92-3.32a.5.5 0 00-.12-.64l-2.01-1.58zM12 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z" />
        </svg>
      ),
    },
    {
      label: 'Help & Support',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3a8 8 0 00-8 8v5a3 3 0 003 3h1v-7H6v-1a6 6 0 1112 0v1h-2v7h1a3 3 0 003-3v-5a8 8 0 00-8-8zm-1 17h4v2h-4v-2z" />
        </svg>
      ),
    },
    {
      label: 'Logout',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M10 17l5-5-5-5M15 12H3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 4h5a2 2 0 012 2v12a2 2 0 01-2 2h-5" strokeLinecap="round" />
        </svg>
      ),
    },
  ];

  const qrValue = selectedLiveDevice
    ? `https://www.vnnumber.store/dashboard?device=${selectedLiveDevice.address_id}`
    : 'https://www.vnnumber.store/dashboard';

  return (
    <div className="user-dash-layout">
      {/* Mobile-Only Sticky App Header */}
      <div className="mobile-dash-header">
        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Open menu"
          onClick={() => setMobileMenuOpen((v) => !v)}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
        </button>
        <div className="mobile-dash-brand">
          <img src={assetUrl('logo-shield.png')} alt="Logo" />
          <span>Parental Control</span>
        </div>
        <button
          type="button"
          className="mobile-avatar-btn"
          aria-label="Profile"
          onClick={() => {
            setActiveNav('Profile');
            setMobileMenuOpen(false);
          }}
        >
          <img src={assetUrl('avatar-sandeep.png')} alt={displayName} />
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (Desktop static, Mobile slide-in drawer) */}
      <aside className={`user-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="user-sidebar-brand">
          <img
            src={assetUrl('logo-shield.png')}
            alt="Parental Control Guide"
            className="user-sidebar-logo"
          />
          <div className="user-sidebar-brand-text">
            <span>Parental</span>
            <span>Control Guide</span>
          </div>
        </div>

        <div
          className="user-profile-box"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => setActiveNav('Profile')}
          onKeyDown={(e) => e.key === 'Enter' && setActiveNav('Profile')}
        >
          <img
            src={assetUrl('avatar-sandeep.png')}
            alt={displayName}
            className="user-profile-avatar"
          />
          <div className="user-profile-meta">
            <div className="user-profile-name">{displayName}</div>
            <div className="user-plan-pill">
              <span>{planBadgeText}</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>

        <nav className="user-nav" aria-label="User navigation">
          {navItems.map((item) => {
            const isHighlighted =
              activeNav === item.label ||
              (activeNav === 'My Devices' && item.label === 'My Devices');
            return (
              <button
                key={item.label}
                type="button"
                className={`user-nav-item ${isHighlighted ? 'active' : ''}`}
                onClick={async () => {
                  setMobileMenuOpen(false);
                  if (item.label === 'Logout') {
                    await stopLiveScreenSession();
                    await signOut();
                    navigate('/login');
                  } else if (item.label === 'Subscription') {
                    navigate('/subscription');
                  } else if (item.label === 'Gallery') {
                    openDeviceFeature('Gallery');
                  } else if (item.label === 'Call Logs') {
                    openDeviceFeature('Call Logs');
                  } else {
                    setActiveNav(item.label);
                  }
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="user-sidebar-footer">
          <div className="user-safe-card">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Shield"
              style={{ width: 34, height: 38, objectFit: 'contain' }}
            />
            <div className="user-safe-text">
              Your Child is Safe
              <br />
              and Secure
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="user-main">
        {/* Top Bar */}
        <header className="user-topbar">
          <button
            type="button"
            className="topbar-bell-btn"
            aria-label="Help & Support"
            onClick={() => setActiveNav('Help & Support')}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 22a2 2 0 002-2h-4a2 2 0 002 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a1.5 1.5 0 00-3 0v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
            </svg>
            <span className="topbar-bell-badge">2</span>
          </button>

          <button
            type="button"
            className="topbar-profile-btn"
            onClick={() => setActiveNav('Profile')}
          >
            <img
              src={assetUrl('avatar-sandeep.png')}
              alt={displayName}
              className="topbar-avatar"
            />
            <span>{displayName}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </header>

        {/* Welcome Back Banner */}
        <section className="user-welcome-banner">
          <div className="user-welcome-text">
            <h1>Welcome Back!</h1>
            <p>Keep your child safe with Parental Control Guide</p>
          </div>
          <div className="user-welcome-visual-wrap">
            <img
              src={assetUrl('user-welcome-visual.png')}
              alt="Parental Control Guide family safety"
              className="user-welcome-visual"
            />
          </div>
        </section>

        {/* Main Panels */}
        <main className="user-content">
          {activeNav !== 'Dashboard' && (
            <div>
              <BackButton
                label="← Back to Dashboard"
                variant="light"
                onClick={() => setActiveNav('Dashboard')}
              />
            </div>
          )}

          {/* Prominent Top App Download & Try Now Banner */}
          <section className="dash-download-bar">
            <div className="dash-download-info">
              <h3>Install Parental Control Mobile App (v3.6)</h3>
              <p>Install on Android phone to auto-connect &amp; view Live Screen directly here.</p>
            </div>
            <a
              href={`${import.meta.env.BASE_URL}downloads/ParentalControlGuide.apk`}
              download="ParentalControlGuide.apk"
              className="btn-app-download-big"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M5 20h14v-2H5v2zm7-18v10.17l3.59-3.58L17 10l-5 5-5-5 1.41-1.41L11 12.17V2h2z" />
              </svg>
              <span>App Download &amp; Try Now</span>
            </a>
          </section>

          {/* DEFAULT DASHBOARD HOME VIEW */}
          {activeNav === 'Dashboard' && (
            <>
              <div className="user-cards-row">
                {/* My Devices Card */}
                <section className="dash-panel">
                  <div className="dash-panel-header">
                    <div className="dash-panel-title">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                        <rect x="2.5" y="4" width="19" height="13" rx="2" />
                        <path d="M8 20h8M12 17v3" strokeLinecap="round" />
                      </svg>
                      <span>My Devices</span>
                    </div>
                    <button
                      type="button"
                      className="btn-add-device"
                      onClick={() => setShowAddModal(true)}
                    >
                      <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>
                      <span>Add Device</span>
                    </button>
                  </div>

                  <div className="my-devices-body">
                    <img
                      src={assetUrl('device-phone.png')}
                      alt={device.device_name}
                      className="device-phone-img"
                    />

                    <div className="device-details-col">
                      <div className="device-name-row">
                        <div className="device-name-left">
                          <span
                            className="online-dot"
                            style={{ background: device.status === 'Online' ? '#16b338' : '#ef4444' }}
                          />
                          <span>{device.device_name}</span>
                        </div>
                        <button
                          type="button"
                          className="device-arrow-circle"
                          aria-label="Next device"
                          title="Switch device"
                          onClick={() => {
                            const count = liveDevices.length > 0 ? liveDevices.length : devices.length;
                            setDeviceIdx((prev) => (prev + 1) % Math.max(1, count));
                          }}
                        >
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn-live-screen"
                        onClick={() => openDeviceFeature('Live Screen')}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M6 4l15 8-15 8V4z" />
                        </svg>
                        <span>Live Screen</span>
                      </button>

                      <div className="device-meta-grid">
                        <span>Status</span>
                        <span>:</span>
                        <span className="device-meta-status">
                          <span
                            className="online-dot"
                            style={{
                              width: 9,
                              height: 9,
                              background: device.status === 'Online' ? '#16b338' : '#ef4444',
                            }}
                          />
                          <span>{device.status}</span>
                        </span>

                        <span>Device</span>
                        <span>:</span>
                        <span>{device.device_type}</span>

                        <span>Added On</span>
                        <span>:</span>
                        <span>{device.added_on}</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Quick Features Card */}
                <section className="dash-panel">
                  <div className="dash-panel-header">
                    <div className="dash-panel-title">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#facc15">
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                      </svg>
                      <span>Quick Features</span>
                    </div>
                    <button
                      type="button"
                      className="btn-view-all"
                      onClick={() => openDeviceFeature('Live Screen')}
                    >
                      <span>View All</span>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                        <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>

                  <div className="quick-features-body">
                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('Live SMS')}
                    >
                      <div className="qf-icon-wrap qf-icon-circle" style={{ background: '#1d7cf8' }}>
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M20 2H4c-1.1 0-2 .9-2 2v13c0 1.1.9 2 2 2h3v3.5L11.5 19H20c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM8 11.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm4 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm4 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">Live SMS</span>
                    </button>

                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('Gallery')}
                    >
                      <div className="qf-icon-wrap qf-icon-rounded" style={{ background: '#19b33b' }}>
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M16.5 7a2 2 0 110 4 2 2 0 010-4zM4 18l5-6.5 3.5 4.5 2.5-3L20 18H4z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">Gallery</span>
                    </button>

                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('Call Recording')}
                    >
                      <div className="qf-icon-wrap qf-icon-circle" style={{ background: '#ef3340' }}>
                        <svg width="27" height="27" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M12 14a3 3 0 003-3V5a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a1 1 0 10-2 0 3 3 0 01-6 0 1 1 0 10-2 0 5 5 0 004 4.9V19H9a1 1 0 100 2h6a1 1 0 100-2h-2v-3.1A5 5 0 0017 11z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">Call Recording</span>
                    </button>

                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('Call Logs')}
                    >
                      <div className="qf-icon-wrap qf-icon-circle" style={{ background: '#19b33b' }}>
                        <svg width="27" height="27" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">Call Logs</span>
                    </button>

                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('Keyboard Logger')}
                    >
                      <div className="qf-icon-wrap qf-icon-rounded" style={{ background: '#7c2ae8' }}>
                        <svg width="29" height="29" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M20 5H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V7a2 2 0 00-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-3 0h2v2H5v-2zm0-3h2v2H5V8zm11 9H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">Keyboard Logger</span>
                    </button>

                    <button
                      type="button"
                      className="quick-feature-tile"
                      onClick={() => openDeviceFeature('QR Code')}
                    >
                      <div className="qf-icon-wrap qf-icon-rounded" style={{ background: '#0e7a2b' }}>
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm10 0h2v2h-2v-2zm4 0h2v4h-4v-2h2v-2zm-4 4h2v2h-2v-2zm4 2h2v2h-2v-2z" />
                        </svg>
                      </div>
                      <span className="quick-feature-label">QR Code</span>
                    </button>
                  </div>
                </section>
              </div>

              {/* Bottom Banner */}
              <section className="user-bottom-banner">
                <div className="user-bottom-left">
                  <svg className="user-bottom-shield" viewBox="0 0 90 100" fill="none">
                    <path
                      d="M45 4L10 18v27c0 24.5 14.8 44.8 35 51 20.2-6.2 35-26.5 35-51V18L45 4z"
                      fill="#17a837"
                    />
                    <path
                      d="M45 11L17 22.2V45c0 20.4 12.2 37.3 28 42.6 15.8-5.3 28-22.2 28-42.6V22.2L45 11z"
                      fill="#17a837"
                      stroke="#ffffff"
                      strokeWidth="4"
                    />
                    <path
                      d="M31 49l10 10 20-21"
                      stroke="#ffffff"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <div className="user-bottom-text">
                    <h2>Smart Monitoring for a Safer Tomorrow</h2>
                    <div className="user-bottom-sub">
                      <span>Monitor</span>
                      <span className="user-bottom-dot">•</span>
                      <span>Protect</span>
                      <span className="user-bottom-dot">•</span>
                      <span>Guide</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-explore-more-dark"
                  onClick={() => openDeviceFeature('Live Screen')}
                >
                  <span>Open My Device</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </section>
            </>
          )}

          {/* MY DEVICE UNIFIED FEATURE WORKSPACE */}
          {activeNav === 'My Devices' && (
            <section className="dash-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title">
                  <span>My Device — {device.device_name} ({selectedFeature})</span>
                </div>
                <span className={`pcg-live-badge ${device.status === 'Online' ? '' : 'offline'}`}>
                  {device.status}
                </span>
              </div>

              {/* Highlighted Feature Navigation Bar — Any feature click diverts to Live Screen */}
              <div className="my-device-tabs">
                {MY_DEVICE_FEATURES.map((feat) => (
                  <button
                    key={feat}
                    type="button"
                    className={`my-device-tab ${selectedFeature === feat ? 'active' : ''}`}
                    onClick={() => setSelectedFeature('Live Screen')}
                  >
                    {feat}
                  </button>
                ))}
              </div>

              <div className="my-device-workspace">
                {selectedFeature === 'Live Screen' && (
                  <>
                    <div className="pcg-live-status-bar">
                      <span style={{ fontSize: 14, fontWeight: 700, color: '#0b5c22' }}>
                        Status: {liveConnStatus}
                        {lastFrameAt && liveFrameUrl ? ` • Last Updated ${lastFrameAt}` : ''}
                      </span>
                      <div style={{ display: 'flex', gap: 10 }}>
                        {liveSessionId ? (
                          <button type="button" className="pcg-btn-stop" onClick={stopLiveScreenSession}>
                            Stop Screen Sharing
                          </button>
                        ) : (
                          <button type="button" className="pcg-btn-start-share" onClick={startLiveScreenSession}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M6 4l15 8-15 8V4z" />
                            </svg>
                            <span>Start Screen Sharing</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pcg-live-stage">
                      {liveFrameUrl ? (
                        <img
                          src={liveFrameUrl}
                          alt="Live Mobile Screen"
                          className="pcg-live-frame-img"
                        />
                      ) : (
                        <div style={{ color: '#cbd5e1', fontSize: 14.5, textAlign: 'center', padding: 28, lineHeight: 1.55 }}>
                          {selectedLiveDevice
                            ? 'Click "Start Screen Sharing" above. Once the mobile user approves Android MediaProjection, the full mobile screen (WhatsApp, Back, Home, Chrome, Settings, Gallery) streams live here.'
                            : 'Install & open RemoteDesk-v2.apk on your Android device — it connects automatically with zero code or OTP.'}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {selectedFeature === 'QR Code' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrValue)}`}
                      alt="Device QR Code"
                      style={{ width: 200, height: 200, borderRadius: 14, border: '2px solid #bbf7d0', padding: 8, background: '#fff' }}
                    />
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <h3 style={{ fontSize: 20, fontWeight: 800, color: '#0b4f20', marginBottom: 8 }}>
                        QR Code &amp; Direct Device Link
                      </h3>
                      <p style={{ fontSize: 14.5, color: '#374151', lineHeight: 1.55, marginBottom: 12 }}>
                        Scan this QR code from the mobile device or simply open the installed
                        companion app — it automatically registers with your Dashboard without any
                        manual OTP or PIN.
                      </p>
                      <div className="dash-notice">
                        Connected Device: <strong>{device.device_name}</strong> ({device.status})
                      </div>
                    </div>
                  </div>
                )}

                {selectedFeature !== 'Live Screen' && selectedFeature !== 'QR Code' && (
                  <>
                    <div>
                      <span className="pcg-live-badge">{FEATURE_INFO[selectedFeature].badge}</span>
                    </div>
                    <div className="pcg-live-preview-box">
                      {FEATURE_INFO[selectedFeature].items.map((row) => (
                        <div key={row.label} className="pcg-live-row">
                          <strong>{row.label}</strong>
                          <span>{row.value}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* PROFILE PAGE */}
          {activeNav === 'Profile' && (
            <section className="dash-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title">
                  <span>My Profile</span>
                </div>
              </div>
              <form className="my-device-workspace" onSubmit={handleSaveProfile}>
                <div className="dash-form-grid">
                  <div className="pcg-field">
                    <label htmlFor="prof-name">Full Name</label>
                    <input
                      id="prof-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="pcg-field">
                    <label htmlFor="prof-mobile">Mobile Number</label>
                    <input
                      id="prof-mobile"
                      type="tel"
                      value={editMobile}
                      onChange={(e) => setEditMobile(e.target.value)}
                    />
                  </div>
                  <div className="pcg-field">
                    <label>Email ID</label>
                    <input type="email" value={profile?.email || ''} disabled />
                  </div>
                  <div className="pcg-field">
                    <label>Active Plan</label>
                    <input type="text" value={profile?.subscription_plan || 'Family Plan'} disabled />
                  </div>
                </div>
                {profileMsg && <div className="dash-notice">{profileMsg}</div>}
                <div className="pcg-modal-actions" style={{ justifyContent: 'flex-start' }}>
                  <button type="submit" className="pcg-btn-submit" disabled={profileSaving}>
                    {profileSaving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* SETTINGS PAGE */}
          {activeNav === 'Settings' && (
            <section className="dash-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title">
                  <span>Account &amp; Monitoring Settings</span>
                </div>
              </div>
              <form className="my-device-workspace" onSubmit={handleSaveSettings}>
                <div className="dash-form-grid">
                  <div className="pcg-field">
                    <label htmlFor="set-quality">Live Screen Quality</label>
                    <select
                      id="set-quality"
                      value={videoQuality}
                      onChange={(e) =>
                        setVideoQuality(e.target.value as 'best_quality' | 'balanced' | 'optimize_speed')
                      }
                    >
                      <option value="best_quality">High Quality (Wi-Fi)</option>
                      <option value="balanced">Balanced (Recommended)</option>
                      <option value="optimize_speed">Fast Speed (4G/5G)</option>
                    </select>
                  </div>
                  <div className="pcg-field">
                    <label htmlFor="set-pass">Change Account Password (Optional)</label>
                    <input
                      id="set-pass"
                      type="password"
                      placeholder="New password (min. 6 characters)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                </div>

                <label className="dash-toggle-row">
                  <span>Enable Audio During Live Screen</span>
                  <input
                    type="checkbox"
                    checked={audioEnabled}
                    onChange={(e) => setAudioEnabled(e.target.checked)}
                  />
                </label>
                <label className="dash-toggle-row">
                  <span>Auto-Record Live Sessions</span>
                  <input
                    type="checkbox"
                    checked={autoRecord}
                    onChange={(e) => setAutoRecord(e.target.checked)}
                  />
                </label>
                <label className="dash-toggle-row">
                  <span>Enable Privacy Alerts</span>
                  <input
                    type="checkbox"
                    checked={privacyMode}
                    onChange={(e) => setPrivacyMode(e.target.checked)}
                  />
                </label>

                {settingsMsg && <div className="dash-notice">{settingsMsg}</div>}
                <div className="pcg-modal-actions" style={{ justifyContent: 'flex-start' }}>
                  <button type="submit" className="pcg-btn-submit">
                    Save Settings
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* HELP & SUPPORT PAGE */}
          {activeNav === 'Help & Support' && (
            <section className="dash-panel">
              <div className="dash-panel-header">
                <div className="dash-panel-title">
                  <span>Help &amp; Support — Direct WhatsApp Assistance</span>
                </div>
              </div>
              <div className="my-device-workspace">
                <p style={{ fontSize: 15, color: '#374151', lineHeight: 1.6 }}>
                  Need help connecting your mobile device, activating your ₹1,999 Family Plan, or
                  troubleshooting Live Screen Monitoring? Contact our team directly on WhatsApp for
                  instant assistance.
                </p>
                <div>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-live-screen"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.01c-.24.68-1.4 1.3-1.95 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.68-.62-2.96-1.28-4.89-4.26-5.04-4.46-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.12.07.71-.17 1.39z" />
                    </svg>
                    <span>Chat on WhatsApp</span>
                  </a>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Add Device Modal */}
      {showAddModal && (
        <div className="pcg-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="pcg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pcg-modal-header">
              <h3>Add New Device</h3>
              <button
                type="button"
                className="pcg-modal-close"
                onClick={() => setShowAddModal(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form className="pcg-modal-body" onSubmit={handleAddDevice}>
              <div className="pcg-field">
                <label htmlFor="device-name">Device Name</label>
                <input
                  id="device-name"
                  type="text"
                  placeholder="e.g. Aarav's Phone"
                  value={newDeviceName}
                  onChange={(e) => setNewDeviceName(e.target.value)}
                  required
                />
              </div>
              <div className="pcg-field">
                <label htmlFor="device-type">Device Type</label>
                <select
                  id="device-type"
                  value={newDeviceType}
                  onChange={(e) => setNewDeviceType(e.target.value)}
                >
                  <option value="Android Phone">Android Phone</option>
                  <option value="Android Tablet">Android Tablet</option>
                  <option value="iPhone">iPhone</option>
                </select>
              </div>
              <div className="pcg-modal-actions">
                <button
                  type="button"
                  className="pcg-btn-cancel"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pcg-btn-submit"
                  disabled={savingDevice}
                >
                  {savingDevice ? 'Saving...' : 'Save Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile-Only Bottom App Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-bnav-item ${activeNav === 'Dashboard' ? 'active' : ''}`}
          onClick={() => setActiveNav('Dashboard')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3z" />
          </svg>
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-bnav-item ${activeNav === 'My Devices' ? 'active' : ''}`}
          onClick={() => openDeviceFeature('Live Screen')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 3H3a2 2 0 00-2 2v11a2 2 0 002 2h7v2H7v2h10v-2h-3v-2h7a2 2 0 002-2V5a2 2 0 00-2-2zm0 13H3V5h18v11z" />
          </svg>
          <span>Live Screen</span>
        </button>
        <button
          type="button"
          className={`mobile-bnav-item ${activeNav === 'Profile' ? 'active' : ''}`}
          onClick={() => setActiveNav('Profile')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
          </svg>
          <span>Profile</span>
        </button>
        <button
          type="button"
          className={`mobile-bnav-item ${activeNav === 'Settings' ? 'active' : ''}`}
          onClick={() => setActiveNav('Settings')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7.03 7.03 0 00-1.62-.94l-.36-2.54a.49.49 0 00-.49-.42h-3.84a.49.49 0 00-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 00-.6.22L2.74 8.84a.5.5 0 00.12.64l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.5.5 0 00-.12.64l1.92 3.32a.5.5 0 00.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96a.5.5 0 00.6-.22l1.92-3.32a.5.5 0 00-.12-.64l-2.01-1.58zM12 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z" />
          </svg>
          <span>Settings</span>
        </button>
        <button
          type="button"
          className={`mobile-bnav-item ${activeNav === 'Help & Support' ? 'active' : ''}`}
          onClick={() => setActiveNav('Help & Support')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 3a8 8 0 00-8 8v5a3 3 0 003 3h1v-7H6v-1a6 6 0 1112 0v1h-2v7h1a3 3 0 003-3v-5a8 8 0 00-8-8zm-1 17h4v2h-4v-2z" />
          </svg>
          <span>Support</span>
        </button>
      </nav>

      <WhatsAppButton />
    </div>
  );
}
