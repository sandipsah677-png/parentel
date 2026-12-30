import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import WhatsAppButton, { WHATSAPP_URL } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import {
  SUPABASE_KEY,
  SUPABASE_URL,
  supabase,
  type AdminStats,
  type AdminSummary,
  type DemoUserRow,
  type PaymentConfirmationRow,
  type PaymentTransactionRow,
  type SubscriptionHistoryRow,
  type UserProfile,
} from '../lib/supabase';
import './AdminDashboard.css';

const DEFAULT_STATS: AdminStats = {
  id: 1,
  total_users: 24,
  users_delta: '+2 This Month',
  total_payments: 18,
  payments_delta: '+1 Today',
  active_plans: 16,
  plans_subtitle: 'Premium Users',
};

const DEFAULT_DEMO_USERS: DemoUserRow[] = [
  {
    id: 1,
    serial_no: 1,
    email: 'demo123@gmail.com',
    status: 'Demo Active',
    status_subtext: '(1 Day Left)',
    plan: 'Free Trial',
    is_locked: false,
  },
  {
    id: 2,
    serial_no: 2,
    email: 'rahul@gmail.com',
    status: 'Paid',
    status_subtext: null,
    plan: '1 Month',
    is_locked: false,
  },
  {
    id: 3,
    serial_no: 3,
    email: 'neha@gmail.com',
    status: 'Paid',
    status_subtext: null,
    plan: '3 Month',
    is_locked: false,
  },
];

const DEFAULT_PAYMENTS: PaymentConfirmationRow[] = [
  {
    id: 1,
    serial_no: 1,
    user_email: 'rahul@gmail.com',
    plan: '1 Month',
    amount_display: '₹499',
    date_display: '28 Dec 2027',
    time_display: '04:30 PM',
    status: 'Paid',
  },
  {
    id: 2,
    serial_no: 2,
    user_email: 'neha@gmail.com',
    plan: '3 Month',
    amount_display: '₹1,299',
    date_display: '27 Dec 2027',
    time_display: '07:15 PM',
    status: 'Paid',
  },
  {
    id: 3,
    serial_no: 3,
    user_email: 'amit@gmail.com',
    plan: '1 Month',
    amount_display: '₹499',
    date_display: '26 Dec 2027',
    time_display: '09:20 PM',
    status: 'Paid',
  },
];

