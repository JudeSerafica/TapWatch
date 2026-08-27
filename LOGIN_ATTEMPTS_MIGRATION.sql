-- ============================================================
-- Migration: Add login attempt tracking to profiles table
-- Applies to both residents and admins (single profiles table)
-- ============================================================

-- Add login_attempts counter (0 = no failed attempts)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS login_attempts INTEGER NOT NULL DEFAULT 0;

-- Add locked_until timestamp (NULL = not locked)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ DEFAULT NULL;

-- Index for quick lockout lookups
CREATE INDEX IF NOT EXISTS idx_profiles_locked_until
  ON profiles (locked_until)
  WHERE locked_until IS NOT NULL;

-- ── RLS helper: allow users to update their own attempt counter ───────────
-- The anon/service role updates these columns via the pre-login check
-- (before any session exists), so we need a policy that permits it.
-- We use the service role key for these updates (server-side logic via
-- the Supabase client with the anon key hitting a DB function is safer,
-- but for simplicity we allow update of only these two columns via policy).

-- OPTION A (recommended): Use a Postgres function with SECURITY DEFINER
-- so the anon role can increment attempts without bypassing other RLS.

CREATE OR REPLACE FUNCTION increment_login_attempts(p_email TEXT)
RETURNS TABLE (
  attempts    INTEGER,
  locked_until TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempts    INTEGER;
  v_locked_until TIMESTAMPTZ;
  v_lock_duration INTERVAL := INTERVAL '30 minutes';
  v_max_attempts  INTEGER  := 4;
BEGIN
  -- Lock the row to prevent race conditions
  SELECT login_attempts, locked_until
    INTO v_attempts, v_locked_until
    FROM profiles
   WHERE email = p_email
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- If currently locked and lock has expired, reset first
  IF v_locked_until IS NOT NULL AND v_locked_until <= NOW() THEN
    v_attempts    := 0;
    v_locked_until := NULL;
  END IF;

  -- Increment attempt counter
  v_attempts := v_attempts + 1;

  -- Apply lockout when max attempts reached
  IF v_attempts >= v_max_attempts THEN
    v_locked_until := NOW() + v_lock_duration;
  END IF;

  UPDATE profiles
     SET login_attempts = v_attempts,
         locked_until   = v_locked_until
   WHERE email = p_email;

  RETURN QUERY SELECT v_attempts, v_locked_until;
END;
$$;

-- Reset function — called on successful login
CREATE OR REPLACE FUNCTION reset_login_attempts(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE profiles
     SET login_attempts = 0,
         locked_until   = NULL
   WHERE email = p_email;
END;
$$;

-- Grant execute to the anon and authenticated roles
GRANT EXECUTE ON FUNCTION increment_login_attempts(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION reset_login_attempts(TEXT) TO anon, authenticated;

-- ── Verify columns were added ─────────────────────────────────────────────
-- SELECT column_name, data_type, column_default
--   FROM information_schema.columns
--  WHERE table_name = 'profiles'
--    AND column_name IN ('login_attempts', 'locked_until');
