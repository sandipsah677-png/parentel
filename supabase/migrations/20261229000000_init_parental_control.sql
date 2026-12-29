-- Parental Control Guide initial schema & seed data

CREATE TABLE IF NOT EXISTS public.admin_stats (
  id integer PRIMARY KEY DEFAULT 1,
  total_users integer NOT NULL DEFAULT 24,
  users_delta text NOT NULL DEFAULT '+2 This Month',
  total_payments integer NOT NULL DEFAULT 18,
  payments_delta text NOT NULL DEFAULT '+1 Today',
  active_plans integer NOT NULL DEFAULT 16,
  plans_subtitle text NOT NULL DEFAULT 'Premium Users'
);

CREATE TABLE IF NOT EXISTS public.demo_users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  serial_no integer NOT NULL,
  email text NOT NULL UNIQUE,
  status text NOT NULL,
  status_subtext text,
  plan text NOT NULL,
  is_locked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_confirmations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  serial_no integer NOT NULL,
  user_email text NOT NULL,
  plan text NOT NULL,
  amount_display text NOT NULL,
  date_display text NOT NULL,
  time_display text NOT NULL,
  status text NOT NULL DEFAULT 'Paid',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_devices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_name text NOT NULL DEFAULT 'Sandeep Sah',
  device_name text NOT NULL,
  status text NOT NULL DEFAULT 'Online',
  device_type text NOT NULL DEFAULT 'Android Phone',
  added_on text NOT NULL DEFAULT '28 Dec 2027',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.admin_stats TO anon, authenticated;
GRANT SELECT, UPDATE ON public.demo_users TO anon, authenticated;
GRANT SELECT ON public.payment_confirmations TO anon, authenticated;
GRANT SELECT, INSERT ON public.user_devices TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

CREATE POLICY "Allow read admin_stats" ON public.admin_stats FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow read demo_users" ON public.demo_users FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow update demo_users lock" ON public.demo_users FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow read payment_confirmations" ON public.payment_confirmations FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow read user_devices" ON public.user_devices FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Allow insert user_devices" ON public.user_devices FOR INSERT TO anon, authenticated WITH CHECK (true);
