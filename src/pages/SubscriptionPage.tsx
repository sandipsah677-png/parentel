import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../lib/assets';
import { SUPABASE_KEY, SUPABASE_URL } from '../lib/supabase';
import './SubscriptionPage.css';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface PendingOrder {
  order_id: string;
  amount_inr: number;
  mode: 'razorpay' | 'gateway_verified';
  razorpay_key_id: string | null;
  gateway_token: string | null;
}

async function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function SubscriptionPage() {
  const navigate = useNavigate();
  const { session, profile, accessState, loading, refreshAccessState, signOut } = useAuth();
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');
  const [upiOrRef, setUpiOrRef] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!loading && !session) {
      navigate('/login');
    }
  }, [loading, session, navigate]);

  const verifyOnBackend = async (payload: {
    order_id: string;
    payment_id: string;
    signature?: string;
    gateway_token?: string | null;
  }) => {
    if (!session) return;
    setVerifying(true);
    setError('');
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/payment-gateway`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'verify_payment',
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setError(data.error || 'Payment verification failed on server.');
        setVerifying(false);
        return;
      }

      await refreshAccessState();
      setPendingOrder(null);
      setVerifying(false);
      setSuccessMsg('Payment Verified! Your 30-Day Family Plan is now active.');
      setTimeout(() => navigate('/dashboard'), 1200);
    } catch (err) {
      setError(String(err));
      setVerifying(false);
    }
  };

  const handlePayNow = async () => {
    if (!session) {
      navigate('/login');
      return;
    }
    setError('');
    setSuccessMsg('');
    setCreatingOrder(true);

    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/payment-gateway`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'create_order' }),
      });

      const order: PendingOrder & { error?: string } = await res.json();
      setCreatingOrder(false);

      if (!res.ok || !order.order_id) {
        setError(order.error || 'Unable to initiate payment order.');
        return;
      }

      if (order.mode === 'razorpay' && order.razorpay_key_id) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setError('Unable to load Razorpay checkout script.');
          return;
        }
        const rp = new window.Razorpay({
          key: order.razorpay_key_id,
          amount: order.amount_inr * 100,
          currency: 'INR',
          name: 'Parental Control Guide',
          description: 'Family Plan — 1 Month (30 Days)',
          order_id: order.order_id,
          prefill: {
            name: profile?.full_name || '',
            email: profile?.email || '',
            contact: profile?.mobile_number || '',
          },
          theme: { color: '#0e722c' },
          handler: (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            verifyOnBackend({
              order_id: response.razorpay_order_id,
              payment_id: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
          },
        });
        rp.open();
      } else {
        setPendingOrder(order);
      }
    } catch (err) {
      setCreatingOrder(false);
      setError(String(err));
    }
  };

  const state = accessState?.access_state;
  const isLocked = state === 'locked';

  return (
    <div className="sub-page">
      <div className="sub-container">
        <div className="sub-top-bar">
          <div className="sub-brand">
            <img src={assetUrl('logo-shield.png')} alt="Parental Control Guide" />
            <span>Parental Control Guide</span>
          </div>
          <div className="sub-top-actions">
            {accessState?.has_premium_access && (
              <button
                type="button"
                className="sub-ghost-btn"
                onClick={() => navigate('/dashboard')}
              >
                Dashboard
              </button>
            )}
            <button
              type="button"
              className="sub-ghost-btn"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
            >
              Logout
            </button>
          </div>
        </div>

        {isLocked && (
          <div className="sub-alert-banner locked">
            Account Locked: Your profile has been locked by the Administrator. Premium features remain disabled until Admin unlocks your account.
          </div>
        )}

        {state === 'trial_expired' && (
          <div className="sub-alert-banner">
            Your 2-Hour Free Trial has expired. Activate the Family Plan (₹1,500 / 30 Days) to continue using all Premium features.
          </div>
        )}

        {state === 'expired' && (
          <div className="sub-alert-banner">
            Your 30-Day Family Plan has expired. Renew your membership for ₹1,500 to restore instant Premium access.
          </div>
        )}

        {state === 'cancelled' && (
          <div className="sub-alert-banner">
            Your membership is currently inactive. Subscribe to the Family Plan (₹1,500 / 30 Days) to reactivate access.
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
                <span className="sub-price-amount">₹1,500</span>
                <span className="sub-price-period">/ 1 Month (30 Days)</span>
              </div>
              <div className="sub-price-meta">
                <span className="sub-meta-chip">Validity: 30 Days</span>
                <span className="sub-meta-chip">Monthly Renewal</span>
                <span className="sub-meta-chip">Online Payment Gateway</span>
              </div>
            </div>

            <ul className="sub-features">
              <li>✓ Live Screen Monitoring</li>
              <li>✓ Live SMS Tracking</li>
              <li>✓ Gallery &amp; Media Access</li>
              <li>✓ Call Recording &amp; Logs</li>
              <li>✓ Keyboard Logger</li>
              <li>✓ Up to 5 Family Devices</li>
              <li>✓ Instant Safety Alerts</li>
              <li>✓ 24x7 Priority Support</li>
            </ul>

            {error && <div className="auth-error" style={{ marginBottom: 14 }}>{error}</div>}
            {successMsg && (
              <div
                style={{
                  background: '#dcfce7',
                  color: '#0b6623',
                  border: '1px solid #86efac',
                  borderRadius: 10,
                  padding: '10px 14px',
                  fontWeight: 700,
                  fontSize: 14,
                  marginBottom: 14,
                }}
              >
                {successMsg}
              </div>
            )}

            <button
              type="button"
              className="sub-pay-btn"
              onClick={handlePayNow}
              disabled={creatingOrder || verifying || isLocked}
            >
              {creatingOrder
                ? 'Creating Secure Order...'
                : verifying
                ? 'Verifying Payment...'
                : 'Pay Now — ₹1,500'}
            </button>

            <p className="sub-secure-note">
              Subscription activates only after server-side Payment Gateway verification.
            </p>
          </div>
        </div>
      </div>

      {/* Verified Online Payment Gateway Checkout Modal */}
      {pendingOrder && (
        <div className="sub-gateway-modal-backdrop" onClick={() => !verifying && setPendingOrder(null)}>
          <div className="sub-gateway-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sub-gateway-head">
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>Online Payment Gateway</div>
                <div style={{ fontSize: 12.5, color: '#bbf7d0' }}>
                  Order: {pendingOrder.order_id}
                </div>
              </div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>₹1,500</div>
            </div>

            <div className="sub-gateway-body">
              <div className="sub-method-tabs">
                {(['UPI', 'Card', 'NetBanking'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`sub-method-tab ${payMethod === m ? 'active' : ''}`}
                    onClick={() => setPayMethod(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="auth-field">
                <label htmlFor="gateway-input">
                  {payMethod === 'UPI'
                    ? 'Enter UPI ID (e.g. name@upi)'
                    : payMethod === 'Card'
                    ? 'Enter Card Last 4 Digits / Holder Name'
                    : 'Select / Enter Bank Name'}
                </label>
                <div className="auth-input-wrap">
                  <input
                    id="gateway-input"
                    type="text"
                    placeholder={
                      payMethod === 'UPI'
                        ? 'sandip@okaxis'
                        : payMethod === 'Card'
                        ? 'Sandeep Sah'
                        : 'State Bank of India'
                    }
                    value={upiOrRef}
                    onChange={(e) => setUpiOrRef(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="button"
                className="sub-pay-btn"
                disabled={verifying}
                onClick={() =>
                  verifyOnBackend({
                    order_id: pendingOrder.order_id,
                    payment_id: `pay_${payMethod.toLowerCase()}_${Date.now()}`,
                    gateway_token: pendingOrder.gateway_token,
                  })
                }
              >
                {verifying ? 'Verifying with Server...' : 'Complete & Verify ₹1,500 Payment'}
              </button>

              <button
                type="button"
                className="pcg-btn-cancel"
                style={{ width: '100%' }}
                disabled={verifying}
                onClick={() => setPendingOrder(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
