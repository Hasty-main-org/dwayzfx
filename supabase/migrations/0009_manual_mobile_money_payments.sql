-- ============================================================================
-- DWAYZ Forex Academy — Manual MTN & Airtel Merchant Mobile Money Payments
-- File: supabase/migrations/0009_manual_mobile_money_payments.sql
--
-- Depends on (already executed in production, DO NOT re-run 0001-0008):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--   supabase/migrations/0005_independent_course_memberships.sql
--   supabase/migrations/0006_direct_admin_package_switch.sql
--   supabase/migrations/0007_open_resource_file_types.sql
--   supabase/migrations/0008_kawrie_pay_integration.sql
--
-- Purpose:
--   1. Replace automated Kawrie Pay checkout with DWAYZ's manual MTN Mobile Money
--      and Airtel Money merchant payment system (no hardcoded merchant codes).
--   2. Add admin-managed public.payment_merchant_settings table.
--   3. Extend public.payment_records with flagging, rejection reason, learner note,
--      cancellation tracking, and per-network duplicate transaction ID protection.
--   4. Add public.member_notifications for in-platform learner payment and
--      membership activation notifications.
--   5. Retire automated Kawrie RPCs safely while preserving all historical payment,
--      membership, history, enrollment, and webhook audit records.
--   6. Provide hardened SECURITY DEFINER RPCs:
--      - submit_manual_mobile_money_payment
--      - cancel_own_pending_payment
--      - admin_approve_manual_payment
--      - admin_reject_manual_payment
--      - admin_flag_manual_payment
--      - admin_upsert_merchant_payment_setting
--      - hardened admin_verify_existing_payment_and_activate
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Admin-Managed Merchant Payment Settings (No Hardcoded Real Codes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_merchant_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network text NOT NULL UNIQUE
    CHECK (network IN ('mtn_momo', 'airtel_money')),
  display_name text NOT NULL
    CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 80),
  merchant_code text NOT NULL DEFAULT '',
  merchant_account_name text NOT NULL DEFAULT 'DWAYZ Forex Academy',
  instructions text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_payment_merchant_active_requires_code CHECK (
    is_active = false OR char_length(btrim(merchant_code)) >= 3
  )
);

COMMENT ON TABLE public.payment_merchant_settings IS
  'Administrator-configured MTN Mobile Money and Airtel Money merchant codes and payment instructions.';

CREATE TRIGGER trg_payment_merchant_settings_updated_at
  BEFORE UPDATE ON public.payment_merchant_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed blank inactive configuration placeholders only; administrators enter real merchant codes in the portal.
INSERT INTO public.payment_merchant_settings (
  network,
  display_name,
  merchant_code,
  merchant_account_name,
  instructions,
  is_active
)
VALUES
  (
    'mtn_momo',
    'MTN Mobile Money',
    '',
    'DWAYZ Forex Academy',
    'Dial *165*3# (MTN MoMo Pay), enter the DWAYZ MTN Merchant Code shown above, confirm the account name and exact UGX package amount, enter your PIN, then submit the Transaction ID from your MTN SMS confirmation.',
    false
  ),
  (
    'airtel_money',
    'Airtel Money',
    '',
    'DWAYZ Forex Academy',
    'Dial *185*9# (Airtel Money Merchant Pay), enter the DWAYZ Airtel Merchant Code shown above, confirm the account name and exact UGX package amount, enter your PIN, then submit the Transaction ID from your Airtel SMS confirmation.',
    false
  )
ON CONFLICT (network) DO NOTHING;

ALTER TABLE public.payment_merchant_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payment_merchant_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.payment_merchant_settings TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.payment_merchant_settings TO authenticated;

DROP POLICY IF EXISTS "payment_merchant_settings_select_admin" ON public.payment_merchant_settings;
CREATE POLICY "payment_merchant_settings_select_admin"
  ON public.payment_merchant_settings
  FOR SELECT
  TO authenticated
  USING (public.current_user_is_admin());

