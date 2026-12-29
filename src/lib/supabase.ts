import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://tyymwxwbmpgfudulpsmy.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_IrmgeGYcYKm-62qyOyS2Jw_SRPjcIr8';

export const supabase = createClient(supabaseUrl, supabaseKey);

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
