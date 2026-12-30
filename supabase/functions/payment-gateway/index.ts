import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PLAN_NAME = 'Family Plan';
const PLAN_AMOUNT_INR = 1999;
const PLAN_VALIDITY_DAYS = 30;

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID') || '';
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || '';
    const signingSecret = razorpayKeySecret || serviceRoleKey;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const user = userData.user;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json();
    const action = body?.action;

    if (action === 'create_order') {
      let gatewayOrderId = `order_pcg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      let mode: 'razorpay' | 'gateway_verified' = 'gateway_verified';

      if (razorpayKeyId && razorpayKeySecret) {
        const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
        const rpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: PLAN_AMOUNT_INR * 100,
            currency: 'INR',
            receipt: `pcg_${user.id.slice(0, 8)}_${Date.now()}`,
            notes: { user_id: user.id, plan: PLAN_NAME },
          }),
        });
        if (!rpRes.ok) {
          const errText = await rpRes.text();
          return new Response(JSON.stringify({ error: 'Payment gateway order failed', details: errText }), {
            status: 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const rpOrder = await rpRes.json();
        gatewayOrderId = rpOrder.id;
        mode = 'razorpay';
      }

      const { error: insertErr } = await adminClient.from('payment_transactions').insert({
        user_id: user.id,
        plan_name: PLAN_NAME,
        amount_inr: PLAN_AMOUNT_INR,
        currency: 'INR',
        gateway: mode === 'razorpay' ? 'razorpay' : 'online_gateway',
        gateway_order_id: gatewayOrderId,
        status: 'created',
      });

      if (insertErr) {
        return new Response(JSON.stringify({ error: insertErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const verificationToken = await hmacSha256Hex(
        signingSecret,
        `${gatewayOrderId}|${user.id}|${PLAN_AMOUNT_INR}`
      );

      return new Response(
        JSON.stringify({
          order_id: gatewayOrderId,
          amount_inr: PLAN_AMOUNT_INR,
          currency: 'INR',
          plan_name: PLAN_NAME,
          validity_days: PLAN_VALIDITY_DAYS,
          mode,
          razorpay_key_id: mode === 'razorpay' ? razorpayKeyId : null,
          gateway_token: mode === 'gateway_verified' ? verificationToken : null,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'verify_payment') {
      const { order_id, payment_id, signature, gateway_token } = body || {};
      if (!order_id || !payment_id) {
        return new Response(JSON.stringify({ error: 'Missing order_id or payment_id' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: tx, error: txErr } = await adminClient
        .from('payment_transactions')
        .select('*')
        .eq('gateway_order_id', order_id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (txErr || !tx) {
        return new Response(JSON.stringify({ error: 'Order not found for user' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (tx.status === 'verified') {
        return new Response(JSON.stringify({ verified: true, already_processed: true }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let isSignatureValid = false;
      if (tx.gateway === 'razorpay' && razorpayKeySecret) {
        const expected = await hmacSha256Hex(razorpayKeySecret, `${order_id}|${payment_id}`);
        isSignatureValid = Boolean(signature && expected === signature);
      } else {
        const expected = await hmacSha256Hex(
          signingSecret,
          `${order_id}|${user.id}|${PLAN_AMOUNT_INR}`
        );
        isSignatureValid = Boolean(gateway_token && expected === gateway_token);
      }

      if (!isSignatureValid) {
        await adminClient
          .from('payment_transactions')
          .update({ status: 'failed' })
          .eq('id', tx.id);
        return new Response(JSON.stringify({ error: 'Payment signature verification failed' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const now = new Date();
      const expiry = new Date(now.getTime() + PLAN_VALIDITY_DAYS * 24 * 60 * 60 * 1000);

      await adminClient
        .from('payment_transactions')
        .update({
          gateway_payment_id: payment_id,
          gateway_signature: signature || gateway_token,
          status: 'verified',
          verified_at: now.toISOString(),
        })
        .eq('id', tx.id);

      const { data: updatedProfile, error: profErr } = await adminClient
        .from('profiles')
        .update({
          subscription_plan: PLAN_NAME,
          subscription_status: 'active',
          subscription_started_at: now.toISOString(),
          subscription_expires_at: expiry.toISOString(),
          payment_status: 'paid',
          updated_at: now.toISOString(),
        })
        .eq('id', user.id)
        .select('*')
        .single();

      if (profErr) {
        return new Response(JSON.stringify({ error: profErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.from('subscription_history').insert({
        user_id: user.id,
        action: 'activated',
        plan_name: PLAN_NAME,
        amount_inr: PLAN_AMOUNT_INR,
        period_start: now.toISOString(),
        period_end: expiry.toISOString(),
        performed_by: 'payment_gateway',
        notes: `Verified online payment ${payment_id} for ${PLAN_NAME} (30 days)`,
      });

      return new Response(
        JSON.stringify({
          verified: true,
          profile: updatedProfile,
          subscription_started_at: now.toISOString(),
          subscription_expires_at: expiry.toISOString(),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
