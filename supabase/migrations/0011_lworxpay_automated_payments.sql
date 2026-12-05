-- ============================================================================
-- DWAYZ Forex Academy — LworxPay Automated Mobile Money Payments
-- File: supabase/migrations/0011_lworxpay_automated_payments.sql
--
-- Depends on (already executed in production — DO NOT modify or re-run 0001-0010):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--   supabase/migrations/0005_independent_course_memberships.sql
--   supabase/migrations/0006_direct_admin_package_switch.sql
--   supabase/migrations/0007_open_resource_file_types.sql
--   supabase/migrations/0008_kawrie_pay_integration.sql
--   supabase/migrations/0009_manual_mobile_money_payments.sql
--   supabase/migrations/0010_harden_manual_payments.sql
--
-- Purpose:
--   1. Extend public.payment_records safely to support automated LworxPay
--      collections (`provider = 'lworxpay'`, `lworxpay_reference`, unique &
--      lookup indexes) while preserving 100% of manual MTN/Airtel workflows
--      and all historical Kawrie records.
--   2. Extend public.member_memberships.source to record `'lworxpay_payment'`.
--   3. Extend public.payment_webhook_events for LworxPay webhook auditing,
--      signature-payload hashing, and idempotent replay protection.
--   4. Extend public.member_notifications.event_type with `'payment_failed'`
--      and `'payment_reversed'` for real-time learner alerts.
--   5. Align payment verification triggers so pending/failed/rejected/cancelled
--      LworxPay attempts never receive premature `paid_at` timestamps and closed
--      upgrade requests immediately invalidate pending automated checkouts.
--   6. Provide backend-only (`service_role` + `is_lworxpay_service_context()`)
--      transactional RPCs for initiation, reference attachment, webhook
--      verification/activation, failure recording, and payment reversal.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend public.payment_records for LworxPay (Preserve Manual & Kawrie Data)
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS lworxpay_reference text;

ALTER TABLE public.payment_records
  DROP CONSTRAINT IF EXISTS payment_records_provider_check,
  DROP CONSTRAINT IF EXISTS chk_payment_records_provider,
  DROP CONSTRAINT IF EXISTS payment_records_payment_method_check,
  DROP CONSTRAINT IF EXISTS chk_payment_records_payment_method;

ALTER TABLE public.payment_records
  ADD CONSTRAINT chk_payment_records_provider
    CHECK (provider IN ('manual', 'kawrie', 'lworxpay')),
  ADD CONSTRAINT chk_payment_records_payment_method
    CHECK (
      payment_method IN (
        'mtn_momo',
        'airtel_money',
        'kawrie_pay',
        'lworxpay',
        'bank_transfer',
        'cash',
        'waiver',
        'other'
      )
    );

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_lworxpay_reference
  ON public.payment_records (lworxpay_reference)
  WHERE lworxpay_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_lworxpay_pending
  ON public.payment_records (user_id, created_at DESC)
  WHERE provider = 'lworxpay' AND verification_status = 'pending';

-- ----------------------------------------------------------------------------
-- 2. Extend public.member_memberships.source for LworxPay Activations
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
        'manual_payment',
        'kawrie_payment',
        'lworxpay_payment',
        'downgrade',
        'restored',
        'backfill'
      )
    );

-- ----------------------------------------------------------------------------
-- 3. Extend public.payment_webhook_events for Multi-Provider Webhook Auditing
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_webhook_events
  ADD COLUMN IF NOT EXISTS provider_reference text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS external_event_id text NOT NULL DEFAULT '';

-- Backfill provider_reference for existing historical Kawrie webhook rows
UPDATE public.payment_webhook_events
SET provider_reference = kawrie_reference
WHERE provider_reference = ''
  AND COALESCE(btrim(kawrie_reference), '') <> '';

ALTER TABLE public.payment_webhook_events
  ALTER COLUMN kawrie_reference SET DEFAULT '',
  ALTER COLUMN kawrie_reference DROP NOT NULL;

ALTER TABLE public.payment_webhook_events
  DROP CONSTRAINT IF EXISTS payment_webhook_events_provider_check,
  DROP CONSTRAINT IF EXISTS chk_payment_webhook_events_provider,
  DROP CONSTRAINT IF EXISTS payment_webhook_events_kawrie_reference_check,
  DROP CONSTRAINT IF EXISTS chk_payment_webhook_events_reference_present;

