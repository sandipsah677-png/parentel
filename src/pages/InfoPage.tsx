import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import WhatsAppButton, { WHATSAPP_URL } from '../components/WhatsAppButton';
import { assetUrl } from '../lib/assets';
import './LandingPage.css';
import './InfoPage.css';

export type InfoPageSlug =
  | 'features'
  | 'how-it-works'
  | 'about'
  | 'contact'
  | 'faq'
  | 'privacy-policy'
  | 'terms';

const PAGE_META: Record<InfoPageSlug, { badge: string; title: string; subtitle: string }> = {
  features: {
    badge: 'All-In-One Family Plan',
    title: 'Powerful Parental Control Features',
    subtitle:
      'Every feature is included in our single Family Plan (₹1,999/month) to help parents monitor and guide their family devices responsibly.',
  },
  'how-it-works': {
    badge: 'Simple 4-Step Setup',
    title: 'How Parental Control Guide Works',
    subtitle:
      'Get started in minutes with transparent Android permission consent and real-time dashboard monitoring.',
  },
  about: {
    badge: 'Our Mission',
    title: 'About Parental Control Guide',
    subtitle:
      'Helping families build safer, healthier, and more transparent digital habits across Android devices.',
  },
  contact: {
    badge: '24x7 Customer Support',
    title: 'Contact & Support',
    subtitle:
      'Have a question about setup, your Family Plan, or your account? Reach us directly on WhatsApp or send a message below.',
  },
  faq: {
    badge: 'Frequently Asked Questions',
    title: 'Common Questions Answered',
    subtitle:
      'Clear, straightforward answers about our Family Plan, permissions, privacy, and support.',
  },
  'privacy-policy': {
    badge: 'Transparency & Data Handling',
    title: 'Privacy Policy',
    subtitle:
      'How Parental Control Guide collects, stores, and protects account, device, and session data.',
  },
  terms: {
    badge: 'Legal & Usage Terms',
    title: 'Terms & Conditions',
    subtitle:
      'Guidelines for lawful, authorized family use, subscription billing, and account responsibilities.',
  },
};

const FAQ_LIST = [
  {
    q: 'What is included in the ₹1,999/month Family Plan?',
    a: 'All features are included in one plan: Live Screen Monitoring, Live SMS, Gallery Access, Call Logs, Call Recording, QR Code Device Connect, Keyboard Logger, up to 5 family devices, and 24x7 WhatsApp Priority Support.',
  },
  {
    q: 'How does Live Screen Monitoring work on Android?',
    a: 'When you click Start Screen Sharing from your Dashboard, the Android companion app requests explicit MediaProjection permission from the device user. Once approved, the full mobile screen updates live in your Dashboard while showing an active notification and Stop control on the phone.',
  },
  {
    q: 'Do I need to enter an OTP or pairing code inside the mobile app?',
    a: 'No. Once the companion app is installed and opened on your family Android device, it connects directly to your secure backend and shows Online status inside your Dashboard automatically.',
  },
  {
    q: 'How does subscription renewal work?',
    a: 'The Family Plan is valid for 30 days from verified online payment activation. When 30 days end, you can renew from the Subscription page for ₹1,999.',
  },
  {
    q: 'How can I contact customer support quickly?',
    a: 'Click the green WhatsApp icon anywhere on the website or inside your Dashboard to chat directly with our support team.',
  },
];

