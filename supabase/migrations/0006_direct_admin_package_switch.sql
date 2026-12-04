-- ============================================================================
-- DWAYZ Forex Academy - Direct One-Tap Administrator Package Switching
-- File: supabase/migrations/0006_direct_admin_package_switch.sql
--
-- Depends on:
--   supabase/migrations/0005_independent_course_memberships.sql
--
-- Purpose:
--   Allows approved administrators to switch any learner between Free Course,
--   Psychological Course, and Full Course in a single tap without requiring
--   mandatory payment verification. Payment timestamp, expiry date, and
--   verification notes remain completely optional.
-- ============================================================================

BEGIN;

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
  v_prev_membership public.member_memberships%ROWTYPE;
  v_prev_pkg_price integer := 0;
  v_new_membership public.member_memberships%ROWTYPE;
  v_action text;
  v_source text;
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
  -- if a payment_record_id is supplied, validate it matches this learner and package.
  IF p_payment_record_id IS NOT NULL THEN
    PERFORM 1
    FROM public.payment_records pr
    WHERE pr.id = p_payment_record_id
      AND pr.user_id = p_user_id
      AND pr.package_id = p_package_id
      AND pr.verification_status = 'verified'
      AND (
        v_new_pkg.price_ugx = 0
        OR pr.payment_method = 'waiver'
        OR pr.amount_ugx >= v_new_pkg.price_ugx
      );

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Provided payment record is unverified, insufficient, or does not match this learner and package.';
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
        expires_at = COALESCE(p_expires_at, expires_at),
        notes = CASE WHEN v_reason_clean <> '' THEN v_reason_clean ELSE notes END,
        assigned_by = v_actor_id
      WHERE id = v_prev_membership.id
      RETURNING * INTO v_new_membership;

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
  ORDER BY mm.started_at DESC, mm.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_target_membership.id IS NULL THEN
    RAISE EXCEPTION 'No membership record exists for this learner and package.';
  END IF;

  IF p_next_status = 'active' THEN
    IF v_target_membership.status = 'active' THEN
      RETURN v_target_membership;
    END IF;

    IF v_pkg.price_ugx > 0 THEN
      SELECT pr.id
      INTO v_verified_payment_id
      FROM public.payment_records pr
      WHERE pr.user_id = p_user_id
        AND pr.package_id = p_package_id
        AND pr.verification_status = 'verified'
        AND (pr.payment_method = 'waiver' OR pr.amount_ugx >= v_pkg.price_ugx)
        AND (v_target_membership.payment_record_id IS NULL OR pr.id = v_target_membership.payment_record_id)
      ORDER BY pr.verified_at DESC NULLS LAST, pr.created_at DESC
      LIMIT 1;

      IF v_verified_payment_id IS NULL THEN
        v_verified_payment_id := v_target_membership.payment_record_id;
      END IF;
    ELSE
      v_verified_payment_id := v_target_membership.payment_record_id;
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
      payment_record_id = COALESCE(v_verified_payment_id, payment_record_id),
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
    p_package_id,
    p_package_id,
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

COMMIT;