const DEFAULT_SUMMARY: AdminSummary = {
  total_registered: 0,
  active_users: 0,
  free_trial_users: 0,
  trial_expired_users: 0,
  paid_members: 0,
  expired_members: 0,
  locked_users: 0,
};

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { session, profile, refreshAccessState, signOut } = useAuth();
  const isAdminSession = Boolean(session && profile?.role === 'admin');

  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeNav, setActiveNav] = useState('Dashboard');
  const [stats, setStats] = useState<AdminStats>(DEFAULT_STATS);
  const [demoUsers, setDemoUsers] = useState<DemoUserRow[]>(DEFAULT_DEMO_USERS);
  const [payments, setPayments] = useState<PaymentConfirmationRow[]>(DEFAULT_PAYMENTS);
  const [refreshing, setRefreshing] = useState(false);

  // Real Backend User & Subscription Management State
  const [summary, setSummary] = useState<AdminSummary>(DEFAULT_SUMMARY);
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransactionRow[]>([]);
  const [history, setHistory] = useState<SubscriptionHistoryRow[]>([]);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const callAdminControl = useCallback(
    async (payload: Record<string, unknown>) => {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) throw new Error('Admin session expired');

      const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-control`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Admin request failed');
      return json;
    },
    []
  );

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [statsRes, usersRes, payRes] = await Promise.all([
        supabase.from('admin_stats').select('*').eq('id', 1).maybeSingle(),
        supabase.from('demo_users').select('*').order('serial_no', { ascending: true }),
        supabase
          .from('payment_confirmations')
          .select('*')
          .order('serial_no', { ascending: true }),
      ]);

      if (statsRes.data) setStats(statsRes.data as AdminStats);
      if (usersRes.data && usersRes.data.length > 0) {
        setDemoUsers(usersRes.data as DemoUserRow[]);
      }
      if (payRes.data && payRes.data.length > 0) {
        setPayments(payRes.data as PaymentConfirmationRow[]);
      }

      const adminData = await callAdminControl({ action: 'list_all' });
      if (adminData.summary) setSummary(adminData.summary);
      if (adminData.users) setRegisteredUsers(adminData.users);
      if (adminData.transactions) setTransactions(adminData.transactions);
      if (adminData.history) setHistory(adminData.history);
    } catch {
      // Keep current state on transient network error
    } finally {
      setTimeout(() => setRefreshing(false), 250);
    }
  }, [callAdminControl]);

  useEffect(() => {
    if (isAdminSession) {
      fetchData();
    }
  }, [fetchData, isAdminSession]);

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    const rawUser = loginUser.trim().toLowerCase();
    const resolvedEmail = rawUser === 'admin' ? 'admin@parentalcontrol.com' : rawUser;

    const { error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password: loginPass,
    });

    if (error) {
      setLoggingIn(false);
      setLoginError('Invalid Admin Email or Password.');
      return;
    }

    const st = await refreshAccessState();
    setLoggingIn(false);
    if (st?.profile?.role !== 'admin') {
      await signOut();
      setLoginError('Access Denied: This account does not have Admin permissions.');
      return;
    }
  };

  const handleAdminLogout = async () => {
    await signOut();
    setLoginUser('');
    setLoginPass('');
  };

  const handleToggleDemoLock = async (row: DemoUserRow) => {
    const nextLocked = !row.is_locked;
    const nextStatus = nextLocked ? 'Locked' : 'Demo Active';
    const nextSub = nextLocked ? '(Locked)' : '(1 Day Left)';

    setDemoUsers((prev) =>
      prev.map((u) =>
        u.id === row.id
          ? { ...u, is_locked: nextLocked, status: nextStatus, status_subtext: nextSub }
          : u
      )
    );

    await supabase
      .from('demo_users')
      .update({
        is_locked: nextLocked,
        status: nextStatus,
        status_subtext: nextSub,
      })
      .eq('id', row.id);
  };

  const handleAdminUserAction = async (
    userId: string,
    action:
      | 'lock_user'
      | 'unlock_user'
      | 'activate_subscription'
      | 'extend_subscription'
      | 'cancel_subscription'
      | 'delete_user',
    successMessage: string
  ) => {
    setBusyUserId(userId);
    try {
      await callAdminControl({ action, user_id: userId, days: 30 });
      showToast(successMessage);
      await fetchData();
    } catch (err) {
      showToast(`Error: ${String(err)}`);
    } finally {
      setBusyUserId(null);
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
      label: 'Users',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
          <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
        </svg>
      ),
    },
    {
      label: 'Payments',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z" />
        </svg>
      ),
    },
    {
      label: 'Lock Settings',
      icon: (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
          <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9a2 2 0 110-4 2 2 0 010 4zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
        </svg>
      ),
    },
    {
      label: 'Reports',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <rect x="4" y="13" width="4" height="8" rx="1" />
          <rect x="10" y="9" width="4" height="12" rx="1" />
          <rect x="16" y="4" width="4" height="17" rx="1" />
        </svg>
      ),
    },
    {
      label: 'Support',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3a8 8 0 00-8 8v5a3 3 0 003 3h1v-7H6v-1a6 6 0 1112 0v1h-2v7h1a3 3 0 003-3v-5a8 8 0 00-8-8zm-1 17h4v2h-4v-2z" />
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
      label: 'Logout',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M10 17l5-5-5-5M15 12H3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 4h5a2 2 0 012 2v12a2 2 0 01-2 2h-5" strokeLinecap="round" />
        </svg>
      ),
    },
  ];

  if (!isAdminSession) {
    return (
      <div className="admin-login-screen">
        <div className="admin-login-card">
          <div className="admin-login-brand">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Parental Control Guide"
              className="admin-login-logo"
            />
            <h1>Parental Control Guide</h1>
            <span className="admin-login-badge">Admin Panel Login</span>
          </div>

          <form className="admin-login-form" onSubmit={handleAdminLogin}>
            <div className="admin-login-field">
              <label htmlFor="admin-user">Admin Email / Username</label>
              <div className="admin-login-input-wrap">
                <input
                  id="admin-user"
                  type="text"
                  placeholder="admin@parentalcontrol.com"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="admin-login-field">
              <label htmlFor="admin-pass">Password</label>
              <div className="admin-login-input-wrap">
                <input
                  id="admin-pass"
                  type={showPass ? 'text' : 'password'}
                  placeholder="Enter admin password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="admin-pwd-toggle"
                  onClick={() => setShowPass((v) => !v)}
                >
                  {showPass ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {loginError && <div className="admin-login-error">{loginError}</div>}

            <button type="submit" className="admin-login-submit" disabled={loggingIn}>
              {loggingIn ? 'Verifying Admin Role...' : 'Login to Admin Panel'}
            </button>
          </form>

          <div className="admin-login-back">
            <BackButton label="← Back to Home" to="/" variant="full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-dash-layout">
      {/* Left Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <img
            src={assetUrl('logo-shield.png')}
            alt="Parental Control Guide"
            className="admin-sidebar-logo"
          />
          <div className="admin-sidebar-brand-text">
            <span>Parental</span>
            <span>Control Guide</span>
          </div>
        </div>

        <div className="admin-panel-pill-wrap">
          <span className="admin-panel-pill">Admin Panel</span>
        </div>

        <nav className="admin-nav" aria-label="Admin navigation">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`admin-nav-item ${activeNav === item.label ? 'active' : ''}`}
              onClick={() => {
                if (item.label === 'Logout') {
                  handleAdminLogout();
                } else {
                  setActiveNav(item.label);
                }
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-safe-card">
            <svg width="36" height="40" viewBox="0 0 90 100" fill="none" style={{ flexShrink: 0 }}>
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
            <div className="admin-safe-text">
              Secure Family
              <br />
              Digital Life
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="admin-main">
        {/* Top Header */}
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button type="button" className="admin-hamburger" aria-label="Toggle menu">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
              </svg>
            </button>
            <div className="admin-topbar-title">
              <h1>Admin Dashboard</h1>
              <p>Manage Users, Payments &amp; Lock Controls</p>
            </div>
          </div>

          <div className="admin-topbar-right">
            <button type="button" className="admin-bell-btn" aria-label="Notifications">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 22a2 2 0 002-2h-4a2 2 0 002 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a1.5 1.5 0 00-3 0v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
              </svg>
              <span className="admin-bell-badge">3</span>
            </button>

            <button
              type="button"
              className="admin-profile-btn"
              onClick={() => setActiveNav('Settings')}
            >
              <img
                src={assetUrl('avatar-admin.png')}
                alt="Super Admin"
                className="admin-avatar"
              />
              <span>{profile?.full_name || 'Super Admin'}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </header>

        {/* Dashboard Body */}
        <main className="admin-content">
          {toast && <div className="admin-toast">{toast}</div>}

          {activeNav === 'Support' && (
            <section className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <span>Help &amp; Support — WhatsApp Direct Contact</span>
                </div>
              </div>
              <div className="admin-panel-body">
                <p style={{ fontSize: 15, color: '#374151', lineHeight: 1.55 }}>
                  Click the WhatsApp button below to open direct support chat.
                </p>
                <div>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-btn-explore"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.01c-.24.68-1.4 1.3-1.95 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.68-.62-2.96-1.28-4.89-4.26-5.04-4.46-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.12.07.71-.17 1.39z" />
                    </svg>
                    <span>Open WhatsApp Support</span>
                  </a>
                </div>
              </div>
            </section>
          )}

          {activeNav === 'Settings' && (
            <section className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <span>Admin Profile &amp; Settings</span>
                </div>
              </div>
              <div className="admin-panel-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <div><strong>Admin Name:</strong> {profile?.full_name || 'Super Admin'}</div>
                  <div><strong>Admin Email:</strong> {profile?.email || 'admin@parentalcontrol.com'}</div>
                  <div><strong>Role:</strong> Super Admin</div>
                  <div><strong>Support:</strong> WhatsApp Support Active</div>
                </div>
              </div>
            </section>
          )}

          {/* 3 Top Metric Cards */}
          <section className="admin-stats-grid">
            <div className="admin-stat-card stat-card-blue">
              <div className="stat-card-left">
                <svg width="54" height="54" viewBox="0 0 24 24" fill="#1677f2">
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                </svg>
                <div className="stat-card-info">
                  <span className="stat-card-label">Total Users</span>
                  <span className="stat-card-value">
                    {summary.total_registered > 0 ? summary.total_registered : stats.total_users}
                  </span>
                  <span className="stat-card-sub">{stats.users_delta}</span>
                </div>
              </div>
              <button
                type="button"
                className="stat-arrow-btn"
                style={{ background: '#c9e3ff', color: '#165ec9' }}
                aria-label="View users"
                onClick={() => setActiveNav('Users')}
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            <div className="admin-stat-card stat-card-green">
              <div className="stat-card-left">
                <svg width="54" height="54" viewBox="0 0 24 24" fill="#129c2c">
                  <path d="M20 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z" />
                </svg>
                <div className="stat-card-info">
                  <span className="stat-card-label">Total Payments</span>
                  <span className="stat-card-value">
                    {transactions.length > 0 ? transactions.length : stats.total_payments}
                  </span>
                  <span className="stat-card-sub">{stats.payments_delta}</span>
                </div>
              </div>
              <button
                type="button"
                className="stat-arrow-btn"
                style={{ background: '#bcefc2', color: '#0f7a25' }}
                aria-label="View payments"
                onClick={() => setActiveNav('Payments')}
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            <div className="admin-stat-card stat-card-purple">
              <div className="stat-card-left">
                <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
                  <path
                    d="M32 4L54 14v18c0 14.5-9.2 26.2-22 30C19.2 58.2 10 46.5 10 32V14L32 4z"
                    fill="#7112f5"
                  />
                  <path
                    d="M19 41h26v4H19v-4zm0-3l3-13 6.5 5.5L32 22l3.5 8.5L42 25l3 13H19z"
                    fill="#ffffff"
                  />
                </svg>
                <div className="stat-card-info">
                  <span className="stat-card-label">Active Plans</span>
                  <span className="stat-card-value">
                    {summary.paid_members > 0 ? summary.paid_members : stats.active_plans}
                  </span>
                  <span className="stat-card-sub">{stats.plans_subtitle}</span>
                </div>
              </div>
              <button
                type="button"
                className="stat-arrow-btn"
                style={{ background: '#dcc5fc', color: '#6110d6' }}
                aria-label="View active plans"
                onClick={() => setActiveNav('Lock Settings')}
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </section>

          {/* 5 Live User & Subscription Summary Metrics */}
          <section className="admin-summary-strip">
            <div className="admin-mini-stat">
              <div className="admin-mini-stat-val">{summary.total_registered}</div>
              <div className="admin-mini-stat-label">Total Registered</div>
            </div>
            <div className="admin-mini-stat">
              <div className="admin-mini-stat-val" style={{ color: '#15803d' }}>
                {summary.active_users}
              </div>
              <div className="admin-mini-stat-label">Active Users</div>
            </div>
            <div className="admin-mini-stat">
              <div className="admin-mini-stat-val" style={{ color: '#0d7a29' }}>
                {summary.paid_members}
              </div>
              <div className="admin-mini-stat-label">Paid Members</div>
            </div>
            <div className="admin-mini-stat">
              <div className="admin-mini-stat-val" style={{ color: '#64748b' }}>
                {summary.expired_members}
              </div>
              <div className="admin-mini-stat-label">Expired Members</div>
            </div>
            <div className="admin-mini-stat">
              <div className="admin-mini-stat-val" style={{ color: '#dc2626' }}>
                {summary.locked_users}
              </div>
              <div className="admin-mini-stat-label">Locked Users</div>
            </div>
          </section>

          {/* Complete User Management & Lock/Unlock Control Table */}
          <section className="admin-panel">
            <div className="admin-panel-header">
              <div className="admin-panel-title">
                <svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                </svg>
                <span>Registered Users &amp; Subscription Control ({registeredUsers.length})</span>
              </div>
              <button
                type="button"
                className={`btn-refresh ${refreshing ? 'spinning' : ''}`}
                onClick={fetchData}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M21 12a9 9 0 11-2.64-6.36L21 8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M21 3v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Refresh</span>
              </button>
            </div>

            <div className="admin-panel-body">
              <div className="admin-table-wrap admin-scroll-table">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th className="col-left">Full Name &amp; Contact</th>
                      <th>Registered</th>
                      <th>Subscription (Start / Expiry)</th>
                      <th>Payment</th>
                      <th>Account Status</th>
                      <th>Profile Lock &amp; Subscription Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registeredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 22, color: '#64748b', fontWeight: 600 }}>
                          No registered users yet. New Signups will appear here in real time.
                        </td>
                      </tr>
                    ) : (
                      registeredUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="col-left">
                            <div style={{ fontWeight: 700 }}>{u.full_name}</div>
                            <div style={{ fontSize: 12.5, color: '#475569' }}>{u.email}</div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>
                              {u.mobile_number || 'No mobile'}
                            </div>
                          </td>
                          <td style={{ fontSize: 12.5 }}>{fmtDateTime(u.created_at)}</td>
                          <td style={{ fontSize: 12 }}>
                            <div>S: {fmtDateTime(u.subscription_started_at)}</div>
                            <div>E: {fmtDateTime(u.subscription_expires_at)}</div>
                          </td>
                          <td>
                            <span className={`admin-pill ${u.payment_status === 'paid' ? 'green' : 'amber'}`}>
                              {u.payment_status}
                            </span>
                          </td>
                          <td>
                            {u.is_locked ? (
                              <span className="admin-pill red">Locked</span>
                            ) : u.subscription_status === 'active' ? (
                              <span className="admin-pill green">Paid Active</span>
                            ) : (
                              <span className="admin-pill amber">Inactive / Unpaid</span>
                            )}
                          </td>
                          <td>
                            <div className="admin-action-group">
                              {u.is_locked ? (
                                <button
                                  type="button"
                                  className="admin-act-btn unlock"
                                  disabled={busyUserId === u.id}
                                  onClick={() =>
                                    handleAdminUserAction(u.id, 'unlock_user', `Unlocked ${u.email}`)
                                  }
                                >
                                  Unlock Profile
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="admin-act-btn lock"
                                  disabled={busyUserId === u.id}
                                  onClick={() =>
                                    handleAdminUserAction(u.id, 'lock_user', `Locked ${u.email}`)
                                  }
                                >
                                  Lock Profile
                                </button>
                              )}

                              <button
                                type="button"
                                className="admin-act-btn activate"
                                disabled={busyUserId === u.id}
                                onClick={() =>
                                  handleAdminUserAction(
                                    u.id,
                                    'activate_subscription',
                                    `Activated 30-Day Family Plan for ${u.email}`
                                  )
                                }
                              >
                                Activate 30d
                              </button>

                              <button
                                type="button"
                                className="admin-act-btn extend"
                                disabled={busyUserId === u.id}
                                onClick={() =>
                                  handleAdminUserAction(
                                    u.id,
                                    'extend_subscription',
                                    `Extended subscription +30d for ${u.email}`
                                  )
                                }
                              >
                                Extend +30d
                              </button>

                              <button
                                type="button"
                                className="admin-act-btn cancel"
                                disabled={busyUserId === u.id}
                                onClick={() =>
                                  handleAdminUserAction(
                                    u.id,
                                    'cancel_subscription',
                                    `Cancelled subscription for ${u.email}`
                                  )
                                }
                              >
                                Cancel
                              </button>

                              <button
                                type="button"
                                className="admin-act-btn lock"
                                style={{ background: '#991b1b' }}
                                disabled={busyUserId === u.id}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete user ${u.full_name} (${u.email}) permanently?`
                                    )
                                  ) {
                                    handleAdminUserAction(
                                      u.id,
                                      'delete_user',
                                      `Deleted user ${u.email}`
                                    );
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Payment Transactions & Subscription Audit History */}
          <section className="admin-panels-grid">
            <div className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <span>Verified Payment Transactions ({transactions.length})</span>
                </div>
              </div>
              <div className="admin-panel-body">
                <div className="admin-table-wrap admin-scroll-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th className="col-left">User</th>
                        <th>Plan</th>
                        <th>Amount</th>
                        <th>Order / Payment ID</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: 18, color: '#64748b' }}>
                            No online payment transactions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        transactions.map((t) => (
                          <tr key={t.id}>
                            <td className="col-left">
                              <div style={{ fontWeight: 700 }}>{t.profiles?.full_name || 'User'}</div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>{t.profiles?.email}</div>
                            </td>
                            <td>{t.plan_name}</td>
                            <td>₹{t.amount_inr}</td>
                            <td style={{ fontSize: 11.5 }}>
                              <div>{t.gateway_order_id}</div>
                              <div style={{ color: '#64748b' }}>{t.gateway_payment_id || 'Pending'}</div>
                            </td>
                            <td>
                              <span
                                className={`admin-pill ${
                                  t.status === 'verified' ? 'green' : t.status === 'failed' ? 'red' : 'amber'
                                }`}
                              >
                                {t.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <span>Subscription &amp; Lock Audit History ({history.length})</span>
                </div>
              </div>
              <div className="admin-panel-body">
                <div className="admin-table-wrap admin-scroll-table">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th className="col-left">User</th>
                        <th>Action</th>
                        <th>By</th>
                        <th className="col-left">Notes</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: 18, color: '#64748b' }}>
                            No audit history entries yet.
                          </td>
                        </tr>
                      ) : (
                        history.slice(0, 12).map((h) => (
                          <tr key={h.id}>
                            <td className="col-left" style={{ fontSize: 12.5 }}>
                              {h.profiles?.email || '—'}
                            </td>
                            <td>
                              <span className="admin-pill slate">{h.action.replace('_', ' ')}</span>
                            </td>
                            <td style={{ fontSize: 12 }}>{h.performed_by}</td>
                            <td className="col-left" style={{ fontSize: 12 }}>{h.notes || '—'}</td>
                            <td style={{ fontSize: 11.5 }}>{fmtDateTime(h.created_at)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Existing 2 Middle Panels Preserved */}
          <section className="admin-panels-grid">
            {/* Demo User Management */}
            <div className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                  </svg>
                  <span>Demo User Management</span>
                </div>
              </div>

              <div className="admin-panel-body">
                <div className="demo-alert-box">
                  <svg width="42" height="42" viewBox="0 0 24 24" fill="#d9161e" style={{ flexShrink: 0 }}>
                    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9a2 2 0 110-4 2 2 0 010 4zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                  </svg>
                  <div className="demo-alert-text">
                    <strong>Lock your demo device after one day free validity</strong>
                    <span>One day only, renew for one month after subscription.</span>
                  </div>
                </div>

                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>S.No</th>
                        <th className="col-left">User Email</th>
                        <th>Status</th>
                        <th>Plan</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {demoUsers.map((row) => (
                        <tr key={row.id}>
                          <td>{row.serial_no}</td>
                          <td className="col-left">{row.email}</td>
                          <td>
                            {row.plan === 'Free Trial' ? (
                              <span className={`status-demo-pill ${row.is_locked ? 'locked' : ''}`}>
                                <span className="status-demo-top">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                                    <circle cx="12" cy="12" r="9" />
                                    <path d="M12 7v5l3 2" strokeLinecap="round" />
                                  </svg>
                                  <span>{row.status}</span>
                                </span>
                                {row.status_subtext && (
                                  <span className="status-demo-sub">{row.status_subtext}</span>
                                )}
                              </span>
                            ) : (
                              <span className="status-paid-soft">
                                <svg width="17" height="17" viewBox="0 0 24 24" fill="#17a835">
                                  <circle cx="12" cy="12" r="10" />
                                  <path
                                    d="M7.5 12.2l3 3 6-6.2"
                                    stroke="#ffffff"
                                    strokeWidth="2.5"
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                                <span>{row.status}</span>
                              </span>
                            )}
                          </td>
                          <td>{row.plan}</td>
                          <td>
                            {row.plan === 'Free Trial' ? (
                              <button
                                type="button"
                                className={`btn-lock-now ${row.is_locked ? 'is-locked' : ''}`}
                                onClick={() => handleToggleDemoLock(row)}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                                  <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-3.1 0H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                                </svg>
                                <span>{row.is_locked ? 'Unlock' : 'Lock Now'}</span>
                              </button>
                            ) : (
                              <span>—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Payment Confirmations */}
            <div className="admin-panel">
              <div className="admin-panel-header">
                <div className="admin-panel-title">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z" />
                  </svg>
                  <span>Payment Confirmations</span>
                </div>

                <button
                  type="button"
                  className={`btn-refresh ${refreshing ? 'spinning' : ''}`}
                  onClick={fetchData}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path
                      d="M21 12a9 9 0 11-2.64-6.36L21 8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path d="M21 3v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Refresh</span>
                </button>
              </div>

              <div className="admin-panel-body">
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>S.No</th>
                        <th className="col-left">User Email</th>
                        <th>Plan</th>
                        <th>Amount</th>
                        <th>Date &amp; Time</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((row) => (
                        <tr key={row.id}>
                          <td>{row.serial_no}</td>
                          <td className="col-left">{row.user_email}</td>
                          <td>{row.plan}</td>
                          <td>{row.amount_display}</td>
                          <td className="date-time-cell">
                            <div>{row.date_display}</div>
                            <div>{row.time_display}</div>
                          </td>
                          <td>
                            <span className="status-paid-solid">{row.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Keep Your Child Safe Banner */}
          <section className="admin-bottom-banner">
            <div className="admin-bottom-left">
              <svg className="admin-bottom-shield" viewBox="0 0 90 100" fill="none">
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

              <div className="admin-bottom-text">
                <h2>Keep Your Child Safe</h2>
                <div className="admin-bottom-sub">
                  <span>Monitor</span>
                  <span className="admin-bottom-dot">•</span>
                  <span>Protect</span>
                  <span className="admin-bottom-dot">•</span>
                  <span>Guide</span>
                </div>
              </div>
            </div>

            <div className="admin-bottom-family-wrap">
              <img
                src={assetUrl('admin-banner-family.png')}
                alt="Happy family"
                className="admin-bottom-family-img"
              />
            </div>

            <button
              type="button"
              className="admin-btn-explore"
              onClick={() => navigate('/dashboard')}
            >
              <span>Explore More</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </section>
        </main>
      </div>
      <WhatsAppButton />
    </div>
  );
}
