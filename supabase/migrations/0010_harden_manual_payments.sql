-- ============================================================================
-- DWAYZ Forex Academy — Harden Manual Mobile Money Payments & Privacy
-- File: supabase/migrations/0010_harden_manual_payments.sql
--
-- Depends on (already executed in production — DO NOT modify or re-run 0001-0009):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--   supabase/migrations/0005_independent_course_memberships.sql
--   supabase/migrations/0006_direct_admin_package_switch.sql
--   supabase/migrations/0007_open_resource_file_types.sql
--   supabase/migrations/0008_kawrie_pay_integration.sql
--   supabase/migrations/0009_manual_mobile_money_payments.sql
--
-- Purpose:
--   1. Payment timestamps:
--      - Allow payment_records.paid_at to be NULL (drop NOT NULL and DEFAULT now()).
--      - Keep paid_at = NULL when a learner submits a payment.
--      - Populate paid_at only when an administrator successfully verifies a payment,
--        distinct from verified_at (verification timestamp).
--   2. Exact payment validation in admin_approve_manual_payment():
--      - Require provider = 'manual' and payment_method IN ('mtn_momo', 'airtel_money').
--      - Require currency = 'UGX' and exact equality amount_ugx = package.price_ugx.
--      - Reject invalid/inactive packages, unapproved learners, invalid TX IDs,
--        and self-approval while preserving atomic payment + membership activation.
--   3. Transaction ID protection:
--      - Prevent reuse of submitted MTN/Airtel transaction IDs across ALL
--        verification statuses (including rejected and cancelled) using
--        (payment_method, upper(btrim(external_reference))) where
--        provider = 'manual' AND payment_method IN ('mtn_momo', 'airtel_money').
--      - Leave historical provider = 'kawrie' records untouched.
--   4. Correct audit metadata:
--      - Ensure verified_by / verified_at represent successful verification only.
--      - Ensure rejections populate rejected_by / rejected_at only (never verified_*).
--      - Ensure failed, cancelled, pending, and reversed records are not marked verified.
--      - Update sync_payment_verification_metadata() in place without recreating
--        the existing trg_sync_payment_verification_metadata trigger.
--   5. Membership source:
--      - Record source = 'manual_payment' on memberships activated via manual
--        mobile-money verification, while preserving existing source behavior for
--        admin assignments, upgrades, downgrades, default memberships, and waivers.
--      - Preserve all historical member_memberships records untouched.
--   6. Merchant settings & privacy:
--      - Restrict payment_merchant_settings table RLS strictly to administrators.
--      - Expose active learner payment instructions exclusively via a narrow
--        SECURITY DEFINER RPC: get_active_manual_payment_instructions().
--      - Stop exposing merchant codes in payment_records.verification_notes or
--        submission receipts, and sanitize any previously stored notes.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Nullable paid_at (NULL until successful admin verification)
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records
  ALTER COLUMN paid_at DROP DEFAULT,
  ALTER COLUMN paid_at DROP NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Non-destructive cleanup of unverified metadata & leaked merchant notes
--    (Preserves historical Kawrie records, verified payments, and memberships)
-- ----------------------------------------------------------------------------
-- Backfill rejected_by / rejected_at if an earlier rejection under 0009 only wrote verified_*
UPDATE public.payment_records
SET
  rejected_by = COALESCE(rejected_by, verified_by),
  rejected_at = COALESCE(rejected_at, verified_at, updated_at, created_at)
WHERE verification_status = 'rejected'
  AND (rejected_by IS NULL OR rejected_at IS NULL);

-- Clear verified_by / verified_at on records that were never verified.
-- Always clear pending/rejected/cancelled; for failed/reversed, preserve historical
-- verification proof if the payment had genuinely activated a membership record.
UPDATE public.payment_records pr
SET
  verified_by = NULL,
  verified_at = NULL
WHERE (pr.verified_by IS NOT NULL OR pr.verified_at IS NOT NULL)
  AND (
    pr.verification_status IN ('pending', 'rejected', 'cancelled')
    OR (
      pr.verification_status IN ('failed', 'reversed')
      AND NOT EXISTS (
        SELECT 1
        FROM public.member_memberships mm
        WHERE mm.payment_record_id = pr.id
      )
    )
  );

-- Ensure unverified manual submissions do not retain a premature submission-time paid_at
UPDATE public.payment_records
SET paid_at = NULL
WHERE provider = 'manual'
  AND verification_status IN ('pending', 'rejected', 'cancelled', 'failed')
  AND paid_at IS NOT NULL;