DROP POLICY IF EXISTS "payment_merchant_settings_select_approved_learner" ON public.payment_merchant_settings;
CREATE POLICY "payment_merchant_settings_select_approved_learner"
  ON public.payment_merchant_settings
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_approved()
    AND is_active = true
    AND char_length(btrim(merchant_code)) >= 3
  );

DROP POLICY IF EXISTS "payment_merchant_settings_insert_admin" ON public.payment_merchant_settings;
CREATE POLICY "payment_merchant_settings_insert_admin"
  ON public.payment_merchant_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

DROP POLICY IF EXISTS "payment_merchant_settings_update_admin" ON public.payment_merchant_settings;
CREATE POLICY "payment_merchant_settings_update_admin"
  ON public.payment_merchant_settings
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- ----------------------------------------------------------------------------
-- 2. Extend public.payment_records for Manual Merchant Verification & Audit
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS review_flagged boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flagged_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS flagged_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS flagged_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rejected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS learner_note text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE public.payment_records
  DROP CONSTRAINT IF EXISTS payment_records_verification_status_check,
  DROP CONSTRAINT IF EXISTS chk_payment_records_verification_status;

ALTER TABLE public.payment_records
  ADD CONSTRAINT chk_payment_records_verification_status
    CHECK (
      verification_status IN (
        'pending',
        'verified',
        'rejected',
        'cancelled',
        'failed',
        'reversed'
      )
    );

-- Prevent duplicate reuse of a pending or verified transaction ID on the same mobile money network,
-- while permitting identical transaction formats across MTN vs Airtel networks.
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_manual_network_txid
  ON public.payment_records (payment_method, upper(btrim(external_reference)))
  WHERE provider = 'manual'
    AND payment_method IN ('mtn_momo', 'airtel_money')
    AND verification_status IN ('pending', 'verified');

CREATE INDEX IF NOT EXISTS idx_payment_records_review_queue
  ON public.payment_records (verification_status, review_flagged, created_at DESC);

-- Extend member_memberships.source while keeping historical 'kawrie_payment' rows valid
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
        'downgrade',
        'restored',
        'backfill'
      )
    );

-- Keep verification metadata accurate across verified, rejected, cancelled, failed, reversed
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
      IF NEW.verification_status = 'rejected' THEN
        NEW.rejected_by := COALESCE(v_actor, NEW.rejected_by);
        NEW.rejected_at := COALESCE(NEW.rejected_at, now());
      END IF;
      IF NEW.verification_status = 'cancelled' AND NEW.cancelled_at IS NULL THEN
        NEW.cancelled_at := now();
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
-- 3. In-Platform Member Notifications Table (Learner Alerts & Audit)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.member_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'payment'
    CHECK (category IN ('payment', 'membership', 'account')),
  event_type text NOT NULL
    CHECK (
      event_type IN (
        'payment_submitted',
        'payment_verified',
        'payment_rejected',
        'payment_flagged',
        'payment_cancelled',
        'membership_activated'
      )
    ),
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  body text NOT NULL DEFAULT '',
  related_payment_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  related_package_id uuid REFERENCES public.membership_packages(id) ON DELETE SET NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_member_notifications_user_created
  ON public.member_notifications (user_id, is_read, created_at DESC);

CREATE TRIGGER trg_member_notifications_updated_at
  BEFORE UPDATE ON public.member_notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_member_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() OR public.current_user_is_admin() THEN
    RETURN NEW;
  END IF;

  IF OLD.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Cannot modify another learner''s notifications.';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.category IS DISTINCT FROM OLD.category
    OR NEW.event_type IS DISTINCT FROM OLD.event_type
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.body IS DISTINCT FROM OLD.body
    OR NEW.related_payment_id IS DISTINCT FROM OLD.related_payment_id
    OR NEW.related_package_id IS DISTINCT FROM OLD.related_package_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Learners may only mark their notifications as read.';
  END IF;

  IF NEW.is_read = true AND NEW.read_at IS NULL THEN
    NEW.read_at := now();
  ELSIF NEW.is_read = false THEN
    NEW.read_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_member_notification_update
  BEFORE UPDATE ON public.member_notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_member_notification_update();

