-- ============================================================================
-- DWAYZ Forex Academy — Support Ticket Notifications, Read State & Realtime
-- File: supabase/migrations/0019_support_ticket_notifications.sql
--
-- Depends on (already present — DO NOT modify or re-run 0001-0018):
--   supabase/migrations/0016_support_tickets_and_compliance.sql
--
-- Purpose:
--   1. Add email notification delivery & admin read-state tracking columns to
--      public.support_tickets so failed email dispatches never lose ticket rows,
--      duplicate notifications are blocked atomically, and admins can distinguish
--      unread/new tickets immediately.
--   2. Enable Supabase Realtime publication for public.support_tickets (honoring
--      existing least-privilege RLS).
--   3. Provide admin_mark_support_ticket_read() and update
--      admin_update_support_ticket() to stamp admin_read_at automatically.
--   4. Provide service_role-only atomic claim & audit recording RPCs used by the
--      support-ticket-notify Edge Function.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Notification Audit & Read-State Columns on public.support_tickets
-- ----------------------------------------------------------------------------
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS admin_read_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_notification_provider text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_notification_message_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS admin_notification_error text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS learner_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS learner_confirmation_message_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS learner_confirmation_error text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email_notification_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notification_locked_until timestamptz;

-- Mark historically resolved or closed tickets as read so only open/active tickets
-- surface as unread after applying this migration.
UPDATE public.support_tickets
SET admin_read_at = COALESCE(responded_at, resolved_at, updated_at, created_at)
WHERE status IN ('resolved', 'closed')
  AND admin_read_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_support_tickets_admin_unread
  ON public.support_tickets (admin_read_at, created_at DESC)
  WHERE admin_read_at IS NULL;