-- Scrub merchant code strings previously embedded into verification_notes by 0009
UPDATE public.payment_records
SET verification_notes = btrim(
  regexp_replace(verification_notes, '\s*\(Merchant Code:\s*[^)]*\)', '', 'gi')
)
WHERE provider = 'manual'
  AND verification_notes ~* '\(Merchant Code:\s*[^)]*\)';

-- ----------------------------------------------------------------------------
-- 3. Harden Transaction ID Uniqueness Across ALL Manual Statuses
--    (Blocks reuse even after rejection or cancellation; Kawrie unaffected)
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.uq_payment_records_manual_network_txid;

CREATE UNIQUE INDEX uq_payment_records_manual_network_txid
  ON public.payment_records (payment_method, upper(btrim(external_reference)))
  WHERE provider = 'manual'
    AND payment_method IN ('mtn_momo', 'airtel_money');

-- ----------------------------------------------------------------------------
-- 4. Fix Audit Metadata Trigger Function (Do NOT recreate existing trigger)
--    Existing trigger: trg_sync_payment_verification_metadata (from 0003)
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
      -- Any newly inserted non-verified payment has never been verified
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;

      IF NEW.provider = 'manual'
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
          -- Preserve truthful historical verification audit trail when a verified payment is reversed/failed
          NEW.verified_by := OLD.verified_by;
          NEW.verified_at := COALESCE(OLD.verified_at, OLD.updated_at, OLD.created_at);
          NEW.paid_at := COALESCE(NEW.paid_at, OLD.paid_at);
        ELSE
          -- Never falsely mark an unverified payment as verified
          NEW.verified_by := NULL;
          NEW.verified_at := NULL;
          IF OLD.verification_status = 'pending' AND NEW.provider = 'manual' THEN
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
        IF OLD.verification_status = 'pending' AND NEW.provider = 'manual' THEN
          NEW.paid_at := NULL;
        END IF;

      ELSIF NEW.verification_status = 'cancelled' THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        IF NEW.cancelled_at IS NULL THEN
          NEW.cancelled_at := now();
        END IF;
        IF OLD.verification_status = 'pending' AND NEW.provider = 'manual' THEN
          NEW.paid_at := NULL;
        END IF;

      ELSIF NEW.verification_status = 'pending' THEN
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
        NEW.rejected_by := NULL;
        NEW.rejected_at := NULL;
        IF NEW.provider = 'manual'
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
        IF NEW.provider = 'manual' AND NEW.payment_method IN ('mtn_momo', 'airtel_money') THEN
          NEW.paid_at := NULL;
        END IF;
      ELSIF NEW.verification_status IN ('reversed', 'failed') THEN
        -- Keep prior verification proof immutable on subsequent metadata edits
        NEW.verified_by := OLD.verified_by;
        NEW.verified_at := OLD.verified_at;
        IF NEW.verification_status = 'reversed' AND NEW.reversed_at IS NULL THEN
          NEW.reversed_at := COALESCE(OLD.reversed_at, now());
        END IF;
      ELSE
        -- 'verified' unchanged: preserve historical timestamps
        NEW.verified_at := COALESCE(NEW.verified_at, OLD.verified_at, now());
        NEW.paid_at := COALESCE(NEW.paid_at, OLD.paid_at, now());
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_payment_verification_metadata() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Restrict payment_merchant_settings to Administrators Only &
--    Provide Scoped Learner Instructions RPC
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_merchant_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payment_merchant_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.payment_merchant_settings TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.payment_merchant_settings TO authenticated;

DROP POLICY IF EXISTS "payment_merchant_settings_select_approved_learner"
  ON public.payment_merchant_settings;

-- Ensure complete admin-only SELECT/INSERT/UPDATE policy set
DROP POLICY IF EXISTS "payment_merchant_settings_select_admin" ON public.payment_merchant_settings;
CREATE POLICY "payment_merchant_settings_select_admin"
  ON public.payment_merchant_settings
  FOR SELECT
  TO authenticated
  USING (public.current_user_is_admin());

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

