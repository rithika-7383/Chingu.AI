-- Chingu.AI — Idempotent Upgrade Migration for Existing Supabase PostgreSQL Databases
-- Safely upgrades databases created with the earlier schema to strict `user_id` isolation
-- WITHOUT deleting any existing data.
--
-- Legacy rows whose `user_email` matches an existing `users.email` are backfilled with
-- that user's immutable `users.id`. Unmatched legacy rows remain stored with `user_id = NULL`
-- (or inside `user_preferences_legacy`) so NO authenticated user can see unowned data.

-- 1. Add user_id column to tables that previously lacked ownership tracking
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE home_visit_requests ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE emergency_contacts ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE assessment_history ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE consent_logs ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;

-- 2. Add user_id column to tables that previously relied on spoofable user_email
ALTER TABLE hydration_logs ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE health_reports ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE user_medicines ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;

-- 3. Backfill user_id from users.email where exact case-insensitive match exists,
--    and relax legacy user_email NOT NULL / DEFAULT 'default' constraints so backend
--    INSERTs only write authoritative user_id.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'hydration_logs' AND column_name = 'user_email'
  ) THEN
    UPDATE hydration_logs h
       SET user_id = u.id
      FROM users u
     WHERE h.user_id IS NULL
       AND LOWER(h.user_email) = LOWER(u.email);
    ALTER TABLE hydration_logs ALTER COLUMN user_email DROP NOT NULL;
    ALTER TABLE hydration_logs ALTER COLUMN user_email SET DEFAULT '';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'health_reports' AND column_name = 'user_email'
  ) THEN
    UPDATE health_reports r
       SET user_id = u.id
      FROM users u
     WHERE r.user_id IS NULL
       AND LOWER(r.user_email) = LOWER(u.email);
    ALTER TABLE health_reports ALTER COLUMN user_email DROP NOT NULL;
    ALTER TABLE health_reports ALTER COLUMN user_email SET DEFAULT '';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_medicines' AND column_name = 'user_email'
  ) THEN
    UPDATE user_medicines m
       SET user_id = u.id
      FROM users u
     WHERE m.user_id IS NULL
       AND LOWER(m.user_email) = LOWER(u.email);
    ALTER TABLE user_medicines ALTER COLUMN user_email DROP NOT NULL;
    ALTER TABLE user_medicines ALTER COLUMN user_email SET DEFAULT '';
  END IF;
END $$;

-- 4. Migrate user_preferences primary key from user_email -> user_id (non-destructive)
DO $$
DECLARE
  has_user_email BOOLEAN;
  has_user_id_pk BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_preferences' AND column_name = 'user_email'
  ) INTO has_user_email;

  SELECT EXISTS (
    SELECT 1
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
     WHERE tc.table_schema = 'public'
       AND tc.table_name = 'user_preferences'
       AND tc.constraint_type = 'PRIMARY KEY'
       AND kcu.column_name = 'user_id'
  ) INTO has_user_id_pk;

  IF has_user_email AND NOT has_user_id_pk THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'user_preferences_legacy'
    ) THEN
      ALTER TABLE user_preferences RENAME TO user_preferences_legacy;
    END IF;

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      hydration_goal_ml INTEGER NOT NULL DEFAULT 2000,
      skin_tone TEXT NOT NULL DEFAULT 'medium',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    INSERT INTO user_preferences (user_id, hydration_goal_ml, skin_tone, updated_at)
    SELECT u.id, p.hydration_goal_ml, p.skin_tone, p.updated_at
      FROM user_preferences_legacy p
      JOIN users u ON LOWER(p.user_email) = LOWER(u.email)
    ON CONFLICT (user_id) DO NOTHING;

    ALTER TABLE user_preferences_legacy ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

-- 5. Create indexes on user_id for isolated queries
CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_home_visits_user ON home_visit_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_user ON emergency_contacts (user_id, is_primary DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessments_user ON assessment_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consent_logs_user ON consent_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hydration_user_id_date ON hydration_logs (user_id, date_str);
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON health_reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_medicines_user_id ON user_medicines (user_id, created_at DESC);

-- 6. Re-affirm default-deny RLS and revoke direct client privileges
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
      IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'user_preferences_legacy' AND relkind = 'r') THEN
        EXECUTE format('REVOKE ALL ON TABLE user_preferences_legacy FROM %I', r);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_class WHERE relkind = 'S' AND relname = 'consent_logs_id_seq') THEN
        EXECUTE format('REVOKE ALL ON SEQUENCE consent_logs_id_seq FROM %I', r);
      END IF;
    END IF;
  END LOOP;
END $$;