ALTER TABLE public.member_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.member_notifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.member_notifications TO service_role;
GRANT SELECT, UPDATE ON public.member_notifications TO authenticated;

DROP POLICY IF EXISTS "member_notifications_select_own_or_admin" ON public.member_notifications;
CREATE POLICY "member_notifications_select_own_or_admin"
  ON public.member_notifications
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

DROP POLICY IF EXISTS "member_notifications_update_own_read" ON public.member_notifications;
CREATE POLICY "member_notifications_update_own_read"
  ON public.member_notifications
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Retire Automated Kawrie Pay RPCs Safely (Preserve Historical Audit Data)
-- ----------------------------------------------------------------------------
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
BEGIN
  RAISE EXCEPTION 'Automated Kawrie Pay integration is retired. Use manual MTN Mobile Money or Airtel Money submission instead.';
END;
$$;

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
BEGIN
  RAISE EXCEPTION 'Automated Kawrie Pay integration is retired.';
END;
$$;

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
BEGIN
  RAISE EXCEPTION 'Automated Kawrie Pay integration is retired.';
END;
$$;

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
BEGIN
  RAISE EXCEPTION 'Automated Kawrie Pay integration is retired.';
END;
$$;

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
BEGIN
  RAISE EXCEPTION 'Automated Kawrie Pay integration is retired.';
END;
$$;

