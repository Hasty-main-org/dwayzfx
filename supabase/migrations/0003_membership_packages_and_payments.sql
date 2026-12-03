-- ============================================================================
-- DWAYZ Forex Academy - Membership Packages, Single-Active Membership & Manual Payments
-- File: supabase/migrations/0003_membership_packages_and_payments.sql
--
-- Depends on:
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--
-- Business & Security Model:
--   1. Three official membership packages:
--        - free_pool             (Free Course, UGX 0, default upon learner approval)
--        - full_course           (Full Course, UGX 200,000)
--        - psychological_course  (Psychological Course, UGX 100,000)
--   2. Strict single-active-membership model:
--        ONE MEMBER = ONE ACTIVE PACKAGE AT A TIME.
--        Enforced by partial unique index uq_member_memberships_one_active_per_user.
--        Changing packages supersedes the prior active row in an atomic transaction.
--   3. Manual payment verification & admin-controlled package assignment:
--        Learners can submit upgrade requests but can never self-approve,
--        self-verify payments, or activate memberships directly.
--   4. Package-to-course entitlements via public.package_courses, integrated into
--        public.current_user_has_course_access(uuid) while preserving enrollments.
--   5. Non-destructive evolution: preserves all existing tables, profiles, courses,
--        auth triggers, admin privileges, and historical records.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Membership Packages Catalog
-- ----------------------------------------------------------------------------
CREATE TABLE public.membership_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE
    CHECK (code ~ '^[a-z0-9]+(?:_[a-z0-9]+)*$'),
  slug text NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  price_ugx integer NOT NULL DEFAULT 0
    CHECK (price_ugx >= 0),
  currency text NOT NULL DEFAULT 'UGX'
    CHECK (currency = 'UGX'),
  badge_label text NOT NULL DEFAULT '',
  features jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(features) = 'array'),
  payment_instructions text NOT NULL DEFAULT '',
  is_default_on_approval boolean NOT NULL DEFAULT false,
  is_system_package boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
    CHECK (sort_order >= 0),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.membership_packages IS
  'Tiered membership packages (Free Course / Free Pool, Full Course, Psychological Course).';

CREATE UNIQUE INDEX uq_membership_packages_default_on_approval
  ON public.membership_packages (is_default_on_approval)
  WHERE is_default_on_approval = true;

CREATE INDEX idx_membership_packages_active_sort
  ON public.membership_packages (is_active, sort_order, price_ugx);

-- Protect core system package codes & prevent deleting official tiers
CREATE OR REPLACE FUNCTION public.protect_system_membership_packages()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.is_system_package = true THEN
      RAISE EXCEPTION 'Official DWAYZ membership packages cannot be deleted. Deactivate instead if needed.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_system_package = true THEN
      IF NEW.code IS DISTINCT FROM OLD.code
        OR NEW.is_system_package IS DISTINCT FROM OLD.is_system_package
      THEN
        RAISE EXCEPTION 'System package code and system flag are immutable.';
      END IF;
      IF OLD.code = 'free_pool' AND NEW.is_active = false THEN
        RAISE EXCEPTION 'The default Free Course (free_pool) package must remain active.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_system_membership_packages
  BEFORE UPDATE OR DELETE ON public.membership_packages
  FOR EACH ROW EXECUTE FUNCTION public.protect_system_membership_packages();

CREATE TRIGGER trg_membership_packages_updated_at
  BEFORE UPDATE ON public.membership_packages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed the three official DWAYZ Forex Academy packages idempotently
