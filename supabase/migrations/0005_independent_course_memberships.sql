-- ============================================================================
-- DWAYZ Forex Academy - Independent Multi-Course Memberships & RLS Enforcement
-- File: supabase/migrations/0005_independent_course_memberships.sql
--
-- Depends on:
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--   (Optional / Recommended) supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--
-- Core Business Rules Enforced at Database Layer:
--   1. Independent Products (Zero Inheritance / Zero Bundling):
--        - free_pool            (Free Course, UGX 0)
--        - full_course          (Full Course, UGX 200,000)
--        - psychological_course (Psychological Course, UGX 100,000)
--      Each course/package is purchased, verified, activated, suspended,
--      revoked, and restored independently.
--   2. Multiple Simultaneous Active Memberships:
--        Replaces single-active-per-user uniqueness with per-(user_id, package_id)
--        active uniqueness so a learner may hold any combination of active packages.
--   3. Strict Payment Verification Gate:
--        Paid packages (price_ugx > 0) cannot be activated or restored without
--        a matching verified payment_records row (verification_status = 'verified').
--        Unverified ('pending', 'rejected', 'reversed') payments never grant access.
--   4. Independent Access Control Across LMS & Chat:
--        Revoking or suspending one membership removes access ONLY to that
--        package's courses, lessons, resources, videos, live sessions,
--        assignments, assessments, and chat room while leaving all other
--        active memberships intact.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Align Official Independent Membership Packages
-- ----------------------------------------------------------------------------
UPDATE public.membership_packages
SET
  name = CASE code
    WHEN 'free_pool' THEN 'Free Course'
    WHEN 'full_course' THEN 'Full Course'
    WHEN 'psychological_course' THEN 'Psychological Course'
    ELSE name
  END,
  price_ugx = CASE code
    WHEN 'free_pool' THEN 0
    WHEN 'full_course' THEN 200000
    WHEN 'psychological_course' THEN 100000
    ELSE price_ugx
  END,
  is_active = true
WHERE code IN ('free_pool', 'full_course', 'psychological_course');

-- ----------------------------------------------------------------------------
-- 2. Evolve member_memberships & membership_history for Independent Packages
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.uq_member_memberships_one_active_per_user;

CREATE UNIQUE INDEX IF NOT EXISTS uq_member_memberships_one_active_per_user_package
  ON public.member_memberships (user_id, package_id)
  WHERE status = 'active';

ALTER TABLE public.member_memberships
  DROP CONSTRAINT IF EXISTS member_memberships_status_check,
  DROP CONSTRAINT IF EXISTS chk_member_memberships_status,
  DROP CONSTRAINT IF EXISTS chk_member_memberships_ended_state,
  DROP CONSTRAINT IF EXISTS member_memberships_source_check,
  DROP CONSTRAINT IF EXISTS chk_member_memberships_source;

ALTER TABLE public.member_memberships
  ADD CONSTRAINT chk_member_memberships_status
    CHECK (status IN ('active', 'suspended', 'superseded', 'revoked', 'expired')),
  ADD CONSTRAINT chk_member_memberships_ended_state
    CHECK (
      (status = 'active' AND ended_at IS NULL)
      OR (status <> 'active' AND ended_at IS NOT NULL)
    ),
  ADD CONSTRAINT chk_member_memberships_source
    CHECK (source IN ('approval_default', 'admin_assigned', 'upgrade_approved', 'downgrade', 'restored', 'backfill'));

ALTER TABLE public.membership_history
  DROP CONSTRAINT IF EXISTS membership_history_action_check,
  DROP CONSTRAINT IF EXISTS chk_membership_history_action;

ALTER TABLE public.membership_history
  ADD CONSTRAINT chk_membership_history_action
    CHECK (
      action IN (
        'assigned_default',
        'activated',
        'upgraded',
        'downgraded',
        'reassigned',
        'suspended',
        'revoked',
        'restored',
        'backfilled'
      )
    );