-- ----------------------------------------------------------------------------
-- 2. Enable Realtime Updates on public.support_tickets (Honoring RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.support_tickets REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Update admin_update_support_ticket() + Add admin_mark_support_ticket_read()
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_support_ticket(
  p_ticket_id uuid,
  p_status text,
  p_priority text DEFAULT NULL,
  p_admin_response text DEFAULT NULL
)
RETURNS public.support_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_status text := lower(btrim(COALESCE(p_status, '')));
  v_priority text := CASE
    WHEN p_priority IS NULL THEN NULL
    ELSE lower(btrim(p_priority))
  END;
  v_response text := CASE
    WHEN p_admin_response IS NULL THEN NULL
    ELSE btrim(p_admin_response)
  END;
  v_existing public.support_tickets%ROWTYPE;
  v_updated public.support_tickets%ROWTYPE;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may update support tickets.';
  END IF;

  IF v_status NOT IN ('open', 'in_progress', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'Ticket status must be open, in_progress, resolved, or closed.';
  END IF;

  IF v_priority IS NOT NULL AND v_priority NOT IN ('normal', 'high') THEN
    RAISE EXCEPTION 'Ticket priority must be normal or high.';
  END IF;

  SELECT *
  INTO v_existing
  FROM public.support_tickets st
  WHERE st.id = p_ticket_id
  FOR UPDATE;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'Support ticket not found.';
  END IF;

  UPDATE public.support_tickets st
  SET
    status = v_status,
    priority = COALESCE(v_priority, st.priority),
    admin_read_at = COALESCE(st.admin_read_at, now()),
    admin_response = COALESCE(v_response, st.admin_response),
    responded_by = CASE
      WHEN v_response IS NOT NULL AND v_response <> '' THEN v_actor_id
      ELSE st.responded_by
    END,
    responded_at = CASE
      WHEN v_response IS NOT NULL AND v_response <> '' AND v_response IS DISTINCT FROM st.admin_response
        THEN now()
      WHEN v_response IS NOT NULL AND v_response <> ''
        THEN COALESCE(st.responded_at, now())
      ELSE st.responded_at
    END,
    resolved_at = CASE
      WHEN v_status IN ('resolved', 'closed') THEN COALESCE(st.resolved_at, now())
      ELSE NULL
    END
  WHERE st.id = p_ticket_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_mark_support_ticket_read(
  p_ticket_id uuid
)
RETURNS public.support_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated public.support_tickets%ROWTYPE;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may mark support tickets as read.';
  END IF;

  UPDATE public.support_tickets st
  SET admin_read_at = COALESCE(st.admin_read_at, now())
  WHERE st.id = p_ticket_id
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Support ticket not found.';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_mark_support_ticket_read(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_support_ticket_read(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Server-Side Atomic Notification Claim & Audit Result RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_claim_ticket_notifications(
  p_ticket_id uuid,
  p_ticket_ref text DEFAULT NULL,
  p_is_admin_retry boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.support_tickets%ROWTYPE;
  v_ref_clean text := btrim(COALESCE(p_ticket_ref, ''));
  v_send_admin boolean;
  v_send_learner boolean;
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RAISE EXCEPTION 'Trusted backend service required.';
  END IF;

  SELECT *
  INTO v_row
  FROM public.support_tickets st
  WHERE st.id = p_ticket_id
  FOR UPDATE;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'not_found',
      'error', 'Support ticket not found.'
    );
  END IF;

  IF NOT p_is_admin_retry AND (v_ref_clean = '' OR v_ref_clean <> v_row.ticket_ref) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'forbidden',
      'error', 'Ticket reference does not match.'
    );
  END IF;

  IF v_row.notification_locked_until IS NOT NULL AND v_row.notification_locked_until > now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'in_flight',
      'error', 'Notification dispatch is already in progress for this ticket.'
    );
  END IF;

  v_send_admin := v_row.admin_notified_at IS NULL;
  v_send_learner := v_row.learner_confirmed_at IS NULL;

  IF NOT v_send_admin AND NOT v_send_learner THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_dispatched', true,
      'send_admin', false,
      'send_learner', false,
      'ticket', to_jsonb(v_row)
    );
  END IF;

  UPDATE public.support_tickets st
  SET
    notification_locked_until = now() + interval '45 seconds',
    email_notification_attempts = st.email_notification_attempts + 1
  WHERE st.id = p_ticket_id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'already_dispatched', false,
    'send_admin', v_send_admin,
    'send_learner', v_send_learner,
    'ticket', to_jsonb(v_row)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.support_record_ticket_notification_result(
  p_ticket_id uuid,
  p_provider text,
  p_admin_attempted boolean DEFAULT false,
  p_admin_sent boolean DEFAULT false,
  p_admin_message_id text DEFAULT '',
  p_admin_error text DEFAULT '',
  p_learner_attempted boolean DEFAULT false,
  p_learner_sent boolean DEFAULT false,
  p_learner_message_id text DEFAULT '',
  p_learner_error text DEFAULT ''
)
RETURNS public.support_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated public.support_tickets%ROWTYPE;
  v_provider text := left(btrim(COALESCE(p_provider, '')), 64);
  v_admin_msg_id text := left(btrim(COALESCE(p_admin_message_id, '')), 160);
  v_admin_err text := left(btrim(COALESCE(p_admin_error, '')), 500);
  v_learner_msg_id text := left(btrim(COALESCE(p_learner_message_id, '')), 160);
  v_learner_err text := left(btrim(COALESCE(p_learner_error, '')), 500);
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RAISE EXCEPTION 'Trusted backend service required.';
  END IF;

  UPDATE public.support_tickets st
  SET
    notification_locked_until = NULL,
    admin_notification_provider = CASE
      WHEN v_provider <> '' THEN v_provider
      ELSE st.admin_notification_provider
    END,
    admin_notified_at = CASE
      WHEN p_admin_sent THEN COALESCE(st.admin_notified_at, now())
      ELSE st.admin_notified_at
    END,
    admin_notification_message_id = CASE
      WHEN p_admin_sent AND v_admin_msg_id <> '' THEN v_admin_msg_id
      ELSE st.admin_notification_message_id
    END,
    admin_notification_error = CASE
      WHEN p_admin_sent THEN ''
      WHEN p_admin_attempted THEN v_admin_err
      ELSE st.admin_notification_error
    END,
    learner_confirmed_at = CASE
      WHEN p_learner_sent THEN COALESCE(st.learner_confirmed_at, now())
      ELSE st.learner_confirmed_at
    END,
    learner_confirmation_message_id = CASE
      WHEN p_learner_sent AND v_learner_msg_id <> '' THEN v_learner_msg_id
      ELSE st.learner_confirmation_message_id
    END,
    learner_confirmation_error = CASE
      WHEN p_learner_sent THEN ''
      WHEN p_learner_attempted THEN v_learner_err
      ELSE st.learner_confirmation_error
    END
  WHERE st.id = p_ticket_id
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Support ticket not found.';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.support_claim_ticket_notifications(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_claim_ticket_notifications(uuid, text, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.support_record_ticket_notification_result(uuid, text, boolean, boolean, text, text, boolean, boolean, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_record_ticket_notification_result(uuid, text, boolean, boolean, text, text, boolean, boolean, text, text) TO service_role;

COMMIT;
