import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { supabase } from '../lib/supabase';
import './AuthPages.css';

export default function SignupPage() {
  const navigate = useNavigate();
  const { refreshAccessState } = useAuth();
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanName = fullName.trim();
    const cleanMobile = mobileNumber.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError('Please enter your Full Name.');
      return;
    }
    if (!/^[0-9+\-\s]{8,15}$/.test(cleanMobile)) {
      setError('Please enter a valid Mobile Number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
          mobile_number: cleanMobile,
        },
      },
    });

    if (signUpErr) {
      setLoading(false);
      if (signUpErr.message.toLowerCase().includes('already')) {
        setError('This Email ID is already registered. Please Login instead.');
      } else {
        setError(signUpErr.message);
      }
      return;
    }

    if (!data.session) {
      await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    }

    await refreshAccessState();
    setLoading(false);
    navigate('/dashboard');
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
          <h1>Create Your Account</h1>
          <p className="auth-subtitle">Sign up to get started with Parental Control Guide</p>
        </div>

        <form className="auth-form" onSubmit={handleSignup}>
          <div className="auth-field">
            <label htmlFor="signup-name">Full Name</label>
            <div className="auth-input-wrap">
              <input
                id="signup-name"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-mobile">Mobile Number</label>
            <div className="auth-input-wrap">
              <input
                id="signup-mobile"
                type="tel"
                placeholder="Enter your mobile number"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                autoComplete="tel"
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-email">Email ID</label>
            <div className="auth-input-wrap">
              <input
                id="signup-email"
                type="email"
                placeholder="Enter your email ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-password">Password</label>
            <div className="auth-input-wrap">
              <input
                id="signup-password"
                type={showPass ? 'text' : 'password'}
                placeholder="Create a password (min. 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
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
            {loading ? 'Creating Account...' : 'Signup'}
          </button>
        </form>

        <div className="auth-footer-links" style={{ width: '100%' }}>
          <span>
            Already have an account? <Link to="/login">Login</Link>
          </span>
          <div style={{ width: '100%', marginTop: 6 }}>
            <BackButton label="← Back to Home" to="/" variant="full" />
          </div>
        </div>
      </div>
    </div>
  );
}