INSERT INTO public.membership_packages (
  code,
  slug,
  name,
  tagline,
  description,
  price_ugx,
  currency,
  badge_label,
  features,
  payment_instructions,
  is_default_on_approval,
  is_system_package,
  is_active,
  is_featured,
  sort_order
)
VALUES
  (
    'free_pool',
    'free-course',
    'Free Course',
    'Entry Foundation & General Community',
    'Default membership assigned automatically upon learner approval. Includes foundational learning materials, public academy resources, and access to the General Community Chat.',
    0,
    'UGX',
    'FREE POOL',
    '[
      "Foundational Forex lessons & orientation resources",
      "Access to the General Community Chat",
      "Public academy announcements and market basics",
      "Eligible to request upgrade to Full Course or Psychological Course"
    ]'::jsonb,
    'No payment required. Assigned automatically once your account is approved by an administrator.',
    true,
    true,
    true,
    false,
    1
  ),
  (
    'full_course',
    'full-course',
    'Full Course',
    'Complete Technical Curriculum & Mentorship',
    'Comprehensive Forex mastery curriculum covering market structure, supply and demand, fair value gaps, risk management, recorded training library, assignments, assessments, and the exclusive Full Course Chat.',
    200000,
    'UGX',
    'FULL COURSE',
    '[
      "Complete technical & execution curriculum modules",
      "Full recorded video training library & downloadable workbooks",
      "Structured assignments, assessments, and progress tracking",
      "Exclusive Full Course Chat & tier live sessions"
    ]'::jsonb,
    'Submit an upgrade request from your learner dashboard, contact the DWAYZ administrator to complete your UGX 200,000 manual payment, and share your payment reference for verification.',
    false,
    true,
    true,
    true,
    2
  ),
  (
    'psychological_course',
    'psychological-course',
    'Psychological Course',
    'Trading Discipline, Mindset & Risk Mastery',
    'Specialized trading psychology and execution discipline program addressing emotional control, drawdown recovery, rule adherence, journaling psychology, and the exclusive Psychological Course Chat.',
    100000,
    'UGX',
    'PSYCHOLOGICAL COURSE',
    '[
      "Dedicated trading psychology & execution mindset curriculum",
      "Psychology video sessions, reflective worksheets, and assessments",
      "Discipline frameworks and consistency check-ins",
      "Exclusive Psychological Course Chat & focused live sessions"
    ]'::jsonb,
    'Submit an upgrade request from your learner dashboard, contact the DWAYZ administrator to complete your UGX 100,000 manual payment, and share your payment reference for verification.',
    false,
    true,
    true,
    false,
    3
  )
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Package-to-Course Entitlement Mapping
-- ----------------------------------------------------------------------------
CREATE TABLE public.package_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0
    CHECK (sort_order >= 0),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_package_courses_package_course UNIQUE (package_id, course_id)
);

COMMENT ON TABLE public.package_courses IS
  'Maps which published courses are unlocked by each membership package.';

CREATE INDEX idx_package_courses_package
  ON public.package_courses (package_id, sort_order);

CREATE INDEX idx_package_courses_course
  ON public.package_courses (course_id);

-- ----------------------------------------------------------------------------
-- 3. Upgrade Requests (Learner Initiated, Admin Reviewed)
-- ----------------------------------------------------------------------------
CREATE TABLE public.upgrade_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  requested_package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  quoted_price_ugx integer NOT NULL DEFAULT 0
    CHECK (quoted_price_ugx >= 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'payment_submitted', 'approved', 'rejected', 'cancelled')),
  preferred_contact text NOT NULL DEFAULT '',
  payment_channel text NOT NULL DEFAULT '',
  payment_reference text NOT NULL DEFAULT '',
  learner_note text NOT NULL DEFAULT '',
  admin_notes text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_upgrade_requests_different_package CHECK (
    current_package_id IS NULL OR requested_package_id <> current_package_id
  )
);

COMMENT ON TABLE public.upgrade_requests IS
  'Manual membership upgrade requests awaiting external payment and administrator verification.';

-- Enforce at most one open upgrade request per member at any moment
CREATE UNIQUE INDEX uq_upgrade_requests_one_open_per_user
  ON public.upgrade_requests (user_id)
  WHERE status IN ('pending', 'payment_submitted');

CREATE INDEX idx_upgrade_requests_status_created
  ON public.upgrade_requests (status, created_at DESC);

CREATE INDEX idx_upgrade_requests_user_created
  ON public.upgrade_requests (user_id, created_at DESC);