CREATE OR REPLACE FUNCTION public.get_active_manual_payment_instructions()
RETURNS TABLE (
  network text,
  display_name text,
  merchant_code text,
  merchant_account_name text,
  instructions text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT (
    public.current_user_is_approved()
    OR public.current_user_is_admin()
    OR public.is_privileged_db_context()
  ) THEN
    RAISE EXCEPTION 'Only approved members may view active payment instructions.';
  END IF;

  RETURN QUERY
  SELECT
    ms.network,
    ms.display_name,
    ms.merchant_code,
    ms.merchant_account_name,
    ms.instructions
  FROM public.payment_merchant_settings ms
  WHERE ms.network IN ('mtn_momo', 'airtel_money')
    AND ms.is_active = true
    AND char_length(btrim(ms.merchant_code)) >= 3
  ORDER BY CASE ms.network WHEN 'mtn_momo' THEN 1 ELSE 2 END;
END;
$$;

REVOKE ALL ON FUNCTION public.get_active_manual_payment_instructions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_manual_payment_instructions() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. Harden Learner Submission RPC (NULL paid_at, All-Status TX ID Block,
--    No Merchant Code Exposure in verification_notes or Return Payload)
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

  -- Merchant channel must be configured and active by an administrator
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

  IF upper(btrim(COALESCE(v_pkg.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Target membership package currency must be UGX.';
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

  -- Block reuse of ANY previously submitted Transaction ID on the same network
  -- (including pending, verified, rejected, cancelled, failed, or reversed)
  IF EXISTS (
    SELECT 1
    FROM public.payment_records pr
    WHERE pr.provider = 'manual'
      AND pr.payment_method = v_method_clean
      AND upper(btrim(pr.external_reference)) = upper(btrim(v_tx_clean))
  ) THEN
    RAISE EXCEPTION 'Transaction ID % has already been submitted on % and cannot be reused.',
      v_tx_clean, v_merchant.display_name;
  END IF;

  -- Supersede any prior open upgrade requests or unverified pending manual attempts
  UPDATE public.upgrade_requests ur
  SET status = 'cancelled'
  WHERE ur.user_id = v_user_id
    AND ur.status IN ('pending', 'payment_submitted');

  UPDATE public.payment_records pr
  SET
    verification_status = 'cancelled',
    cancelled_at = COALESCE(pr.cancelled_at, now()),
    paid_at = NULL,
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
    NULL,
    'pending',
    format('Submitted for manual %s verification.', v_merchant.display_name),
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
    'merchant_account_name', v_merchant.merchant_account_name,
    'verification_status', 'pending'
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Preserve admin_assign_membership() for Direct Admin Switches, Upgrades,
--    Downgrades, Defaults & Waivers while Supporting source = 'manual_payment'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_assign_membership(
  p_user_id uuid,
  p_package_id uuid,
  p_reason text DEFAULT '',
  p_payment_record_id uuid DEFAULT NULL,
  p_upgrade_request_id uuid DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS public.member_memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_target_role text;
  v_target_status text;
  v_new_pkg public.membership_packages%ROWTYPE;
  v_payment_rec public.payment_records%ROWTYPE;
  v_prev_membership public.member_memberships%ROWTYPE;
  v_prev_pkg_price integer := 0;
  v_new_membership public.member_memberships%ROWTYPE;
  v_action text;
  v_source text;
  v_is_manual_momo boolean := false;
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may switch or assign learner memberships.';
  END IF;

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot assign learner memberships to their own account.';
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'Membership expiration timestamp must be in the future.';
  END IF;

  SELECT p.role, p.approval_status
  INTO v_target_role, v_target_status
  FROM public.profiles p
  WHERE p.id = p_user_id
  FOR UPDATE;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'Target member profile does not exist.';
  END IF;
  IF v_target_role <> 'learner' THEN
    RAISE EXCEPTION 'Package memberships can only be assigned to learner accounts.';
  END IF;
  IF v_target_status <> 'approved' THEN
    RAISE EXCEPTION 'Member account must be approved before activating a package membership.';
  END IF;

  SELECT *
  INTO v_new_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_new_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package does not exist or is inactive.';
  END IF;

  -- Payment verification is optional for direct admin switching;
  -- if a payment_record_id is supplied, validate it matches this learner, package, currency, and amount.
  IF p_payment_record_id IS NOT NULL THEN
    SELECT *
    INTO v_payment_rec
    FROM public.payment_records pr
    WHERE pr.id = p_payment_record_id
      AND pr.user_id = p_user_id
      AND pr.package_id = p_package_id
      AND pr.verification_status = 'verified'
      AND pr.reversed_at IS NULL
      AND upper(btrim(COALESCE(pr.currency, ''))) = 'UGX'
    FOR SHARE;

    IF v_payment_rec.id IS NULL THEN
      RAISE EXCEPTION 'Provided payment record is unverified, reversed, wrong currency, or does not match this learner and package.';
    END IF;

    IF v_payment_rec.provider = 'manual'
      AND v_payment_rec.payment_method IN ('mtn_momo', 'airtel_money')
    THEN
      IF v_payment_rec.amount_ugx IS NULL OR v_payment_rec.amount_ugx <> v_new_pkg.price_ugx THEN
        RAISE EXCEPTION 'Manual mobile money payment amount (% UGX) must equal package price (% UGX) exactly.',
          COALESCE(v_payment_rec.amount_ugx, 0), v_new_pkg.price_ugx;
      END IF;
      v_is_manual_momo := true;
    ELSIF v_new_pkg.price_ugx > 0
      AND v_payment_rec.payment_method <> 'waiver'
      AND v_payment_rec.amount_ugx < v_new_pkg.price_ugx
    THEN
      RAISE EXCEPTION 'Provided payment record amount (% UGX) is less than package price (% UGX).',
        v_payment_rec.amount_ugx, v_new_pkg.price_ugx;
    END IF;
  END IF;

  IF p_upgrade_request_id IS NOT NULL THEN
    PERFORM 1
    FROM public.upgrade_requests ur
    WHERE ur.id = p_upgrade_request_id
      AND ur.user_id = p_user_id
      AND ur.requested_package_id = p_package_id
      AND ur.status IN ('pending', 'payment_submitted')
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced upgrade request is missing, closed, or does not match member/package.';
    END IF;
  END IF;

  -- Lock and supersede any current active membership (strictly one active package per user)
  SELECT *
  INTO v_prev_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.status = 'active'
  FOR UPDATE;

  IF v_prev_membership.id IS NOT NULL THEN
    IF v_prev_membership.package_id = p_package_id THEN
      UPDATE public.member_memberships
      SET
        payment_record_id = COALESCE(p_payment_record_id, payment_record_id),
        upgrade_request_id = COALESCE(p_upgrade_request_id, upgrade_request_id),
        source = CASE WHEN v_is_manual_momo THEN 'manual_payment' ELSE source END,
        expires_at = COALESCE(p_expires_at, expires_at),
        notes = CASE WHEN v_reason_clean <> '' THEN v_reason_clean ELSE notes END,
        assigned_by = v_actor_id
      WHERE id = v_prev_membership.id
      RETURNING * INTO v_new_membership;

      IF p_upgrade_request_id IS NOT NULL THEN
        UPDATE public.upgrade_requests
        SET status = 'approved',
            admin_notes = COALESCE(NULLIF(v_reason_clean, ''), admin_notes),
            reviewed_by = v_actor_id,
            reviewed_at = now()
        WHERE id = p_upgrade_request_id;
      END IF;

      RETURN v_new_membership;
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
    v_action := CASE WHEN v_new_pkg.is_default_on_approval THEN 'assigned_default' ELSE 'activated' END;
  ELSIF v_new_pkg.price_ugx > COALESCE(v_prev_pkg_price, 0) THEN
    v_action := 'upgraded';
  ELSIF v_new_pkg.price_ugx < COALESCE(v_prev_pkg_price, 0) THEN
    v_action := 'downgraded';
  ELSE
    v_action := 'reassigned';
  END IF;

  v_source := CASE
    WHEN v_is_manual_momo THEN 'manual_payment'
    WHEN p_upgrade_request_id IS NOT NULL THEN 'upgrade_approved'
    WHEN v_action = 'downgraded' THEN 'downgrade'
    WHEN v_new_pkg.is_default_on_approval AND v_prev_membership.id IS NULL THEN 'approval_default'
    ELSE 'admin_assigned'
  END;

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
    p_user_id,
    p_package_id,
    'active',
    v_source,
    v_actor_id,
    p_payment_record_id,
    p_upgrade_request_id,
    COALESCE(NULLIF(v_reason_clean, ''), 'Membership assigned by administrator.'),
    now(),
    p_expires_at
  )
  RETURNING * INTO v_new_membership;

  IF p_upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests
    SET status = 'approved',
        admin_notes = COALESCE(NULLIF(v_reason_clean, ''), admin_notes),
        reviewed_by = v_actor_id,
        reviewed_at = now()
    WHERE id = p_upgrade_request_id;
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
    v_prev_membership.package_id,
    p_package_id,
    v_new_membership.id,
    p_payment_record_id,
    p_upgrade_request_id,
    v_action,
    v_actor_id,
    COALESCE(NULLIF(v_reason_clean, ''), 'Package updated by administrator.')
  );

  RETURN v_new_membership;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Harden admin_approve_manual_payment(), admin_reject_manual_payment(),
--    and admin_verify_existing_payment_and_activate()
-- ----------------------------------------------------------------------------
-- Replace 3-arg signature cleanly with 4-arg signature (p_paid_at optional)
-- so existing 3-arg callers work seamlessly without function overload ambiguity.
DROP FUNCTION IF EXISTS public.admin_approve_manual_payment(uuid, text, timestamptz);

CREATE OR REPLACE FUNCTION public.admin_approve_manual_payment(
  p_payment_record_id uuid,
  p_verification_notes text DEFAULT '',
  p_expires_at timestamptz DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL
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
  v_tx_norm text;
  v_reason_final text;
  v_paid_timestamp timestamptz;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify and approve manual payments.';
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'Membership expiration timestamp must be in the future.';
  END IF;

  IF p_paid_at IS NOT NULL AND p_paid_at > now() + interval '5 minutes' THEN
    RAISE EXCEPTION 'Payment timestamp cannot be in the future.';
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

  IF v_payment.provider IS DISTINCT FROM 'manual' THEN
    RAISE EXCEPTION 'Only manual payments (provider = manual) can be verified via admin_approve_manual_payment().';
  END IF;

  IF v_payment.payment_method IS NULL
    OR v_payment.payment_method NOT IN ('mtn_momo', 'airtel_money')
  THEN
    RAISE EXCEPTION 'Manual payment approval only supports MTN Mobile Money (mtn_momo) or Airtel Money (airtel_money).';
  END IF;

  IF upper(btrim(COALESCE(v_payment.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Payment currency must be UGX.';
  END IF;

  v_tx_norm := upper(btrim(COALESCE(v_payment.external_reference, '')));
  IF char_length(v_tx_norm) < 4 OR char_length(v_tx_norm) > 80
    OR v_tx_norm !~ '^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$'
  THEN
    RAISE EXCEPTION 'Payment record does not contain a valid mobile money Transaction ID.';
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

  IF upper(btrim(COALESCE(v_pkg.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Target membership package currency must be UGX.';
  END IF;

  IF v_pkg.price_ugx IS NULL OR v_pkg.price_ugx <= 0 THEN
    RAISE EXCEPTION 'Manual mobile money approval only applies to active paid packages.';
  END IF;

  -- Require exact equality between submitted payment amount and authoritative package price
  IF v_payment.amount_ugx IS NULL OR v_payment.amount_ugx <> v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Payment amount (% UGX) must match package price (% UGX) exactly.',
      COALESCE(v_payment.amount_ugx, 0), v_pkg.price_ugx;
  END IF;

  -- Prevent duplicate Transaction ID verification/reuse across all statuses on same network
  IF EXISTS (
    SELECT 1
    FROM public.payment_records other
    WHERE other.id <> v_payment.id
      AND other.provider = 'manual'
      AND other.payment_method = v_payment.payment_method
      AND upper(btrim(other.external_reference)) = v_tx_norm
  ) THEN
    RAISE EXCEPTION 'Transaction ID % already exists on % and cannot be verified or reused.',
      v_tx_norm, v_payment.payment_method;
  END IF;

  v_reason_final := COALESCE(
    NULLIF(v_notes_clean, ''),
    format('Verified incoming mobile money payment (TX ID: %s).', v_tx_norm)
  );
  v_paid_timestamp := COALESCE(p_paid_at, v_payment.paid_at, now());

  UPDATE public.payment_records
  SET
    verification_status = 'verified',
    paid_at = v_paid_timestamp,
    verified_by = v_actor_id,
    verified_at = now(),
    rejected_by = NULL,
    rejected_at = NULL,
    rejection_reason = '',
    review_flagged = false,
    provider_status = 'verified',
    verification_notes = v_reason_final
  WHERE id = v_payment.id;

  -- Atomically supersede prior active membership, activate target package with
  -- source = 'manual_payment', update upgrade_request -> 'approved', append history,
  -- and reconcile legacy enrollments. Any exception rolls back the entire transaction.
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
        v_tx_norm,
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

  IF v_payment.provider IS DISTINCT FROM 'manual' THEN
    RAISE EXCEPTION 'Only manual payments can be rejected via admin_reject_manual_payment().';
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
    verified_by = NULL,
    verified_at = NULL,
    paid_at = NULL,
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

-- Preserve legacy pending bank_transfer / cash / waiver / other verification,
-- while strictly routing manual MTN/Airtel payments through admin_approve_manual_payment()
-- so this legacy function can never bypass mobile-money exact-amount or TX-ID rules.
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
  v_profile public.profiles%ROWTYPE;
  v_pkg public.membership_packages%ROWTYPE;
  v_membership public.member_memberships%ROWTYPE;
  v_notes_clean text := btrim(COALESCE(p_verification_notes, ''));
  v_reason_final text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify payments.';
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'Membership expiration timestamp must be in the future.';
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
    RAISE EXCEPTION 'Administrators cannot verify payments for their own account.';
  END IF;

  IF v_payment.provider IS DISTINCT FROM 'manual' THEN
    RAISE EXCEPTION 'Only manual payment records (provider = manual) can be verified via admin_verify_existing_payment_and_activate().';
  END IF;

  IF v_payment.payment_method IN ('mtn_momo', 'airtel_money') THEN
    RETURN public.admin_approve_manual_payment(
      p_payment_record_id,
      p_verification_notes,
      p_expires_at,
      NULL
    );
  END IF;

  IF v_payment.payment_method IS NULL
    OR v_payment.payment_method NOT IN ('bank_transfer', 'cash', 'waiver', 'other')
  THEN
    RAISE EXCEPTION 'Unsupported payment method (%) for manual payment verification.',
      COALESCE(v_payment.payment_method, '<null>');
  END IF;

  IF v_payment.verification_status = 'verified' THEN
    RAISE EXCEPTION 'This payment has already been verified and processed.';
  END IF;

  IF v_payment.verification_status IN ('rejected', 'cancelled', 'failed', 'reversed')
    OR v_payment.reversed_at IS NOT NULL
  THEN
    RAISE EXCEPTION 'Rejected, cancelled, failed, or reversed payments cannot be activated.';
  END IF;

  IF v_payment.verification_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending payments can be verified.';
  END IF;

  IF upper(btrim(COALESCE(v_payment.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Payment currency must be UGX.';
  END IF;

  IF char_length(btrim(COALESCE(v_payment.external_reference, ''))) < 2 THEN
    RAISE EXCEPTION 'A valid payment reference (at least 2 characters) is required.';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_payment.user_id
  FOR UPDATE;

  IF v_profile.id IS NULL OR v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Learner account must be approved before activating a package membership.';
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

  IF upper(btrim(COALESCE(v_pkg.currency, ''))) <> 'UGX' THEN
    RAISE EXCEPTION 'Target membership package currency must be UGX.';
  END IF;

  IF v_payment.payment_method <> 'waiver'
    AND (v_payment.amount_ugx IS NULL OR v_payment.amount_ugx < v_pkg.price_ugx)
  THEN
    RAISE EXCEPTION 'Payment amount (% UGX) is less than required package price (% UGX).',
      COALESCE(v_payment.amount_ugx, 0), v_pkg.price_ugx;
  END IF;

  v_reason_final := COALESCE(
    NULLIF(v_notes_clean, ''),
    NULLIF(btrim(COALESCE(v_payment.verification_notes, '')), ''),
    format('Verified %s payment (Ref: %s).', v_payment.payment_method, btrim(v_payment.external_reference))
  );

  UPDATE public.payment_records
  SET
    verification_status = 'verified',
    paid_at = COALESCE(v_payment.paid_at, now()),
    verified_by = v_actor_id,
    verified_at = now(),
    rejected_by = NULL,
    rejected_at = NULL,
    rejection_reason = '',
    review_flagged = false,
    provider_status = 'verified',
    verification_notes = v_reason_final
  WHERE id = v_payment.id;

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
        'Your %s payment (Ref: %s, UGX %s) has been verified by DWAYZ Finance.',
        v_pkg.name,
        btrim(v_payment.external_reference),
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

-- ----------------------------------------------------------------------------
-- 9. Least-Privilege Function ACLs
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz, timestamptz) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_reject_manual_payment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_manual_payment(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_assign_membership(uuid, uuid, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_membership(uuid, uuid, text, uuid, uuid, timestamptz) TO authenticated, service_role;

COMMIT;
