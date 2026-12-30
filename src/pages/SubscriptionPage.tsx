import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import WhatsAppButton from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { supabase } from '../lib/supabase';
import './SubscriptionPage.css';

export default function SubscriptionPage() {
  const navigate = useNavigate();
  const { session, profile, accessState, loading, signOut } = useAuth();
  const [utrNumber, setUtrNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showThankYou, setShowThankYou] = useState(false);
  const [submittedUtr, setSubmittedUtr] = useState('');

  useEffect(() => {
    if (!loading && !session) {
      navigate('/login');
    }
  }, [loading, session, navigate]);

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUtr = utrNumber.trim();
    if (cleanUtr.length < 6) {
      setError('Please enter a valid UTR / UPI Transaction Reference Number.');
      return;
    }
    if (!session?.user) {
      navigate('/login');
      return;
    }

    setSubmitting(true);
    const orderId = `utr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const { error: insertErr } = await supabase.from('payment_transactions').insert({
      user_id: session.user.id,
      plan_name: 'Family Plan',
      amount_inr: 1999,
      currency: 'INR',
      gateway: 'upi_qr',
      gateway_order_id: orderId,
      gateway_payment_id: cleanUtr,
      status: 'created',
    });

    setSubmitting(false);
    if (insertErr) {
      setError(insertErr.message || 'Unable to submit UTR. Please try again.');
      return;
    }

    setSubmittedUtr(cleanUtr);
    setUtrNumber('');
    setShowThankYou(true);
  };

  const isLocked = accessState?.access_state === 'locked';

  return (
    <div className="sub-page">
      <div className="sub-container">
        <div className="sub-top-bar">
          <div className="sub-brand">
            <img src={assetUrl('logo-shield.png')} alt="Parental Control Guide" />
            <span>Parental Control Guide</span>
          </div>
          <div className="sub-top-actions">
            <BackButton label="← Back" variant="dark" />
            <button
              type="button"
              className="sub-ghost-btn"
              onClick={() => navigate('/dashboard')}
            >
              Dashboard
            </button>
            <button
              type="button"
              className="sub-ghost-btn"
              onClick={async () => {
                await signOut();
                navigate('/login');
              }}
            >
              Logout
            </button>
          </div>
        </div>

        {isLocked && (
          <div className="sub-alert-banner locked">
            Account Locked: Your profile has been locked by the Administrator. Contact WhatsApp Support (+91 8796468318).
          </div>
        )}

        <div className="sub-plan-card">
          <div className="sub-plan-header">
            <span className="sub-plan-tag">Official Paid Membership</span>
            <h1>Family Plan</h1>
            <p>Complete Parental Control &amp; Real-Time Child Safety</p>
          </div>

          <div className="sub-plan-body">
            <div className="sub-price-box">
              <div className="sub-price-row">
                <span className="sub-price-amount">₹1,999</span>
                <span className="sub-price-period">/ 1 Month (30 Days)</span>
              </div>
              <div className="sub-price-meta">
                <span className="sub-meta-chip">Validity: 30 Days</span>
                <span className="sub-meta-chip">Monthly Renewal</span>
                <span className="sub-meta-chip">UPI QR Payment</span>
              </div>
            </div>

            {/* UPI QR Code Payment Section */}
            <div
              style={{
                background: '#f8fafc',
                border: '1.5px solid #cbd5e1',
                borderRadius: 16,
                padding: '18px 16px',
                textAlign: 'center',
                marginBottom: 18,
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0b4f20', marginBottom: 10 }}>
                Scan QR Code &amp; Pay ₹1,999
              </div>
              <img
                src={assetUrl('payment-qr.jpg')}
                alt="Sandeep Sah UPI QR Code 8796468318@ptyes"
                style={{
                  width: '100%',
                  maxWidth: 280,
                  margin: '0 auto 12px',
                  borderRadius: 14,
                  border: '1px solid #e2e8f0',
                  display: 'block',
                }}
              />
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: '#ffffff',
                  border: '1px solid #bbf7d0',
                  borderRadius: 999,
                  padding: '6px 14px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: '#0f172a',
                }}
              >
                <span>UPI ID: 8796468318@ptyes</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText('8796468318@ptyes');
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 2000);
                  }}
                  style={{
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    borderRadius: 999,
                    padding: '3px 10px',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {copiedUpi ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* UTR Submission Form */}
            <form onSubmit={handleSubmitUtr} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  htmlFor="utr-input"
                  style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}
                >
                  Enter UTR / Transaction Number
                </label>
                <input
                  id="utr-input"
                  type="text"
                  placeholder="Enter 12-digit UTR number after payment"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    border: '1.8px solid #cbd5e1',
                    borderRadius: 11,
                    fontSize: 15,
                    outline: 'none',
                  }}
                />
              </div>

              {error && <div className="auth-error">{error}</div>}

              <button
                type="submit"
                className="sub-pay-btn"
                disabled={submitting || isLocked}
              >
                {submitting ? 'Submitting UTR...' : 'Submit Payment'}
              </button>
            </form>

            <p className="sub-secure-note">
              After submitting your UTR, your Family Plan ({profile?.email || 'account'}) will be
              verified &amp; activated by Admin.
            </p>
          </div>
        </div>
      </div>

      {/* Thank You Popup Modal */}
      {showThankYou && (
        <div className="sub-gateway-modal-backdrop" onClick={() => setShowThankYou(false)}>
          <div
            className="sub-gateway-modal"
            style={{ textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sub-gateway-head" style={{ justifyContent: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 20 }}>Thank You!</div>
            </div>
            <div className="sub-gateway-body" style={{ alignItems: 'center', padding: '26px 24px' }}>
              <div
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  background: '#dcfce7',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0b5c22' }}>
                Payment UTR Submitted!
              </h2>
              <p style={{ fontSize: 14.5, color: '#374151', lineHeight: 1.5 }}>
                Thank you for choosing <strong>Parental Control Guide — Family Plan (₹1,999)</strong>.
                <br />
                Your UTR Number: <strong>{submittedUtr}</strong>
                <br />
                Our team will verify your payment and activate your membership shortly.
              </p>
              <button
                type="button"
                className="sub-pay-btn"
                onClick={() => {
                  setShowThankYou(false);
                  navigate('/dashboard');
                }}
              >
                Go to Dashboard →
              </button>
            </div>
          </div>
        </div>
      )}

      <WhatsAppButton />
    </div>
  );
}