-- ----------------------------------------------------------------------------
-- 3. Allow Independent Open Access/Upgrade Requests per (user_id, package_id)
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.uq_upgrade_requests_one_open_per_user;

CREATE UNIQUE INDEX IF NOT EXISTS uq_upgrade_requests_one_open_per_user_package
  ON public.upgrade_requests (user_id, requested_package_id)
  WHERE status IN ('pending', 'payment_submitted');

CREATE OR REPLACE FUNCTION public.guard_upgrade_request_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile_role text;
  v_profile_status text;
  v_already_active boolean := false;
  v_req_pkg_price integer;
  v_req_pkg_active boolean;
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.current_user_is_admin() THEN
      IF NEW.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Learners may only submit course access requests for their own account.';
      END IF;
    END IF;

    SELECT p.role, p.approval_status
    INTO v_profile_role, v_profile_status
    FROM public.profiles p
    WHERE p.id = NEW.user_id;

    IF v_profile_role IS NULL OR v_profile_role <> 'learner' OR v_profile_status <> 'approved' THEN
      RAISE EXCEPTION 'Only approved learners can submit course access requests.';
    END IF;

    SELECT mp.price_ugx, mp.is_active
    INTO v_req_pkg_price, v_req_pkg_active
    FROM public.membership_packages mp
    WHERE mp.id = NEW.requested_package_id;

    IF v_req_pkg_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Requested membership package is not currently active.';
    END IF;

    IF v_req_pkg_price IS NULL OR v_req_pkg_price < 0 THEN
      RAISE EXCEPTION 'Invalid membership package price.';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.member_memberships mm
      WHERE mm.user_id = NEW.user_id
        AND mm.package_id = NEW.requested_package_id
        AND mm.status = 'active'
        AND (mm.expires_at IS NULL OR mm.expires_at > now())
    )
    INTO v_already_active;

    IF v_already_active THEN
      RAISE EXCEPTION 'Member already holds an active membership for the requested course.';
    END IF;

    -- Independent product model: do not bind to an unrelated active package
    NEW.current_package_id := NULL;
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
        RAISE EXCEPTION 'Unauthorized access request update.';
      END IF;

      IF OLD.status NOT IN ('pending', 'payment_submitted') THEN
        RAISE EXCEPTION 'Closed requests cannot be modified.';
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
        RAISE EXCEPTION 'Learners cannot alter protected request review fields.';
      END IF;

      IF NEW.status NOT IN ('pending', 'payment_submitted', 'cancelled') THEN
        RAISE EXCEPTION 'Only an administrator can approve or reject a course access request.';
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