REVOKE ALL ON FUNCTION public.is_kawrie_service_context() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kawrie_create_pending_payment(uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kawrie_attach_reference(uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kawrie_finalize_payment_and_activate(text, integer, text, text, jsonb, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kawrie_mark_payment_failed(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kawrie_reverse_payment_and_revoke_membership(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. Learner RPCs: Manual MTN / Airtel Submission & Cancellation
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_manual_mobile_money_payment(
  p_package_id uuid,
  p_payment_method text,
  p_transaction_id text,
  p_payer_phone text,
  p_learner_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_pkg public.membership_packages%ROWTYPE;
  v_merchant public.payment_merchant_settings%ROWTYPE;
  v_active_pkg_id uuid;
  v_method_clean text := lower(btrim(COALESCE(p_payment_method, '')));
  v_tx_clean text := upper(regexp_replace(btrim(COALESCE(p_transaction_id, '')), '\s+', '', 'g'));
  v_phone_raw text := regexp_replace(btrim(COALESCE(p_payer_phone, '')), '[\s\-()]', '', 'g');
  v_phone_clean text;
  v_note_clean text := btrim(COALESCE(p_learner_note, ''));
  v_dwayz_ref text;
  v_request_id uuid;
  v_payment public.payment_records%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a manual mobile money payment.';
  END IF;

  IF v_method_clean NOT IN ('mtn_momo', 'airtel_money') THEN
    RAISE EXCEPTION 'Select a supported mobile money network (MTN Mobile Money or Airtel Money).';
  END IF;

  -- Normalize Ugandan mobile numbers to +2567XXXXXXXX
  IF v_phone_raw ~ '^07\d{8}$' THEN
    v_phone_clean := '+256' || substr(v_phone_raw, 2);
  ELSIF v_phone_raw ~ '^2567\d{8}$' THEN
    v_phone_clean := '+' || v_phone_raw;
  ELSIF v_phone_raw ~ '^\+25607\d{8}$' THEN
    v_phone_clean := '+256' || substr(v_phone_raw, 6);
  ELSE
    v_phone_clean := v_phone_raw;
  END IF;

  IF v_phone_clean !~ '^\+2567\d{8}$' THEN
    RAISE EXCEPTION 'Enter a valid Ugandan mobile money number (+2567XXXXXXXX or 07XXXXXXXX).';
  END IF;

  IF char_length(v_tx_clean) < 4 OR char_length(v_tx_clean) > 80
    OR v_tx_clean !~ '^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$'
  THEN
    RAISE EXCEPTION 'Enter a valid mobile money Transaction ID from your SMS confirmation (4-80 alphanumeric characters).';
  END IF;

  -- Lock profile to serialize concurrent learner submissions & enforce approval status
  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Learner profile not found.';
  END IF;

  IF v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved learners may submit course upgrade payments.';
  END IF;

  -- Merchant code must be configured and active by an administrator
  SELECT *
  INTO v_merchant
  FROM public.payment_merchant_settings ms
  WHERE ms.network = v_method_clean
    AND ms.is_active = true
    AND char_length(btrim(ms.merchant_code)) >= 3
  FOR SHARE;

  IF v_merchant.id IS NULL THEN
    RAISE EXCEPTION 'Selected payment network (%) is not currently enabled by the administrator.',
      CASE WHEN v_method_clean = 'mtn_momo' THEN 'MTN Mobile Money' ELSE 'Airtel Money' END;
  END IF;

  -- Authoritative package lookup (amount ALWAYS comes from membership_packages.price_ugx)
  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Requested membership package does not exist or is inactive.';
  END IF;

  IF v_pkg.price_ugx IS NULL OR v_pkg.price_ugx <= 0 THEN
    RAISE EXCEPTION 'Payment submission is only required for paid packages.';
  END IF;

  SELECT mm.package_id
  INTO v_active_pkg_id
  FROM public.member_memberships mm
  WHERE mm.user_id = v_user_id
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
  LIMIT 1;

  IF v_active_pkg_id = p_package_id THEN
    RAISE EXCEPTION 'Your account already holds an active membership for %.', v_pkg.name;
  END IF;

  -- Enforce per-network duplicate transaction ID protection before mutating records
  IF EXISTS (
    SELECT 1
    FROM public.payment_records pr
    WHERE pr.provider = 'manual'
      AND pr.payment_method = v_method_clean
      AND upper(btrim(pr.external_reference)) = v_tx_clean
      AND pr.verification_status IN ('pending', 'verified')
  ) THEN
    RAISE EXCEPTION 'Transaction ID % has already been submitted or verified on %.',
      v_tx_clean, v_merchant.display_name;
  END IF;

  -- Supersede any prior open upgrade requests or unverified pending manual attempts
  -- without touching admin-protected review columns so guard_upgrade_request_workflow remains happy.
  UPDATE public.upgrade_requests ur
  SET status = 'cancelled'
  WHERE ur.user_id = v_user_id
    AND ur.status IN ('pending', 'payment_submitted');

  UPDATE public.payment_records pr
  SET
    verification_status = 'cancelled',
    cancelled_at = COALESCE(pr.cancelled_at, now()),
    review_flagged = false,
    provider_status = 'superseded',
    verification_notes = 'Superseded by newer manual mobile money payment submission.'
  WHERE pr.user_id = v_user_id
    AND pr.provider = 'manual'
    AND pr.verification_status = 'pending';

  v_dwayz_ref := 'DWAYZ-PAY-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.upgrade_requests (
    user_id,
    current_package_id,
    requested_package_id,
    quoted_price_ugx,
    status,
    preferred_contact,
    payment_channel,
    payment_reference,
    learner_note
  )
  VALUES (
    v_user_id,
    v_active_pkg_id,
    p_package_id,
    v_pkg.price_ugx,
    'payment_submitted',
    v_phone_clean,
    v_method_clean,
    v_tx_clean,
    v_note_clean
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
    provider_status,
    payer_name,
    payer_phone,
    learner_note,
    paid_at,
    verification_status,
    verification_notes,
    recorded_by
  )
  VALUES (
    v_user_id,
    p_package_id,
    v_request_id,
    v_pkg.price_ugx,
    'UGX',
    v_method_clean,
    v_tx_clean,
    'manual',
    v_dwayz_ref,
    'manual_pending',
    v_profile.full_name,
    v_phone_clean,
    v_note_clean,
    now(),
    'pending',
    format('Submitted for manual %s verification (Merchant Code: %s).', v_merchant.display_name, v_merchant.merchant_code),
    v_user_id
  )
  RETURNING * INTO v_payment;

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
    v_user_id,
    'payment',
    'payment_submitted',
    format('%s Payment Submitted — Pending Verification', v_pkg.name),
    format(
      'Payment reference %s (Transaction ID: %s via %s for UGX %s) has been submitted. An administrator will verify the incoming merchant payment before activating your package.',
      v_dwayz_ref,
      v_tx_clean,
      v_merchant.display_name,
      to_char(v_pkg.price_ugx, 'FM999,999,999')
    ),
    v_payment.id,
    p_package_id
  );

  RETURN jsonb_build_object(
    'ok', true,
    'payment_record_id', v_payment.id,
    'upgrade_request_id', v_request_id,
    'payment_reference', v_dwayz_ref,
    'transaction_id', v_tx_clean,
    'amount_ugx', v_pkg.price_ugx,
    'currency', 'UGX',
    'package_id', v_pkg.id,
    'package_code', v_pkg.code,
    'package_name', v_pkg.name,
    'payment_method', v_method_clean,
    'merchant_code', v_merchant.merchant_code,
    'merchant_account_name', v_merchant.merchant_account_name,
    'verification_status', 'pending'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_own_pending_payment(
  p_payment_record_id uuid
)
RETURNS public.payment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_payment public.payment_records%ROWTYPE;
  v_updated public.payment_records%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_payment.user_id <> v_user_id THEN
    RAISE EXCEPTION 'You may only cancel your own pending payments.';
  END IF;

  IF v_payment.verification_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payments can be cancelled.';
  END IF;

  UPDATE public.payment_records pr
  SET
    verification_status = 'cancelled',
    cancelled_at = now(),
    review_flagged = false,
    provider_status = 'cancelled',
    verification_notes = 'Cancelled by learner before administrator verification.'
  WHERE pr.id = v_payment.id
  RETURNING * INTO v_updated;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET status = 'cancelled'
    WHERE ur.id = v_payment.upgrade_request_id
      AND ur.user_id = v_user_id
      AND ur.status IN ('pending', 'payment_submitted');
  END IF;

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
    v_user_id,
    'payment',
    'payment_cancelled',
    'Pending Payment Submission Cancelled',
    format('You cancelled payment reference %s before verification.', COALESCE(v_payment.merchant_reference, v_payment.external_reference)),
    v_payment.id,
    v_payment.package_id
  );

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Administrator Payment Verification & Merchant Management RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_upsert_merchant_payment_setting(
  p_network text,
  p_display_name text,
  p_merchant_code text,
  p_merchant_account_name text,
  p_instructions text,
  p_is_active boolean
)
RETURNS public.payment_merchant_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_network_clean text := lower(btrim(COALESCE(p_network, '')));
  v_name_clean text := btrim(COALESCE(p_display_name, ''));
  v_code_clean text := btrim(COALESCE(p_merchant_code, ''));
  v_acct_clean text := COALESCE(NULLIF(btrim(COALESCE(p_merchant_account_name, '')), ''), 'DWAYZ Forex Academy');
  v_instr_clean text := btrim(COALESCE(p_instructions, ''));
  v_row public.payment_merchant_settings%ROWTYPE;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may configure merchant payment settings.';
  END IF;

  IF v_network_clean NOT IN ('mtn_momo', 'airtel_money') THEN
    RAISE EXCEPTION 'Merchant network must be mtn_momo or airtel_money.';
  END IF;

  IF char_length(v_name_clean) < 2 OR char_length(v_name_clean) > 80 THEN
    RAISE EXCEPTION 'Display name must be between 2 and 80 characters.';
  END IF;

  IF COALESCE(p_is_active, false) = true AND char_length(v_code_clean) < 3 THEN
    RAISE EXCEPTION 'Enter a valid merchant code (at least 3 characters) before activating %.', v_name_clean;
  END IF;

  INSERT INTO public.payment_merchant_settings (
    network,
    display_name,
    merchant_code,
    merchant_account_name,
    instructions,
    is_active,
    updated_by
  )
  VALUES (
    v_network_clean,
    v_name_clean,
    v_code_clean,
    v_acct_clean,
    v_instr_clean,
    COALESCE(p_is_active, false),
    v_actor_id
  )
  ON CONFLICT (network) DO UPDATE
  SET
    display_name = EXCLUDED.display_name,
    merchant_code = EXCLUDED.merchant_code,
    merchant_account_name = EXCLUDED.merchant_account_name,
    instructions = EXCLUDED.instructions,
    is_active = EXCLUDED.is_active,
    updated_by = v_actor_id,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_approve_manual_payment(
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
  v_profile public.profiles%ROWTYPE;
  v_membership public.member_memberships%ROWTYPE;
  v_notes_clean text := btrim(COALESCE(p_verification_notes, ''));
  v_reason_final text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify and approve payments.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_actor_id IS NOT NULL AND v_payment.user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot approve or verify their own payments.';
  END IF;

  IF v_payment.verification_status = 'verified' THEN
    RAISE EXCEPTION 'This payment has already been verified and processed.';
  END IF;

  IF v_payment.verification_status IN ('rejected', 'cancelled', 'failed', 'reversed')
    OR v_payment.reversed_at IS NOT NULL
  THEN
    RAISE EXCEPTION 'Rejected, cancelled, failed, or reversed payments cannot be approved.';
  END IF;

  IF v_payment.verification_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payments can be approved.';
  END IF;

  IF upper(COALESCE(v_payment.currency, '')) <> 'UGX' THEN
    RAISE EXCEPTION 'Payment currency must be UGX.';
  END IF;

  -- Lock learner profile and verify account approval (never auto-approve pending accounts)
  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_payment.user_id
  FOR UPDATE;

  IF v_profile.id IS NULL OR v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Learner account must be approved before a paid package membership can be activated.';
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
    RAISE EXCEPTION 'Payment amount (% UGX) is below required package price (% UGX).',
      v_payment.amount_ugx, v_pkg.price_ugx;
  END IF;

  -- Prevent duplicate verified transaction ID reuse on the same network
  IF v_payment.provider = 'manual'
    AND v_payment.payment_method IN ('mtn_momo', 'airtel_money')
    AND EXISTS (
      SELECT 1
      FROM public.payment_records other
      WHERE other.id <> v_payment.id
        AND other.provider = 'manual'
        AND other.payment_method = v_payment.payment_method
        AND upper(btrim(other.external_reference)) = upper(btrim(v_payment.external_reference))
        AND other.verification_status = 'verified'
    )
  THEN
    RAISE EXCEPTION 'Duplicate Transaction ID % has already been verified on another payment record.',
      v_payment.external_reference;
  END IF;

  v_reason_final := COALESCE(
    NULLIF(v_notes_clean, ''),
    format('Verified incoming mobile money payment (TX ID: %s).', v_payment.external_reference)
  );

  UPDATE public.payment_records
  SET
    verification_status = 'verified',
    verified_by = v_actor_id,
    verified_at = now(),
    review_flagged = false,
    provider_status = 'verified',
    verification_notes = v_reason_final
  WHERE id = v_payment.id;

  -- Atomically supersede prior active membership, activate target package, reconcile
  -- legacy enrollments, update upgrade_request -> 'approved', and append membership_history.
  -- Any exception here rolls back the entire transaction including payment verification.
  v_membership := public.admin_assign_membership(
    v_payment.user_id,
    v_payment.package_id,
    v_reason_final,
    v_payment.id,
    v_payment.upgrade_request_id,
    p_expires_at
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
      format('%s Payment Verified', v_pkg.name),
      format(
        'Your %s payment (Transaction ID: %s, UGX %s) has been verified by DWAYZ Finance.',
        v_pkg.name,
        v_payment.external_reference,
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

  RETURN v_membership;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reject_manual_payment(
  p_payment_record_id uuid,
  p_reason text
)
RETURNS public.payment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_payment public.payment_records%ROWTYPE;
  v_updated public.payment_records%ROWTYPE;
  v_pkg_name text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may reject payments.';
  END IF;

  IF v_reason_clean = '' THEN
    RAISE EXCEPTION 'A clear rejection reason is required.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_actor_id IS NOT NULL AND v_payment.user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot review their own payment submissions.';
  END IF;

  IF v_payment.verification_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payments can be rejected (current status: %).', v_payment.verification_status;
  END IF;

  SELECT mp.name INTO v_pkg_name FROM public.membership_packages mp WHERE mp.id = v_payment.package_id;

  UPDATE public.payment_records pr
  SET
    verification_status = 'rejected',
    rejection_reason = v_reason_clean,
    rejected_by = v_actor_id,
    rejected_at = now(),
    verified_by = v_actor_id,
    verified_at = now(),
    review_flagged = false,
    provider_status = 'rejected',
    verification_notes = v_reason_clean
  WHERE pr.id = v_payment.id
  RETURNING * INTO v_updated;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET
      status = 'rejected',
      admin_notes = v_reason_clean,
      reviewed_by = v_actor_id,
      reviewed_at = now()
    WHERE ur.id = v_payment.upgrade_request_id
      AND ur.status IN ('pending', 'payment_submitted');
  END IF;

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
    'payment_rejected',
    format('%s Payment Rejected', COALESCE(v_pkg_name, 'Package')),
    format(
      'Payment submission (TX ID: %s) could not be verified: %s',
      v_payment.external_reference,
      v_reason_clean
    ),
    v_payment.id,
    v_payment.package_id
  );

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_flag_manual_payment(
  p_payment_record_id uuid,
  p_reason text
)
RETURNS public.payment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_payment public.payment_records%ROWTYPE;
  v_updated public.payment_records%ROWTYPE;
  v_pkg_name text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may flag payments for review.';
  END IF;

  IF v_reason_clean = '' THEN
    RAISE EXCEPTION 'Provide a note explaining why this payment is flagged for further review.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.payment_records pr
  WHERE pr.id = p_payment_record_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment record not found.';
  END IF;

  IF v_actor_id IS NOT NULL AND v_payment.user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot review their own payment submissions.';
  END IF;

  IF v_payment.verification_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payments can be flagged for further review.';
  END IF;

  SELECT mp.name INTO v_pkg_name FROM public.membership_packages mp WHERE mp.id = v_payment.package_id;

  UPDATE public.payment_records pr
  SET
    review_flagged = true,
    flagged_reason = v_reason_clean,
    flagged_by = v_actor_id,
    flagged_at = now(),
    provider_status = 'flagged_for_review',
    verification_notes = v_reason_clean
  WHERE pr.id = v_payment.id
  RETURNING * INTO v_updated;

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
    'payment_flagged',
    format('%s Payment Flagged for Additional Review', COALESCE(v_pkg_name, 'Package')),
    format(
      'Administrator note for TX ID %s: %s',
      v_payment.external_reference,
      v_reason_clean
    ),
    v_payment.id,
    v_payment.package_id
  );

  RETURN v_updated;
END;
$$;

-- Keep legacy admin_verify_existing_payment_and_activate aligned with strict double-approval protection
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
BEGIN
  RETURN public.admin_approve_manual_payment(
    p_payment_record_id,
    p_verification_notes,
    p_expires_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Least-Privilege Function ACLs & Realtime Enrollment
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.guard_member_notification_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_own_pending_payment(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_upsert_merchant_payment_setting(text, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_reject_manual_payment(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_flag_manual_payment(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_own_pending_payment(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_upsert_merchant_payment_setting(text, text, text, text, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reject_manual_payment(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_flag_manual_payment(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) TO authenticated, service_role;

ALTER TABLE public.payment_merchant_settings REPLICA IDENTITY FULL;
ALTER TABLE public.member_notifications REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_merchant_settings;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.member_notifications;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

COMMIT;
