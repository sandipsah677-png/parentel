import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://tyymwxwbmpgfudulpsmy.supabase.co';
export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_IrmgeGYcYKm-62qyOyS2Jw_SRPjcIr8';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export interface AdminStats {
  id: number;
  total_users: number;
  users_delta: string;
  total_payments: number;
  payments_delta: string;
  active_plans: number;
  plans_subtitle: string;
}

export interface DemoUserRow {
  id: number;
  serial_no: number;
  email: string;
  status: string;
  status_subtext: string | null;
  plan: string;
  is_locked: boolean;
}

export interface PaymentConfirmationRow {
  id: number;
  serial_no: number;
  user_email: string;
  plan: string;
  amount_display: string;
  date_display: string;
  time_display: string;
  status: string;
}

export interface UserDeviceRow {
  id: number;
  owner_name: string;
  device_name: string;
  status: string;
  device_type: string;
  added_on: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  mobile_number: string | null;
  email: string;
  role: 'user' | 'admin';
  login_method: 'email' | 'google';
  trial_started_at: string;
  trial_expires_at: string;
  trial_used: boolean;
  subscription_plan: string | null;
  subscription_status: 'trial' | 'trial_expired' | 'active' | 'expired' | 'cancelled';
  subscription_started_at: string | null;
  subscription_expires_at: string | null;
  payment_status: 'unpaid' | 'paid' | 'failed' | 'refunded';
  is_locked: boolean;
  locked_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccessStateResponse {
  authenticated: boolean;
  has_premium_access?: boolean;
  access_state?: 'admin' | 'locked' | 'active' | 'expired' | 'cancelled' | 'trial' | 'trial_expired';
  trial_remaining_seconds?: number;
  server_time?: string;
  profile?: UserProfile;
  error?: string;
}

export interface PaymentTransactionRow {
  id: string;
  user_id: string;
  plan_name: string;
  amount_inr: number;
  currency: string;
  gateway: string;
  gateway_order_id: string;
  gateway_payment_id: string | null;
  status: 'created' | 'verified' | 'failed';
  verified_at: string | null;
  created_at: string;
  profiles?: { full_name: string; email: string; mobile_number: string | null } | null;
}

export interface SubscriptionHistoryRow {
  id: string;
  user_id: string;
  action: string;
  plan_name: string | null;
  amount_inr: number | null;
  period_start: string | null;
  period_end: string | null;
  performed_by: string;
  notes: string | null;
  created_at: string;
  profiles?: { full_name: string; email: string } | null;
}

export interface AdminSummary {
  total_registered: number;
  active_users: number;
  free_trial_users: number;
  trial_expired_users: number;
  paid_members: number;
  expired_members: number;
  locked_users: number;
}
