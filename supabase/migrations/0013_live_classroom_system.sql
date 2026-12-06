-- ============================================================================
-- DWAYZ Forex Academy — Live Classroom System (Daily Prebuilt + Package RLS)
-- File: supabase/migrations/0013_live_classroom_system.sql
--
-- Depends on (already applied — DO NOT modify 0001–0012):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0005_independent_course_memberships.sql
--
-- Architecture & Security Guarantees:
--   1. One Global Live Teaching Session At A Time:
--        Enforced by partial unique index uq_live_class_sessions_single_live
--        across public.live_class_sessions WHERE status = 'live'.
--   2. Strict Package Isolation:
--        Sessions, attendance, and messages are bound to (session_id, package_id)
--        via composite foreign keys. Learners may only view/join sessions and
--        chat belonging to their active, non-expired package membership.
--   3. Zero Exposed Room URLs To Unauthorized Users:
--        Private Daily room URLs live in public.live_class_room_endpoints,
--        accessible strictly to administrators and Edge Functions (service_role).
--        Learners receive short-lived non-owner meeting tokens exclusively from
--        authenticated Edge Functions after independent server-side verification.
--   4. Realtime Classroom Chat & Session Lifecycle:
--        live_class_sessions, live_class_attendance, and live_class_messages
--        are published to supabase_realtime with REPLICA IDENTITY FULL.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Live Classroom Sessions (Package-Scoped, Single Active Global Session)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  instructor_name text NOT NULL DEFAULT 'DWAYZ Instructor'
    CHECK (char_length(btrim(instructor_name)) BETWEEN 2 AND 120),
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  description text NOT NULL DEFAULT '',
  provider text NOT NULL DEFAULT 'daily'
    CHECK (provider IN ('daily')),
  provider_room_name text NOT NULL UNIQUE
    CHECK (char_length(btrim(provider_room_name)) BETWEEN 4 AND 120),
  status text NOT NULL DEFAULT 'live'
    CHECK (status IN ('scheduled', 'live', 'ended', 'cancelled')),
  tradingview_enabled boolean NOT NULL DEFAULT false,
  tradingview_symbol text NOT NULL DEFAULT 'FX:EURUSD'
    CHECK (char_length(btrim(tradingview_symbol)) BETWEEN 2 AND 40),
  recording_enabled boolean NOT NULL DEFAULT false,
  scheduled_start timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  ended_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_live_class_sessions_id_package UNIQUE (id, package_id)
);

COMMENT ON TABLE public.live_class_sessions IS
  'Live teaching classroom sessions bound to a single membership package. Only one session may hold status=live globally.';

-- Enforce strictly ONE active live classroom globally at any moment
CREATE UNIQUE INDEX IF NOT EXISTS uq_live_class_sessions_single_live
  ON public.live_class_sessions ((1))
  WHERE status = 'live';