ALTER TABLE public.payment_webhook_events
  ADD CONSTRAINT chk_payment_webhook_events_provider
    CHECK (provider IN ('kawrie', 'lworxpay')),
  ADD CONSTRAINT chk_payment_webhook_events_reference_present
    CHECK (
      char_length(
        btrim(
          COALESCE(
            NULLIF(provider_reference, ''),
            NULLIF(kawrie_reference, ''),
            merchant_reference
          )
        )
      ) BETWEEN 2 AND 160
    );

CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_provider_ref
  ON public.payment_webhook_events (provider, provider_reference, received_at DESC)
  WHERE provider_reference <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_webhook_events_provider_event_id
  ON public.payment_webhook_events (provider, external_event_id)
  WHERE external_event_id <> '';

COMMENT ON TABLE public.payment_webhook_events IS
  'Idempotent audit log of signature-verified payment webhook events (historical Kawrie Pay and active LworxPay).';

-- ----------------------------------------------------------------------------
-- 4. Extend public.member_notifications.event_type for Automated Payment Events
-- ----------------------------------------------------------------------------
ALTER TABLE public.member_notifications
  DROP CONSTRAINT IF EXISTS member_notifications_event_type_check,
  DROP CONSTRAINT IF EXISTS chk_member_notifications_event_type;

ALTER TABLE public.member_notifications
  ADD CONSTRAINT chk_member_notifications_event_type
    CHECK (
      event_type IN (
        'payment_submitted',
        'payment_verified',
        'payment_rejected',
        'payment_flagged',
        'payment_cancelled',
        'payment_failed',
        'payment_reversed',
        'membership_activated'
      )
    );