-- ----------------------------------------------------------------------------
-- 4. Keep profiles.enrolled_track Synchronized With All Active Packages
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_profile_enrolled_track_from_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_pkg_names text;
BEGIN
  SELECT string_agg(mp.name, ', ' ORDER BY mp.sort_order ASC, mp.name ASC)
  INTO v_active_pkg_names
  FROM public.member_memberships mm
  JOIN public.membership_packages mp ON mp.id = mm.package_id
  WHERE mm.user_id = NEW.user_id
    AND mm.status = 'active'
    AND (mm.expires_at IS NULL OR mm.expires_at > now())
    AND mp.is_active = true;

  UPDATE public.profiles p
  SET enrolled_track = v_active_pkg_names
  WHERE p.id = NEW.user_id
    AND p.enrolled_track IS DISTINCT FROM v_active_pkg_names;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Set-Based Multi-Package Authorization Helpers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_has_active_package(p_package_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    public.current_user_is_admin()
    OR (
      p_package_id IS NOT NULL
      AND public.current_user_is_approved()
      AND EXISTS (
        SELECT 1
        FROM public.member_memberships mm
        JOIN public.membership_packages mp ON mp.id = mm.package_id
        WHERE mm.user_id = auth.uid()
          AND mm.package_id = p_package_id
          AND mm.status = 'active'
          AND (mm.expires_at IS NULL OR mm.expires_at > now())
          AND mp.is_active = true
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_has_package_code(p_package_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    public.current_user_is_admin()
    OR (
      p_package_code IS NOT NULL
      AND public.current_user_is_approved()
      AND EXISTS (
        SELECT 1
        FROM public.member_memberships mm
        JOIN public.membership_packages mp ON mp.id = mm.package_id
        WHERE mm.user_id = auth.uid()
          AND mp.code = p_package_code
          AND mm.status = 'active'
          AND (mm.expires_at IS NULL OR mm.expires_at > now())
          AND mp.is_active = true
      )
    )
  );
$$;

-- Preserve 0003 single-value helpers deterministically without failing on multi-membership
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
  ORDER BY mp.sort_order DESC, mm.started_at DESC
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
  ORDER BY mp.sort_order DESC, mm.started_at DESC
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 6. Independent Chat Room Binding & Multi-Membership Room RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.chat_rooms
  ADD COLUMN IF NOT EXISTS package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS is_system_room boolean NOT NULL DEFAULT false;

ALTER TABLE public.chat_rooms
  DROP CONSTRAINT IF EXISTS chat_rooms_room_scope_check,
  DROP CONSTRAINT IF EXISTS chk_chat_rooms_scope_course,
  DROP CONSTRAINT IF EXISTS chk_chat_rooms_room_scope,
  DROP CONSTRAINT IF EXISTS chk_chat_rooms_scope_target;

ALTER TABLE public.chat_rooms
  ADD CONSTRAINT chk_chat_rooms_room_scope
    CHECK (room_scope IN ('general', 'course', 'package')),
  ADD CONSTRAINT chk_chat_rooms_scope_target
    CHECK (
      (room_scope = 'general' AND course_id IS NULL AND package_id IS NULL)
      OR (room_scope = 'course' AND course_id IS NOT NULL AND package_id IS NULL)
      OR (room_scope = 'package' AND course_id IS NULL AND package_id IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS idx_chat_rooms_package_active
  ON public.chat_rooms (package_id, is_active)
  WHERE package_id IS NOT NULL;

DO $$
DECLARE
  v_free_id uuid;
  v_full_id uuid;
  v_psych_id uuid;
BEGIN
  SELECT id INTO v_free_id FROM public.membership_packages WHERE code = 'free_pool';
  SELECT id INTO v_full_id FROM public.membership_packages WHERE code = 'full_course';
  SELECT id INTO v_psych_id FROM public.membership_packages WHERE code = 'psychological_course';

  IF v_free_id IS NOT NULL THEN
    INSERT INTO public.chat_rooms (
      slug, name, description, room_scope, course_id, package_id, is_active, is_locked, is_system_room
    )
    VALUES (
      'general-community-chat',
      'General Community Chat',
      'Community discussion space for approved Free Course (free_pool) members.',
      'package',
      NULL,
      v_free_id,
      true,
      false,
      true
    )
    ON CONFLICT (slug) DO UPDATE SET
      room_scope = 'package',
      course_id = NULL,
      package_id = EXCLUDED.package_id,
      is_system_room = true;
  END IF;

  IF v_full_id IS NOT NULL THEN
    INSERT INTO public.chat_rooms (
      slug, name, description, room_scope, course_id, package_id, is_active, is_locked, is_system_room
    )
    VALUES (
      'full-course-chat',
      'Full Course Chat',
      'Discussion channel for verified Full Course (full_course) members.',
      'package',
      NULL,
      v_full_id,
      true,
      false,
      true
    )
    ON CONFLICT (slug) DO UPDATE SET
      room_scope = 'package',
      course_id = NULL,
      package_id = EXCLUDED.package_id,
      is_system_room = true;
  END IF;

  IF v_psych_id IS NOT NULL THEN
    INSERT INTO public.chat_rooms (
      slug, name, description, room_scope, course_id, package_id, is_active, is_locked, is_system_room
    )
    VALUES (
      'psychological-course-chat',
      'Psychological Course Chat',
      'Discussion channel for verified Psychological Course (psychological_course) members.',
      'package',
      NULL,
      v_psych_id,
      true,
      false,
      true
    )
    ON CONFLICT (slug) DO UPDATE SET
      room_scope = 'package',
      course_id = NULL,
      package_id = EXCLUDED.package_id,
      is_system_room = true;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_read_room(p_room_id uuid)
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
        FROM public.chat_rooms r
        WHERE r.id = p_room_id
          AND r.is_active = true
          AND (
            (
              r.room_scope = 'package'
              AND r.package_id IS NOT NULL
              AND public.current_user_has_active_package(r.package_id)
            )
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
            )
            OR (
              r.room_scope = 'general'
              AND r.course_id IS NULL
              AND public.current_user_has_package_code('free_pool')
            )
          )
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_post_in_room(p_room_id uuid)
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
        FROM public.chat_rooms r
        WHERE r.id = p_room_id
          AND r.is_active = true
          AND r.is_locked = false
          AND (
            (
              r.room_scope = 'package'
              AND r.package_id IS NOT NULL
              AND public.current_user_has_active_package(r.package_id)
            )
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
            )
            OR (
              r.room_scope = 'general'
              AND r.course_id IS NULL
              AND public.current_user_has_package_code('free_pool')
            )
          )
      )
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 7. Conditionally Upgrade 0004 Package-Scoped LMS Helpers & Policies (If Present)
--    Replaces single-package checks with set-based current_user_has_active_package()
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'resources'
      AND column_name = 'package_id'
  ) THEN
    EXECUTE $sql$
      DROP POLICY IF EXISTS "resources_select_authenticated" ON public.resources;
      CREATE POLICY "resources_select_authenticated"
        ON public.resources
        FOR SELECT
        TO authenticated
        USING (
          public.current_user_is_admin()
          OR (
            is_published = true
            AND (
              course_id IS NULL
              OR EXISTS (
                SELECT 1
                FROM public.courses c
                WHERE c.id = course_id
                  AND c.is_published = true
                  AND c.is_archived = false
              )
            )
            AND (
              module_id IS NULL
              OR EXISTS (
                SELECT 1
                FROM public.modules m
                JOIN public.courses c ON c.id = m.course_id
                WHERE m.id = module_id
                  AND m.is_published = true
                  AND c.is_published = true
                  AND c.is_archived = false
              )
            )
            AND (
              (
                access_level = 'public_preview'
                AND package_id IS NULL
                AND NOT public.current_user_is_restricted()
              )
              OR (
                public.current_user_is_approved()
                AND (
                  (
                    access_level = 'approved_members'
                    AND (package_id IS NULL OR public.current_user_has_active_package(package_id))
                  )
                  OR (
                    access_level = 'package_only'
                    AND package_id IS NOT NULL
                    AND public.current_user_has_active_package(package_id)
                  )
                  OR (
                    access_level = 'enrolled_only'
                    AND course_id IS NOT NULL
                    AND public.current_user_has_course_access(course_id)
                    AND (package_id IS NULL OR public.current_user_has_active_package(package_id))
                  )
                )
              )
            )
          )
        );
    $sql$;
  END IF;

  IF to_regclass('public.video_library') IS NOT NULL THEN
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.current_user_can_access_video(p_video_id uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $fn$
        SELECT (
          public.current_user_is_admin()
          OR (
            public.current_user_is_approved()
            AND EXISTS (
              SELECT 1
              FROM public.video_library v
              WHERE v.id = p_video_id
                AND v.is_published = true
                AND (v.package_id IS NULL OR public.current_user_has_active_package(v.package_id))
                AND (
                  v.course_id IS NULL
                  OR (
                    EXISTS (
                      SELECT 1
                      FROM public.courses c
                      WHERE c.id = v.course_id
                        AND c.is_published = true
                        AND c.is_archived = false
                    )
                    AND (
                      public.current_user_has_course_access(v.course_id)
                      OR v.is_preview = true
                    )
                  )
                )
                AND (
                  v.module_id IS NULL
                  OR EXISTS (
                    SELECT 1
                    FROM public.modules m
                    JOIN public.courses c ON c.id = m.course_id
                    WHERE m.id = v.module_id
                      AND m.is_published = true
                      AND c.is_published = true
                      AND c.is_archived = false
                  )
                )
            )
          )
        );
      $fn$;
    $sql$;
  END IF;

  IF to_regclass('public.live_sessions') IS NOT NULL THEN
    EXECUTE $sql$
      DROP POLICY IF EXISTS "live_sessions_select_authorized" ON public.live_sessions;
      CREATE POLICY "live_sessions_select_authorized"
        ON public.live_sessions
        FOR SELECT
        TO authenticated
        USING (
          public.current_user_is_admin()
          OR (
            public.current_user_is_approved()
            AND is_published = true
            AND status <> 'cancelled'
            AND (package_id IS NULL OR public.current_user_has_active_package(package_id))
            AND (course_id IS NULL OR public.current_user_has_course_access(course_id))
          )
        );
    $sql$;
  END IF;

  IF to_regclass('public.assignments') IS NOT NULL THEN
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.current_user_can_access_assignment(p_assignment_id uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $fn$
        SELECT (
          public.current_user_is_admin()
          OR (
            public.current_user_is_approved()
            AND EXISTS (
              SELECT 1
              FROM public.assignments a
              JOIN public.courses c ON c.id = a.course_id
              WHERE a.id = p_assignment_id
                AND a.is_published = true
                AND c.is_published = true
                AND c.is_archived = false
                AND public.current_user_has_course_access(a.course_id)
                AND (a.package_id IS NULL OR public.current_user_has_active_package(a.package_id))
                AND (
                  a.module_id IS NULL
                  OR EXISTS (
                    SELECT 1
                    FROM public.modules m
                    WHERE m.id = a.module_id
                      AND m.course_id = a.course_id
                      AND m.is_published = true
                  )
                )
            )
          )
        );
      $fn$;

      CREATE OR REPLACE FUNCTION public.current_user_can_read_resource_storage(
        p_bucket_id text,
        p_object_name text
      )
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $fn$
        SELECT (
          p_bucket_id = 'member-resources'
          AND (
            public.current_user_is_admin()
            OR (
              public.current_user_is_approved()
              AND (
                EXISTS (
                  SELECT 1
                  FROM public.resources r
                  WHERE r.storage_bucket = 'member-resources'
                    AND r.storage_path = p_object_name
                    AND r.is_published = true
                    AND (
                      r.course_id IS NULL
                      OR EXISTS (
                        SELECT 1
                        FROM public.courses c
                        WHERE c.id = r.course_id
                          AND c.is_published = true
                          AND c.is_archived = false
                      )
                    )
                    AND (
                      r.module_id IS NULL
                      OR EXISTS (
                        SELECT 1
                        FROM public.modules m
                        JOIN public.courses c ON c.id = m.course_id
                        WHERE m.id = r.module_id
                          AND m.is_published = true
                          AND c.is_published = true
                          AND c.is_archived = false
                      )
                    )
                    AND (
                      (
                        r.access_level = 'approved_members'
                        AND (r.package_id IS NULL OR public.current_user_has_active_package(r.package_id))
                      )
                      OR (
                        r.access_level = 'package_only'
                        AND r.package_id IS NOT NULL
                        AND public.current_user_has_active_package(r.package_id)
                      )
                      OR (
                        r.access_level = 'enrolled_only'
                        AND r.course_id IS NOT NULL
                        AND public.current_user_has_course_access(r.course_id)
                        AND (r.package_id IS NULL OR public.current_user_has_active_package(r.package_id))
                      )
                    )
                )
                OR EXISTS (
                  SELECT 1
                  FROM public.assignments a
                  WHERE a.attachment_bucket = 'member-resources'
                    AND a.attachment_path = p_object_name
                    AND public.current_user_can_access_assignment(a.id)
                )
              )
            )
          )
        );
      $fn$;
    $sql$;
  END IF;

  IF to_regclass('public.assessments') IS NOT NULL THEN
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.current_user_can_access_assessment(p_assessment_id uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $fn$
        SELECT (
          public.current_user_is_admin()
          OR (
            public.current_user_is_approved()
            AND EXISTS (
              SELECT 1
              FROM public.assessments a
              JOIN public.courses c ON c.id = a.course_id
              WHERE a.id = p_assessment_id
                AND a.is_published = true
                AND c.is_published = true
                AND c.is_archived = false
                AND public.current_user_has_course_access(a.course_id)
                AND (a.package_id IS NULL OR public.current_user_has_active_package(a.package_id))
                AND (
                  a.module_id IS NULL
                  OR EXISTS (
                    SELECT 1
                    FROM public.modules m
                    WHERE m.id = a.module_id
                      AND m.course_id = a.course_id
                      AND m.is_published = true
                  )
                )
            )
          )
        );
      $fn$;
    $sql$;
  END IF;

  IF to_regclass('public.community_announcements') IS NOT NULL THEN
    EXECUTE $sql$
      DROP POLICY IF EXISTS "announcements_select_authorized" ON public.community_announcements;
      CREATE POLICY "announcements_select_authorized"
        ON public.community_announcements
        FOR SELECT
        TO authenticated
        USING (
          public.current_user_is_admin()
          OR (
            public.current_user_is_approved()
            AND is_published = true
            AND published_at <= now()
            AND (expires_at IS NULL OR expires_at > now())
            AND (
              target_scope = 'all_approved'
              OR (target_scope = 'package' AND public.current_user_has_active_package(package_id))
            )
          )
        );
    $sql$;
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Independent Membership Admin RPCs (Non-Superseding & Payment-Gated)
-- ----------------------------------------------------------------------------

-- 8.1 Activate an individual independent membership (paid packages require verified payment)
CREATE OR REPLACE FUNCTION public.admin_activate_independent_membership(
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
  v_pkg public.membership_packages%ROWTYPE;
  v_existing_same_pkg public.member_memberships%ROWTYPE;
  v_result_membership public.member_memberships%ROWTYPE;
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_source text;
  v_action text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may activate course memberships.';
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
    RAISE EXCEPTION 'Member account must be approved before activating a course membership.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package does not exist or is inactive.';
  END IF;

  IF v_pkg.price_ugx > 0 THEN
    IF p_payment_record_id IS NULL THEN
      RAISE EXCEPTION 'Paid course packages (% UGX) require a verified payment record before activation.', v_pkg.price_ugx;
    END IF;

    PERFORM 1
    FROM public.payment_records pr
    WHERE pr.id = p_payment_record_id
      AND pr.user_id = p_user_id
      AND pr.package_id = p_package_id
      AND pr.verification_status = 'verified'
      AND (pr.payment_method = 'waiver' OR pr.amount_ugx >= v_pkg.price_ugx);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Payment record is missing, unverified, or insufficient for this course package.';
    END IF;
  ELSIF p_payment_record_id IS NOT NULL THEN
    PERFORM 1
    FROM public.payment_records pr
    WHERE pr.id = p_payment_record_id
      AND pr.user_id = p_user_id
      AND pr.package_id = p_package_id
      AND pr.verification_status = 'verified';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced payment record does not belong to this learner and package.';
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
      RAISE EXCEPTION 'Referenced access request is missing, closed, or does not match member/package.';
    END IF;
  END IF;

  -- Check ONLY for an active membership on THIS SAME package_id; never disturb other packages
  SELECT *
  INTO v_existing_same_pkg
  FROM public.member_memberships mm
  WHERE mm.user_id = p_user_id
    AND mm.package_id = p_package_id
    AND mm.status = 'active'
  FOR UPDATE;

  IF v_existing_same_pkg.id IS NOT NULL THEN
    UPDATE public.member_memberships
    SET
      payment_record_id = COALESCE(p_payment_record_id, payment_record_id),
      upgrade_request_id = COALESCE(p_upgrade_request_id, upgrade_request_id),
      expires_at = COALESCE(p_expires_at, expires_at),
      notes = CASE WHEN v_reason_clean <> '' THEN v_reason_clean ELSE notes END,
      assigned_by = v_actor_id
    WHERE id = v_existing_same_pkg.id
    RETURNING * INTO v_result_membership;

    v_action := 'reassigned';
  ELSE
    v_source := CASE
      WHEN p_upgrade_request_id IS NOT NULL THEN 'upgrade_approved'
      WHEN v_pkg.is_default_on_approval THEN 'approval_default'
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
    RETURNING * INTO v_result_membership;

    v_action := CASE WHEN v_pkg.is_default_on_approval THEN 'assigned_default' ELSE 'activated' END;
  END IF;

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
    NULL,
    p_package_id,
    v_result_membership.id,
    p_payment_record_id,
    p_upgrade_request_id,
    v_action,
    v_actor_id,
    COALESCE(NULLIF(v_reason_clean, ''), 'Independent course membership activated by administrator.')
  );

  RETURN v_result_membership;
END;
$$;

-- 8.2 Verify manual payment & activate ONLY that package membership (non-superseding)
--     Keeps 0003 signature intact for full backward compatibility.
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
  v_pkg public.membership_packages%ROWTYPE;
  v_payment_id uuid;
  v_new_membership public.member_memberships%ROWTYPE;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may verify payments and activate memberships.';
  END IF;

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot verify payments for their own account.';
  END IF;

  IF p_amount_ugx IS NULL OR p_amount_ugx < 0 THEN
    RAISE EXCEPTION 'Payment amount must be non-negative.';
  END IF;

  IF btrim(COALESCE(p_external_reference, '')) = '' THEN
    RAISE EXCEPTION 'A payment reference is required for manual payment verification.';
  END IF;

  SELECT *
  INTO v_pkg
  FROM public.membership_packages mp
  WHERE mp.id = p_package_id
    AND mp.is_active = true
  FOR SHARE;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Target membership package does not exist or is inactive.';
  END IF;

  IF p_payment_method <> 'waiver' AND p_amount_ugx < v_pkg.price_ugx THEN
    RAISE EXCEPTION 'Verified payment amount (% UGX) is less than course price (% UGX).',
      p_amount_ugx, v_pkg.price_ugx;
  END IF;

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

  v_new_membership := public.admin_activate_independent_membership(
    p_user_id,
    p_package_id,
    COALESCE(NULLIF(btrim(p_verification_notes), ''), 'Manual payment verified and course membership activated.'),
    v_payment_id,
    p_upgrade_request_id,
    p_expires_at
  );

  RETURN v_new_membership;
END;
$$;

-- 8.3 Verify an existing pending payment_records row and activate that package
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

  IF v_payment.verification_status IN ('rejected', 'reversed') THEN
    RAISE EXCEPTION 'Rejected or reversed payments cannot be activated.';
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
    RAISE EXCEPTION 'Payment amount (% UGX) is less than required course price (% UGX).',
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

  RETURN public.admin_activate_independent_membership(
    v_payment.user_id,
    v_payment.package_id,
    COALESCE(NULLIF(v_notes_clean, ''), 'Existing payment verified and course membership activated.'),
    v_payment.id,
    v_payment.upgrade_request_id,
    p_expires_at
  );
END;
$$;

-- 8.4 Update 0003 admin_assign_membership to be non-superseding & require verified payment for paid tiers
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
BEGIN
  RETURN public.admin_activate_independent_membership(
    p_user_id,
    p_package_id,
    p_reason,
    p_payment_record_id,
    p_upgrade_request_id,
    p_expires_at
  );
END;
$$;

-- 8.5 Suspend, revoke, or restore an INDIVIDUAL course membership without affecting others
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
  v_reason_clean text := btrim(COALESCE(p_reason, ''));
  v_pkg public.membership_packages%ROWTYPE;
  v_target_membership public.member_memberships%ROWTYPE;
  v_verified_payment_id uuid;
  v_updated public.member_memberships%ROWTYPE;
  v_action text;
BEGIN
  IF NOT (public.current_user_is_admin() OR public.is_privileged_db_context()) THEN
    RAISE EXCEPTION 'Only approved administrators may change individual membership status.';
  END IF;

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Administrators cannot alter memberships on their own account.';
  END IF;

  IF p_next_status NOT IN ('active', 'suspended', 'revoked') THEN
    RAISE EXCEPTION 'Target membership status must be active, suspended, or revoked.';
  END IF;

  IF p_next_status IN ('suspended', 'revoked') AND v_reason_clean = '' THEN
    RAISE EXCEPTION 'A reason is required when suspending or revoking a course membership.';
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
    mm.started_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_target_membership.id IS NULL THEN
    RAISE EXCEPTION 'No membership record exists for this learner and course package.';
  END IF;

  IF p_next_status = 'active' THEN
    IF v_target_membership.status = 'active' THEN
      RETURN v_target_membership;
    END IF;

    -- Restoring a paid package requires an existing verified payment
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
        SELECT pr.id
        INTO v_verified_payment_id
        FROM public.payment_records pr
        WHERE pr.user_id = p_user_id
          AND pr.package_id = p_package_id
          AND pr.verification_status = 'verified'
          AND (pr.payment_method = 'waiver' OR pr.amount_ugx >= v_pkg.price_ugx)
        ORDER BY pr.verified_at DESC NULLS LAST, pr.created_at DESC
        LIMIT 1;
      END IF;

      IF v_verified_payment_id IS NULL THEN
        RAISE EXCEPTION 'Restoring a paid course requires a verified payment record.';
      END IF;
    ELSE
      v_verified_payment_id := v_target_membership.payment_record_id;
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
    CASE WHEN p_next_status IN ('suspended', 'revoked') THEN p_package_id ELSE NULL END,
    CASE WHEN p_next_status = 'active' THEN p_package_id ELSE NULL END,
    v_updated.id,
    v_updated.payment_record_id,
    v_updated.upgrade_request_id,
    v_action,
    v_actor_id,
    COALESCE(NULLIF(v_reason_clean, ''), 'Course membership status updated by administrator.')
  );

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. Function Execute Grants (Least-Privilege)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.current_user_has_active_package(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_has_package_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_active_package_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_active_package_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_read_room(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_post_in_room(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_activate_independent_membership(uuid, uuid, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_verify_payment_and_assign_membership(
  uuid, uuid, integer, text, text, text, text, timestamptz, uuid, text, timestamptz
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_assign_membership(uuid, uuid, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_individual_membership_status(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_has_active_package(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_has_package_code(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_active_package_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_active_package_code() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_read_room(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_post_in_room(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_activate_independent_membership(uuid, uuid, text, uuid, uuid, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_verify_payment_and_assign_membership(
  uuid, uuid, integer, text, text, text, text, timestamptz, uuid, text, timestamptz
) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_verify_existing_payment_and_activate(uuid, text, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_assign_membership(uuid, uuid, text, uuid, uuid, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_individual_membership_status(uuid, uuid, text, text) TO authenticated, service_role;

COMMIT;
