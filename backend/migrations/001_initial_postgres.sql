-- Chingu.AI — Supabase PostgreSQL Initial Migration
-- Safe to run multiple times (idempotent CREATE TABLE IF NOT EXISTS).
-- Run this inside Supabase SQL Editor (Project -> SQL Editor -> New Query).
--
-- SECURITY MODEL:
-- 1. Every private user-data row is isolated by `user_id` referencing `users(id)`.
--    Client-supplied `user_email` or `user_id` is NEVER trusted for identity.
-- 2. Row Level Security (RLS) is ENABLED on every table with NO permissive policies
--    for `anon` or `authenticated` roles, blocking direct PostgREST access by default.
-- 3. The FastAPI backend connects server-side via `DATABASE_URL` (table owner /
--    dedicated service role) and enforces `WHERE user_id = %s` on every query.
--    Do NOT enable FORCE ROW LEVEL SECURITY unless a dedicated backend policy is added,
--    otherwise the backend itself would be locked out of rows.
-- 4. NEVER expose `DATABASE_URL`, database passwords, or `service_role` keys to the frontend.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL CHECK (length(email) >= 5),
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_name TEXT NOT NULL,
  provider_source TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  facility_name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  booking_url TEXT NOT NULL DEFAULT '',
  preferred_date TEXT NOT NULL DEFAULT '',
  preferred_time TEXT NOT NULL DEFAULT '',
  consultation_type TEXT NOT NULL DEFAULT 'in_person',
  status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS home_visit_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  provider_source TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  preferred_window TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  booking_url TEXT NOT NULL DEFAULT '',
  symptoms_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_home_visits_user ON home_visit_requests (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS emergency_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  consent_to_share_location INTEGER NOT NULL DEFAULT 0,
  consent_to_share_symptoms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_user ON emergency_contacts (user_id, is_primary DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS assessment_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  region_id TEXT NOT NULL,
  organ_id TEXT NOT NULL DEFAULT '',
  organ_name TEXT NOT NULL DEFAULT '',
  urgency_level TEXT NOT NULL,
  recommended_specialty TEXT NOT NULL DEFAULT '',
  summary_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessments_user ON assessment_history (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consent_logs (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL,
  granted INTEGER NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consent_logs_user ON consent_logs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_str TEXT NOT NULL,
  amount_ml INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hydration_user_date ON hydration_logs (user_id, date_str);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hydration_goal_ml INTEGER NOT NULL DEFAULT 2000,
  skin_tone TEXT NOT NULL DEFAULT 'medium',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS health_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Lab Report',
  original_text TEXT NOT NULL,
  simple_summary TEXT NOT NULL,
  findings_json TEXT NOT NULL DEFAULT '[]',
  terms_explained_json TEXT NOT NULL DEFAULT '[]',
  questions_json TEXT NOT NULL DEFAULT '[]',
  what_to_do_next TEXT NOT NULL DEFAULT '',
  ocr_uncertain INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_user ON health_reports (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_medicines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  dosage TEXT NOT NULL DEFAULT '',
  frequency_raw TEXT NOT NULL DEFAULT '',
  frequency_simple TEXT NOT NULL DEFAULT '',
  when_to_take TEXT NOT NULL DEFAULT '',
  doctor_instructions TEXT NOT NULL DEFAULT '',
  doctor_instructions_simple TEXT NOT NULL DEFAULT '',
  used_for TEXT NOT NULL DEFAULT '',
  precautions TEXT NOT NULL DEFAULT '',
  side_effects TEXT NOT NULL DEFAULT '',
  storage_info TEXT NOT NULL DEFAULT '',
  original_prescription TEXT NOT NULL DEFAULT '',
  needs_confirmation INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_medicines_user ON user_medicines (user_id, created_at DESC);

-- Enable Row Level Security (RLS) so Supabase PostgREST anon/authenticated keys cannot read private medical tables.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE home_visit_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE hydration_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE health_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_medicines ENABLE ROW LEVEL SECURITY;

-- Defense in depth: revoke direct privileges from Supabase client roles if they exist.
DO $$
DECLARE
  r TEXT;
  t TEXT;
  tables TEXT[] := ARRAY[
    'users',
    'appointments',
    'home_visit_requests',
    'emergency_contacts',
    'assessment_history',
    'consent_logs',
    'hydration_logs',
    'user_preferences',
    'health_reports',
    'user_medicines'
  ];
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      FOREACH t IN ARRAY tables LOOP
        EXECUTE format('REVOKE ALL ON TABLE %I FROM %I', t, r);
      END LOOP;
      IF EXISTS (SELECT 1 FROM pg_class WHERE relkind = 'S' AND relname = 'consent_logs_id_seq') THEN
        EXECUTE format('REVOKE ALL ON SEQUENCE consent_logs_id_seq FROM %I', r);
      END IF;
    END IF;
  END LOOP;
END $$;