-- ----------------------------------------------------------------------------
-- 5. Align Payment Verification & Upgrade-Close Triggers for LworxPay
-- ----------------------------------------------------------------------------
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

    IF NEW.verification_status = 'verified' THEN
      IF NEW.provider = 'manual'
        OR public.current_user_is_admin()
        OR public.is_privileged_db_context()
      THEN
        NEW.verified_by := COALESCE(NEW.verified_by, v_actor);
      ELSE
        NEW.verified_by := NULL;
      END IF;
      NEW.verified_at := COALESCE(NEW.verified_at, now());
      NEW.paid_at := COALESCE(NEW.paid_at, now());
      NEW.rejected_by := NULL;
      NEW.rejected_at := NULL;
    ELSE
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;

      IF NEW.provider = 'lworxpay'
        AND NEW.verification_status IN ('pending', 'rejected', 'cancelled', 'failed')
      THEN
        NEW.paid_at := NULL;
      ELSIF NEW.provider = 'manual'
        AND NEW.verification_status IN ('pending', 'rejected', 'cancelled', 'failed')
      THEN
        IF NEW.payment_method IN ('mtn_momo', 'airtel_money')
          OR NEW.verification_status <> 'pending'
          OR NOT (public.current_user_is_admin() OR public.is_privileged_db_context())
        THEN
          NEW.paid_at := NULL;
        END IF;
      END IF;

      IF NEW.verification_status = 'rejected' THEN
        NEW.rejected_by := COALESCE(NEW.rejected_by, v_actor);
        NEW.rejected_at := COALESCE(NEW.rejected_at, now());
      END IF;

      IF NEW.verification_status = 'cancelled' AND NEW.cancelled_at IS NULL THEN
        NEW.cancelled_at := now();
      END IF;

      IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
        NEW.reversed_at := now();
      END IF;
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      IF NEW.verification_status = 'verified' THEN
        IF NEW.provider = 'manual'
          OR public.current_user_is_admin()
          OR public.is_privileged_db_context()
        THEN
          NEW.verified_by := COALESCE(v_actor, NEW.verified_by);
        ELSE
          NEW.verified_by := NULL;
        END IF;
        NEW.verified_at := now();
        NEW.paid_at := COALESCE(NEW.paid_at, now());
        NEW.rejected_by := NULL;
        NEW.rejected_at := NULL;

      ELSIF NEW.verification_status IN ('reversed', 'failed') THEN
        IF OLD.verification_status = 'verified' THEN
          NEW.verified_by := OLD.verified_by;
          NEW.verified_at := COALESCE(OLD.verified_at, OLD.updated_at, OLD.created_at);
          NEW.paid_at := COALESCE(NEW.paid_at, OLD.paid_at);
        ELSE
          NEW.verified_by := NULL;
          NEW.verified_at := NULL;
          IF OLD.verification_status = 'pending' AND NEW.provider IN ('manual', 'lworxpay') THEN
            NEW.paid_at := NULL;
          END IF;
        END IF;

        IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
          NEW.reversed_at := now();
        END IF;

      ELSIF NEW.verification_status = 'rejected' THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        NEW.rejected_by := COALESCE(v_actor, NEW.rejected_by);
        NEW.rejected_at := COALESCE(NEW.rejected_at, now());
        IF OLD.verification_status = 'pending' AND NEW.provider IN ('manual', 'lworxpay') THEN
          NEW.paid_at := NULL;
        END IF;

      ELSIF NEW.verification_status = 'cancelled' THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        IF NEW.cancelled_at IS NULL THEN
          NEW.cancelled_at := now();
        END IF;
        IF OLD.verification_status = 'pending' AND NEW.provider IN ('manual', 'lworxpay') THEN
          NEW.paid_at := NULL;
        END IF;

      ELSIF NEW.verification_status = 'pending' THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        NEW.rejected_by := NULL;
        NEW.rejected_at := NULL;
        IF NEW.provider = 'lworxpay' THEN
          NEW.paid_at := NULL;
        ELSIF NEW.provider = 'manual'
          AND (
            NEW.payment_method IN ('mtn_momo', 'airtel_money')
            OR NOT (public.current_user_is_admin() OR public.is_privileged_db_context())
          )
        THEN
          NEW.paid_at := NULL;
        END IF;
      END IF;
    ELSE
      IF NEW.verification_status IN ('pending', 'rejected', 'cancelled') THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        IF NEW.provider = 'lworxpay'
          OR (NEW.provider = 'manual' AND NEW.payment_method IN ('mtn_momo', 'airtel_money'))
        THEN
          NEW.paid_at := NULL;
        END IF;
      ELSIF NEW.verification_status IN ('reversed', 'failed') THEN
        NEW.verified_by := OLD.verified_by;
        NEW.verified_at := OLD.verified_at;
        IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
          NEW.reversed_at := COALESCE(OLD.reversed_at, now());
        END IF;
      ELSE
        NEW.verified_at := COALESCE(NEW.verified_at, OLD.verified_at, now());
        NEW.paid_at := COALESCE(NEW.paid_at, OLD.paid_at, now());
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_payment_verification_metadata() FROM PUBLIC, anon, authenticated;

-- Extend existing trg_sync_kawrie_payment_on_upgrade_request_close function in place
-- so closing or cancelling an upgrade request invalidates pending LworxPay rows too.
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
      verification_status = CASE
        WHEN NEW.status = 'cancelled' AND pr.provider = 'lworxpay' THEN 'cancelled'
        ELSE 'rejected'
      END,
      cancelled_at = CASE
        WHEN NEW.status = 'cancelled' AND pr.provider = 'lworxpay'
          THEN COALESCE(pr.cancelled_at, now())
        ELSE pr.cancelled_at
      END,
      paid_at = NULL,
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
      AND pr.provider IN ('kawrie', 'lworxpay')
      AND pr.verification_status = 'pending';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_kawrie_payment_on_upgrade_request_close() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. Transactional LworxPay RPCs (service_role / Edge Function Only)
-- ----------------------------------------------------------------------------

-- Defense-in-depth backend-only guard complementing PostgreSQL REVOKE/GRANT ACLs
CREATE OR REPLACE FUNCTION public.is_lworxpay_service_context()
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

