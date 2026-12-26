-- Chingu.AI — Password Reset Tokens & Session Invalidation Migration (Idempotent)
-- Run manually in Supabase SQL Editor (Project -> SQL Editor -> New Query).
-- Safe to run multiple times; does NOT delete or overwrite existing user accounts or records.
--
-- SECURITY MODEL:
-- 1. Only SHA-256 hashes of single-use password reset tokens are stored (never raw tokens).
-- 2. `users.session_version` increments on every successful password reset so all previously
--    issued Bearer tokens for that user are immediately invalidated.
-- 3. Row Level Security (RLS) is ENABLED with no permissive policies for `anon` or
--    `authenticated` roles, and privileges are revoked from both client roles.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens (user_id, expires_at DESC);

ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE password_reset_tokens FROM %I', r);
    END IF;
  END LOOP;
END $$;
