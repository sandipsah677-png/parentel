import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { supabase } from '../lib/supabase';
import './AuthPages.css';

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
    />
  </svg>
);

function generateSecurePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return 'Pcg!' + Array.from(arr, (n) => chars[n % chars.length]).join('');
}

export default function SignupPage() {
  const navigate = useNavigate();
  const { signInWithGoogle, refreshAccessState } = useAuth();
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);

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

    setLoading(true);
    const autoPassword = generateSecurePassword();

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: cleanEmail,
      password: autoPassword,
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

    if (data.session) {
      await refreshAccessState();
      setLoading(false);
      setCreatedCredentials({ email: cleanEmail, password: autoPassword });
    } else {
      const { error: loginErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: autoPassword,
      });
      await refreshAccessState();
      setLoading(false);
      if (loginErr) {
        setError('Account created! Please check your email or login.');
      } else {
        setCreatedCredentials({ email: cleanEmail, password: autoPassword });
      }
    }
  };

  const handleGoogleSignup = async () => {
    setError('');
    setGoogleLoading(true);
    const { error: gErr } = await signInWithGoogle();
    if (gErr) {
      setGoogleLoading(false);
      setError(gErr);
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
          <h1>Create Your Account</h1>
          <span className="auth-trial-pill">✓ 2 Hours Free Trial Included</span>
        </div>

        {createdCredentials ? (
          <div className="auth-success-box">
            <h2>Account Created &amp; 2-Hour Trial Active!</h2>
            <p style={{ fontSize: 13.5, color: '#1f2937', lineHeight: 1.45 }}>
              Save your login password below to sign in anytime with Email ID &amp; Password:
            </p>
            <div className="auth-cred-row">
              <span>Email ID:</span>
              <code>{createdCredentials.email}</code>
            </div>
            <div className="auth-cred-row">
              <span>Password:</span>
              <code>{createdCredentials.password}</code>
            </div>
            <button
              type="button"
              className="auth-submit-btn"
              onClick={() => navigate('/dashboard')}
            >
              Go to Dashboard →
            </button>
          </div>
        ) : (
          <>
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

              {error && <div className="auth-error">{error}</div>}

              <button type="submit" className="auth-submit-btn" disabled={loading}>
                {loading ? 'Creating Account...' : 'Signup'}
              </button>
            </form>

            <div className="auth-divider">OR</div>

            <button
              type="button"
              className="btn-google-auth"
              onClick={handleGoogleSignup}
              disabled={googleLoading}
            >
              <GoogleIcon />
              <span>{googleLoading ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>
          </>
        )}

        <div className="auth-footer-links">
          <span>
            Already have an account? <Link to="/login">Login</Link>
          </span>
          <button type="button" onClick={() => navigate('/')}>
            ← Back to Home
          </button>
        </div>
      </div>
    </div>
  );
}