-- Server-side integrity guard for upgrade_requests
CREATE OR REPLACE FUNCTION public.guard_upgrade_request_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile_role text;
  v_profile_status text;
  v_active_pkg_id uuid;
  v_req_pkg_price integer;
  v_req_pkg_active boolean;
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.current_user_is_admin() THEN
      IF NEW.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Learners may only create upgrade requests for their own account.';
      END IF;
    END IF;

    SELECT p.role, p.approval_status
    INTO v_profile_role, v_profile_status
    FROM public.profiles p
    WHERE p.id = NEW.user_id;

    IF v_profile_role IS NULL OR v_profile_role <> 'learner' OR v_profile_status <> 'approved' THEN
      RAISE EXCEPTION 'Only approved learners can submit membership upgrade requests.';
    END IF;

    SELECT mp.price_ugx, mp.is_active
    INTO v_req_pkg_price, v_req_pkg_active
    FROM public.membership_packages mp
    WHERE mp.id = NEW.requested_package_id;

    IF v_req_pkg_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Requested membership package is not currently active.';
    END IF;

    IF v_req_pkg_price IS NULL OR v_req_pkg_price <= 0 THEN
      RAISE EXCEPTION 'Upgrade requests are only valid for paid membership packages.';
    END IF;

    SELECT mm.package_id
    INTO v_active_pkg_id
    FROM public.member_memberships mm
    WHERE mm.user_id = NEW.user_id
      AND mm.status = 'active'
      AND (mm.expires_at IS NULL OR mm.expires_at > now())
    LIMIT 1;

    IF v_active_pkg_id = NEW.requested_package_id THEN
      RAISE EXCEPTION 'Member already holds the requested active package.';
    END IF;

    NEW.current_package_id := v_active_pkg_id;
    NEW.quoted_price_ugx := v_req_pkg_price;

    IF NOT public.current_user_is_admin() THEN
      IF btrim(COALESCE(NEW.payment_reference, '')) <> '' THEN
        NEW.status := 'payment_submitted';
      ELSE
        NEW.status := 'pending';
      END IF;
      NEW.admin_notes := '';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.current_user_is_admin() THEN
      IF OLD.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Unauthorized upgrade request update.';
      END IF;

      IF OLD.status NOT IN ('pending', 'payment_submitted') THEN
        RAISE EXCEPTION 'Closed upgrade requests cannot be modified.';
      END IF;

      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.user_id IS DISTINCT FROM OLD.user_id
        OR NEW.current_package_id IS DISTINCT FROM OLD.current_package_id
        OR NEW.requested_package_id IS DISTINCT FROM OLD.requested_package_id
        OR NEW.quoted_price_ugx IS DISTINCT FROM OLD.quoted_price_ugx
        OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes
        OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
        OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
      THEN
        RAISE EXCEPTION 'Learners cannot alter protected upgrade request review fields.';
      END IF;

      -- Learners may only update payment reference/note/channel, submit payment, or cancel
      IF NEW.status NOT IN ('pending', 'payment_submitted', 'cancelled') THEN
        RAISE EXCEPTION 'Only an administrator can approve or reject an upgrade request.';
      END IF;
    ELSE
      IF NEW.status IN ('approved', 'rejected') AND NEW.status IS DISTINCT FROM OLD.status THEN
        NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
        NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_upgrade_requests_updated_at
  BEFORE UPDATE ON public.upgrade_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Manual Payment Verification Records
-- ----------------------------------------------------------------------------
CREATE TABLE public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  upgrade_request_id uuid REFERENCES public.upgrade_requests(id) ON DELETE SET NULL,
  amount_ugx integer NOT NULL
    CHECK (amount_ugx >= 0),
  currency text NOT NULL DEFAULT 'UGX'
    CHECK (currency = 'UGX'),
  payment_method text NOT NULL
    CHECK (payment_method IN ('mtn_momo', 'airtel_money', 'bank_transfer', 'cash', 'waiver', 'other')),
  external_reference text NOT NULL
    CHECK (char_length(btrim(external_reference)) BETWEEN 2 AND 120),
  payer_name text NOT NULL DEFAULT '',
  payer_phone text NOT NULL DEFAULT '',
  paid_at timestamptz NOT NULL DEFAULT now(),
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'reversed')),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  verification_notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.payment_records IS
  'Administrator-recorded and manually verified payment entries supporting package upgrades.';