export default function InfoPage({ slug }: { slug: InfoPageSlug }) {
  const navigate = useNavigate();
  const meta = PAGE_META[slug];
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactSent, setContactSent] = useState(false);

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMsg('');
  };

  return (
    <div className="info-page">
      {/* Shared Navbar */}
      <header className="landing-header">
        <div className="landing-container landing-nav">
          <Link to="/" className="landing-brand">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Parental Control Guide"
              className="landing-brand-logo"
            />
            <span className="landing-brand-text">
              <span>Parental</span>
              <span>Control Guide</span>
            </span>
          </Link>

          <nav className="landing-nav-links" aria-label="Primary">
            <Link to="/" className="landing-nav-link">Home</Link>
            <Link to="/features" className={slug === 'features' ? 'landing-nav-home' : 'landing-nav-link'}>Features</Link>
            <Link to="/how-it-works" className={slug === 'how-it-works' ? 'landing-nav-home' : 'landing-nav-link'}>How It Works</Link>
            <Link to="/about" className={slug === 'about' ? 'landing-nav-home' : 'landing-nav-link'}>About</Link>
            <Link to="/faq" className={slug === 'faq' ? 'landing-nav-home' : 'landing-nav-link'}>FAQ</Link>
            <Link to="/contact" className={slug === 'contact' ? 'landing-nav-home' : 'landing-nav-link'}>Support</Link>
          </nav>

          <div className="landing-nav-actions">
            <button type="button" className="btn-nav-login" onClick={() => navigate('/login')}>
              Login
            </button>
            <button type="button" className="btn-nav-signup" onClick={() => navigate('/signup')}>
              Sign Up
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="info-hero">
        <div className="info-hero-inner">
          <div style={{ marginBottom: 14 }}>
            <BackButton label="← Back to Home" to="/" variant="light" />
          </div>
          <span className="info-badge">{meta.badge}</span>
          <h1>{meta.title}</h1>
          <p>{meta.subtitle}</p>
        </div>
      </section>

      {/* Body */}
      <main className="info-main">
        {slug === 'features' && (
          <div className="info-grid">
            {[
              {
                title: 'Live Screen Monitoring',
                body: 'View the full mobile screen in real time from your Dashboard using official Android MediaProjection with clear on-device user notification and stop controls.',
              },
              {
                title: 'Live SMS Tracking',
                body: 'Review incoming and outgoing SMS activity from your unified My Device workspace to help protect children from spam or unsafe messages.',
              },
              {
                title: 'Gallery Access',
                body: 'Check synced photos and media summaries directly inside your Dashboard to guide responsible digital sharing.',
              },
              {
                title: 'Call Logs & Call Recording',
                body: 'Stay informed about call history and communication patterns with clear timestamps and structured logs.',
              },
              {
                title: 'QR Code & Auto-Connect',
                body: 'Connect your family Android device quickly via direct app connection or scannable QR code inside My Device.',
              },
              {
                title: 'Keyboard Logger & Alerts',
                body: 'Review search and typing summaries so parents can proactively discuss online safety with their children.',
              },
            ].map((f) => (
              <div key={f.title} className="info-card">
                <h2>{f.title}</h2>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        )}

        {slug === 'how-it-works' && (
          <div className="info-grid">
            {[
              {
                title: '1. Create Your Account',
                body: 'Sign up with your Full Name, Mobile Number, Email ID, and Password to access your secure Parental Control Guide account.',
              },
              {
                title: '2. Activate Family Plan (₹1,999/Month)',
                body: 'Complete online payment verification for the all-in-one Family Plan covering up to 5 devices for 30 days.',
              },
              {
                title: '3. Install Companion App & Grant Consent',
                body: 'Install the Android companion app on the family device. It connects automatically to your Dashboard and requests clear Android Screen Capture permission before sharing.',
              },
              {
                title: '4. Monitor From Your Smart Dashboard',
                body: 'Open My Device in your Dashboard to view Online/Offline status, Start or Stop Live Screen Sharing, and manage all features in one place.',
              },
            ].map((step) => (
              <div key={step.title} className="info-card">
                <h2>{step.title}</h2>
                <p>{step.body}</p>
              </div>
            ))}
          </div>
        )}

        {slug === 'about' && (
          <>
            <div className="info-card">
              <h2>Our Mission</h2>
              <p>
                Parental Control Guide is built to help parents and guardians protect children in an
                always-connected digital world. We focus on simplicity, reliability, and transparent
                family safety tools that work smoothly across desktop and mobile browsers.
              </p>
            </div>
            <div className="info-grid">
              <div className="info-card">
                <h2>Transparent &amp; Responsible Design</h2>
                <p>
                  Our Android companion app follows standard Android OS permission dialogs
                  (including MediaProjection screen capture consent and visible ongoing sharing
                  notifications) and never bypasses Android security or privacy safeguards.
                </p>
              </div>
              <div className="info-card">
                <h2>One Simple Family Plan</h2>
                <p>
                  Instead of confusing tiers, every feature is included in our single ₹1,999/month
                  Family Plan with dedicated WhatsApp support.
                </p>
              </div>
            </div>
          </>
        )}

        {slug === 'contact' && (
          <div className="contact-grid">
            <div className="info-card">
              <h2>Direct WhatsApp Support</h2>
              <p style={{ marginBottom: 16 }}>
                Need immediate help with installation, account access, or your Family Plan? Chat
                directly with our support team on WhatsApp.
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-hero-primary"
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.77 14.01c-.24.68-1.4 1.3-1.95 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.68-.62-2.96-1.28-4.89-4.26-5.04-4.46-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.12.07.71-.17 1.39z" />
                </svg>
                <span>Chat on WhatsApp Now →</span>
              </a>
            </div>

            <div className="info-card">
              <h2>Send a Support Message</h2>
              {contactSent ? (
                <div
                  style={{
                    background: '#dcfce7',
                    border: '1px solid #86efac',
                    color: '#0b6623',
                    padding: 16,
                    borderRadius: 12,
                    fontWeight: 600,
                  }}
                >
                  Thank you! Your message has been received. For faster assistance, you can also
                  message us directly on WhatsApp.
                </div>
              ) : (
                <form className="contact-form" onSubmit={handleContactSubmit}>
                  <input
                    type="text"
                    placeholder="Your Full Name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    required
                  />
                  <input
                    type="email"
                    placeholder="Your Email ID"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    required
                  />
                  <textarea
                    rows={4}
                    placeholder="How can we help you?"
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-plan-solid">
                    Send Message
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {slug === 'faq' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {FAQ_LIST.map((item, idx) => (
              <div key={item.q} className="faq-item">
                <button
                  type="button"
                  className="faq-q"
                  onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  <span>{openFaq === idx ? '−' : '+'}</span>
                </button>
                {openFaq === idx && <div className="faq-a">{item.a}</div>}
              </div>
            ))}
          </div>
        )}

        {slug === 'privacy-policy' && (
          <>
            <div className="info-card">
              <h2>1. Information We Collect</h2>
              <ul>
                <li>Account details you provide during signup: Full Name, Mobile Number, and Email ID.</li>
                <li>Device connection metadata: Device name, platform, online heartbeat timestamp, and session status.</li>
                <li>Payment verification records: Order ID, payment verification status, plan validity start/expiry dates (we do not store your raw card/UPI credentials).</li>
              </ul>
            </div>
            <div className="info-card">
              <h2>2. Live Screen &amp; Permissions Transparency</h2>
              <p>
                Live Screen Monitoring operates strictly through Android&apos;s official
                MediaProjection API after explicit user approval on the device. While screen sharing
                is active, Android displays a persistent system notification and the user can stop
                sharing at any time. Live frames are relayed in real time to the authorized
                dashboard session and are not permanently archived on our servers.
              </p>
            </div>
            <div className="info-card">
              <h2>3. Data Access &amp; Security</h2>
              <p>
                Account authentication and database records are managed via Supabase with
                Row-Level Security (RLS) and HTTPS encryption in transit. Only authenticated account
                holders and authorized administrators can access dashboard controls. You may request
                account deletion or data support anytime via WhatsApp.
              </p>
            </div>
          </>
        )}

        {slug === 'terms' && (
          <>
            <div className="info-card">
              <h2>1. Lawful &amp; Authorized Family Use</h2>
              <p>
                Parental Control Guide is intended solely for parents and legal guardians monitoring
                devices they own or are legally authorized to manage, with transparent device
                permissions. Using this software on any device without proper legal authorization
                is strictly prohibited.
              </p>
            </div>
            <div className="info-card">
              <h2>2. Family Plan Billing &amp; Validity</h2>
              <ul>
                <li>The official Family Plan is priced at ₹1,999 per month (30 days validity).</li>
                <li>Subscriptions activate only after server-side payment gateway verification.</li>
                <li>Access automatically pauses when the 30-day period expires until renewed.</li>
              </ul>
            </div>
            <div className="info-card">
              <h2>3. Account Controls &amp; Support</h2>
              <p>
                Administrators may lock or suspend accounts that violate these terms. For billing,
                renewal, or technical support, contact us directly via the WhatsApp icon.
              </p>
            </div>
          </>
        )}
      </main>

      {/* Shared Footer */}
      <footer className="landing-footer">
        <div className="landing-container footer-top">
          <Link to="/" className="footer-brand">
            <img
              src={assetUrl('logo-shield.png')}
              alt="Parental Control Guide"
              className="footer-brand-logo"
            />
            <div className="footer-brand-text">
              <span>Parental Control</span>
              <span>Guide</span>
            </div>
          </Link>

          <div className="footer-links">
            <Link to="/">Home</Link>
            <span className="sep">|</span>
            <Link to="/features">Features</Link>
            <span className="sep">|</span>
            <Link to="/how-it-works">How It Works</Link>
            <span className="sep">|</span>
            <Link to="/about">About</Link>
            <span className="sep">|</span>
            <Link to="/faq">FAQ</Link>
            <span className="sep">|</span>
            <Link to="/contact">Contact</Link>
            <span className="sep">|</span>
            <Link to="/privacy-policy">Privacy Policy</Link>
            <span className="sep">|</span>
            <Link to="/terms">Terms &amp; Conditions</Link>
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

      <WhatsAppButton />
    </div>
  );
}
