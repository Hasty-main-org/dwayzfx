-- ============================================================================
-- DWAYZ Forex Academy — Auto-Approve Registrations & Phone-Only Manual Payments
-- File: supabase/migrations/0017_auto_approve_and_phone_manual_payments.sql
--
-- Depends on (already present — DO NOT modify or re-run 0001-0016):
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   supabase/migrations/0009_manual_mobile_money_payments.sql
--   supabase/migrations/0010_harden_manual_payments.sql
--   supabase/migrations/0012_lworxpay_automated_payments.sql
--   supabase/migrations/0016_support_tickets_and_compliance.sql
--
-- Purpose:
--   1. Automatic Learner Approval on Registration:
--      - Update public.handle_new_user() so new registrations default to
--        role = 'learner' and approval_status = 'approved' (while preserving
--        legal consent audit columns from 0016 and existing admin/learner rows).
--      - Existing trigger trg_assign_default_free_pool_on_approval (from 0003)
--        automatically activates the Free Course (free_pool) membership and
--        grants General Community Chat access immediately upon signup.
--   2. Simplified Manual Merchant-Code Payments (Phone-Number-Only):
--      - Replace submit_manual_mobile_money_payment() to accept:
--        (p_package_id, p_payment_method, p_payer_phone, p_learner_note)
--        without requiring learners to paste SMS messages or manual TX IDs.
--      - Validate & normalize Ugandan phone numbers (+2567XXXXXXXX).
--      - Automatically record internal reference (DWAYZ-PAY-YYYYMMDD-XXXXXXXX)
--        as both merchant_reference and initial external_reference, keeping
--        paid_at = NULL and verification_status = 'pending' until admin verification.
--   3. Admin Payment Verification & Phone Lookup Index:
--      - Update admin_approve_manual_payment(), admin_reject_manual_payment(),
--        admin_flag_manual_payment(), and admin_verify_existing_payment_and_activate()
--        for the simplified reference + sender phone workflow (with optional
--        carrier reference attachment during admin approval).
--      - Add non-unique index on payment_records(payer_phone, created_at DESC)
--        for fast duplicate/matching phone number investigation in the admin queue.
--      - Preserve LworxPay automated payments and historical Kawrie records untouched.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Automatic Learner Approval in handle_new_user()
--    (Preserves legal consent audit fields from 0016 and strict 'learner' role;
--     existing learner and admin rows are untouched.)
-- ----------------------------------------------------------------------------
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
    reviewed_at,
    status_reason,
    terms_accepted_at,
    risk_disclosure_accepted_at,
    legal_policy_version
  )
  VALUES (
    NEW.id,
    left(v_full_name, 120),
    COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local'),
    'learner',
    'approved',
    now(),
    'Automatically approved on registration (Free Course).',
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
-- 2. Update Default Seeded Merchant Instructions (Phone-Only Flow)
--    Only updates legacy placeholder copy mentioning SMS Transaction IDs;
--    preserves any custom merchant codes and account names.
-- ----------------------------------------------------------------------------
UPDATE public.payment_merchant_settings
SET instructions =
  'Dial *165*3# (MTN MoMo Pay), enter the DWAYZ MTN Merchant Code shown above, confirm the account name and exact UGX package amount, enter your PIN, then return here and submit the phone number used to make payment.'
WHERE network = 'mtn_momo'
  AND instructions ~* 'transaction\s+id';

UPDATE public.payment_merchant_settings
SET instructions =
  'Dial *185*9# (Airtel Money Merchant Pay), enter the DWAYZ Airtel Merchant Code shown above, confirm the account name and exact UGX package amount, enter your PIN, then return here and submit the phone number used to make payment.'
WHERE network = 'airtel_money'
  AND instructions ~* 'transaction\s+id';

-- ----------------------------------------------------------------------------
-- 3. Non-Unique Phone Lookup Index for Admin Verification Investigation
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_payment_records_manual_phone
  ON public.payment_records (payer_phone, created_at DESC)
  WHERE provider = 'manual' AND payer_phone <> '';

-- ----------------------------------------------------------------------------
-- 4. Simplified Learner Manual Payment Submission RPC (Phone Number Only)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.submit_manual_mobile_money_payment(uuid, text, text, text, text);

CREATE OR REPLACE FUNCTION public.submit_manual_mobile_money_payment(
  p_package_id uuid,
  p_payment_method text,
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
    RAISE EXCEPTION 'Enter a valid Ugandan mobile money number (077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX).';
  END IF;

  -- Lock profile to serialize concurrent learner submissions & enforce account access
  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Learner profile not found.';
  END IF;

  IF v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Only active learners may submit course upgrade payments.';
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
    verification_notes = 'Superseded by newer manual mobile money payment confirmation.'
  WHERE pr.user_id = v_user_id
    AND pr.provider = 'manual'
    AND pr.verification_status = 'pending';

  v_dwayz_ref := 'DWAYZ-PAY-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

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
    v_dwayz_ref,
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
    v_dwayz_ref,
    'manual',
    v_dwayz_ref,
    'manual_pending',
    v_profile.full_name,
    v_phone_clean,
    v_note_clean,
    NULL,
    'pending',
    format(
      'Submitted %s payment confirmation from %s (Ref: %s) for manual verification.',
      v_merchant.display_name,
      v_phone_clean,
      v_dwayz_ref
    ),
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
      'Payment confirmation %s from %s via %s (UGX %s) has been submitted. An administrator will verify your incoming merchant transfer before activating your package.',
      v_dwayz_ref,
      v_phone_clean,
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
    'payer_phone', v_phone_clean,
    'amount_ugx', v_pkg.price_ugx,
    'currency', 'UGX',
    'package_id', v_pkg.id,
    'package_code', v_pkg.code,
    'package_name', v_pkg.name,
    'payment_method', v_method_clean,
    'merchant_account_name', v_merchant.merchant_account_name,
    'verification_status', 'pending',
    'submitted_at', v_payment.created_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Update Admin Approval / Rejection / Flagging RPCs
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_approve_manual_payment(uuid, text, timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.admin_approve_manual_payment(
  p_payment_record_id uuid,
  p_verification_notes text DEFAULT '',
  p_expires_at timestamptz DEFAULT NULL,
  p_paid_at timestamptz DEFAULT NULL,
  p_verified_reference text DEFAULT NULL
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
  v_admin_ref text := upper(regexp_replace(btrim(COALESCE(p_verified_reference, '')), '\s+', '', 'g'));
  v_tx_norm text;
  v_display_ref text;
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

  IF v_admin_ref <> '' THEN
    IF char_length(v_admin_ref) < 4 OR char_length(v_admin_ref) > 80
      OR v_admin_ref !~ '^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$'
    THEN
      RAISE EXCEPTION 'Optional carrier reference must be 4-80 alphanumeric characters.';
    END IF;
    v_tx_norm := v_admin_ref;
  ELSE
    v_tx_norm := upper(btrim(COALESCE(v_payment.external_reference, '')));
    IF char_length(v_tx_norm) < 4 OR char_length(v_tx_norm) > 80
      OR v_tx_norm !~ '^[A-Z0-9][A-Z0-9._-]{2,78}[A-Z0-9]$'
    THEN
      RAISE EXCEPTION 'Payment record does not contain a valid payment reference.';
    END IF;
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_payment.user_id
  FOR UPDATE;

  IF v_profile.id IS NULL OR v_profile.role <> 'learner' OR v_profile.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'Learner account must be active before a paid package membership can be activated.';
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

  IF v_payment.amount_ugx IS NULL OR v_payment.amount_ugx <> v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Payment amount (% UGX) must match package price (% UGX) exactly.',
      COALESCE(v_payment.amount_ugx, 0), v_pkg.price_ugx;
  END IF;

  -- Prevent duplicate carrier/internal reference collisions on the same network
  IF EXISTS (
    SELECT 1
    FROM public.payment_records other
    WHERE other.id <> v_payment.id
      AND other.provider = 'manual'
      AND other.payment_method = v_payment.payment_method
      AND upper(btrim(other.external_reference)) = v_tx_norm
  ) THEN
    RAISE EXCEPTION 'Payment reference % already exists on % and cannot be reused.',
      v_tx_norm, v_payment.payment_method;
  END IF;

  v_display_ref := COALESCE(NULLIF(btrim(v_payment.merchant_reference), ''), v_tx_norm);
  v_reason_final := COALESCE(
    NULLIF(v_notes_clean, ''),
    format(
      'Verified incoming %s payment from %s (Ref: %s).',
      CASE WHEN v_payment.payment_method = 'mtn_momo' THEN 'MTN Mobile Money' ELSE 'Airtel Money' END,
      COALESCE(NULLIF(btrim(v_payment.payer_phone), ''), 'learner phone'),
      v_display_ref
    )
  );
  v_paid_timestamp := COALESCE(p_paid_at, v_payment.paid_at, now());

  UPDATE public.payment_records
  SET
    external_reference = v_tx_norm,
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
        'Your %s payment (Ref: %s, Phone: %s, UGX %s) has been verified by DWAYZ Finance.',
        v_pkg.name,
        v_display_ref,
        COALESCE(NULLIF(btrim(v_payment.payer_phone), ''), '—'),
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
  v_display_ref text;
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
  v_display_ref := COALESCE(NULLIF(btrim(v_payment.merchant_reference), ''), v_payment.external_reference);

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
      'Payment submission (Ref: %s, Phone: %s) could not be verified: %s',
      v_display_ref,
      COALESCE(NULLIF(btrim(v_payment.payer_phone), ''), '—'),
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
  v_display_ref text;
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
  v_display_ref := COALESCE(NULLIF(btrim(v_payment.merchant_reference), ''), v_payment.external_reference);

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
    format('%s Payment Flagged for Review', COALESCE(v_pkg_name, 'Package')),
    format(
      'Payment submission (Ref: %s, Phone: %s) needs additional review: %s',
      v_display_ref,
      COALESCE(NULLIF(btrim(v_payment.payer_phone), ''), '—'),
      v_reason_clean
    ),
    v_payment.id,
    v_payment.package_id
  );

  RETURN v_updated;
END;
$$;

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
      NULL,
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
    RAISE EXCEPTION 'Learner account must be active before activating a package membership.';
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
-- 6. Least-Privilege Function ACLs
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_approve_manual_payment(uuid, text, timestamptz, timestamptz, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_reject_manual_payment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_manual_payment(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_flag_manual_payment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_flag_manual_payment(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) TO authenticated, service_role;

COMMIT;