CREATE INDEX idx_payment_records_user_created
  ON public.payment_records (user_id, created_at DESC);

CREATE INDEX idx_payment_records_status_paid
  ON public.payment_records (verification_status, paid_at DESC);

CREATE INDEX idx_payment_records_request
  ON public.payment_records (upgrade_request_id)
  WHERE upgrade_request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_payment_verification_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.recorded_by IS NULL THEN
      NEW.recorded_by := auth.uid();
    END IF;
    IF NEW.verification_status IN ('verified', 'rejected', 'reversed') THEN
      NEW.verified_by := COALESCE(NEW.verified_by, auth.uid());
      NEW.verified_at := COALESCE(NEW.verified_at, now());
    ELSE
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      IF NEW.verification_status IN ('verified', 'rejected', 'reversed') THEN
        NEW.verified_by := COALESCE(auth.uid(), NEW.verified_by);
        NEW.verified_at := now();
      ELSE
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_payment_verification_metadata
  BEFORE INSERT OR UPDATE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.sync_payment_verification_metadata();

CREATE TRIGGER trg_payment_records_updated_at
  BEFORE UPDATE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Member Memberships (Strictly ONE active package per member at a time)
-- ----------------------------------------------------------------------------
CREATE TABLE public.member_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'superseded', 'revoked', 'expired')),
  source text NOT NULL DEFAULT 'admin_assigned'
    CHECK (source IN ('approval_default', 'admin_assigned', 'upgrade_approved', 'downgrade', 'backfill')),
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  payment_record_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  upgrade_request_id uuid REFERENCES public.upgrade_requests(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_member_memberships_dates CHECK (
    expires_at IS NULL OR expires_at > started_at
  ),
  CONSTRAINT chk_member_memberships_ended_state CHECK (
    (status = 'active' AND ended_at IS NULL)
    OR (status <> 'active' AND ended_at IS NOT NULL)
  )
);

COMMENT ON TABLE public.member_memberships IS
  'Authoritative membership ledger enforcing ONE active package per approved member.';

-- CRITICAL CONSTRAINT: Single active package per user
CREATE UNIQUE INDEX uq_member_memberships_one_active_per_user
  ON public.member_memberships (user_id)
  WHERE status = 'active';

CREATE INDEX idx_member_memberships_package_status
  ON public.member_memberships (package_id, status);

CREATE INDEX idx_member_memberships_user_started
  ON public.member_memberships (user_id, started_at DESC);

CREATE TRIGGER trg_member_memberships_updated_at
  BEFORE UPDATE ON public.member_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Attach upgrade_request guard trigger now that member_memberships exists
CREATE TRIGGER trg_guard_upgrade_request_workflow
  BEFORE INSERT OR UPDATE ON public.upgrade_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_upgrade_request_workflow();

-- ----------------------------------------------------------------------------
-- 6. Immutable Membership History Audit Log
-- ----------------------------------------------------------------------------
CREATE TABLE public.membership_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  to_package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  membership_id uuid REFERENCES public.member_memberships(id) ON DELETE SET NULL,
  payment_record_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  upgrade_request_id uuid REFERENCES public.upgrade_requests(id) ON DELETE SET NULL,
  action text NOT NULL
    CHECK (action IN ('assigned_default', 'upgraded', 'downgraded', 'reassigned', 'revoked', 'backfilled')),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.membership_history IS
  'Append-only audit trail of all membership assignments, upgrades, downgrades, and revocations.';

CREATE INDEX idx_membership_history_user_created
  ON public.membership_history (user_id, created_at DESC);

