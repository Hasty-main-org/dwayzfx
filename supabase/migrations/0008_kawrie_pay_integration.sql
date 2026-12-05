-- ============================================================================
-- DWAYZ Forex Academy - Kawrie Pay Integration Migration
-- File: supabase/migrations/0008_kawrie_pay_integration.sql
--
-- Depends on (apply in strict numerical order before 0008):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--   supabase/migrations/0005_independent_course_memberships.sql
--   supabase/migrations/0006_direct_admin_package_switch.sql
--   supabase/migrations/0007_open_resource_file_types.sql
--
-- Purpose:
--   1. Extend public.payment_records for Kawrie Pay collections while
--      preserving all existing manual payment workflows.
--   2. Add unique reference & idempotency constraints for replay safety.
--   3. Add public.payment_webhook_events to record & deduplicate verified
--      Kawrie webhook deliveries (`collection.completed`, `failed`, `reversed`).
--   4. Eliminate legacy public.enrollments course-access bypasses while
--      preserving all historical enrollment rows.
--   5. Harden membership restoration (admin_set_individual_membership_status)
--      so paid memberships can never be restored without a valid, verified,
--      unreversed payment matching learner, package, and full price.
--   6. Prevent late settlements from cancelled, rejected, or superseded
--      checkout attempts from activating memberships.
--   7. Support early webhook correlation via authoritative merchant_reference
--      and idempotent non-clobbering reference attachment.
--   8. Provide service_role-only transactional SECURITY DEFINER RPCs:
--      - kawrie_create_pending_payment
--      - kawrie_attach_reference
--      - kawrie_finalize_payment_and_activate
--      - kawrie_mark_payment_failed
--      - kawrie_reverse_payment_and_revoke_membership
--   9. Enroll payment_records & upgrade_requests in Realtime publication.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend public.payment_records for Kawrie Pay
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS merchant_reference text,
  ADD COLUMN IF NOT EXISTS kawrie_reference text,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS provider_status text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS failure_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS provider_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS reversed_at timestamptz;

-- Drop legacy constraints safely regardless of auto-generated names
ALTER TABLE public.payment_records
  DROP CONSTRAINT IF EXISTS payment_records_payment_method_check,
  DROP CONSTRAINT IF EXISTS chk_payment_records_payment_method,
  DROP CONSTRAINT IF EXISTS payment_records_verification_status_check,
  DROP CONSTRAINT IF EXISTS chk_payment_records_verification_status,
  DROP CONSTRAINT IF EXISTS chk_payment_records_provider;

ALTER TABLE public.payment_records
  ADD CONSTRAINT chk_payment_records_provider
    CHECK (provider IN ('manual', 'kawrie')),
  ADD CONSTRAINT chk_payment_records_payment_method
    CHECK (
      payment_method IN (
        'mtn_momo',
        'airtel_money',
        'kawrie_pay',
        'bank_transfer',
        'cash',
        'waiver',
        'other'
      )
    ),
  ADD CONSTRAINT chk_payment_records_verification_status
    CHECK (
      verification_status IN (
        'pending',
        'verified',
        'rejected',
        'failed',
        'reversed'
      )
    );

