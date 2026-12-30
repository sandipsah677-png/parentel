import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PLAN_NAME = 'Family Plan';
const PLAN_AMOUNT_INR = 1500;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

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
      return new Response(JSON.stringify({ error: 'Invalid admin session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('id, role, email')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin role required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const action = body?.action;
    const now = new Date();
    const nowIso = now.toISOString();

    if (action === 'list_all') {
      // Auto-sync expired trials and expired paid subscriptions on server clock
      await adminClient
        .from('profiles')
        .update({ subscription_status: 'trial_expired', updated_at: nowIso })
        .eq('subscription_status', 'trial')
        .neq('role', 'admin')
        .lte('trial_expires_at', nowIso);

      await adminClient
        .from('profiles')
        .update({ subscription_status: 'expired', updated_at: nowIso })
        .eq('subscription_status', 'active')
        .neq('role', 'admin')
        .lte('subscription_expires_at', nowIso);

      const [usersRes, txRes, histRes] = await Promise.all([
        adminClient
          .from('profiles')
          .select('*')
          .neq('role', 'admin')
          .order('created_at', { ascending: false }),
        adminClient
          .from('payment_transactions')
          .select('*, profiles(full_name, email, mobile_number)')
          .order('created_at', { ascending: false })
          .limit(100),
        adminClient
          .from('subscription_history')
          .select('*, profiles(full_name, email)')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      const users = usersRes.data || [];
      const summary = {
        total_registered: users.length,
        active_users: users.filter(
          (u) => !u.is_locked && (u.subscription_status === 'trial' || u.subscription_status === 'active')
        ).length,
        free_trial_users: users.filter((u) => !u.is_locked && u.subscription_status === 'trial').length,
        trial_expired_users: users.filter((u) => u.subscription_status === 'trial_expired').length,
        paid_members: users.filter((u) => u.subscription_status === 'active' && u.payment_status === 'paid').length,
        expired_members: users.filter(
          (u) => u.subscription_status === 'expired' || u.subscription_status === 'cancelled'
        ).length,
        locked_users: users.filter((u) => u.is_locked).length,
      };

      return new Response(
        JSON.stringify({
          summary,
          users,
          transactions: txRes.data || [],
          history: histRes.data || [],
          server_time: nowIso,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const targetUserId = body?.user_id;
    if (!targetUserId) {
      return new Response(JSON.stringify({ error: 'Missing user_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: targetUser } = await adminClient
      .from('profiles')
      .select('*')
      .eq('id', targetUserId)
      .maybeSingle();

    if (!targetUser) {
      return new Response(JSON.stringify({ error: 'Target user not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'lock_user') {
      const reason = body?.reason || 'Locked manually by Admin';
      await adminClient
        .from('profiles')
        .update({ is_locked: true, locked_reason: reason, updated_at: nowIso })
        .eq('id', targetUserId);

      await adminClient.from('subscription_history').insert({
        user_id: targetUserId,
        action: 'locked',
        plan_name: targetUser.subscription_plan || 'Free Trial',
        performed_by: 'admin',
        notes: reason,
      });

      return new Response(JSON.stringify({ ok: true, is_locked: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'unlock_user') {
      await adminClient
        .from('profiles')
        .update({ is_locked: false, locked_reason: null, updated_at: nowIso })
        .eq('id', targetUserId);

      await adminClient.from('subscription_history').insert({
        user_id: targetUserId,
        action: 'unlocked',
        plan_name: targetUser.subscription_plan || 'Free Trial',
        performed_by: 'admin',
        notes: 'Unlocked manually by Admin',
      });

      return new Response(JSON.stringify({ ok: true, is_locked: false }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'activate_subscription') {
      const days = Number(body?.days || 30);
      const expiry = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      await adminClient
        .from('profiles')
        .update({
          subscription_plan: PLAN_NAME,
          subscription_status: 'active',
          subscription_started_at: nowIso,
          subscription_expires_at: expiry.toISOString(),
          payment_status: 'paid',
          is_locked: false,
          locked_reason: null,
          updated_at: nowIso,
        })
        .eq('id', targetUserId);

      await adminClient.from('subscription_history').insert({
        user_id: targetUserId,
        action: 'activated',
        plan_name: PLAN_NAME,
        amount_inr: PLAN_AMOUNT_INR,
        period_start: nowIso,
        period_end: expiry.toISOString(),
        performed_by: 'admin',
        notes: `Manually activated by Admin for ${days} days`,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'extend_subscription') {
      const days = Number(body?.days || 30);
      const baseDate =
        targetUser.subscription_expires_at && new Date(targetUser.subscription_expires_at) > now
          ? new Date(targetUser.subscription_expires_at)
          : now;
      const newExpiry = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

      await adminClient
        .from('profiles')
        .update({
          subscription_plan: PLAN_NAME,
          subscription_status: 'active',
          subscription_started_at: targetUser.subscription_started_at || nowIso,
          subscription_expires_at: newExpiry.toISOString(),
          payment_status: 'paid',
          updated_at: nowIso,
        })
        .eq('id', targetUserId);

      await adminClient.from('subscription_history').insert({
        user_id: targetUserId,
        action: 'extended',
        plan_name: PLAN_NAME,
        period_start: baseDate.toISOString(),
        period_end: newExpiry.toISOString(),
        performed_by: 'admin',
        notes: `Extended by Admin (+${days} days)`,
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'cancel_subscription') {
      await adminClient
        .from('profiles')
        .update({
          subscription_status: 'cancelled',
          updated_at: nowIso,
        })
        .eq('id', targetUserId);

      await adminClient.from('subscription_history').insert({
        user_id: targetUserId,
        action: 'cancelled',
        plan_name: targetUser.subscription_plan || PLAN_NAME,
        performed_by: 'admin',
        notes: 'Membership cancelled by Admin',
      });

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete_user') {
      if (targetUser.role === 'admin') {
        return new Response(JSON.stringify({ error: 'Cannot delete admin account' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { error: delErr } = await adminClient.auth.admin.deleteUser(targetUserId);
      if (delErr) {
        return new Response(JSON.stringify({ error: delErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      await adminClient.from('profiles').delete().eq('id', targetUserId);

      return new Response(JSON.stringify({ ok: true, deleted: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown admin action' }), {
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