CREATE INDEX idx_membership_history_created
  ON public.membership_history (created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. Profile Sync & Default FREE POOL Assignment Triggers
-- ----------------------------------------------------------------------------

-- Keep legacy profiles.enrolled_track synchronized with active membership name
CREATE OR REPLACE FUNCTION public.sync_profile_enrolled_track_from_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_pkg_name text;
BEGIN
  SELECT mp.name
  INTO v_active_pkg_name
  FROM public.member_memberships mm
  JOIN public.membership_packages mp ON mp.id = mm.package_id
  WHERE mm.user_id = NEW.user_id
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
  LIMIT 1;

  UPDATE public.profiles p
  SET enrolled_track = v_active_pkg_name
  WHERE p.id = NEW.user_id
    AND p.enrolled_track IS DISTINCT FROM v_active_pkg_name;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_profile_enrolled_track_from_membership
  AFTER INSERT OR UPDATE OF status, package_id, expires_at
  ON public.member_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_enrolled_track_from_membership();

-- Automatically assign FREE POOL when a learner account transitions to approved
-- (preserves any existing active membership on re-approval after suspension)
CREATE OR REPLACE FUNCTION public.assign_default_free_pool_on_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_default_pkg_id uuid;
  v_new_membership_id uuid;
BEGIN
  IF NEW.role <> 'learner' OR NEW.approval_status <> 'approved' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.member_memberships mm
    WHERE mm.user_id = NEW.id
      AND mm.status = 'active'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT mp.id
  INTO v_default_pkg_id
  FROM public.membership_packages mp
  WHERE mp.is_default_on_approval = true
    AND mp.is_active = true
  LIMIT 1;

  IF v_default_pkg_id IS NULL THEN
    SELECT mp.id
    INTO v_default_pkg_id
    FROM public.membership_packages mp
    WHERE mp.code = 'free_pool'
      AND mp.is_active = true
    LIMIT 1;
  END IF;

  IF v_default_pkg_id IS NULL THEN
    RAISE EXCEPTION 'Default Free Course (free_pool) membership package is missing or inactive.';
  END IF;

  INSERT INTO public.member_memberships (
    user_id,
    package_id,
    status,
    source,
    assigned_by,
    notes,
    started_at
  )
  VALUES (
    NEW.id,
    v_default_pkg_id,
    'active',
    'approval_default',
    COALESCE(NEW.reviewed_by, auth.uid()),
    'Automatic Free Course (FREE POOL) assignment upon account approval.',
    now()
  )
  RETURNING id INTO v_new_membership_id;

  INSERT INTO public.membership_history (
    user_id,
    from_package_id,
    to_package_id,
    membership_id,
    action,
    actor_id,
    reason
  )
  VALUES (
    NEW.id,
    NULL,
    v_default_pkg_id,
    v_new_membership_id,
    'assigned_default',
    COALESCE(NEW.reviewed_by, auth.uid()),
    'Account approved; default Free Pool membership activated.'
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assign_default_free_pool_on_approval
  AFTER INSERT OR UPDATE OF approval_status, role
  ON public.profiles
  FOR EACH ROW
  WHEN (NEW.role = 'learner' AND NEW.approval_status = 'approved')
  EXECUTE FUNCTION public.assign_default_free_pool_on_approval();

-- ----------------------------------------------------------------------------
-- 8. Non-Recursive Package & Course Authorization Helpers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_active_package_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT mm.package_id
  FROM public.member_memberships mm
  JOIN public.membership_packages mp ON mp.id = mm.package_id
  WHERE mm.user_id = auth.uid()
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
    AND mp.is_active = true
    AND public.current_user_is_approved()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_active_package_code()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT mp.code
  FROM public.member_memberships mm
  JOIN public.membership_packages mp ON mp.id = mm.package_id
  WHERE mm.user_id = auth.uid()
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
    AND mp.is_active = true
    AND public.current_user_is_approved()
  LIMIT 1;
$$;

-- Updated course access helper: combines active package entitlements with manual enrollments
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
          AND (
            EXISTS (
              SELECT 1
              FROM public.enrollments e
              WHERE e.user_id = auth.uid()
                AND e.course_id = c.id
                AND e.status IN ('active', 'completed')
                AND (e.expires_at IS NULL OR e.expires_at > now())
            )
            OR EXISTS (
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
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 9. Transactional Administrator RPCs (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 9.1 Admin Verify Payment & Atomically Assign / Upgrade Membership
CREATE OR REPLACE FUNCTION public.admin_verify_payment_and_assign_membership(
  p_user_id uuid,
  p_package_id uuid,
  p_amount_ugx integer,
  p_payment_method text,
  p_external_reference text,
  p_payer_name text DEFAULT '',
  p_payer_phone text DEFAULT '',
  p_paid_at timestamptz DEFAULT now(),
  p_upgrade_request_id uuid DEFAULT NULL,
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
  v_target_role text;
  v_target_status text;
  v_new_pkg public.membership_packages%ROWTYPE;
  v_prev_membership public.member_memberships%ROWTYPE;
  v_prev_pkg_price integer := 0;
  v_payment_id uuid;
  v_new_membership public.member_memberships%ROWTYPE;
  v_action text;
  v_source text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify payments and assign memberships.';
  END IF;

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot assign learner memberships to their own account.';
  END IF;

  IF p_amount_ugx IS NULL OR p_amount_ugx < 0 THEN
    RAISE EXCEPTION 'Payment amount must be non-negative.';
  END IF;

  IF btrim(COALESCE(p_external_reference, '')) = '' THEN
    RAISE EXCEPTION 'A payment reference is required for manual payment verification.';
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'Membership expiration timestamp must be in the future.';
  END IF;

  -- Lock target profile to serialize concurrent updates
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

  IF p_payment_method <> 'waiver' AND p_amount_ugx < v_new_pkg.price_ugx THEN
    RAISE EXCEPTION 'Verified payment amount (% UGX) is less than package price (% UGX). Use waiver or record full amount.',
      p_amount_ugx, v_new_pkg.price_ugx;
  END IF;

  -- Validate optional upgrade_request_id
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

  -- Lock & supersede any existing active membership
  SELECT *
  INTO v_prev_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.status = 'active'
  FOR UPDATE;

  IF v_prev_membership.id IS NOT NULL THEN
    SELECT mp.price_ugx
    INTO v_prev_pkg_price
    FROM public.membership_packages mp
    WHERE mp.id = v_prev_membership.package_id;

    UPDATE public.member_memberships
    SET status = 'superseded',
        ended_at = now()
    WHERE id = v_prev_membership.id;
  END IF;

  -- Record verified manual payment
  INSERT INTO public.payment_records (
    user_id,
    package_id,
    upgrade_request_id,
    amount_ugx,
    currency,
    payment_method,
    external_reference,
    payer_name,
    payer_phone,
    paid_at,
    verification_status,
    verified_by,
    verified_at,
    verification_notes,
    recorded_by
  )
  VALUES (
    p_user_id,
    p_package_id,
    p_upgrade_request_id,
    p_amount_ugx,
    'UGX',
    p_payment_method,
    btrim(p_external_reference),
    COALESCE(btrim(p_payer_name), ''),
    COALESCE(btrim(p_payer_phone), ''),
    COALESCE(p_paid_at, now()),
    'verified',
    v_actor_id,
    now(),
    COALESCE(btrim(p_verification_notes), ''),
    v_actor_id
  )
  RETURNING id INTO v_payment_id;

  IF v_prev_membership.id IS NULL THEN
    v_action := CASE WHEN v_new_pkg.is_default_on_approval THEN 'assigned_default' ELSE 'upgraded' END;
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
    v_payment_id,
    p_upgrade_request_id,
    COALESCE(btrim(p_verification_notes), ''),
    now(),
    p_expires_at
  )
  RETURNING * INTO v_new_membership;

  IF p_upgrade_request_id IS NOT NULL THEN
    UPDATE public.upgrade_requests
    SET status = 'approved',
        admin_notes = COALESCE(NULLIF(btrim(p_verification_notes), ''), admin_notes),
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
    v_payment_id,
    p_upgrade_request_id,
    v_action,
    v_actor_id,
    COALESCE(NULLIF(btrim(p_verification_notes), ''), 'Manual payment verified and package activated.')
  );

  RETURN v_new_membership;
END;
$$;

-- 9.2 Admin Direct Package Assignment / Downgrade / Adjustment
--     Paid packages require either an existing verified payment_record_id
--     or an explicit non-empty administrative justification reason.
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
    RAISE EXCEPTION 'Only approved administrators may assign or change memberships.';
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

  IF p_payment_record_id IS NOT NULL THEN
    PERFORM 1
    FROM public.payment_records pr
    WHERE pr.id = p_payment_record_id
      AND pr.user_id = p_user_id
      AND pr.package_id = p_package_id
      AND pr.verification_status = 'verified';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Provided payment record is not verified for this member and package.';
    END IF;
  ELSIF v_new_pkg.price_ugx > 0 AND v_reason_clean = '' THEN
    RAISE EXCEPTION 'Assigning a paid package without a verified payment record requires an explicit administrative reason.';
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

  SELECT *
  INTO v_prev_membership
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.status = 'active'
  FOR UPDATE;

  IF v_prev_membership.id IS NOT NULL THEN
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
    v_action := CASE WHEN v_new_pkg.is_default_on_approval THEN 'assigned_default' ELSE 'reassigned' END;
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
    v_reason_clean,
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
    COALESCE(NULLIF(v_reason_clean, ''), 'Membership updated by administrator.')
  );

  RETURN v_new_membership;
END;
$$;

-- 9.3 Admin Reject Upgrade Request
CREATE OR REPLACE FUNCTION public.admin_reject_upgrade_request(
  p_request_id uuid,
  p_reason text
)
RETURNS public.upgrade_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_updated public.upgrade_requests%ROWTYPE;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may reject upgrade requests.';
  END IF;

  IF v_reason_clean = '' THEN
    RAISE EXCEPTION 'A rejection reason is required.';
  END IF;

  UPDATE public.upgrade_requests ur
  SET status = 'rejected',
      admin_notes = v_reason_clean,
      reviewed_by = v_actor_id,
      reviewed_at = now()
  WHERE ur.id = p_request_id
    AND ur.status IN ('pending', 'payment_submitted')
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Open upgrade request not found or already closed.';
  END IF;

  RETURN v_updated;
END;
$$;

-- Function privilege locks
REVOKE ALL ON FUNCTION public.protect_system_membership_packages() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_upgrade_request_workflow() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_payment_verification_metadata() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_profile_enrolled_track_from_membership() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assign_default_free_pool_on_approval() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_active_package_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_active_package_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_verify_payment_and_assign_membership(
  uuid, uuid, integer, text, text, text, text, timestamptz, uuid, text, timestamptz
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_assign_membership(
  uuid, uuid, text, uuid, uuid, timestamptz
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_reject_upgrade_request(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_user_active_package_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_active_package_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_payment_and_assign_membership(
  uuid, uuid, integer, text, text, text, text, timestamptz, uuid, text, timestamptz
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assign_membership(
  uuid, uuid, text, uuid, uuid, timestamptz
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_upgrade_request(uuid, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 10. Non-Destructive Backfill for Pre-Existing Approved Learners
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_free_id uuid;
  v_full_id uuid;
  v_psych_id uuid;
  v_profile record;
  v_target_pkg_id uuid;
  v_new_membership_id uuid;
BEGIN
  SELECT id INTO v_free_id FROM public.membership_packages WHERE code = 'free_pool';
  SELECT id INTO v_full_id FROM public.membership_packages WHERE code = 'full_course';
  SELECT id INTO v_psych_id FROM public.membership_packages WHERE code = 'psychological_course';

  FOR v_profile IN
    SELECT p.id, p.enrolled_track, p.reviewed_by
    FROM public.profiles p
    WHERE p.role = 'learner'
      AND p.approval_status = 'approved'
      AND NOT EXISTS (
        SELECT 1
        FROM public.member_memberships mm
        WHERE mm.user_id = p.id
          AND mm.status = 'active'
      )
  LOOP
    v_target_pkg_id := CASE
      WHEN lower(btrim(COALESCE(v_profile.enrolled_track, ''))) = 'full course'
        AND v_full_id IS NOT NULL THEN v_full_id
      WHEN lower(btrim(COALESCE(v_profile.enrolled_track, ''))) IN ('psychological course', 'psychological part')
        AND v_psych_id IS NOT NULL THEN v_psych_id
      ELSE v_free_id
    END;

    IF v_target_pkg_id IS NOT NULL THEN
      INSERT INTO public.member_memberships (
        user_id,
        package_id,
        status,
        source,
        assigned_by,
        notes,
        started_at
      )
      VALUES (
        v_profile.id,
        v_target_pkg_id,
        'active',
        'backfill',
        v_profile.reviewed_by,
        'Initial non-destructive migration backfill from existing approved learner profile.',
        now()
      )
      RETURNING id INTO v_new_membership_id;

      INSERT INTO public.membership_history (
        user_id,
        from_package_id,
        to_package_id,
        membership_id,
        action,
        actor_id,
        reason
      )
      VALUES (
        v_profile.id,
        NULL,
        v_target_pkg_id,
        v_new_membership_id,
        'backfilled',
        v_profile.reviewed_by,
        'Backfilled from pre-existing approved profile during Phase A migration.'
      );
    END IF;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. Row Level Security & Least-Privilege Grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.membership_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upgrade_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.membership_packages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.package_courses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.upgrade_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.payment_records FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.member_memberships FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.membership_history FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.membership_packages TO service_role;
GRANT ALL ON public.package_courses TO service_role;
GRANT ALL ON public.upgrade_requests TO service_role;
GRANT ALL ON public.payment_records TO service_role;
GRANT ALL ON public.member_memberships TO service_role;
GRANT ALL ON public.membership_history TO service_role;

-- Public landing page & course catalog read-only grants
GRANT SELECT ON public.membership_packages TO anon;
GRANT SELECT ON public.package_courses TO anon;

-- Authenticated least-privilege grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.membership_packages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.package_courses TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.upgrade_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.payment_records TO authenticated;
GRANT SELECT ON public.member_memberships TO authenticated;
GRANT SELECT ON public.membership_history TO authenticated;

-- 11.1 membership_packages
CREATE POLICY "membership_packages_select_anon_active"
  ON public.membership_packages
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "membership_packages_select_authenticated"
  ON public.membership_packages
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR is_active = true
  );

CREATE POLICY "membership_packages_insert_admin"
  ON public.membership_packages
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "membership_packages_update_admin"
  ON public.membership_packages
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "membership_packages_delete_admin"
  ON public.membership_packages
  FOR DELETE
  TO authenticated
  USING (
    public.current_user_is_admin()
    AND is_system_package = false
  );

-- 11.2 package_courses
CREATE POLICY "package_courses_select_anon_published"
  ON public.package_courses
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.membership_packages mp
      JOIN public.courses c ON c.id = package_courses.course_id
      WHERE mp.id = package_courses.package_id
        AND mp.is_active = true
        AND c.is_published = true
        AND c.is_archived = false
    )
  );

CREATE POLICY "package_courses_select_authenticated"
  ON public.package_courses
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.membership_packages mp
      JOIN public.courses c ON c.id = package_courses.course_id
      WHERE mp.id = package_courses.package_id
        AND mp.is_active = true
        AND c.is_published = true
        AND c.is_archived = false
    )
  );

CREATE POLICY "package_courses_insert_admin"
  ON public.package_courses
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "package_courses_update_admin"
  ON public.package_courses
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "package_courses_delete_admin"
  ON public.package_courses
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 11.3 upgrade_requests
CREATE POLICY "upgrade_requests_select_own_or_admin"
  ON public.upgrade_requests
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

CREATE POLICY "upgrade_requests_insert_approved_learner_or_admin"
  ON public.upgrade_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
      AND status IN ('pending', 'payment_submitted')
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
    )
  );

CREATE POLICY "upgrade_requests_update_own_open_or_admin"
  ON public.upgrade_requests
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
      AND status IN ('pending', 'payment_submitted')
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
      AND status IN ('pending', 'payment_submitted', 'cancelled')
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
    )
  );

-- 11.4 payment_records (learners read own records only; admins manage records)
CREATE POLICY "payment_records_select_own_or_admin"
  ON public.payment_records
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

CREATE POLICY "payment_records_insert_admin"
  ON public.payment_records
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "payment_records_update_admin"
  ON public.payment_records
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- 11.5 member_memberships (read-only via table API; mutations exclusively via SECURITY DEFINER RPCs/triggers)
CREATE POLICY "member_memberships_select_own_or_admin"
  ON public.member_memberships
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

-- 11.6 membership_history (immutable audit trail)
CREATE POLICY "membership_history_select_own_or_admin"
  ON public.membership_history
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

COMMIT;