CREATE INDEX IF NOT EXISTS idx_live_class_sessions_pkg_status
  ON public.live_class_sessions (package_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_live_class_sessions_history
  ON public.live_class_sessions (created_at DESC);

DROP TRIGGER IF EXISTS trg_live_class_sessions_updated_at ON public.live_class_sessions;
CREATE TRIGGER trg_live_class_sessions_updated_at
  BEFORE UPDATE ON public.live_class_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Private Provider Room Endpoints (Admin & Edge Function Only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_class_room_endpoints (
  session_id uuid PRIMARY KEY REFERENCES public.live_class_sessions(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'daily'
    CHECK (provider IN ('daily')),
  provider_room_id text NOT NULL DEFAULT '',
  provider_room_name text NOT NULL UNIQUE,
  room_url text NOT NULL
    CHECK (room_url ~* '^https://'),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.live_class_room_endpoints IS
  'Restricted provider room URLs and metadata. Never exposed to anonymous or learner RLS queries.';

DROP TRIGGER IF EXISTS trg_live_class_room_endpoints_updated_at ON public.live_class_room_endpoints;
CREATE TRIGGER trg_live_class_room_endpoints_updated_at
  BEFORE UPDATE ON public.live_class_room_endpoints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Live Classroom Attendance (Composite FK to Session + Package)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_class_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_name text NOT NULL DEFAULT 'Learner'
    CHECK (char_length(btrim(participant_name)) BETWEEN 1 AND 120),
  role_in_session text NOT NULL DEFAULT 'learner'
    CHECK (role_in_session IN ('instructor', 'learner')),
  is_currently_present boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  join_count integer NOT NULL DEFAULT 1
    CHECK (join_count >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_live_class_attendance_session_pkg
    FOREIGN KEY (session_id, package_id)
    REFERENCES public.live_class_sessions(id, package_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_live_class_attendance_session_user
    UNIQUE (session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_live_class_attendance_session
  ON public.live_class_attendance (session_id, is_currently_present, joined_at ASC);

CREATE INDEX IF NOT EXISTS idx_live_class_attendance_user
  ON public.live_class_attendance (user_id, joined_at DESC);

DROP TRIGGER IF EXISTS trg_live_class_attendance_updated_at ON public.live_class_attendance;
CREATE TRIGGER trg_live_class_attendance_updated_at
  BEFORE UPDATE ON public.live_class_attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Isolated Live Classroom Chat & Q&A Messages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_class_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL
    CHECK (char_length(btrim(sender_name)) BETWEEN 1 AND 120),
  sender_role text NOT NULL DEFAULT 'learner'
    CHECK (sender_role IN ('instructor', 'learner')),
  message_type text NOT NULL DEFAULT 'message'
    CHECK (message_type IN ('message', 'question', 'answer')),
  reply_to_id uuid REFERENCES public.live_class_messages(id) ON DELETE SET NULL,
  body text NOT NULL
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 1200),
  moderation_status text NOT NULL DEFAULT 'visible'
    CHECK (moderation_status IN ('visible', 'hidden', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_live_class_messages_session_pkg
    FOREIGN KEY (session_id, package_id)
    REFERENCES public.live_class_sessions(id, package_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_live_class_messages_session_created
  ON public.live_class_messages (session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_live_class_messages_package_created
  ON public.live_class_messages (package_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_live_class_messages_updated_at ON public.live_class_messages;
CREATE TRIGGER trg_live_class_messages_updated_at
  BEFORE UPDATE ON public.live_class_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enforce session-package alignment, sender identity, and live-only posting
CREATE OR REPLACE FUNCTION public.enforce_live_class_message_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session public.live_class_sessions%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_reply_session_id uuid;
  v_reply_package_id uuid;
BEGIN
  SELECT *
  INTO v_session
  FROM public.live_class_sessions
  WHERE id = NEW.session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Live classroom session does not exist.';
  END IF;

  IF v_session.status <> 'live' THEN
    RAISE EXCEPTION 'Classroom chat is closed because this session is no longer live.';
  END IF;

  -- Authoritatively bind package_id from the session
  NEW.package_id := v_session.package_id;

  IF NEW.reply_to_id IS NOT NULL THEN
    SELECT session_id, package_id
    INTO v_reply_session_id, v_reply_package_id
    FROM public.live_class_messages
    WHERE id = NEW.reply_to_id;

    IF NOT FOUND
      OR v_reply_session_id IS DISTINCT FROM NEW.session_id
      OR v_reply_package_id IS DISTINCT FROM v_session.package_id
    THEN
      RAISE EXCEPTION 'Reply target must belong to the same live classroom session and package.';
    END IF;
  END IF;

  IF NOT public.is_privileged_db_context() THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Authentication required to send classroom messages.';
    END IF;

    SELECT *
    INTO v_profile
    FROM public.profiles
    WHERE id = auth.uid();

    IF NOT FOUND OR v_profile.approval_status <> 'approved' THEN
      RAISE EXCEPTION 'Approved account required to send classroom messages.';
    END IF;

    NEW.sender_id := auth.uid();
    NEW.sender_name := btrim(v_profile.full_name);
    NEW.sender_role := CASE WHEN v_profile.role = 'admin' THEN 'instructor' ELSE 'learner' END;
    NEW.moderation_status := 'visible';

    IF v_profile.role <> 'admin' THEN
      IF v_session.package_id IS DISTINCT FROM public.current_user_active_package_id() THEN
        RAISE EXCEPTION 'You do not hold an active membership for this classroom package.';
      END IF;
      IF NEW.message_type = 'answer' THEN
        NEW.message_type := 'message';
      END IF;
    END IF;
  END IF;

  NEW.body := btrim(NEW.body);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_live_class_messages_integrity ON public.live_class_messages;
CREATE TRIGGER trg_live_class_messages_integrity
  BEFORE INSERT ON public.live_class_messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_live_class_message_integrity();

-- ----------------------------------------------------------------------------
-- 5. Daily Webhook Event Deduplication Log (service_role only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_class_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  provider_room_name text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 6. Atomic Privileged Session Lifecycle RPCs (service_role only)
-- ----------------------------------------------------------------------------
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
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RAISE EXCEPTION 'live_class_atomic_start_session may only be invoked from server Edge Functions.';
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
    'daily',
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
    'daily',
    COALESCE(btrim(p_provider_room_id), ''),
    btrim(p_provider_room_name),
    btrim(p_room_url),
    p_room_expires_at
  );

  RETURN v_session;
END;
$$;

CREATE OR REPLACE FUNCTION public.live_class_atomic_end_session(
  p_session_id uuid,
  p_reason text DEFAULT 'ended_by_admin'
)
RETURNS public.live_class_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_session public.live_class_sessions%ROWTYPE;
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RAISE EXCEPTION 'live_class_atomic_end_session may only be invoked from server Edge Functions.';
  END IF;

  UPDATE public.live_class_sessions
  SET
    status = CASE WHEN status = 'scheduled' THEN 'cancelled' ELSE 'ended' END,
    ended_at = COALESCE(ended_at, v_now),
    ended_reason = COALESCE(NULLIF(btrim(p_reason), ''), 'ended_by_admin')
  WHERE id = p_session_id
  RETURNING * INTO v_session;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Live classroom session not found.';
  END IF;

  UPDATE public.live_class_attendance
  SET
    is_currently_present = false,
    left_at = COALESCE(left_at, v_now),
    last_seen_at = v_now
  WHERE session_id = p_session_id
    AND is_currently_present = true;

  RETURN v_session;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) & Least-Privilege Grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.live_class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_class_room_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_class_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_class_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_class_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.live_class_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_class_room_endpoints FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_class_attendance FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_class_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_class_webhook_events FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.live_class_sessions TO service_role;
GRANT ALL ON public.live_class_room_endpoints TO service_role;
GRANT ALL ON public.live_class_attendance TO service_role;
GRANT ALL ON public.live_class_messages TO service_role;
GRANT ALL ON public.live_class_webhook_events TO service_role;

GRANT SELECT, INSERT, UPDATE ON public.live_class_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.live_class_room_endpoints TO authenticated;
GRANT SELECT ON public.live_class_attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.live_class_messages TO authenticated;

-- 7.1 live_class_sessions policies
DROP POLICY IF EXISTS "live_class_sessions_select_authorized" ON public.live_class_sessions;
CREATE POLICY "live_class_sessions_select_authorized"
  ON public.live_class_sessions
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND status IN ('scheduled', 'live', 'ended')
      AND package_id = public.current_user_active_package_id()
    )
  );

DROP POLICY IF EXISTS "live_class_sessions_admin_write" ON public.live_class_sessions;
CREATE POLICY "live_class_sessions_admin_write"
  ON public.live_class_sessions
  FOR ALL
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- 7.2 live_class_room_endpoints policies (admin/service_role only)
DROP POLICY IF EXISTS "live_class_room_endpoints_admin_only" ON public.live_class_room_endpoints;
CREATE POLICY "live_class_room_endpoints_admin_only"
  ON public.live_class_room_endpoints
  FOR ALL
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- 7.3 live_class_attendance policies (admin sees all; learner sees only own row for own package)
DROP POLICY IF EXISTS "live_class_attendance_select_authorized" ON public.live_class_attendance;
CREATE POLICY "live_class_attendance_select_authorized"
  ON public.live_class_attendance
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND user_id = auth.uid()
      AND package_id = public.current_user_active_package_id()
    )
  );

-- 7.4 live_class_messages policies (strict package + session isolation)
DROP POLICY IF EXISTS "live_class_messages_select_authorized" ON public.live_class_messages;
CREATE POLICY "live_class_messages_select_authorized"
  ON public.live_class_messages
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND moderation_status = 'visible'
      AND package_id = public.current_user_active_package_id()
      AND EXISTS (
        SELECT 1
        FROM public.live_class_sessions s
        WHERE s.id = live_class_messages.session_id
          AND s.package_id = live_class_messages.package_id
      )
    )
  );

DROP POLICY IF EXISTS "live_class_messages_insert_authorized" ON public.live_class_messages;
CREATE POLICY "live_class_messages_insert_authorized"
  ON public.live_class_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND sender_id = auth.uid()
      AND package_id = public.current_user_active_package_id()
      AND EXISTS (
        SELECT 1
        FROM public.live_class_sessions s
        WHERE s.id = live_class_messages.session_id
          AND s.package_id = live_class_messages.package_id
          AND s.status = 'live'
      )
    )
  );

DROP POLICY IF EXISTS "live_class_messages_admin_moderate" ON public.live_class_messages;
CREATE POLICY "live_class_messages_admin_moderate"
  ON public.live_class_messages
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- ----------------------------------------------------------------------------
-- 8. Realtime Publication Enrollment & Function Grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.live_class_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.live_class_attendance REPLICA IDENTITY FULL;
ALTER TABLE public.live_class_messages REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_class_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_class_attendance;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_class_messages;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.live_class_atomic_start_session(
  uuid, uuid, text, text, text, text, text, text, timestamptz, boolean, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.live_class_atomic_start_session(
  uuid, uuid, text, text, text, text, text, text, timestamptz, boolean, text
) TO service_role;

REVOKE ALL ON FUNCTION public.live_class_atomic_end_session(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.live_class_atomic_end_session(uuid, text)
  TO service_role;

COMMIT;
