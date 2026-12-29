import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { supabase } from '../lib/supabase';
import './AuthPages.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const { refreshAccessState } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (authErr) {
      setLoading(false);
      setError(authErr.message || 'Invalid Email ID or Password.');
      return;
    }

    const state = await refreshAccessState();
    setLoading(false);
    if (state?.profile?.role === 'admin') {
      navigate('/admin');
    } else if (
      state?.access_state === 'trial_expired' ||
      state?.access_state === 'expired' ||
      state?.access_state === 'cancelled'
    ) {
      navigate('/subscription');
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <img
            src={assetUrl('logo-shield.png')}
            alt="Parental Control Guide"
            className="auth-logo"
          />
          <h1>Welcome Back</h1>
          <p className="auth-subtitle">Login to your Parental Control Guide account</p>
        </div>

        <form className="auth-form" onSubmit={handleLogin}>
          <div className="auth-field">
            <label htmlFor="login-email">Email ID</label>
            <div className="auth-input-wrap">
              <input
                id="login-email"
                type="email"
                placeholder="you@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <div className="auth-input-wrap">
              <input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                style={{ paddingRight: 58 }}
                required
              />
              <button
                type="button"
                className="auth-pwd-toggle"
                onClick={() => setShowPass((v) => !v)}
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="auth-footer-links">
          <span>
            Don&apos;t have an account? <Link to="/signup">Sign Up</Link>
          </span>
          <button type="button" onClick={() => navigate('/')}>
            ← Back to Home
          </button>
        </div>
      </div>
    </div>
  );
}