-- Uniqueness & lookup indexes for Kawrie references and idempotency keys
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_merchant_reference
  ON public.payment_records (merchant_reference)
  WHERE merchant_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_kawrie_reference
  ON public.payment_records (kawrie_reference)
  WHERE kawrie_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_idempotency_key
  ON public.payment_records (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_user_provider_status
  ON public.payment_records (user_id, provider, verification_status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Extend member_memberships.source & sync trigger guard
-- ----------------------------------------------------------------------------
ALTER TABLE public.member_memberships
  DROP CONSTRAINT IF EXISTS member_memberships_source_check,
  DROP CONSTRAINT IF EXISTS chk_member_memberships_source;

ALTER TABLE public.member_memberships
  ADD CONSTRAINT chk_member_memberships_source
    CHECK (
      source IN (
        'approval_default',
        'admin_assigned',
        'upgrade_approved',
        'kawrie_payment',
        'downgrade',
        'restored',
        'backfill'
      )
    );

-- Keep sync_payment_verification_metadata aware of 'failed' status without
-- attributing learner/system Kawrie cancellations to verified_by
CREATE OR REPLACE FUNCTION public.sync_payment_verification_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.recorded_by IS NULL THEN
      NEW.recorded_by := v_actor;
    END IF;
    IF NEW.verification_status IN ('verified', 'rejected', 'failed', 'reversed') THEN
      IF NEW.provider = 'manual' OR public.current_user_is_admin() THEN
        NEW.verified_by := COALESCE(NEW.verified_by, v_actor);
      END IF;
      NEW.verified_at := COALESCE(NEW.verified_at, now());
    ELSE
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
    END IF;
    IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
      NEW.reversed_at := now();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      IF NEW.verification_status IN ('verified', 'rejected', 'failed', 'reversed') THEN
        IF NEW.provider = 'manual' OR public.current_user_is_admin() THEN
          NEW.verified_by := COALESCE(v_actor, NEW.verified_by);
        ELSE
          NEW.verified_by := NULL;
        END IF;
        NEW.verified_at := now();
      ELSE
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
      END IF;
      IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
        NEW.reversed_at := now();
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Webhook Event Deduplication & Audit Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'kawrie'
    CHECK (provider IN ('kawrie')),
  event_type text NOT NULL
    CHECK (char_length(btrim(event_type)) BETWEEN 2 AND 100),
  kawrie_reference text NOT NULL
    CHECK (char_length(btrim(kawrie_reference)) BETWEEN 2 AND 160),
  merchant_reference text NOT NULL DEFAULT '',
  dedupe_key text NOT NULL UNIQUE,
  signature_timestamp text NOT NULL,
  payload_sha256 text NOT NULL,
  processing_status text NOT NULL DEFAULT 'processing'
    CHECK (processing_status IN ('processing', 'processed', 'ignored', 'failed')),
  payment_record_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

COMMENT ON TABLE public.payment_webhook_events IS
  'Idempotent log of signature-verified payment webhook events from Kawrie Pay.';

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_ref
  ON public.payment_webhook_events (kawrie_reference, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_payment
  ON public.payment_webhook_events (payment_record_id)
  WHERE payment_record_id IS NOT NULL;

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.payment_webhook_events TO service_role;
GRANT SELECT ON public.payment_webhook_events TO authenticated;

DROP POLICY IF EXISTS "payment_webhook_events_select_admin" ON public.payment_webhook_events;
CREATE POLICY "payment_webhook_events_select_admin"
  ON public.payment_webhook_events
  FOR SELECT
  TO authenticated
  USING (public.current_user_is_admin());

-- ----------------------------------------------------------------------------
-- 4. Eliminate Legacy Enrollment Access Leak While Preserving History
-- ----------------------------------------------------------------------------
-- Single-active-package authority: course access for approved learners is
-- governed strictly by their active, non-expired member_memberships package
-- (package_courses). Legacy rows in public.enrollments cannot grant course,
-- lesson, resource, video, assignment, assessment, or course-chat access
-- independently after package switching, suspension, or payment reversal.
CREATE OR REPLACE FUNCTION public.current_user_has_course_access(p_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND EXISTS (
        SELECT 1
        FROM public.courses c
        WHERE c.id = p_course_id
          AND c.is_published = true
          AND c.is_archived = false
          AND EXISTS (
            SELECT 1
            FROM public.member_memberships mm
            JOIN public.membership_packages mp ON mp.id = mm.package_id
            JOIN public.package_courses pc ON pc.package_id = mp.id
            WHERE mm.user_id = auth.uid()
              AND mm.status = 'active'
              AND (mm.expires_at IS NULL OR mm.expires_at > now())
              AND mp.is_active = true
              AND pc.course_id = c.id
          )
      )
    )
  );
$$;

-- Non-destructively revoke any stale active legacy enrollments that fall outside
-- the learner's currently active membership package (preserving all historical rows
-- and 'completed' / 'revoked' records).
CREATE OR REPLACE FUNCTION public.reconcile_enrollments_with_active_membership(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_pkg_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT mm.package_id
  INTO v_active_pkg_id
  FROM public.member_memberships mm
  JOIN public.membership_packages mp ON mp.id = mm.package_id
  WHERE mm.user_id = p_user_id
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
    AND mp.is_active = true
  ORDER BY mm.started_at DESC, mm.created_at DESC
  LIMIT 1;

  UPDATE public.enrollments e
  SET status = 'revoked'
  WHERE e.user_id = p_user_id
    AND e.status = 'active'
    AND (
      v_active_pkg_id IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM public.package_courses pc
        WHERE pc.package_id = v_active_pkg_id
          AND pc.course_id = e.course_id
      )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_fn_reconcile_enrollments_from_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.reconcile_enrollments_with_active_membership(NEW.user_id);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_reconcile_enrollments_from_membership ON public.member_memberships;
CREATE CONSTRAINT TRIGGER trg_reconcile_enrollments_from_membership
  AFTER INSERT OR UPDATE OF status, package_id, expires_at
  ON public.member_memberships
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_reconcile_enrollments_from_membership();

REVOKE ALL ON FUNCTION public.reconcile_enrollments_with_active_membership(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_fn_reconcile_enrollments_from_membership() FROM PUBLIC, anon, authenticated;

-- Non-destructive one-time reconciliation for any existing stale active enrollments
DO $$
DECLARE
  v_uid uuid;
BEGIN
  FOR v_uid IN
    SELECT DISTINCT e.user_id
    FROM public.enrollments e
    WHERE e.status = 'active'
  LOOP
    PERFORM public.reconcile_enrollments_with_active_membership(v_uid);
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Harden Existing Admin Functions Against Unpaid, Failed, or Reversed Access
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_verify_existing_payment_and_activate(
  p_payment_record_id uuid,
  p_verification_notes text DEFAULT '',
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS public.member_memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_payment public.payment_records%ROWTYPE;
  v_pkg public.membership_packages%ROWTYPE;
  v_notes_clean text := btrim(COALESCE(p_verification_notes, ''));
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify payments.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_payment.user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot verify payments for their own account.';
  END IF;

  IF v_payment.verification_status IN ('rejected', 'failed', 'reversed')
    OR v_payment.reversed_at IS NOT NULL
  THEN
    RAISE EXCEPTION 'Rejected, failed, or reversed payments cannot be activated.';
  END IF;

  IF upper(COALESCE(v_payment.currency, '')) <> 'UGX' THEN
    RAISE EXCEPTION 'Payment currency must be UGX.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = v_payment.package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package does not exist or is inactive.';
  END IF;

  IF v_payment.payment_method <> 'waiver' AND v_payment.amount_ugx < v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Payment amount (% UGX) is less than required package price (% UGX).',
      v_payment.amount_ugx, v_pkg.price_ugx;
  END IF;

  IF v_payment.verification_status <> 'verified' THEN
    UPDATE public.payment_records
    SET
      verification_status = 'verified',
      verified_by = v_actor_id,
      verified_at = now(),
      verification_notes = COALESCE(NULLIF(v_notes_clean, ''), verification_notes)
    WHERE id = v_payment.id;
  END IF;

  RETURN public.admin_assign_membership(
    v_payment.user_id,
    v_payment.package_id,
    COALESCE(NULLIF(v_notes_clean, ''), 'Existing payment verified and package activated.'),
    v_payment.id,
    v_payment.upgrade_request_id,
    p_expires_at
  );
END;
$$;

-- Strictly prevent restoring any paid membership unless a valid, verified,
-- unreversed UGX payment belongs to that learner and package and covers its price
CREATE OR REPLACE FUNCTION public.admin_set_individual_membership_status(
  p_user_id uuid,
  p_package_id uuid,
  p_next_status text,
  p_reason text DEFAULT ''
)
RETURNS public.member_memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_pkg public.membership_packages%ROWTYPE;
  v_target_membership public.member_memberships%ROWTYPE;
  v_linked_payment public.payment_records%ROWTYPE;
  v_other_active public.member_memberships%ROWTYPE;
  v_updated public.member_memberships%ROWTYPE;
  v_verified_payment_id uuid := NULL;
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_action text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may change membership status.';
  END IF;

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot alter memberships on their own account.';
  END IF;

  IF p_next_status NOT IN ('active', 'suspended', 'revoked') THEN
    RAISE EXCEPTION 'Target membership status must be active, suspended, or revoked.';
  END IF;

  IF p_next_status IN ('suspended', 'revoked') AND v_reason_clean = '' THEN
    RAISE EXCEPTION 'A reason is required when suspending or revoking a membership.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package does not exist.';
  END IF;

  SELECT *
  INTO v_target_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.package_id = p_package_id
  ORDER BY
    CASE WHEN mm.status = 'active' THEN 0 ELSE 1 END,
    mm.started_at DESC,
    mm.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_target_membership.id IS NULL THEN
    RAISE EXCEPTION 'No membership record exists for this learner and package.';
  END IF;

  IF p_next_status = 'active' THEN
    IF v_pkg.price_ugx > 0 THEN
      IF v_target_membership.payment_record_id IS NOT NULL THEN
        SELECT *
        INTO v_linked_payment
        FROM public.payment_records pr
        WHERE pr.id = v_target_membership.payment_record_id
        FOR SHARE;

        IF v_linked_payment.id IS NULL
          OR v_linked_payment.user_id <> p_user_id
          OR v_linked_payment.package_id <> p_package_id
        THEN
          RAISE EXCEPTION 'Linked payment record is missing or does not belong to this learner and package.';
        END IF;

        IF v_linked_payment.verification_status IN ('reversed', 'rejected', 'failed')
          OR v_linked_payment.reversed_at IS NOT NULL
        THEN
          RAISE EXCEPTION 'Cannot restore paid membership backed by a reversed, rejected, or failed payment.';
        END IF;

        IF v_linked_payment.verification_status <> 'verified' THEN
          RAISE EXCEPTION 'Cannot restore paid membership until its payment record is verified.';
        END IF;

        IF upper(COALESCE(v_linked_payment.currency, '')) <> 'UGX' THEN
          RAISE EXCEPTION 'Cannot restore paid membership: linked payment currency must be UGX.';
        END IF;

        IF v_linked_payment.payment_method <> 'waiver'
          AND v_linked_payment.amount_ugx < v_pkg.price_ugx
        THEN
          RAISE EXCEPTION 'Cannot restore paid membership: verified payment (% UGX) is less than package price (% UGX).',
            v_linked_payment.amount_ugx, v_pkg.price_ugx;
        END IF;

        v_verified_payment_id := v_linked_payment.id;
      ELSE
        SELECT pr.id
        INTO v_verified_payment_id
        FROM public.payment_records pr
        WHERE pr.user_id = p_user_id
          AND pr.package_id = p_package_id
          AND pr.verification_status = 'verified'
          AND pr.reversed_at IS NULL
          AND upper(COALESCE(pr.currency, '')) = 'UGX'
          AND (pr.payment_method = 'waiver' OR pr.amount_ugx >= v_pkg.price_ugx)
        ORDER BY pr.verified_at DESC NULLS LAST, pr.created_at DESC
        LIMIT 1
        FOR SHARE;
      END IF;

      IF v_verified_payment_id IS NULL THEN
        RAISE EXCEPTION 'Cannot restore paid membership (%): a valid, verified, unreversed UGX payment matching this learner, package, and full price (% UGX) is required.',
          v_pkg.name, v_pkg.price_ugx;
      END IF;
    ELSE
      v_verified_payment_id := v_target_membership.payment_record_id;
    END IF;

    IF v_target_membership.status = 'active' THEN
      RETURN v_target_membership;
    END IF;

    SELECT *
    INTO v_other_active
    FROM public.member_memberships mm
    WHERE mm.user_id = p_user_id
      AND mm.status = 'active'
      AND mm.id <> v_target_membership.id
    FOR UPDATE;

    IF v_other_active.id IS NOT NULL THEN
      UPDATE public.member_memberships
      SET status = 'superseded',
          ended_at = now()
      WHERE id = v_other_active.id;
    END IF;

    UPDATE public.member_memberships
    SET
      status = 'active',
      ended_at = NULL,
      source = 'restored',
      payment_record_id = v_verified_payment_id,
      assigned_by = v_actor_id,
      notes = CASE WHEN v_reason_clean <> '' THEN v_reason_clean ELSE notes END
    WHERE id = v_target_membership.id
    RETURNING * INTO v_updated;

    v_action := 'restored';
  ELSE
    IF v_target_membership.status = p_next_status THEN
      RETURN v_target_membership;
    END IF;

    UPDATE public.member_memberships
    SET
      status = p_next_status,
      ended_at = COALESCE(ended_at, now()),
      notes = v_reason_clean
    WHERE id = v_target_membership.id
    RETURNING * INTO v_updated;

    v_action := p_next_status;
  END IF;

  INSERT INTO public.membership_history (
    user_id,
    from_package_id,
    to_package_id,
    membership_id,
    payment_record_id,
    upgrade_request_id,
    action,
    actor_id,
    reason
  )
  VALUES (
    p_user_id,
    CASE WHEN p_next_status = 'active' THEN v_other_active.package_id ELSE p_package_id END,
    CASE WHEN p_next_status = 'active' THEN p_package_id ELSE NULL END,
    v_updated.id,
    v_updated.payment_record_id,
    v_updated.upgrade_request_id,
    v_action,
    v_actor_id,
    COALESCE(NULLIF(v_reason_clean, ''), 'Membership status updated by administrator.')
  );

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Invalidate Pending Kawrie Payments When Upgrade Request Is Closed
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_kawrie_payment_on_upgrade_request_close()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IN ('cancelled', 'rejected')
    AND OLD.status IN ('pending', 'payment_submitted')
  THEN
    UPDATE public.payment_records pr
    SET
      verification_status = 'rejected',
      provider_status = CASE
        WHEN NEW.status = 'cancelled' THEN 'cancelled'
        ELSE COALESCE(NULLIF(btrim(pr.provider_status), ''), 'rejected')
      END,
      failure_reason = CASE
        WHEN NEW.status = 'cancelled'
          THEN 'Checkout cancelled before payment verification.'
        ELSE COALESCE(NULLIF(btrim(NEW.admin_notes), ''), 'Upgrade request rejected.')
      END,
      verification_notes = CASE
        WHEN NEW.status = 'cancelled'
          THEN 'Invalidated automatically when learner or system cancelled the upgrade request.'
        ELSE COALESCE(NULLIF(btrim(NEW.admin_notes), ''), 'Invalidated when upgrade request was rejected.')
      END
    WHERE pr.upgrade_request_id = NEW.id
      AND pr.provider = 'kawrie'
      AND pr.verification_status = 'pending';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_kawrie_payment_on_upgrade_request_close ON public.upgrade_requests;
CREATE TRIGGER trg_sync_kawrie_payment_on_upgrade_request_close
  AFTER UPDATE OF status
  ON public.upgrade_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_kawrie_payment_on_upgrade_request_close();

REVOKE ALL ON FUNCTION public.sync_kawrie_payment_on_upgrade_request_close() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Transactional Kawrie Pay RPCs (service_role / Edge Function only)
-- ----------------------------------------------------------------------------

-- Defense-in-depth backend-only check complementing PostgreSQL REVOKE/GRANT ACLs
CREATE OR REPLACE FUNCTION public.is_kawrie_service_context()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claim_role text;
  v_claims_raw text;
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    RETURN false;
  END IF;

  v_claim_role := NULLIF(current_setting('request.jwt.claim.role', true), '');
  IF v_claim_role IS NULL THEN
    v_claims_raw := NULLIF(current_setting('request.jwt.claims', true), '');
    IF v_claims_raw IS NOT NULL THEN
      BEGIN
        v_claim_role := NULLIF(v_claims_raw::jsonb ->> 'role', '');
      EXCEPTION WHEN others THEN
        v_claim_role := NULL;
      END;
    END IF;
  END IF;

  -- Reject any PostgREST HTTP session unless the verified JWT role is strictly service_role
  IF session_user = 'authenticator' AND v_claim_role IS DISTINCT FROM 'service_role' THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- 7.1 Create pending upgrade request + pending payment record before calling Kawrie
CREATE OR REPLACE FUNCTION public.kawrie_create_pending_payment(
  p_user_id uuid,
  p_package_id uuid,
  p_payer_phone text,
  p_payer_name text,
  p_payment_method text,
  p_merchant_reference text,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_pkg public.membership_packages%ROWTYPE;
  v_active_pkg_id uuid;
  v_request_id uuid;
  v_payment public.payment_records%ROWTYPE;
  v_phone_clean text := btrim(COALESCE(p_payer_phone, ''));
  v_name_clean text := btrim(COALESCE(p_payer_name, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_ikey_clean text := btrim(COALESCE(p_idempotency_key, ''));
  v_method_clean text := CASE
    WHEN p_payment_method IN ('mtn_momo', 'airtel_money', 'kawrie_pay') THEN p_payment_method
    ELSE 'kawrie_pay'
  END;
BEGIN
  IF NOT public.is_kawrie_service_context() THEN
    RAISE EXCEPTION 'kawrie_create_pending_payment may only be executed by trusted backend services.';
  END IF;

  IF v_phone_clean !~ '^\+2567\d{8}$' THEN
    RAISE EXCEPTION 'Phone number must be a valid Ugandan E.164 mobile number (+2567XXXXXXXX).';
  END IF;

  IF char_length(v_mref_clean) < 6 OR char_length(v_mref_clean) > 120 THEN
    RAISE EXCEPTION 'Invalid merchant_reference length.';
  END IF;

  IF char_length(v_ikey_clean) < 6 OR char_length(v_ikey_clean) > 160 THEN
    RAISE EXCEPTION 'Invalid idempotency_key length.';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Learner profile not found.';
  END IF;

  IF v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved learners may initiate package payments.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Requested package does not exist or is inactive.';
  END IF;

  IF v_pkg.price_ugx IS NULL OR v_pkg.price_ugx <= 0 THEN
    RAISE EXCEPTION 'Kawrie Pay checkout is only available for paid packages.';
  END IF;

  SELECT mm.package_id
  INTO v_active_pkg_id
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
  LIMIT 1;

  IF v_active_pkg_id = p_package_id THEN
    RAISE EXCEPTION 'Your account already holds an active membership for %.', v_pkg.name;
  END IF;

  -- Close any prior open upgrade request so uq_upgrade_requests_one_open_per_user stays satisfied
  UPDATE public.upgrade_requests ur
  SET
    status = 'cancelled',
    admin_notes = CASE
      WHEN btrim(COALESCE(ur.admin_notes, '')) = ''
        THEN 'Superseded by new Kawrie Pay checkout attempt.'
      ELSE ur.admin_notes || ' | Superseded by new Kawrie Pay checkout attempt.'
    END
  WHERE ur.user_id = p_user_id
    AND ur.status IN ('pending', 'payment_submitted');

  -- Invalidate any still-pending Kawrie payment attempts so late webhooks cannot activate them
  UPDATE public.payment_records pr
  SET
    verification_status = 'rejected',
    provider_status = CASE
      WHEN btrim(COALESCE(pr.provider_status, '')) IN ('', 'initiating', 'pending')
        THEN 'superseded'
      ELSE pr.provider_status
    END,
    failure_reason = 'Superseded by a newer Kawrie Pay checkout attempt.',
    verification_notes = 'Superseded and invalidated by a newer Kawrie Pay checkout attempt.'
  WHERE pr.user_id = p_user_id
    AND pr.provider = 'kawrie'
    AND pr.verification_status = 'pending';

  INSERT INTO public.upgrade_requests (
    user_id,
    current_package_id,
    requested_package_id,
    quoted_price_ugx,
    status,
    preferred_contact,
    payment_channel,
    payment_reference,
    learner_note,
    admin_notes
  )
  VALUES (
    p_user_id,
    v_active_pkg_id,
    p_package_id,
    v_pkg.price_ugx,
    'payment_submitted',
    v_phone_clean,
    v_method_clean,
    v_mref_clean,
    'Mobile Money checkout initiated via Kawrie Pay (' || v_phone_clean || ').',
    ''
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.payment_records (
    user_id,
    package_id,
    upgrade_request_id,
    amount_ugx,
    currency,
    payment_method,
    external_reference,
    provider,
    merchant_reference,
    idempotency_key,
    provider_status,
    payer_name,
    payer_phone,
    paid_at,
    verification_status,
    verification_notes
  )
  VALUES (
    p_user_id,
    p_package_id,
    v_request_id,
    v_pkg.price_ugx,
    'UGX',
    v_method_clean,
    v_mref_clean,
    'kawrie',
    v_mref_clean,
    v_ikey_clean,
    'initiating',
    COALESCE(NULLIF(v_name_clean, ''), v_profile.full_name),
    v_phone_clean,
    now(),
    'pending',
    'Awaiting Kawrie Pay initiation confirmation.'
  )
  RETURNING * INTO v_payment;

  RETURN jsonb_build_object(
    'payment_record_id', v_payment.id,
    'upgrade_request_id', v_request_id,
    'amount_ugx', v_pkg.price_ugx,
    'currency', 'UGX',
    'package_id', v_pkg.id,
    'package_code', v_pkg.code,
    'package_name', v_pkg.name,
    'customer_name', COALESCE(NULLIF(v_name_clean, ''), v_profile.full_name),
    'merchant_reference', v_mref_clean
  );
END;
$$;

-- 7.2 Save returned kawrie_reference once Kawrie /v1/collect accepts the request
--     Safe & idempotent if an early webhook already attached/settled the row
CREATE OR REPLACE FUNCTION public.kawrie_attach_reference(
  p_payment_record_id uuid,
  p_kawrie_reference text,
  p_provider_status text DEFAULT 'pending',
  p_provider_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS public.payment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_kref_clean text := btrim(COALESCE(p_kawrie_reference, ''));
  v_existing public.payment_records%ROWTYPE;
  v_updated public.payment_records%ROWTYPE;
BEGIN
  IF NOT public.is_kawrie_service_context() THEN
    RAISE EXCEPTION 'kawrie_attach_reference may only be executed by trusted backend services.';
  END IF;

  IF char_length(v_kref_clean) < 2 OR char_length(v_kref_clean) > 160 THEN
    RAISE EXCEPTION 'Invalid kawrie_reference.';
  END IF;

  SELECT *
  INTO v_existing
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
    AND pr.provider = 'kawrie'
  FOR UPDATE;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'Kawrie payment record not found.';
  END IF;

  IF v_existing.kawrie_reference IS NOT NULL
    AND v_existing.kawrie_reference <> v_kref_clean
  THEN
    RAISE EXCEPTION 'Payment record % is already bound to a different Kawrie reference.',
      v_existing.id;
  END IF;

  -- If an early webhook/status check already settled this row, attach reference without
  -- clobbering terminal status, provider_status, provider_payload, or verification_notes.
  IF v_existing.verification_status <> 'pending' THEN
    UPDATE public.payment_records pr
    SET
      kawrie_reference = COALESCE(NULLIF(pr.kawrie_reference, ''), v_kref_clean),
      external_reference = COALESCE(NULLIF(pr.kawrie_reference, ''), v_kref_clean)
    WHERE pr.id = v_existing.id
    RETURNING * INTO v_updated;

    RETURN v_updated;
  END IF;

  UPDATE public.payment_records pr
  SET
    kawrie_reference = v_kref_clean,
    external_reference = v_kref_clean,
    provider_status = COALESCE(NULLIF(btrim(p_provider_status), ''), 'pending'),
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb),
    verification_notes = 'Mobile Money prompt sent via Kawrie Pay. Awaiting customer authorization and verification.'
  WHERE pr.id = v_existing.id
  RETURNING * INTO v_updated;

  IF v_updated.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET payment_reference = v_kref_clean
    WHERE ur.id = v_updated.upgrade_request_id
      AND ur.status IN ('pending', 'payment_submitted');
  END IF;

  RETURN v_updated;
END;
$$;

-- 7.3 Verify settled Kawrie collection and atomically activate package membership
DROP FUNCTION IF EXISTS public.kawrie_finalize_payment_and_activate(text, integer, text, text, jsonb, text);
CREATE OR REPLACE FUNCTION public.kawrie_finalize_payment_and_activate(
  p_kawrie_reference text,
  p_verified_amount_ugx integer,
  p_verified_currency text,
  p_provider_status text,
  p_provider_payload jsonb DEFAULT '{}'::jsonb,
  p_event_source text DEFAULT 'webhook',
  p_merchant_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_kref_clean text := btrim(COALESCE(p_kawrie_reference, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_currency_clean text := upper(btrim(COALESCE(p_verified_currency, '')));
  v_payment public.payment_records%ROWTYPE;
  v_upgrade_req public.upgrade_requests%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_pkg public.membership_packages%ROWTYPE;
  v_prev_membership public.member_memberships%ROWTYPE;
  v_existing_membership public.member_memberships%ROWTYPE;
  v_new_membership public.member_memberships%ROWTYPE;
  v_prev_pkg_price integer := 0;
  v_action text;
  v_note text;
BEGIN
  IF NOT public.is_kawrie_service_context() THEN
    RAISE EXCEPTION 'kawrie_finalize_payment_and_activate may only be executed by trusted backend services.';
  END IF;

  IF v_kref_clean = '' THEN
    RAISE EXCEPTION 'kawrie_reference is required.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'kawrie'
    AND (
      pr.kawrie_reference = v_kref_clean
      OR (
        pr.kawrie_reference IS NULL
        AND v_mref_clean <> ''
        AND pr.merchant_reference = v_mref_clean
      )
      OR (
        pr.kawrie_reference IS NULL
        AND pr.merchant_reference = v_kref_clean
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Pending Kawrie payment record not found for reference %.', v_kref_clean;
  END IF;

  IF v_payment.verification_status = 'reversed' OR v_payment.reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Payment % has been reversed and cannot activate membership.', v_kref_clean;
  END IF;

  IF v_payment.verification_status = 'rejected' THEN
    RAISE EXCEPTION 'Payment attempt % was cancelled, rejected, or superseded and cannot activate membership.', v_kref_clean;
  END IF;

  IF v_payment.verification_status = 'failed' THEN
    RAISE EXCEPTION 'Payment attempt % already failed or expired and cannot activate membership.', v_kref_clean;
  END IF;

  IF v_payment.verification_status = 'verified' THEN
    SELECT *
    INTO v_existing_membership
    FROM public.member_memberships mm
    WHERE mm.payment_record_id = v_payment.id
    ORDER BY mm.created_at DESC
    LIMIT 1;

    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'membership_id', v_existing_membership.id,
      'package_id', v_payment.package_id
    );
  END IF;

  -- Verify linked upgrade request is still eligible (prevents late payments on cancelled/superseded attempts)
  IF v_payment.upgrade_request_id IS NULL THEN
    RAISE EXCEPTION 'Kawrie payment % is missing an associated upgrade request and cannot activate membership.', v_kref_clean;
  END IF;

  SELECT *
  INTO v_upgrade_req
  FROM public.upgrade_requests ur
  WHERE ur.id = v_payment.upgrade_request_id
  FOR UPDATE;

  IF v_upgrade_req.id IS NULL THEN
    RAISE EXCEPTION 'Associated upgrade request for payment % no longer exists.', v_kref_clean;
  END IF;

  IF v_upgrade_req.user_id <> v_payment.user_id
    OR v_upgrade_req.requested_package_id <> v_payment.package_id
  THEN
    RAISE EXCEPTION 'Upgrade request does not match payment learner or target package.';
  END IF;

  IF v_upgrade_req.status NOT IN ('pending', 'payment_submitted') THEN
    RAISE EXCEPTION 'Upgrade request % is already % and can no longer activate membership.',
      v_upgrade_req.id, v_upgrade_req.status;
  END IF;

  -- Reject stale checkout attempts if a newer open or verified Kawrie attempt exists
  IF EXISTS (
    SELECT 1
    FROM public.payment_records newer
    WHERE newer.user_id = v_payment.user_id
      AND newer.provider = 'kawrie'
      AND newer.id <> v_payment.id
      AND newer.created_at > v_payment.created_at
      AND newer.verification_status IN ('pending', 'verified')
  ) THEN
    RAISE EXCEPTION 'Payment attempt % has been superseded by a newer checkout attempt.', v_kref_clean;
  END IF;

  IF v_currency_clean <> 'UGX' OR v_payment.currency <> 'UGX' THEN
    RAISE EXCEPTION 'Currency mismatch for Kawrie payment %: expected UGX, received %.',
      v_kref_clean, v_currency_clean;
  END IF;

  IF p_verified_amount_ugx IS NULL OR p_verified_amount_ugx <> v_payment.amount_ugx THEN
    RAISE EXCEPTION 'Amount mismatch for Kawrie payment %: expected % UGX, verified % UGX.',
      v_kref_clean, v_payment.amount_ugx, p_verified_amount_ugx;
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_payment.user_id
  FOR UPDATE;

  IF v_profile.id IS NULL OR v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Learner account is missing, suspended, or not approved.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = v_payment.package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package is missing or inactive.';
  END IF;

  IF p_verified_amount_ugx < v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Verified payment (% UGX) is below package price (% UGX).',
      p_verified_amount_ugx, v_pkg.price_ugx;
  END IF;

  v_note := format(
    'Verified via Kawrie Pay (%s). Ref: %s.',
    COALESCE(NULLIF(btrim(p_event_source), ''), 'backend'),
    v_kref_clean
  );

  UPDATE public.payment_records
  SET
    kawrie_reference = COALESCE(NULLIF(kawrie_reference, ''), v_kref_clean),
    external_reference = v_kref_clean,
    verification_status = 'verified',
    provider_status = COALESCE(NULLIF(btrim(p_provider_status), ''), 'completed'),
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb),
    paid_at = now(),
    verified_at = now(),
    failure_reason = '',
    verification_notes = v_note
  WHERE id = v_payment.id
  RETURNING * INTO v_payment;

  SELECT *
  INTO v_prev_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = v_payment.user_id
    AND mm.status = 'active'
  FOR UPDATE;

  IF v_prev_membership.id IS NOT NULL THEN
    IF v_prev_membership.package_id = v_payment.package_id
      AND v_prev_membership.payment_record_id = v_payment.id
    THEN
      RETURN jsonb_build_object(
        'ok', true,
        'already_processed', true,
        'payment_record_id', v_payment.id,
        'membership_id', v_prev_membership.id,
        'package_id', v_payment.package_id,
        'package_code', v_pkg.code
      );
    END IF;

    SELECT mp.price_ugx
    INTO v_prev_pkg_price
    FROM public.membership_packages mp
    WHERE mp.id = v_prev_membership.package_id;

    UPDATE public.member_memberships
    SET status = 'superseded',
        ended_at = now()
    WHERE id = v_prev_membership.id;
  END IF;

  IF v_prev_membership.id IS NULL THEN
    v_action := 'activated';
  ELSIF v_pkg.price_ugx > COALESCE(v_prev_pkg_price, 0) THEN
    v_action := 'upgraded';
  ELSIF v_pkg.price_ugx < COALESCE(v_prev_pkg_price, 0) THEN
    v_action := 'downgraded';
  ELSE
    v_action := 'reassigned';
  END IF;

  INSERT INTO public.member_memberships (
    user_id,
    package_id,
    status,
    source,
    assigned_by,
    payment_record_id,
    upgrade_request_id,
    notes,
    started_at,
    expires_at
  )
  VALUES (
    v_payment.user_id,
    v_payment.package_id,
    'active',
    'kawrie_payment',
    NULL,
    v_payment.id,
    v_payment.upgrade_request_id,
    v_note,
    now(),
    NULL
  )
  RETURNING * INTO v_new_membership;

  UPDATE public.upgrade_requests
  SET
    status = 'approved',
    payment_reference = v_kref_clean,
    admin_notes = v_note,
    reviewed_at = now()
  WHERE id = v_payment.upgrade_request_id;

  -- Immediately reconcile any stale active legacy enrollments against the new package
  PERFORM public.reconcile_enrollments_with_active_membership(v_payment.user_id);

  INSERT INTO public.membership_history (
    user_id,
    from_package_id,
    to_package_id,
    membership_id,
    payment_record_id,
    upgrade_request_id,
    action,
    actor_id,
    reason
  )
  VALUES (
    v_payment.user_id,
    v_prev_membership.package_id,
    v_payment.package_id,
    v_new_membership.id,
    v_payment.id,
    v_payment.upgrade_request_id,
    v_action,
    NULL,
    v_note
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_record_id', v_payment.id,
    'membership_id', v_new_membership.id,
    'package_id', v_payment.package_id,
    'package_code', v_pkg.code
  );
END;
$$;

-- 7.4 Record failed Kawrie collection without altering existing membership
DROP FUNCTION IF EXISTS public.kawrie_mark_payment_failed(text, text, text, jsonb);
CREATE OR REPLACE FUNCTION public.kawrie_mark_payment_failed(
  p_reference text,
  p_provider_status text DEFAULT 'failed',
  p_failure_reason text DEFAULT 'Collection failed.',
  p_provider_payload jsonb DEFAULT '{}'::jsonb,
  p_merchant_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ref_clean text := btrim(COALESCE(p_reference, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_reason_clean text := COALESCE(NULLIF(btrim(p_failure_reason), ''), 'Kawrie Pay collection failed.');
  v_payment public.payment_records%ROWTYPE;
BEGIN
  IF NOT public.is_kawrie_service_context() THEN
    RAISE EXCEPTION 'kawrie_mark_payment_failed may only be executed by trusted backend services.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'kawrie'
    AND (
      pr.kawrie_reference = v_ref_clean
      OR pr.id::text = v_ref_clean
      OR (
        pr.kawrie_reference IS NULL
        AND (
          pr.merchant_reference = v_ref_clean
          OR (v_mref_clean <> '' AND pr.merchant_reference = v_mref_clean)
        )
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Kawrie payment record not found for %.', v_ref_clean;
  END IF;

  IF v_payment.verification_status IN ('verified', 'reversed', 'rejected') THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status
    );
  END IF;

  IF v_payment.verification_status = 'failed' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status
    );
  END IF;

  UPDATE public.payment_records
  SET
    kawrie_reference = CASE
      WHEN kawrie_reference IS NULL AND v_ref_clean <> '' AND v_ref_clean <> id::text AND v_ref_clean <> COALESCE(merchant_reference, '')
        THEN v_ref_clean
      ELSE kawrie_reference
    END,
    external_reference = CASE
      WHEN kawrie_reference IS NULL AND v_ref_clean <> '' AND v_ref_clean <> id::text AND v_ref_clean <> COALESCE(merchant_reference, '')
        THEN v_ref_clean
      ELSE external_reference
    END,
    verification_status = 'failed',
    provider_status = COALESCE(NULLIF(btrim(p_provider_status), ''), 'failed'),
    failure_reason = v_reason_clean,
    verification_notes = v_reason_clean,
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb)
  WHERE id = v_payment.id;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET
      status = CASE WHEN ur.status IN ('pending', 'payment_submitted') THEN 'rejected' ELSE ur.status END,
      admin_notes = CASE WHEN ur.status IN ('pending', 'payment_submitted') THEN v_reason_clean ELSE ur.admin_notes END,
      reviewed_at = COALESCE(ur.reviewed_at, now())
    WHERE ur.id = v_payment.upgrade_request_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_record_id', v_payment.id,
    'verification_status', 'failed'
  );
END;
$$;

-- 7.5 Record reversed collection & safely revoke membership & active enrollments
DROP FUNCTION IF EXISTS public.kawrie_reverse_payment_and_revoke_membership(text, text, text, jsonb);
CREATE OR REPLACE FUNCTION public.kawrie_reverse_payment_and_revoke_membership(
  p_kawrie_reference text,
  p_provider_status text DEFAULT 'reversed',
  p_reversal_reason text DEFAULT 'Kawrie Pay collection reversed.',
  p_provider_payload jsonb DEFAULT '{}'::jsonb,
  p_merchant_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_kref_clean text := btrim(COALESCE(p_kawrie_reference, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_reason_clean text := COALESCE(NULLIF(btrim(p_reversal_reason), ''), 'Kawrie Pay collection reversed.');
  v_payment public.payment_records%ROWTYPE;
  v_active_membership public.member_memberships%ROWTYPE;
  v_revoked_id uuid := NULL;
BEGIN
  IF NOT public.is_kawrie_service_context() THEN
    RAISE EXCEPTION 'kawrie_reverse_payment_and_revoke_membership may only be executed by trusted backend services.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'kawrie'
    AND (
      pr.kawrie_reference = v_kref_clean
      OR (
        pr.kawrie_reference IS NULL
        AND (
          pr.merchant_reference = v_kref_clean
          OR (v_mref_clean <> '' AND pr.merchant_reference = v_mref_clean)
        )
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Kawrie payment record not found for %.', v_kref_clean;
  END IF;

  IF v_payment.verification_status = 'reversed' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'revoked_membership_id', NULL
    );
  END IF;

  UPDATE public.payment_records
  SET
    kawrie_reference = COALESCE(NULLIF(kawrie_reference, ''), v_kref_clean),
    external_reference = COALESCE(NULLIF(kawrie_reference, ''), v_kref_clean),
    verification_status = 'reversed',
    provider_status = COALESCE(NULLIF(btrim(p_provider_status), ''), 'reversed'),
    reversed_at = COALESCE(reversed_at, now()),
    failure_reason = v_reason_clean,
    verification_notes = 'Payment reversed: ' || v_reason_clean,
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb)
  WHERE id = v_payment.id;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET
      status = CASE WHEN ur.status = 'cancelled' THEN 'cancelled' ELSE 'rejected' END,
      admin_notes = 'Payment reversed: ' || v_reason_clean,
      reviewed_at = COALESCE(ur.reviewed_at, now())
    WHERE ur.id = v_payment.upgrade_request_id;
  END IF;

  -- Lock profile & check if the learner currently holds an active membership funded by this reversed payment
  PERFORM 1 FROM public.profiles p WHERE p.id = v_payment.user_id FOR UPDATE;

  SELECT *
  INTO v_active_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = v_payment.user_id
    AND mm.status = 'active'
    AND mm.payment_record_id = v_payment.id
  FOR UPDATE;

  IF v_active_membership.id IS NOT NULL THEN
    UPDATE public.member_memberships
    SET
      status = 'revoked',
      ended_at = now(),
      notes = 'Membership revoked automatically due to Kawrie Pay payment reversal: ' || v_reason_clean
    WHERE id = v_active_membership.id;

    v_revoked_id := v_active_membership.id;

    -- Ensure no legacy active course enrollments remain active after reversal
    PERFORM public.reconcile_enrollments_with_active_membership(v_payment.user_id);

    INSERT INTO public.membership_history (
      user_id,
      from_package_id,
      to_package_id,
      membership_id,
      payment_record_id,
      upgrade_request_id,
      action,
      actor_id,
      reason
    )
    VALUES (
      v_payment.user_id,
      v_active_membership.package_id,
      NULL,
      v_active_membership.id,
      v_payment.id,
      v_payment.upgrade_request_id,
      'revoked',
      NULL,
      'Automatic revocation following Kawrie Pay collection reversal: ' || v_reason_clean
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_record_id', v_payment.id,
    'revoked_membership_id', v_revoked_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Least-Privilege Function Grants (service_role only for Kawrie RPCs)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_kawrie_service_context() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kawrie_create_pending_payment(uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kawrie_attach_reference(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kawrie_finalize_payment_and_activate(text, integer, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kawrie_mark_payment_failed(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kawrie_reverse_payment_and_revoke_membership(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_kawrie_service_context() TO service_role;
GRANT EXECUTE ON FUNCTION public.kawrie_create_pending_payment(uuid, uuid, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.kawrie_attach_reference(uuid, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.kawrie_finalize_payment_and_activate(text, integer, text, text, jsonb, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.kawrie_mark_payment_failed(text, text, text, jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.kawrie_reverse_payment_and_revoke_membership(text, text, text, jsonb, text) TO service_role;

REVOKE ALL ON FUNCTION public.current_user_has_course_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_has_course_access(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_individual_membership_status(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_individual_membership_status(uuid, uuid, text, text) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 9. Realtime Publication for Live Checkout Status Feedback
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records REPLICA IDENTITY FULL;
ALTER TABLE public.upgrade_requests REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_records;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.upgrade_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

COMMIT;
