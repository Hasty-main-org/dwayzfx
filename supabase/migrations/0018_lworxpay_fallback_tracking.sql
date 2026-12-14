-- ============================================================================
-- DWAYZ Forex Academy — Automatic LworxPay Fallback Tracking & Audit Linkage
-- File: supabase/migrations/0018_lworxpay_fallback_tracking.sql
--
-- Depends on (already present — DO NOT modify or re-run 0001-0017):
--   supabase/migrations/0012_lworxpay_automated_payments.sql
--   supabase/migrations/0017_auto_approve_and_phone_manual_payments.sql
--
-- Purpose:
--   1. Add per-payment fallback tracking & linkage columns on public.payment_records:
--      - fallback_triggered boolean NOT NULL DEFAULT false
--      - fallback_triggered_at timestamptz
--      - fallback_source_payment_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL
--   2. Update lworxpay_mark_payment_failed() to record fallback_triggered /
--      fallback_triggered_at internally while emitting learner-safe notification
--      messages (never leaking raw gateway HTTP codes or technical errors).
--   3. Update submit_manual_mobile_money_payment() to optionally accept
--      p_fallback_source_payment_id uuid DEFAULT NULL, linking a fallback
--      manual MTN/Airtel confirmation back to the failed/cancelled LworxPay
--      attempt owned by the same learner and stamping fallback_triggered = true
--      on that source automated payment record.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Fallback Tracking Columns & Indexes on public.payment_records
-- ----------------------------------------------------------------------------
ALTER TABLE public.payment_records
  ADD COLUMN IF NOT EXISTS fallback_triggered boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fallback_triggered_at timestamptz,
  ADD COLUMN IF NOT EXISTS fallback_source_payment_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_fallback_source
  ON public.payment_records (fallback_source_payment_id)
  WHERE fallback_source_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_records_lworxpay_fallback
  ON public.payment_records (fallback_triggered, created_at DESC)
  WHERE provider = 'lworxpay' AND fallback_triggered = true;

-- ----------------------------------------------------------------------------
-- 2. Update lworxpay_mark_payment_failed() with Internal Fallback Flag
--    & Sanitized Learner Notification Copy
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.lworxpay_mark_payment_failed(text, text, text, jsonb, text);

