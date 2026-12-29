import { useNavigate } from 'react-router-dom';
import { assetUrl } from '../lib/assets';
import './LandingPage.css';

const CheckIcon = () => (
  <span className="check-circle-green" aria-hidden="true">
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
      <path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

const GreenTick = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M2.8 8.4L6.2 11.8L13.2 4.6"
      stroke="#169838"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="landing-page">
      {/* Top Navbar */}
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <a href="#top" className="landing-brand">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Parental Control Guide"
              className="landing-brand-logo"
            />
            <span className="landing-brand-text">
              <span>Parental</span>
              <span>Control Guide</span>
            </span>
          </a>

          <nav className="landing-nav-links" aria-label="Primary">
            <a href="#top" className="landing-nav-home">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 3L3 10.5V21H9.5V15H14.5V21H21V10.5L12 3Z" />
              </svg>
              <span>Home</span>
            </a>
            <a href="#features" className="landing-nav-link">
              <span>Features</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
            <a href="#pricing" className="landing-nav-link">
              Pricing
            </a>
            <a href="#dashboard-preview" className="landing-nav-link">
              About
            </a>
            <a href="#footer" className="landing-nav-link">
              Support
            </a>
          </nav>

          <div className="landing-nav-actions">
            <button
              type="button"
              className="btn-nav-login"
              onClick={() => navigate('/dashboard')}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
              </svg>
              <span>Login</span>
            </button>
            <button
              type="button"
              className="btn-nav-signup"
              onClick={() => navigate('/dashboard')}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <path d="M13.13 22.19l-1.63-3.83c1.57-.58 3.04-1.36 4.4-2.27l-2.77 6.1zM5.64 12.5l-3.83-1.63 6.1-2.77C7 9.46 6.22 10.93 5.64 12.5zM21.61 2.39S16.66.269 11 5.93c-2.19 2.19-3.5 4.6-4.35 6.71-.28.75-.09 1.57.46 2.13l2.13 2.12c.55.56 1.37.74 2.12.46 2.11-.85 4.52-2.16 6.71-4.35 5.66-5.66 3.54-10.61 3.54-10.61zm-7.07 7.07c-.78-.78-.78-2.05 0-2.83s2.05-.78 2.83 0c.78.78.78 2.05 0 2.83-.78.78-2.05.78-2.83 0z" />
              </svg>
              <span>Sign Up</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="landing-hero">
        <div className="landing-hero-inner">
          <div className="landing-hero-left">
            <h1 className="landing-hero-title">Keep Your Child Safe</h1>
            <div className="landing-hero-subtitle-green">
              With Parental Control Guide
            </div>
            <p className="landing-hero-desc">
              Monitor, Protect and Guide your child&apos;s
              <br />
              digital activities easily and securely.
            </p>

            <ul className="landing-hero-list">
              <li>
                <CheckIcon />
                <span>Live Monitoring &amp; Instant Alerts</span>
              </li>
              <li>
                <CheckIcon />
                <span>Track Calls, SMS, Photos &amp; More</span>
              </li>
              <li>
                <CheckIcon />
                <span>Ensure Safe Online Experience</span>
              </li>
            </ul>

            <div className="landing-hero-cta">
              <button
                type="button"
                className="btn-hero-primary"
                onClick={() => navigate('/dashboard')}
              >
                <span>Get Started Free</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <button
                type="button"
                className="btn-hero-secondary"
                onClick={() => navigate('/admin')}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 4l15 8-15 8V4z" />
                </svg>
                <span>Watch Demo</span>
              </button>
            </div>
          </div>

          <div className="landing-hero-right">
            <img
              src={assetUrl('landing-hero-visual.png')}
              alt="Family using Parental Control Guide real-time monitoring"
              className="landing-hero-img"
            />
          </div>
        </div>
      </section>

      {/* Our Powerful Features — Live Screen First */}
      <section id="features" className="landing-features-section">
        <div className="landing-container">
          <div className="section-heading-lined">
            <h2>Our Powerful Features</h2>
          </div>

          <div className="features-grid">
            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Live Screen' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Live Screen' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#7c2ae8' }}>
                <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 3H3a2 2 0 00-2 2v11a2 2 0 002 2h7v2H7v2h10v-2h-3v-2h7a2 2 0 002-2V5a2 2 0 00-2-2zm0 13H3V5h18v11z" />
                </svg>
              </div>
              <h3>Live Screen</h3>
              <p>See real-time screen activity</p>
            </div>

            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Live SMS' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Live SMS' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#1d7cf8' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 2H4c-1.1 0-2 .9-2 2v13c0 1.1.9 2 2 2h3v3.5L11.5 19H20c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM8 11.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm4 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm4 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
                </svg>
              </div>
              <h3>Live SMS</h3>
              <p>Read all incoming and outgoing SMS</p>
            </div>

            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Gallery' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Gallery' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#f5820d' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 5v14H3V5h18zm0-2H3a2 2 0 00-2 2v14a2 2 0 002 2h18a2 2 0 002-2V5a2 2 0 00-2-2zm-4.5 5.5a1.75 1.75 0 110 3.5 1.75 1.75 0 010-3.5zM5 17l4.5-6 3.5 4.5 2.5-3L19 17H5z" />
                </svg>
              </div>
              <h3>Gallery</h3>
              <p>View photos &amp; videos</p>
            </div>

            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Call Recording' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Call Recording' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#e52230' }}>
                <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 14a3 3 0 003-3V5a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a1 1 0 10-2 0 3 3 0 01-6 0 1 1 0 10-2 0 5 5 0 004 4.9V19H9a1 1 0 100 2h6a1 1 0 100-2h-2v-3.1A5 5 0 0017 11z" />
                </svg>
              </div>
              <h3>Call Recording</h3>
              <p>Record important calls</p>
            </div>

            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Call Logs' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Call Logs' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#17a538' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
                </svg>
              </div>
              <h3>Call Logs</h3>
              <p>Track call history</p>
            </div>

            <div
              className="feature-card"
              role="button"
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={() => navigate('/dashboard', { state: { feature: 'Keyboard Logger' } })}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/dashboard', { state: { feature: 'Keyboard Logger' } })}
            >
              <div className="feature-icon-circle" style={{ background: '#2563eb' }}>
                <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 5H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V7a2 2 0 00-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-3 0h2v2H5v-2zm0-3h2v2H5V8zm11 9H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z" />
                </svg>
              </div>
              <h3>Keyboard Logger</h3>
              <p>Know what they type</p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing & Why Choose Us */}
      <section id="pricing" className="landing-pricing-wrapper">
        <div className="landing-container">
          <div className="pricing-panel">
            <div className="pricing-pill-header">
              <span className="pricing-pill-badge">Our Pricing Plans</span>
            </div>

            <div className="pricing-main-grid">
              <div className="pricing-cards-grid">
                {/* Single Feature Plan */}
                <div className="pricing-card">
                  <div className="pricing-card-top">
                    <div className="pricing-icon-circle" style={{ background: '#d4f5dc' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#16a34a">
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                      </svg>
                    </div>
                    <div>
                      <div className="pricing-card-title">Single Feature Plan</div>
                      <div className="pricing-card-sub">Choose any feature individually</div>
                    </div>
                  </div>
                  <div className="pricing-amount-row">
                    <span className="pricing-amount">₹999</span>
                    <span className="pricing-period">/month</span>
                  </div>
                  <ul className="pricing-perks">
                    <li>
                      <GreenTick />
                      <span>Access to 1 Feature</span>
                    </li>
                    <li>
                      <GreenTick />
                      <span>24x7 Support</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    className="btn-plan-outline"
                    onClick={() => navigate('/dashboard')}
                  >
                    Choose Plan
                  </button>
                </div>

                {/* Combo Plan */}
                <div className="pricing-card popular">
                  <span className="most-popular-tag">Most Popular</span>
                  <div className="pricing-card-top">
                    <div className="pricing-icon-circle" style={{ background: '#fef0c7' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#f59e0b">
                        <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z" />
                      </svg>
                    </div>
                    <div>
                      <div className="pricing-card-title">Combo Plan</div>
                      <div className="pricing-card-sub">All Features in One Package</div>
                    </div>
                  </div>
                  <div className="pricing-amount-row">
                    <span className="pricing-amount">₹2,499</span>
                    <span className="pricing-period">/month</span>
                  </div>
                  <ul className="pricing-perks">
                    <li>
                      <GreenTick />
                      <span>All Features Included</span>
                    </li>
                    <li>
                      <GreenTick />
                      <span>Priority Support</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    className="btn-plan-solid"
                    onClick={() => navigate('/dashboard')}
                  >
                    Get Combo Plan
                  </button>
                </div>

                {/* Family Plan — Updated to ₹1,599 with enhanced features */}
                <div className="pricing-card">
                  <div className="pricing-card-top">
                    <div className="pricing-icon-circle" style={{ background: '#dbeafe' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#2563eb">
                        <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                      </svg>
                    </div>
                    <div>
                      <div className="pricing-card-title">Family Plan</div>
                      <div className="pricing-card-sub">Monitor Multiple Devices</div>
                    </div>
                  </div>
                  <div className="pricing-amount-row">
                    <span className="pricing-amount">₹1,599</span>
                    <span className="pricing-period">/month</span>
                  </div>
                  <ul className="pricing-perks">
                    <li>
                      <GreenTick />
                      <span>Up to 5 Devices</span>
                    </li>
                    <li>
                      <GreenTick />
                      <span>Live Screen &amp; Instant Alerts</span>
                    </li>
                    <li>
                      <GreenTick />
                      <span>Calls, SMS &amp; Gallery Access</span>
                    </li>
                    <li>
                      <GreenTick />
                      <span>24x7 Priority Support</span>
                    </li>
                  </ul>
                  <button
                    type="button"
                    className="btn-plan-outline"
                    onClick={() => navigate('/dashboard')}
                  >
                    Choose Plan
                  </button>
                </div>
              </div>

              {/* Why Choose Us */}
              <div className="why-choose-col">
                <div>
                  <h3>Why Choose Us?</h3>
                  <ul className="why-choose-list">
                    <li>
                      <CheckIcon />
                      <span>Easy to Use Dashboard</span>
                    </li>
                    <li>
                      <CheckIcon />
                      <span>Real-Time Tracking</span>
                    </li>
                    <li>
                      <CheckIcon />
                      <span>Complete Privacy</span>
                    </li>
                    <li>
                      <CheckIcon />
                      <span>Reliable &amp; Secure</span>
                    </li>
                    <li>
                      <CheckIcon />
                      <span>24x7 Customer Support</span>
                    </li>
                  </ul>
                </div>

                <div className="why-choose-badge-wrap">
                  <img
                    src={assetUrl('why-choose-badge.png')}
                    alt="Your Child's Safety Our Priority"
                    className="why-choose-badge-img"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Smart Dashboard Section */}
      <section id="dashboard-preview" className="landing-dashboard-section">
        <div className="landing-container dashboard-preview-grid">
          <div className="dashboard-mockup-wrap">
            <img
              src={assetUrl('landing-dashboard-mockup.png')}
              alt="Smart Dashboard Preview"
              className="dashboard-mockup-img"
            />
          </div>

          <div className="dashboard-preview-info">
            <div className="dashboard-preview-heading-row">
              <h2>Smart Dashboard</h2>
              <span className="accent-slashes" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
            <p>
              Manage everything from one place with our intuitive and
              user-friendly dashboard.
            </p>
            <button
              type="button"
              className="btn-explore-dashboard"
              onClick={() => navigate('/dashboard')}
            >
              <span>Explore Dashboard</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="footer" className="landing-footer">
        <div className="landing-container footer-top">
          <div className="footer-brand">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Parental Control Guide"
              className="footer-brand-logo"
            />
            <div className="footer-brand-text">
              <span>Parental Control</span>
              <span>Guide</span>
            </div>
          </div>

          <div className="footer-links">
            <a href="#top">Home</a>
            <span className="sep">|</span>
            <a href="#features">Features</a>
            <span className="sep">|</span>
            <a href="#pricing">Pricing</a>
            <span className="sep">|</span>
            <a href="#dashboard-preview">About</a>
            <span className="sep">|</span>
            <a href="#footer">Support</a>
            <span className="sep">|</span>
            <a href="#footer">Privacy Policy</a>
            <span className="sep">|</span>
            <a href="#footer">Terms &amp; Conditions</a>
          </div>

          <div className="footer-social">
            <span>Follow Us:</span>
            <a href="#footer" className="social-circle" style={{ background: '#1877f2' }} aria-label="Facebook">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
              </svg>
            </a>
            <a href="#footer" className="social-circle" style={{ background: '#ef4444' }} aria-label="YouTube">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M21.8 8s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16.2 5 12 5 12 5s-4.2 0-7 .1c-.4.1-1.2.1-2 .9-.6.6-.8 2-.8 2S2 9.6 2 11.2v1.5c0 1.6.2 3.2.2 3.2s.2 1.4.8 2c.8.8 1.8.8 2.2.9 1.6.1 6.8.2 6.8.2s4.2 0 7-.1c.4-.1 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.2v-1.5C22 9.6 21.8 8 21.8 8zM9.8 14.5v-5l5.2 2.5-5.2 2.5z" />
              </svg>
            </a>
            <a href="#footer" className="social-circle" style={{ background: '#26a5e4' }} aria-label="Telegram">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z" />
              </svg>
            </a>
            <a href="#footer" className="social-circle" style={{ background: '#22c55e' }} aria-label="WhatsApp">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.01c-.24.68-1.4 1.3-1.95 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.68-.62-2.96-1.28-4.89-4.26-5.04-4.46-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.12.07.71-.17 1.39z" />
              </svg>
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <div className="landing-container footer-bottom-inner">
            <span className="footer-copyright">
              © 2026 Parental Control Guide. All Rights Reserved.
            </span>
            <span className="footer-tagline">
              <span>A Safer Digital World for Your Family</span>
              <span style={{ color: '#ef4444' }}>❤</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
