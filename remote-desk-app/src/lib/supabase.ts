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
  },
});

export interface RdDevice {
  id: string;
  user_id: string | null;
  address_id: string;
  alias: string | null;
  device_name: string;
  platform: string;
  is_online: boolean;
  permission_profile: string;
  last_seen_at: string;
  created_at: string;
}

export interface RdSession {
  id: string;
  caller_address: string;
  caller_name: string;
  callee_address: string;
  status: 'ringing' | 'accepted' | 'rejected' | 'ended';
  permission_profile: string;
  allow_audio: boolean;
  allow_control: boolean;
  allow_clipboard: boolean;
  allow_file_transfer: boolean;
  started_at: string;
  ended_at: string | null;
}

export interface RdAddressBookItem {
  id: string;
  owner_address: string;
  target_address: string;
  alias: string;
  tag: string;
  notes: string | null;
  created_at: string;
}

export interface RdChatMessage {
  id: string;
  session_id: string;
  sender_address: string;
  sender_name: string;
  message: string;
  created_at: string;
}

export interface RdFileTransfer {
  id: string;
  session_id: string;
  sender_address: string;
  file_name: string;
  file_size: number;
  mime_type: string | null;
  status: string;
  created_at: string;
}

export interface RdSettings {
  address_id: string;
  alias: string | null;
  video_quality: 'best_quality' | 'balanced' | 'optimize_speed';
  audio_enabled: boolean;
  input_mode: 'touch' | 'touchpad' | 'mouse';
  auto_record: boolean;
  privacy_mode: boolean;
  lan_discovery: boolean;
  unattended_access: boolean;
}

export function formatAddress(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ');
}

export function normalizeAddress(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 9);
}

export function getOrCreateLocalAddress(): string {
  const key = 'rd_local_device_address_v1';
  const existing = localStorage.getItem(key);
  if (existing && /^\d{9}$/.test(existing)) return existing;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const nineDigits = String(100000000 + (arr[0] % 900000000));
  localStorage.setItem(key, nineDigits);
  return nineDigits;
}

export function detectPlatform(): string {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Web';
}