CREATE OR REPLACE FUNCTION public.lworxpay_mark_payment_failed(
  p_reference text,
  p_provider_status text DEFAULT 'failed',
  p_failure_reason text DEFAULT 'LworxPay payment did not complete.',
  p_provider_payload jsonb DEFAULT '{}'::jsonb,
  p_merchant_reference text DEFAULT NULL,
  p_fallback_triggered boolean DEFAULT false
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
  v_safe_notification_body text;
BEGIN
  IF NOT public.is_lworxpay_service_context() THEN
    RAISE EXCEPTION 'Trusted backend service required.';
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
    RAISE EXCEPTION 'LworxPay payment not found.';
  END IF;

  IF v_payment.verification_status IN ('verified', 'reversed') THEN
    RETURN jsonb_build_object(
      'ok', true,
      'ignored', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status,
      'fallback_triggered', v_payment.fallback_triggered
    );
  END IF;

  IF v_payment.verification_status IN ('failed', 'cancelled', 'rejected') THEN
    IF p_fallback_triggered AND NOT v_payment.fallback_triggered THEN
      UPDATE public.payment_records
      SET
        fallback_triggered = true,
        fallback_triggered_at = COALESCE(fallback_triggered_at, now())
      WHERE id = v_payment.id;
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'payment_record_id', v_payment.id,
      'verification_status', v_payment.verification_status,
      'fallback_triggered', (v_payment.fallback_triggered OR p_fallback_triggered)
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
    provider_payload = COALESCE(p_provider_payload, '{}'::jsonb),
    fallback_triggered = CASE
      WHEN p_fallback_triggered THEN true
      ELSE fallback_triggered
    END,
    fallback_triggered_at = CASE
      WHEN p_fallback_triggered THEN COALESCE(fallback_triggered_at, now())
      ELSE fallback_triggered_at
    END
  WHERE id = v_payment.id;

  IF v_payment.upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests ur
    SET
      status = CASE
        WHEN v_next_status = 'cancelled' THEN 'cancelled'
        ELSE 'rejected'
      END,
      admin_notes = v_reason_clean,
      reviewed_at = now()
    WHERE ur.id = v_payment.upgrade_request_id
      AND ur.status IN ('pending', 'payment_submitted');
  END IF;

  SELECT mp.name INTO v_pkg_name
  FROM public.membership_packages mp
  WHERE mp.id = v_payment.package_id;

  v_safe_notification_body := CASE
    WHEN v_next_status = 'cancelled'
      THEN 'Your mobile money prompt was cancelled before completion. You can continue securely using our merchant-code payment option.'
    ELSE 'We''re unable to complete your mobile money payment automatically. You can continue securely using our merchant-code payment option.'
  END;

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
    COALESCE(v_pkg_name, 'Package') || ' Payment Not Completed',
    v_safe_notification_body,
    v_payment.id,
    v_payment.package_id
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'verification_status', v_next_status,
    'payment_record_id', v_payment.id,
    'fallback_triggered', p_fallback_triggered
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Update submit_manual_mobile_money_payment() to Link Fallback Source Attempt
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.submit_manual_mobile_money_payment(uuid, text, text, text);

CREATE OR REPLACE FUNCTION public.submit_manual_mobile_money_payment(
  p_package_id uuid,
  p_payment_method text,
  p_payer_phone text,
  p_learner_note text DEFAULT '',
  p_fallback_source_payment_id uuid DEFAULT NULL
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
  v_source_payment public.payment_records%ROWTYPE;
  v_fallback_source_id uuid := NULL;
  v_verification_note text;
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

  -- Validate optional LworxPay fallback source payment strictly belongs to auth.uid()
  IF p_fallback_source_payment_id IS NOT NULL THEN
    SELECT *
    INTO v_source_payment
    FROM public.payment_records src
    WHERE src.id = p_fallback_source_payment_id
      AND src.user_id = v_user_id
      AND src.provider = 'lworxpay'
      AND src.verification_status IN ('failed', 'cancelled')
    FOR UPDATE;

    IF v_source_payment.id IS NOT NULL THEN
      v_fallback_source_id := v_source_payment.id;
      UPDATE public.payment_records
      SET
        fallback_triggered = true,
        fallback_triggered_at = COALESCE(fallback_triggered_at, now())
      WHERE id = v_source_payment.id;
    END IF;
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

  v_verification_note := CASE
    WHEN v_fallback_source_id IS NOT NULL THEN
      format(
        'Submitted %s fallback payment confirmation from %s (Ref: %s) after automated LworxPay attempt (%s).',
        v_merchant.display_name,
        v_phone_clean,
        v_dwayz_ref,
        COALESCE(NULLIF(v_source_payment.merchant_reference, ''), v_fallback_source_id::text)
      )
    ELSE
      format(
        'Submitted %s payment confirmation from %s (Ref: %s) for manual verification.',
        v_merchant.display_name,
        v_phone_clean,
        v_dwayz_ref
      )
  END;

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
    recorded_by,
    fallback_source_payment_id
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
    v_verification_note,
    v_user_id,
    v_fallback_source_id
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
    'fallback_source_payment_id', v_fallback_source_id,
    'submitted_at', v_payment.created_at
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Least-Privilege Function ACLs
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.lworxpay_mark_payment_failed(text, text, text, jsonb, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lworxpay_mark_payment_failed(text, text, text, jsonb, text, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_manual_mobile_money_payment(uuid, text, text, text, uuid) TO authenticated, service_role;

COMMIT;