-- 6.1 Create pending upgrade request + pending LworxPay payment record
CREATE OR REPLACE FUNCTION public.lworxpay_create_pending_payment(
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
  v_method_clean text := lower(btrim(COALESCE(p_payment_method, '')));
  v_network_label text;
BEGIN
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'lworxpay_create_pending_payment may only be executed by trusted backend services.';
  END IF;

  IF v_method_clean NOT IN ('mtn_momo', 'airtel_money') THEN
    RAISE EXCEPTION 'LworxPay payment method must be mtn_momo or airtel_money.';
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

  -- Authoritative package pricing always comes from membership_packages
  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Requested package does not exist or is inactive.';
  END IF;

  IF upper(btrim(COALESCE(v_pkg.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Target membership package currency must be UGX.';
  END IF;

  IF v_pkg.price_ugx IS NULL OR v_pkg.price_ugx <= 0 THEN
    RAISE EXCEPTION 'LworxPay checkout is only available for paid packages.';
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

  -- Supersede any still-pending payment attempts (automated or manual) and open upgrade requests
  -- so uq_upgrade_requests_one_open_per_user stays satisfied and stale attempts cannot activate later.
  UPDATE public.upgrade_requests ur
  SET
    status = 'cancelled',
    admin_notes = CASE
      WHEN btrim(COALESCE(ur.admin_notes, '')) = ''
        THEN 'Superseded by new LworxPay mobile money checkout attempt.'
      ELSE ur.admin_notes || ' | Superseded by new LworxPay mobile money checkout attempt.'
    END
  WHERE ur.user_id = p_user_id
    AND ur.status IN ('pending', 'payment_submitted');

  UPDATE public.payment_records pr
  SET
    verification_status = 'cancelled',
    cancelled_at = COALESCE(pr.cancelled_at, now()),
    paid_at = NULL,
    review_flagged = false,
    provider_status = CASE
      WHEN btrim(COALESCE(pr.provider_status, '')) IN ('', 'initiating', 'pending', 'manual_pending')
        THEN 'superseded'
      ELSE pr.provider_status
    END,
    failure_reason = CASE
      WHEN pr.provider IN ('kawrie', 'lworxpay')
        THEN 'Superseded by a newer LworxPay checkout attempt.'
      ELSE pr.failure_reason
    END,
    verification_notes = 'Superseded by a newer LworxPay checkout attempt.'
  WHERE pr.user_id = p_user_id
    AND pr.verification_status = 'pending';

  v_network_label := CASE
    WHEN v_method_clean = 'mtn_momo' THEN 'MTN Mobile Money'
    ELSE 'Airtel Money'
  END;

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
    format('Automated %s checkout initiated via LworxPay (%s).', v_network_label, v_phone_clean),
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
    verification_notes,
    recorded_by
  )
  VALUES (
    p_user_id,
    p_package_id,
    v_request_id,
    v_pkg.price_ugx,
    'UGX',
    v_method_clean,
    v_mref_clean,
    'lworxpay',
    v_mref_clean,
    v_ikey_clean,
    'initiating',
    COALESCE(NULLIF(v_name_clean, ''), v_profile.full_name),
    v_phone_clean,
    NULL,
    'pending',
    format('Awaiting LworxPay %s payment prompt confirmation.', v_network_label),
    p_user_id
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
    'payment_method', v_method_clean,
    'payer_phone', v_phone_clean,
    'customer_name', COALESCE(NULLIF(v_name_clean, ''), v_profile.full_name),
    'merchant_reference', v_mref_clean
  );
END;
$$;

-- 6.2 Save returned lworxpay_reference once LworxPay accepts the payment request
--     Safe & idempotent if an early webhook already attached/settled the row
CREATE OR REPLACE FUNCTION public.lworxpay_attach_reference(
  p_payment_record_id uuid,
  p_lworxpay_reference text,
  p_provider_status text DEFAULT 'pending',
  p_provider_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS public.payment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lref_clean text := btrim(COALESCE(p_lworxpay_reference, ''));
  v_existing public.payment_records%ROWTYPE;
  v_updated public.payment_records%ROWTYPE;
BEGIN
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'lworxpay_attach_reference may only be executed by trusted backend services.';
  END IF;

  IF char_length(v_lref_clean) < 2 OR char_length(v_lref_clean) > 160 THEN
    RAISE EXCEPTION 'Invalid lworxpay_reference.';
  END IF;

  SELECT *
  INTO v_existing
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
    AND pr.provider = 'lworxpay'
  FOR UPDATE;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'LworxPay payment record not found.';
  END IF;

  IF v_existing.lworxpay_reference IS NOT NULL
    AND v_existing.lworxpay_reference <> v_lref_clean
  THEN
    RAISE EXCEPTION 'Payment record % is already bound to a different LworxPay reference.',
      v_existing.id;
  END IF;

  -- If an early webhook already settled or cancelled this row, attach reference without
  -- overwriting terminal status, paid_at, provider_status, or verification_notes.
  IF v_existing.verification_status <> 'pending' THEN
    UPDATE public.payment_records pr
    SET
      lworxpay_reference = COALESCE(NULLIF(pr.lworxpay_reference, ''), v_lref_clean),
      external_reference = left(COALESCE(NULLIF(pr.lworxpay_reference, ''), v_lref_clean), 120)
    WHERE pr.id = v_existing.id
    RETURNING * INTO v_updated;

    RETURN v_updated;
  END IF;

  UPDATE public.payment_records pr
  SET
    lworxpay_reference = v_lref_clean,
    external_reference = left(v_lref_clean, 120),
    provider_status = COALESCE(NULLIF(btrim(p_provider_status), ''), 'pending'),
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb),
    verification_notes = 'Mobile Money payment prompt sent via LworxPay. Awaiting customer PIN authorization.'
  WHERE pr.id = v_existing.id
  RETURNING * INTO v_updated;

  IF v_updated.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET payment_reference = v_lref_clean
    WHERE ur.id = v_updated.upgrade_request_id
      AND ur.status IN ('pending', 'payment_submitted');
  END IF;

  RETURN v_updated;
END;
$$;

-- 6.3 Verify confirmed LworxPay payment and atomically activate package membership
CREATE OR REPLACE FUNCTION public.lworxpay_finalize_payment_and_activate(
  p_lworxpay_reference text,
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
  v_lref_clean text := btrim(COALESCE(p_lworxpay_reference, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_status_clean text := lower(btrim(COALESCE(p_provider_status, '')));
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
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'lworxpay_finalize_payment_and_activate may only be executed by trusted backend services.';
  END IF;

  IF v_status_clean NOT IN ('completed', 'complete', 'paid', 'success', 'succeeded', 'settled', 'verified') THEN
    RAISE EXCEPTION 'Unsupported settlement status: %.', COALESCE(NULLIF(v_status_clean, ''), '<empty>');
  END IF;

  IF v_lref_clean = '' AND v_mref_clean = '' THEN
    RAISE EXCEPTION 'Either lworxpay_reference or merchant_reference is required.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'lworxpay'
    AND (
      (v_lref_clean <> '' AND pr.lworxpay_reference = v_lref_clean)
      OR (
        v_mref_clean <> ''
        AND (pr.merchant_reference = v_mref_clean OR pr.external_reference = v_mref_clean)
        AND (pr.lworxpay_reference IS NULL OR v_lref_clean = '' OR pr.lworxpay_reference = v_lref_clean)
      )
      OR (
        pr.lworxpay_reference IS NULL
        AND v_lref_clean <> ''
        AND pr.merchant_reference = v_lref_clean
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Pending LworxPay payment record not found for reference %.',
      COALESCE(NULLIF(v_lref_clean, ''), v_mref_clean);
  END IF;

  IF v_lref_clean = '' THEN
    v_lref_clean := COALESCE(NULLIF(v_payment.lworxpay_reference, ''), v_payment.merchant_reference);
  END IF;

  IF v_payment.verification_status = 'reversed' OR v_payment.reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Payment % has been reversed and cannot activate membership.', v_lref_clean;
  END IF;

  IF v_payment.verification_status IN ('rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Payment attempt % was cancelled, rejected, or superseded and cannot activate membership.', v_lref_clean;
  END IF;

  IF v_payment.verification_status = 'failed' THEN
    RAISE EXCEPTION 'Payment attempt % already failed or expired and cannot activate membership.', v_lref_clean;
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

  IF v_payment.upgrade_request_id IS NULL THEN
    RAISE EXCEPTION 'LworxPay payment % is missing an associated upgrade request and cannot activate membership.', v_lref_clean;
  END IF;

  SELECT *
  INTO v_upgrade_req
  FROM public.upgrade_requests ur
  WHERE ur.id = v_payment.upgrade_request_id
  FOR UPDATE;

  IF v_upgrade_req.id IS NULL THEN
    RAISE EXCEPTION 'Associated upgrade request for payment % no longer exists.', v_lref_clean;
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

  -- Reject stale checkout attempts if a newer open or verified LworxPay attempt exists
  IF EXISTS (
    SELECT 1
    FROM public.payment_records newer
    WHERE newer.user_id = v_payment.user_id
      AND newer.provider = 'lworxpay'
      AND newer.id <> v_payment.id
      AND newer.created_at > v_payment.created_at
      AND newer.verification_status IN ('pending', 'verified')
  ) THEN
    RAISE EXCEPTION 'Payment attempt % has been superseded by a newer checkout attempt.', v_lref_clean;
  END IF;

  IF v_currency_clean <> 'UGX' OR upper(btrim(COALESCE(v_payment.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Currency mismatch for LworxPay payment %: expected UGX, received %.',
      v_lref_clean, v_currency_clean;
  END IF;

  IF p_verified_amount_ugx IS NULL OR p_verified_amount_ugx <> v_payment.amount_ugx THEN
    RAISE EXCEPTION 'Amount mismatch for LworxPay payment %: expected % UGX, verified % UGX.',
      v_lref_clean, v_payment.amount_ugx, p_verified_amount_ugx;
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

  IF upper(btrim(COALESCE(v_pkg.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Target membership package currency must be UGX.';
  END IF;

  IF v_pkg.price_ugx IS NULL OR v_pkg.price_ugx <= 0 OR p_verified_amount_ugx <> v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Verified LworxPay amount (% UGX) must match active paid package price (% UGX) exactly.',
      p_verified_amount_ugx, COALESCE(v_pkg.price_ugx, 0);
  END IF;

  v_note := format(
    'Verified automatically via LworxPay (%s). Ref: %s.',
    COALESCE(NULLIF(btrim(p_event_source), ''), 'webhook'),
    v_lref_clean
  );

  UPDATE public.payment_records
  SET
    lworxpay_reference = COALESCE(NULLIF(lworxpay_reference, ''), v_lref_clean),
    external_reference = left(v_lref_clean, 120),
    verification_status = 'verified',
    provider_status = v_status_clean,
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb),
    paid_at = now(),
    verified_by = NULL,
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
    'lworxpay_payment',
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
    payment_reference = v_lref_clean,
    admin_notes = v_note,
    reviewed_at = now()
  WHERE id = v_payment.upgrade_request_id;

  -- Immediately revoke any legacy enrollments outside the newly activated package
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

  INSERT INTO public.member_notifications (
    user_id,
    category,
    event_type,
    title,
    body,
    related_payment_id,
    related_package_id
  )
  VALUES
    (
      v_payment.user_id,
      'payment',
      'payment_verified',
      format('%s Payment Confirmed', v_pkg.name),
      format(
        'Your automated LworxPay payment (Ref: %s, UGX %s) has been confirmed.',
        v_lref_clean,
        to_char(v_payment.amount_ugx, 'FM999,999,999')
      ),
      v_payment.id,
      v_pkg.id
    ),
    (
      v_payment.user_id,
      'membership',
      'membership_activated',
      format('%s Activated', v_pkg.name),
      format(
        'Your active DWAYZ package is now %s. Your lessons, resources, and exclusive package chat room are unlocked.',
        v_pkg.name
      ),
      v_payment.id,
      v_pkg.id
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

-- 6.4 Record failed/expired/cancelled LworxPay payment without altering active membership
CREATE OR REPLACE FUNCTION public.lworxpay_mark_payment_failed(
  p_reference text,
  p_provider_status text DEFAULT 'failed',
  p_failure_reason text DEFAULT 'LworxPay payment failed or expired.',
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
  v_status_clean text := lower(btrim(COALESCE(p_provider_status, '')));
  v_reason_clean text := COALESCE(NULLIF(btrim(p_failure_reason), ''), 'LworxPay payment did not complete.');
  v_next_status text;
  v_payment public.payment_records%ROWTYPE;
  v_pkg_name text;
BEGIN
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'lworxpay_mark_payment_failed may only be executed by trusted backend services.';
  END IF;

  IF v_status_clean NOT IN ('failed', 'cancelled', 'canceled', 'expired') THEN
    RAISE EXCEPTION 'Unsupported failure status: %.', COALESCE(NULLIF(v_status_clean, ''), '<empty>');
  END IF;

  v_next_status := CASE
    WHEN v_status_clean IN ('cancelled', 'canceled') THEN 'cancelled'
    ELSE 'failed'
  END;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'lworxpay'
    AND (
      (
        v_ref_clean <> ''
        AND (
          pr.lworxpay_reference = v_ref_clean
          OR pr.id::text = v_ref_clean
          OR (pr.lworxpay_reference IS NULL AND pr.merchant_reference = v_ref_clean)
        )
      )
      OR (
        v_mref_clean <> ''
        AND (pr.merchant_reference = v_mref_clean OR pr.external_reference = v_mref_clean)
        AND (pr.lworxpay_reference IS NULL OR v_ref_clean = '' OR pr.lworxpay_reference = v_ref_clean)
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'LworxPay payment record not found for %.',
      COALESCE(NULLIF(v_ref_clean, ''), v_mref_clean);
  END IF;

  IF v_payment.verification_status IN ('verified', 'reversed') THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status
    );
  END IF;

  IF v_payment.verification_status IN ('failed', 'cancelled', 'rejected') THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status
    );
  END IF;

  UPDATE public.payment_records
  SET
    lworxpay_reference = CASE
      WHEN lworxpay_reference IS NULL AND v_ref_clean <> '' AND v_ref_clean <> id::text AND v_ref_clean <> COALESCE(merchant_reference, '')
        THEN v_ref_clean
      ELSE lworxpay_reference
    END,
    external_reference = CASE
      WHEN lworxpay_reference IS NULL AND v_ref_clean <> '' AND v_ref_clean <> id::text AND v_ref_clean <> COALESCE(merchant_reference, '')
        THEN left(v_ref_clean, 120)
      ELSE external_reference
    END,
    verification_status = v_next_status,
    cancelled_at = CASE
      WHEN v_next_status = 'cancelled' THEN COALESCE(cancelled_at, now())
      ELSE cancelled_at
    END,
    paid_at = NULL,
    provider_status = v_status_clean,
    failure_reason = v_reason_clean,
    verification_notes = v_reason_clean,
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb)
  WHERE id = v_payment.id;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET
      status = CASE
        WHEN ur.status IN ('pending', 'payment_submitted')
          THEN CASE WHEN v_next_status = 'cancelled' THEN 'cancelled' ELSE 'rejected' END
        ELSE ur.status
      END,
      admin_notes = CASE WHEN ur.status IN ('pending', 'payment_submitted') THEN v_reason_clean ELSE ur.admin_notes END,
      reviewed_at = COALESCE(ur.reviewed_at, now())
    WHERE ur.id = v_payment.upgrade_request_id;
  END IF;

  SELECT mp.name INTO v_pkg_name
  FROM public.membership_packages mp
  WHERE mp.id = v_payment.package_id;

  INSERT INTO public.member_notifications (
    user_id,
    category,
    event_type,
    title,
    body,
    related_payment_id,
    related_package_id
  )
  VALUES (
    v_payment.user_id,
    'payment',
    CASE WHEN v_next_status = 'cancelled' THEN 'payment_cancelled' ELSE 'payment_failed' END,
    format('%s Payment Not Completed', COALESCE(v_pkg_name, 'Package')),
    format(
      'Your LworxPay payment attempt (Ref: %s) did not complete: %s',
      COALESCE(NULLIF(v_ref_clean, ''), COALESCE(v_payment.merchant_reference, v_payment.external_reference)),
      v_reason_clean
    ),
    v_payment.id,
    v_payment.package_id
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_record_id', v_payment.id,
    'verification_status', v_next_status
  );
END;
$$;

-- 6.5 Reversal is allowed only for a payment that was previously verified
CREATE OR REPLACE FUNCTION public.lworxpay_reverse_payment_and_revoke_membership(
  p_lworxpay_reference text,
  p_provider_status text DEFAULT 'refunded',
  p_reversal_reason text DEFAULT 'LworxPay collection reversed.',
  p_provider_payload jsonb DEFAULT '{}'::jsonb,
  p_merchant_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lref_clean text := btrim(COALESCE(p_lworxpay_reference, ''));
  v_mref_clean text := btrim(COALESCE(p_merchant_reference, ''));
  v_status_clean text := lower(btrim(COALESCE(p_provider_status, '')));
  v_reason_clean text := COALESCE(NULLIF(btrim(p_reversal_reason), ''), 'LworxPay collection reversed.');
  v_payment public.payment_records%ROWTYPE;
  v_active_membership public.member_memberships%ROWTYPE;
  v_pkg_name text;
  v_revoked_id uuid := NULL;
BEGIN
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'lworxpay_reverse_payment_and_revoke_membership may only be executed by trusted backend services.';
  END IF;

  IF v_status_clean NOT IN ('reversed', 'refunded') THEN
    RAISE EXCEPTION 'Unsupported reversal status: %.', COALESCE(NULLIF(v_status_clean, ''), '<empty>');
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.provider = 'lworxpay'
    AND (
      (v_lref_clean <> '' AND pr.lworxpay_reference = v_lref_clean)
      OR (
        v_mref_clean <> ''
        AND (pr.merchant_reference = v_mref_clean OR pr.external_reference = v_mref_clean)
        AND (pr.lworxpay_reference IS NULL OR v_lref_clean = '' OR pr.lworxpay_reference = v_lref_clean)
      )
      OR (
        pr.lworxpay_reference IS NULL
        AND v_lref_clean <> ''
        AND pr.merchant_reference = v_lref_clean
      )
    )
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'LworxPay payment record not found for %.',
      COALESCE(NULLIF(v_lref_clean, ''), v_mref_clean);
  END IF;

  IF v_lref_clean = '' THEN
    v_lref_clean := COALESCE(NULLIF(v_payment.lworxpay_reference, ''), v_payment.merchant_reference);
  END IF;

  IF v_payment.verification_status = 'reversed' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'revoked_membership_id', NULL
    );
  END IF;

  IF v_payment.verification_status <> 'verified' THEN
    RAISE EXCEPTION 'Only a previously verified payment can be reversed.';
  END IF;

  UPDATE public.payment_records
  SET
    lworxpay_reference = COALESCE(NULLIF(lworxpay_reference, ''), v_lref_clean),
    external_reference = left(COALESCE(NULLIF(lworxpay_reference, ''), v_lref_clean), 120),
    verification_status = 'reversed',
    provider_status = v_status_clean,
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
      notes = 'Membership revoked automatically due to LworxPay payment reversal: ' || v_reason_clean
    WHERE id = v_active_membership.id;

    v_revoked_id := v_active_membership.id;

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
      'Automatic revocation following LworxPay collection reversal: ' || v_reason_clean
    );
  END IF;

  SELECT mp.name INTO v_pkg_name
  FROM public.membership_packages mp
  WHERE mp.id = v_payment.package_id;

  INSERT INTO public.member_notifications (
    user_id,
    category,
    event_type,
    title,
    body,
    related_payment_id,
    related_package_id
  )
  VALUES (
    v_payment.user_id,
    'payment',
    'payment_reversed',
    format('%s Payment Reversed', COALESCE(v_pkg_name, 'Package')),
    format(
      'LworxPay payment (Ref: %s) was reversed: %s',
      v_lref_clean,
      v_reason_clean
    ),
    v_payment.id,
    v_payment.package_id
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'payment_record_id', v_payment.id,
    'revoked_membership_id', v_revoked_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Least-Privilege Function ACLs (service_role Only for LworxPay RPCs)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_lworxpay_service_context() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lworxpay_create_pending_payment(uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lworxpay_attach_reference(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lworxpay_finalize_payment_and_activate(text, integer, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lworxpay_mark_payment_failed(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lworxpay_reverse_payment_and_revoke_membership(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_lworxpay_service_context() TO service_role;
GRANT EXECUTE ON FUNCTION public.lworxpay_create_pending_payment(uuid, uuid, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lworxpay_attach_reference(uuid, text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.lworxpay_finalize_payment_and_activate(text, integer, text, text, jsonb, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lworxpay_mark_payment_failed(text, text, text, jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lworxpay_reverse_payment_and_revoke_membership(text, text, text, jsonb, text) TO service_role;

COMMIT;
