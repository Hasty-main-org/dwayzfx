-- ============================================================================
-- DWAYZ Forex Academy — Embedded Jitsi Meet Classroom (Additive Migration)
-- File: supabase/migrations/0015_live_classroom_jitsi.sql
--
-- Depends on:
--   supabase/migrations/0013_live_classroom_system.sql
--   supabase/migrations/0014_live_classroom_google_meet.sql
--
-- Notes:
--   - Additive only: migrations 0001–0014 remain unmodified.
--   - Allows 'jitsi' alongside historical 'google_meet' and 'daily' rows and
--     sets 'jitsi' as the default provider for new sessions and endpoints.
--   - Preserves all existing RLS policies, package isolation foreign keys,
--     single-active-session unique index, attendance tracking, and chat rules.
-- ============================================================================

BEGIN;

-- 1. Allow 'jitsi' in live_class_sessions and live_class_room_endpoints
DO $$
DECLARE
  v_constraint record;
BEGIN
  FOR v_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.live_class_sessions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ~* '\yprovider\y'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.live_class_sessions DROP CONSTRAINT IF EXISTS %I',
      v_constraint.conname
    );
  END LOOP;

  FOR v_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.live_class_room_endpoints'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ~* '\yprovider\y'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.live_class_room_endpoints DROP CONSTRAINT IF EXISTS %I',
      v_constraint.conname
    );
  END LOOP;
END;
$$;

ALTER TABLE public.live_class_sessions
  ALTER COLUMN provider SET DEFAULT 'jitsi';

ALTER TABLE public.live_class_sessions
  ADD CONSTRAINT live_class_sessions_provider_check
  CHECK (provider IN ('jitsi', 'google_meet', 'daily'));

ALTER TABLE public.live_class_room_endpoints
  ALTER COLUMN provider SET DEFAULT 'jitsi';

ALTER TABLE public.live_class_room_endpoints
  ADD CONSTRAINT live_class_room_endpoints_provider_check
  CHECK (provider IN ('jitsi', 'google_meet', 'daily'));

-- 2. Update atomic session starter to record provider = 'jitsi' and validate
--    HTTPS Jitsi room URLs while preserving exact 11-parameter RPC signature.
CREATE OR REPLACE FUNCTION public.live_class_atomic_start_session(
  p_package_id uuid,
  p_instructor_id uuid,
  p_instructor_name text,
  p_title text,
  p_description text,
  p_provider_room_name text,
  p_provider_room_id text,
  p_room_url text,
  p_room_expires_at timestamptz,
  p_tradingview_enabled boolean DEFAULT false,
  p_tradingview_symbol text DEFAULT 'FX:EURUSD'
)
RETURNS public.live_class_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_session public.live_class_sessions%ROWTYPE;
  v_ended_ids uuid[];
  v_clean_url text := btrim(COALESCE(p_room_url, ''));
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RAISE EXCEPTION 'live_class_atomic_start_session may only be invoked from server Edge Functions.';
  END IF;

  IF v_clean_url !~* '^https://[a-z0-9.-]+/[a-z0-9/_-]+$' THEN
    RAISE EXCEPTION 'Invalid classroom room URL supplied.';
  END IF;

  -- Close any prior live session atomically so global single-session invariant holds
  WITH closed AS (
    UPDATE public.live_class_sessions
    SET
      status = 'ended',
      ended_at = COALESCE(ended_at, v_now),
      ended_reason = CASE
        WHEN btrim(ended_reason) = '' THEN 'switched_package'
        ELSE ended_reason
      END
    WHERE status = 'live'
    RETURNING id
  )
  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
  INTO v_ended_ids
  FROM closed;

  IF array_length(v_ended_ids, 1) IS NOT NULL THEN
    UPDATE public.live_class_attendance
    SET
      is_currently_present = false,
      left_at = COALESCE(left_at, v_now),
      last_seen_at = v_now
    WHERE session_id = ANY(v_ended_ids)
      AND is_currently_present = true;
  END IF;

  INSERT INTO public.live_class_sessions (
    package_id,
    instructor_id,
    instructor_name,
    title,
    description,
    provider,
    provider_room_name,
    status,
    tradingview_enabled,
    tradingview_symbol,
    recording_enabled,
    started_at
  )
  VALUES (
    p_package_id,
    p_instructor_id,
    COALESCE(NULLIF(btrim(p_instructor_name), ''), 'DWAYZ Instructor'),
    btrim(p_title),
    COALESCE(btrim(p_description), ''),
    'jitsi',
    btrim(p_provider_room_name),
    'live',
    COALESCE(p_tradingview_enabled, false),
    COALESCE(NULLIF(btrim(p_tradingview_symbol), ''), 'FX:EURUSD'),
    false,
    v_now
  )
  RETURNING * INTO v_session;

  INSERT INTO public.live_class_room_endpoints (
    session_id,
    provider,
    provider_room_id,
    provider_room_name,
    room_url,
    expires_at
  )
  VALUES (
    v_session.id,
    'jitsi',
    COALESCE(btrim(p_provider_room_id), ''),
    btrim(p_provider_room_name),
    v_clean_url,
    p_room_expires_at
  );

  RETURN v_session;
END;
$$;

REVOKE ALL ON FUNCTION public.live_class_atomic_start_session(
  uuid, uuid, text, text, text, text, text, text, timestamptz, boolean, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.live_class_atomic_start_session(
  uuid, uuid, text, text, text, text, text, text, timestamptz, boolean, text
) TO service_role;

COMMIT;
