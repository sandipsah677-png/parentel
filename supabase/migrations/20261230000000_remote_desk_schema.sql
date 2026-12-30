-- Clean-Room Remote Desktop Backend Schema (rd_*)
-- Supports 9-digit device addressing, incoming session consent, WebRTC signaling,
-- real-time chat, P2P file transfer logs, address book, and per-device settings.

CREATE TABLE IF NOT EXISTS public.rd_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  address_id text NOT NULL UNIQUE,
  alias text,
  device_name text NOT NULL DEFAULT 'Android Device',
  platform text NOT NULL DEFAULT 'Android',
  is_online boolean NOT NULL DEFAULT true,
  permission_profile text NOT NULL DEFAULT 'default',
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rd_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_address text NOT NULL,
  caller_name text NOT NULL DEFAULT 'Remote Peer',
  callee_address text NOT NULL,
  status text NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'accepted', 'rejected', 'ended')),
  permission_profile text NOT NULL DEFAULT 'default',
  allow_audio boolean NOT NULL DEFAULT true,
  allow_control boolean NOT NULL DEFAULT true,
  allow_clipboard boolean NOT NULL DEFAULT true,
  allow_file_transfer boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.rd_signals (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.rd_sessions(id) ON DELETE CASCADE,
  sender_address text NOT NULL,
  signal_type text NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice', 'pointer', 'key')),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rd_address_book (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_address text NOT NULL,
  target_address text NOT NULL,
  alias text NOT NULL,
  tag text NOT NULL DEFAULT 'Favorites',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rd_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.rd_sessions(id) ON DELETE CASCADE,
  sender_address text NOT NULL,
  sender_name text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rd_file_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.rd_sessions(id) ON DELETE CASCADE,
  sender_address text NOT NULL,
  file_name text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0,
  mime_type text,
  status text NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rd_settings (
  address_id text PRIMARY KEY,
  alias text,
  video_quality text NOT NULL DEFAULT 'balanced',
  audio_enabled boolean NOT NULL DEFAULT true,
  input_mode text NOT NULL DEFAULT 'touch',
  auto_record boolean NOT NULL DEFAULT false,
  privacy_mode boolean NOT NULL DEFAULT false,
  lan_discovery boolean NOT NULL DEFAULT true,
  unattended_access boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
