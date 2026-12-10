-- ============================================================================
-- DWAYZ Forex Academy — Support Tickets & Legal Compliance Tracking
-- File: supabase/migrations/0016_support_tickets_and_compliance.sql
--
-- Depends on (already present — DO NOT modify or re-run 0001-0015):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0015_live_classroom_jitsi.sql
--
-- Purpose:
--   1. Add legal acceptance audit columns on public.profiles:
--      - terms_accepted_at, risk_disclosure_accepted_at, legal_policy_version
--      and update handle_new_user() to record server timestamps when a learner
--      explicitly accepts Terms & Risk Disclosure during registration.
--   2. Create public.support_tickets table with strict Row Level Security:
--      - Public & authenticated callers submit tickets via a validated
--        SECURITY DEFINER RPC (submit_support_ticket) that generates a unique
--        DWAYZ-SUP reference ID and never leaks other users' tickets.
--      - Authenticated learners can read only their own tickets.
--      - Administrators manage all tickets via RLS and admin_update_support_ticket().
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Legal Acceptance Audit Fields on public.profiles
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS risk_disclosure_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS legal_policy_version text NOT NULL DEFAULT '';

-- Update signup trigger to stamp server-side consent timestamps when provided,
-- while preserving strict 'learner' + 'pending' privilege isolation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_full_name text;
  v_terms_ok boolean;
  v_risk_ok boolean;
  v_policy_version text;
BEGIN
  v_full_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  IF v_full_name IS NULL OR char_length(v_full_name) < 2 THEN
    v_full_name := 'DWAYZ Learner';
  END IF;

  v_terms_ok := lower(COALESCE(NEW.raw_user_meta_data ->> 'terms_accepted', '')) = 'true';
  v_risk_ok := lower(COALESCE(NEW.raw_user_meta_data ->> 'risk_disclosure_accepted', '')) = 'true';
  v_policy_version := left(btrim(COALESCE(NEW.raw_user_meta_data ->> 'legal_policy_version', '')), 32);

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    role,
    approval_status,
    terms_accepted_at,
    risk_disclosure_accepted_at,
    legal_policy_version
  )
  VALUES (
    NEW.id,
    left(v_full_name, 120),
    COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local'),
    'learner',
    'pending',
    CASE WHEN v_terms_ok THEN now() ELSE NULL END,
    CASE WHEN v_risk_ok THEN now() ELSE NULL END,
    CASE WHEN v_terms_ok AND v_risk_ok AND v_policy_version <> '' THEN v_policy_version ELSE '' END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 2. Support Tickets Table & Least-Privilege RLS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_ref text NOT NULL UNIQUE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requester_name text NOT NULL
    CHECK (char_length(btrim(requester_name)) BETWEEN 2 AND 120),
  requester_email text NOT NULL
    CHECK (char_length(btrim(requester_email)) BETWEEN 5 AND 180),
  requester_phone text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'general'
    CHECK (category IN ('curriculum', 'billing', 'technical', 'account', 'compliance', 'general')),
  subject text NOT NULL
    CHECK (char_length(btrim(subject)) BETWEEN 3 AND 160),
  message text NOT NULL
    CHECK (char_length(btrim(message)) BETWEEN 10 AND 3000),
  source text NOT NULL DEFAULT 'contact_page'
    CHECK (source IN ('contact_page', 'faq_assistant', 'learner_portal')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('normal', 'high')),
  admin_response text NOT NULL DEFAULT '',
  responded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  responded_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.support_tickets IS
  'Tracked learner and prospective-student support inquiries submitted via Contact, FAQ Assistant, or Learner Portal.';

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_created
  ON public.support_tickets (status, priority DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_created
  ON public.support_tickets (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_support_tickets_updated_at ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.support_tickets FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.support_tickets TO service_role;
GRANT SELECT ON public.support_tickets TO authenticated;

DROP POLICY IF EXISTS "support_tickets_select_own_or_admin" ON public.support_tickets;
CREATE POLICY "support_tickets_select_own_or_admin"
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (user_id IS NOT NULL AND user_id = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 3. Hardened RPCs for Ticket Submission & Administrator Resolution
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_support_ticket(
  p_requester_name text,
  p_requester_email text,
  p_subject text,
  p_message text,
  p_category text DEFAULT 'general',
  p_requester_phone text DEFAULT '',
  p_source text DEFAULT 'contact_page'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_name text := btrim(COALESCE(p_requester_name, ''));
  v_email text := lower(btrim(COALESCE(p_requester_email, '')));
  v_phone text := left(btrim(COALESCE(p_requester_phone, '')), 40);
  v_subject text := btrim(COALESCE(p_subject, ''));
  v_message text := btrim(COALESCE(p_message, ''));
  v_category text := lower(btrim(COALESCE(p_category, 'general')));
  v_source text := lower(btrim(COALESCE(p_source, 'contact_page')));
  v_priority text;
  v_ticket_ref text;
  v_row public.support_tickets%ROWTYPE;
BEGIN
  IF char_length(v_name) < 2 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'Please provide your full name (2 to 120 characters).';
  END IF;

  IF v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' OR char_length(v_email) > 180 THEN
    RAISE EXCEPTION 'Please provide a valid email address.';
  END IF;

  IF char_length(v_subject) < 3 OR char_length(v_subject) > 160 THEN
    RAISE EXCEPTION 'Subject must be between 3 and 160 characters.';
  END IF;

  IF char_length(v_message) < 10 OR char_length(v_message) > 3000 THEN
    RAISE EXCEPTION 'Message must be between 10 and 3,000 characters.';
  END IF;

  IF v_category NOT IN ('curriculum', 'billing', 'technical', 'account', 'compliance', 'general') THEN
    v_category := 'general';
  END IF;

  IF v_source NOT IN ('contact_page', 'faq_assistant', 'learner_portal') THEN
    v_source := 'contact_page';
  END IF;

  v_priority := CASE
    WHEN v_category IN ('billing', 'account', 'compliance') THEN 'high'
    ELSE 'normal'
  END;

  v_ticket_ref := 'DWAYZ-SUP-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  -- Attach auth.uid() only if profile exists to respect FK safely
  IF v_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = v_user_id
  ) THEN
    v_user_id := NULL;
  END IF;

  INSERT INTO public.support_tickets (
    ticket_ref,
    user_id,
    requester_name,
    requester_email,
    requester_phone,
    category,
    subject,
    message,
    source,
    status,
    priority
  )
  VALUES (
    v_ticket_ref,
    v_user_id,
    v_name,
    v_email,
    v_phone,
    v_category,
    v_subject,
    v_message,
    v_source,
    'open',
    v_priority
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'ticket_ref', v_row.ticket_ref,
    'status', v_row.status,
    'priority', v_row.priority,
    'category', v_row.category,
    'created_at', v_row.created_at
  );
END;
$$;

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
    admin_response = COALESCE(v_response, st.admin_response),
    responded_by = CASE
      WHEN v_response IS NOT NULL AND v_response <> '' THEN v_actor_id
      ELSE st.responded_by
    END,
    responded_at = CASE
      WHEN v_response IS NOT NULL AND v_response <> '' THEN COALESCE(st.responded_at, now())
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

REVOKE ALL ON FUNCTION public.submit_support_ticket(text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_support_ticket(text, text, text, text, text, text, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_support_ticket(uuid, text, text, text) TO authenticated, service_role;

COMMIT;
