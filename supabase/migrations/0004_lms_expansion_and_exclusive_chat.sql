-- ============================================================================
-- DWAYZ Forex Academy - LMS Expansion, Exclusive Package Chat & Storage Hardening
-- File: supabase/migrations/0004_lms_expansion_and_exclusive_chat.sql
--
-- Depends on:
--   supabase/migrations/0001_initial_lms_schema.sql
--   supabase/migrations/0002_storage_buckets_and_policies.sql
--   supabase/migrations/0003_membership_packages_and_payments.sql
--
-- Scope:
--   1. Exclusive package-scoped community chat rooms:
--        - General Community Chat    -> free_pool only
--        - Full Course Chat          -> full_course only
--        - Psychological Course Chat -> psychological_course only
--      Upgrading from free_pool immediately revokes General Community Chat
--      read/post/realtime access at the PostgreSQL RLS layer.
--   2. Community announcements (academy-wide or package-targeted).
--   3. Package-scoped resources ('package_only') + updated storage helper.
--   4. Recorded Video Library (video_library) + lesson video reference +
--      updated lesson-materials storage helper.
--   5. Live Sessions (live_sessions) with package/course-gated meeting URLs.
--   6. Assignments & learner submissions + isolated assignment-submissions bucket.
--   7. Assessments, questions, admin-only answer keys (assessment_answer_keys),
--      immutable attempts, and server-graded submit_assessment_attempt() RPC.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Exclusive Package Community Chat Rooms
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

CREATE OR REPLACE FUNCTION public.protect_system_chat_rooms()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.is_system_room = true THEN
      RAISE EXCEPTION 'Official package community chat rooms cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_system_room = true THEN
    IF NEW.slug IS DISTINCT FROM OLD.slug
      OR NEW.room_scope IS DISTINCT FROM OLD.room_scope
      OR NEW.course_id IS DISTINCT FROM OLD.course_id
      OR NEW.package_id IS DISTINCT FROM OLD.package_id
      OR NEW.is_system_room IS DISTINCT FROM OLD.is_system_room
    THEN
      RAISE EXCEPTION 'System chat room slug, scope, and bound target cannot be altered.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_system_chat_rooms ON public.chat_rooms;
CREATE TRIGGER trg_protect_system_chat_rooms
  BEFORE UPDATE OR DELETE ON public.chat_rooms
  FOR EACH ROW EXECUTE FUNCTION public.protect_system_chat_rooms();

-- Seed / align the three exclusive package community chat rooms
DO $$
DECLARE
  v_free_id uuid;
  v_full_id uuid;
  v_psych_id uuid;
  v_existing_general_chat_id uuid;
  v_legacy_general_id uuid;
BEGIN
  SELECT id INTO v_free_id FROM public.membership_packages WHERE code = 'free_pool';
  SELECT id INTO v_full_id FROM public.membership_packages WHERE code = 'full_course';
  SELECT id INTO v_psych_id FROM public.membership_packages WHERE code = 'psychological_course';

  -- Bind any pre-existing legacy general room cleanly to free_pool without colliding
  -- if a 'general-community-chat' slug row already exists.
  SELECT cr.id
  INTO v_existing_general_chat_id
  FROM public.chat_rooms cr
  WHERE cr.slug = 'general-community-chat'
  LIMIT 1;

  IF v_existing_general_chat_id IS NULL THEN
    SELECT cr.id
    INTO v_legacy_general_id
    FROM public.chat_rooms cr
    WHERE cr.room_scope = 'general'
      AND cr.slug IN ('general', 'general-community')
    ORDER BY cr.created_at ASC
    LIMIT 1;

    IF v_legacy_general_id IS NOT NULL AND v_free_id IS NOT NULL THEN
      UPDATE public.chat_rooms
      SET slug = 'general-community-chat',
          name = COALESCE(NULLIF(btrim(name), ''), 'General Community Chat'),
          room_scope = 'package',
          course_id = NULL,
          package_id = v_free_id,
          is_system_room = true
      WHERE id = v_legacy_general_id;
    END IF;
  END IF;

  IF v_free_id IS NOT NULL THEN
    INSERT INTO public.chat_rooms (
      slug, name, description, room_scope, course_id, package_id, is_active, is_locked, is_system_room
    )
    VALUES (
      'general-community-chat',
      'General Community Chat',
      'Community discussion space exclusive to approved Free Course (FREE POOL) members.',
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
      'Exclusive community discussion channel for verified Full Course members.',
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
      'Exclusive community discussion channel for verified Psychological Course members.',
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

-- Update chat room read & post helpers so package rooms are strictly exclusive
-- and any legacy room_scope = 'general' room is strictly limited to free_pool only.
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
              AND r.package_id = public.current_user_active_package_id()
            )
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
            )
            OR (
              r.room_scope = 'general'
              AND r.course_id IS NULL
              AND public.current_user_active_package_code() = 'free_pool'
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
              AND r.package_id = public.current_user_active_package_id()
            )
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
            )
            OR (
              r.room_scope = 'general'
              AND r.course_id IS NULL
              AND public.current_user_active_package_code() = 'free_pool'
            )
          )
      )
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. Community Announcements
-- ----------------------------------------------------------------------------
CREATE TABLE public.community_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  body text NOT NULL
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  target_scope text NOT NULL DEFAULT 'all_approved'
    CHECK (target_scope IN ('all_approved', 'package')),
  package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  is_pinned boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_announcements_scope_package CHECK (
    (target_scope = 'all_approved' AND package_id IS NULL)
    OR (target_scope = 'package' AND package_id IS NOT NULL)
  ),
  CONSTRAINT chk_announcements_dates CHECK (
    expires_at IS NULL OR expires_at > published_at
  )
);

COMMENT ON TABLE public.community_announcements IS
  'Administrator announcements targeted to all approved members or a specific membership package.';

CREATE INDEX idx_community_announcements_published
  ON public.community_announcements (is_published, is_pinned DESC, published_at DESC);

CREATE TRIGGER trg_community_announcements_updated_at
  BEFORE UPDATE ON public.community_announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Package-Scoped Learning Resources & Storage Helper Update
-- ----------------------------------------------------------------------------
ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT;

ALTER TABLE public.resources
  DROP CONSTRAINT IF EXISTS resources_access_level_check,
  DROP CONSTRAINT IF EXISTS chk_resources_access_level,
  DROP CONSTRAINT IF EXISTS chk_resources_delivery_by_access_level,
  DROP CONSTRAINT IF EXISTS chk_resources_package_rules;

ALTER TABLE public.resources
  ADD CONSTRAINT chk_resources_access_level
    CHECK (access_level IN ('public_preview', 'approved_members', 'package_only', 'enrolled_only', 'admin_only')),
  ADD CONSTRAINT chk_resources_delivery_by_access_level
    CHECK (
      (
        access_level = 'public_preview'
        AND package_id IS NULL
        AND (
          (
            resource_type <> 'external_link'
            AND storage_bucket = 'academy-public-media'
            AND storage_path IS NOT NULL
            AND external_url IS NULL
          )
          OR (
            storage_bucket IS NULL
            AND storage_path IS NULL
            AND external_url IS NOT NULL
          )
        )
      )
      OR (
        access_level IN ('approved_members', 'package_only', 'enrolled_only', 'admin_only')
        AND resource_type <> 'external_link'
        AND storage_bucket = 'member-resources'
        AND storage_path IS NOT NULL
        AND external_url IS NULL
      )
    ),
  ADD CONSTRAINT chk_resources_package_rules
    CHECK (
      (access_level <> 'package_only' OR package_id IS NOT NULL)
      AND (access_level <> 'admin_only' OR package_id IS NULL)
    );

CREATE INDEX IF NOT EXISTS idx_resources_package_published
  ON public.resources (package_id, is_published, access_level)
  WHERE package_id IS NOT NULL;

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
              AND (package_id IS NULL OR package_id = public.current_user_active_package_id())
            )
            OR (
              access_level = 'package_only'
              AND package_id IS NOT NULL
              AND package_id = public.current_user_active_package_id()
            )
            OR (
              access_level = 'enrolled_only'
              AND course_id IS NOT NULL
              AND public.current_user_has_course_access(course_id)
              AND (package_id IS NULL OR package_id = public.current_user_active_package_id())
            )
          )
        )
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Recorded Video Library & Lesson Storage Helper Update
-- ----------------------------------------------------------------------------
CREATE TABLE public.video_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  course_id uuid REFERENCES public.courses(id) ON DELETE RESTRICT,
  module_id uuid REFERENCES public.modules(id) ON DELETE RESTRICT,
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  description text NOT NULL DEFAULT '',
  duration_seconds integer
    CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  storage_bucket text NOT NULL DEFAULT 'lesson-materials'
    CHECK (storage_bucket = 'lesson-materials'),
  storage_path text NOT NULL
    CHECK (btrim(storage_path) <> '' AND storage_path !~ '^/' AND storage_path NOT LIKE '%..%'),
  thumbnail_bucket text
    CHECK (thumbnail_bucket IS NULL OR thumbnail_bucket = 'academy-public-media'),
  thumbnail_path text
    CHECK (thumbnail_path IS NULL OR (btrim(thumbnail_path) <> '' AND thumbnail_path !~ '^/' AND thumbnail_path NOT LIKE '%..%')),
  is_preview boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
    CHECK (sort_order >= 0),
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_video_library_module_course
    FOREIGN KEY (module_id, course_id)
    REFERENCES public.modules(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_video_library_module_requires_course
    CHECK (module_id IS NULL OR course_id IS NOT NULL),
  CONSTRAINT chk_video_library_thumbnail_pair
    CHECK (
      (thumbnail_bucket IS NULL AND thumbnail_path IS NULL)
      OR (thumbnail_bucket IS NOT NULL AND thumbnail_path IS NOT NULL)
    )
);

COMMENT ON TABLE public.video_library IS
  'Catalog of recorded training videos stored in private lesson-materials storage.';

CREATE UNIQUE INDEX uq_video_library_storage_ref
  ON public.video_library (storage_bucket, storage_path);

CREATE INDEX idx_video_library_scope
  ON public.video_library (is_published, package_id, course_id, sort_order);

CREATE TRIGGER trg_video_library_updated_at
  BEFORE UPDATE ON public.video_library
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS video_id uuid REFERENCES public.video_library(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_lessons_video_id
  ON public.lessons (video_id)
  WHERE video_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.current_user_can_access_video(p_video_id uuid)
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
        FROM public.video_library v
        WHERE v.id = p_video_id
          AND v.is_published = true
          AND (v.package_id IS NULL OR v.package_id = public.current_user_active_package_id())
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
$$;

-- Update private lesson-materials storage helper to authorize both lessons & video_library
CREATE OR REPLACE FUNCTION public.current_user_can_read_lesson_storage(
  p_bucket_id text,
  p_object_name text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    p_bucket_id = 'lesson-materials'
    AND (
      public.current_user_is_admin()
      OR (
        public.current_user_is_approved()
        AND (
          EXISTS (
            SELECT 1
            FROM public.lessons l
            JOIN public.modules m
              ON m.id = l.module_id
             AND m.course_id = l.course_id
            JOIN public.courses c
              ON c.id = l.course_id
            WHERE l.storage_bucket = 'lesson-materials'
              AND l.storage_path = p_object_name
              AND l.is_published = true
              AND m.is_published = true
              AND c.is_published = true
              AND c.is_archived = false
              AND (
                public.current_user_has_course_access(l.course_id)
                OR l.is_preview = true
              )
          )
          OR EXISTS (
            SELECT 1
            FROM public.video_library v
            WHERE v.storage_bucket = 'lesson-materials'
              AND v.storage_path = p_object_name
              AND public.current_user_can_access_video(v.id)
          )
        )
      )
    )
  );
$$;

-- ----------------------------------------------------------------------------
-- 5. Scheduled Live Sessions
-- ----------------------------------------------------------------------------
CREATE TABLE public.live_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  course_id uuid REFERENCES public.courses(id) ON DELETE RESTRICT,
  recording_video_id uuid REFERENCES public.video_library(id) ON DELETE SET NULL,
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  description text NOT NULL DEFAULT '',
  host_name text NOT NULL DEFAULT 'DWAYZ Mentorship Desk',
  meeting_url text
    CHECK (meeting_url IS NULL OR meeting_url ~* '^https?://'),
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_live_sessions_window CHECK (scheduled_end > scheduled_start)
);

COMMENT ON TABLE public.live_sessions IS
  'Scheduled academy mentorship webinars and live chart breakdowns scoped by package/course.';

CREATE INDEX idx_live_sessions_schedule
  ON public.live_sessions (is_published, status, scheduled_start ASC);

CREATE INDEX idx_live_sessions_package
  ON public.live_sessions (package_id, scheduled_start DESC)
  WHERE package_id IS NOT NULL;

CREATE INDEX idx_live_sessions_course
  ON public.live_sessions (course_id, scheduled_start DESC)
  WHERE course_id IS NOT NULL;

CREATE TRIGGER trg_live_sessions_updated_at
  BEFORE UPDATE ON public.live_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Assignments, Learner Submissions & Private Submission Storage
-- ----------------------------------------------------------------------------
CREATE TABLE public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  module_id uuid,
  package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  instructions text NOT NULL
    CHECK (char_length(btrim(instructions)) BETWEEN 1 AND 8000),
  max_score integer NOT NULL DEFAULT 100
    CHECK (max_score BETWEEN 1 AND 1000),
  due_at timestamptz,
  attachment_bucket text
    CHECK (attachment_bucket IS NULL OR attachment_bucket = 'member-resources'),
  attachment_path text
    CHECK (attachment_path IS NULL OR (btrim(attachment_path) <> '' AND attachment_path !~ '^/' AND attachment_path NOT LIKE '%..%')),
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_assignments_module_course
    FOREIGN KEY (module_id, course_id)
    REFERENCES public.modules(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_assignments_id_course UNIQUE (id, course_id),
  CONSTRAINT chk_assignments_attachment_pair CHECK (
    (attachment_bucket IS NULL AND attachment_path IS NULL)
    OR (attachment_bucket IS NOT NULL AND attachment_path IS NOT NULL)
  )
);

COMMENT ON TABLE public.assignments IS
  'Course assignments and practical chart tasks unlocked by package or course access.';

CREATE INDEX idx_assignments_course_published
  ON public.assignments (course_id, is_published, due_at);

CREATE TRIGGER trg_assignments_updated_at
  BEFORE UPDATE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL,
  course_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submission_text text NOT NULL DEFAULT ''
    CHECK (char_length(submission_text) <= 50000),
  attachment_bucket text
    CHECK (attachment_bucket IS NULL OR attachment_bucket = 'assignment-submissions'),
  attachment_path text
    CHECK (
      attachment_path IS NULL
      OR (
        btrim(attachment_path) <> ''
        AND attachment_path !~ '^/'
        AND attachment_path NOT LIKE '%..%'
        AND attachment_path LIKE (user_id::text || '/%')
      )
    ),
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('draft', 'submitted', 'under_review', 'graded', 'resubmit_requested')),
  score integer
    CHECK (score IS NULL OR score >= 0),
  feedback text NOT NULL DEFAULT '',
  graded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  graded_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_submissions_assignment_course
    FOREIGN KEY (assignment_id, course_id)
    REFERENCES public.assignments(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_assignment_submissions_user_assignment UNIQUE (assignment_id, user_id),
  CONSTRAINT chk_submissions_attachment_pair CHECK (
    (attachment_bucket IS NULL AND attachment_path IS NULL)
    OR (attachment_bucket IS NOT NULL AND attachment_path IS NOT NULL)
  ),
  CONSTRAINT chk_submissions_content_present CHECK (
    btrim(submission_text) <> '' OR attachment_path IS NOT NULL
  ),
  CONSTRAINT chk_submissions_graded_has_score CHECK (
    status <> 'graded' OR score IS NOT NULL
  )
);

COMMENT ON TABLE public.assignment_submissions IS
  'Learner assignment submissions with server-protected grading fields and user-prefixed attachment isolation.';

CREATE INDEX idx_assignment_submissions_assignment_status
  ON public.assignment_submissions (assignment_id, status, updated_at DESC);

CREATE INDEX idx_assignment_submissions_user
  ON public.assignment_submissions (user_id, updated_at DESC);

CREATE TABLE public.assignment_grading_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.assignment_submissions(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE RESTRICT,
  course_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  previous_status text,
  new_status text NOT NULL
    CHECK (new_status IN ('submitted', 'under_review', 'graded', 'resubmit_requested')),
  previous_score integer,
  new_score integer,
  feedback text NOT NULL DEFAULT '',
  action text NOT NULL
    CHECK (action IN ('submitted', 'under_review', 'graded', 'regraded', 'resubmit_requested', 'resubmitted')),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.assignment_grading_history IS
  'Immutable append-only audit log of all assignment submissions, grades, re-grades, and resubmission requests.';

CREATE INDEX idx_assignment_grading_history_submission
  ON public.assignment_grading_history (submission_id, created_at DESC);

CREATE INDEX idx_assignment_grading_history_user_assignment
  ON public.assignment_grading_history (user_id, assignment_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.current_user_can_access_assignment(p_assignment_id uuid)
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
        FROM public.assignments a
        JOIN public.courses c ON c.id = a.course_id
        WHERE a.id = p_assignment_id
          AND a.is_published = true
          AND c.is_published = true
          AND c.is_archived = false
          AND public.current_user_has_course_access(a.course_id)
          AND (a.package_id IS NULL OR a.package_id = public.current_user_active_package_id())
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
$$;

-- Sync private member-resources storage authorization with package_only,
-- package_id scoping, and authorized assignment prompt attachments
CREATE OR REPLACE FUNCTION public.current_user_can_read_resource_storage(
  p_bucket_id text,
  p_object_name text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
                  AND (r.package_id IS NULL OR r.package_id = public.current_user_active_package_id())
                )
                OR (
                  r.access_level = 'package_only'
                  AND r.package_id IS NOT NULL
                  AND r.package_id = public.current_user_active_package_id()
                )
                OR (
                  r.access_level = 'enrolled_only'
                  AND r.course_id IS NOT NULL
                  AND public.current_user_has_course_access(r.course_id)
                  AND (r.package_id IS NULL OR r.package_id = public.current_user_active_package_id())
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
$$;

CREATE OR REPLACE FUNCTION public.guard_assignment_max_score_reduction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_highest_score integer;
BEGIN
  IF NEW.max_score < OLD.max_score THEN
    SELECT MAX(s.score)
    INTO v_highest_score
    FROM public.assignment_submissions s
    WHERE s.assignment_id = NEW.id
      AND s.score IS NOT NULL;

    IF v_highest_score IS NOT NULL AND NEW.max_score < v_highest_score THEN
      RAISE EXCEPTION 'Cannot lower max_score (%) below existing graded score (%).', NEW.max_score, v_highest_score;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_assignment_max_score_reduction
  BEFORE UPDATE OF max_score ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.guard_assignment_max_score_reduction();

CREATE OR REPLACE FUNCTION public.guard_assignment_submission_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_max_score integer;
BEGIN
  SELECT a.max_score
  INTO v_max_score
  FROM public.assignments a
  WHERE a.id = NEW.assignment_id;

  IF NEW.score IS NOT NULL AND v_max_score IS NOT NULL AND NEW.score > v_max_score THEN
    RAISE EXCEPTION 'Assignment score (%) cannot exceed maximum score (%).', NEW.score, v_max_score;
  END IF;

  IF public.is_privileged_db_context() THEN
    RETURN NEW;
  END IF;

  IF NOT public.current_user_is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Learners can only submit assignments for themselves.';
      END IF;
      IF NEW.status NOT IN ('draft', 'submitted') THEN
        RAISE EXCEPTION 'Invalid initial submission status.';
      END IF;
      NEW.score := NULL;
      NEW.feedback := '';
      NEW.graded_by := NULL;
      NEW.graded_at := NULL;
      NEW.submitted_at := CASE WHEN NEW.status = 'submitted' THEN now() ELSE NULL END;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.user_id <> auth.uid() THEN
        RAISE EXCEPTION 'Unauthorized submission modification.';
      END IF;
      IF OLD.status NOT IN ('draft', 'resubmit_requested') THEN
        RAISE EXCEPTION 'Submitted or graded assignments cannot be edited unless resubmission is requested.';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
        OR NEW.course_id IS DISTINCT FROM OLD.course_id
        OR NEW.user_id IS DISTINCT FROM OLD.user_id
        OR NEW.score IS DISTINCT FROM OLD.score
        OR NEW.feedback IS DISTINCT FROM OLD.feedback
        OR NEW.graded_by IS DISTINCT FROM OLD.graded_by
        OR NEW.graded_at IS DISTINCT FROM OLD.graded_at
      THEN
        RAISE EXCEPTION 'Learners cannot alter submission keys or grading fields.';
      END IF;
      IF NEW.status NOT IN ('draft', 'submitted') THEN
        RAISE EXCEPTION 'Learners can only save a draft or submit for review.';
      END IF;
      -- When resubmitting after resubmit_requested, clear current active grade fields
      -- while the prior grade remains preserved in assignment_grading_history.
      IF OLD.status = 'resubmit_requested' THEN
        NEW.score := NULL;
        NEW.graded_by := NULL;
        NEW.graded_at := NULL;
      END IF;
      IF NEW.status = 'submitted' THEN
        NEW.submitted_at := now();
      END IF;
    END IF;
  ELSE
    IF NEW.status = 'graded' AND NEW.score IS NULL THEN
      RAISE EXCEPTION 'A numeric score is required when marking a submission as graded.';
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.status = 'graded' THEN
        NEW.graded_by := COALESCE(NEW.graded_by, auth.uid());
        NEW.graded_at := COALESCE(NEW.graded_at, now());
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.status = 'graded' AND (
        OLD.status IS DISTINCT FROM 'graded'
        OR NEW.score IS DISTINCT FROM OLD.score
        OR NEW.feedback IS DISTINCT FROM OLD.feedback
      ) THEN
        NEW.graded_by := COALESCE(auth.uid(), NEW.graded_by);
        NEW.graded_at := now();
      ELSIF NEW.status = 'resubmit_requested' AND OLD.status IS DISTINCT FROM 'resubmit_requested' THEN
        NEW.graded_by := COALESCE(auth.uid(), NEW.graded_by);
        NEW.graded_at := now();
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_assignment_submission_workflow
  BEFORE INSERT OR UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_assignment_submission_workflow();

CREATE OR REPLACE FUNCTION public.record_assignment_grading_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_action text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'draft' THEN
      RETURN NEW;
    END IF;
    v_action := CASE
      WHEN NEW.status = 'graded' THEN 'graded'
      WHEN NEW.status = 'under_review' THEN 'under_review'
      WHEN NEW.status = 'resubmit_requested' THEN 'resubmit_requested'
      ELSE 'submitted'
    END;

    INSERT INTO public.assignment_grading_history (
      submission_id, assignment_id, course_id, user_id,
      previous_status, new_status, previous_score, new_score,
      feedback, action, actor_id
    )
    VALUES (
      NEW.id, NEW.assignment_id, NEW.course_id, NEW.user_id,
      NULL, NEW.status, NULL, NEW.score,
      NEW.feedback, v_action, COALESCE(auth.uid(), NEW.graded_by, NEW.user_id)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'draft' AND OLD.status = 'draft' THEN
      RETURN NEW;
    END IF;

    IF NEW.status IS NOT DISTINCT FROM OLD.status
      AND NEW.score IS NOT DISTINCT FROM OLD.score
      AND NEW.feedback IS NOT DISTINCT FROM OLD.feedback
    THEN
      RETURN NEW;
    END IF;

    IF NEW.status = 'graded' THEN
      v_action := CASE WHEN OLD.status = 'graded' THEN 'regraded' ELSE 'graded' END;
    ELSIF NEW.status = 'resubmit_requested' THEN
      v_action := 'resubmit_requested';
    ELSIF NEW.status = 'under_review' THEN
      v_action := 'under_review';
    ELSIF NEW.status = 'submitted' THEN
      v_action := CASE WHEN OLD.status = 'resubmit_requested' THEN 'resubmitted' ELSE 'submitted' END;
    ELSE
      RETURN NEW;
    END IF;

    INSERT INTO public.assignment_grading_history (
      submission_id, assignment_id, course_id, user_id,
      previous_status, new_status, previous_score, new_score,
      feedback, action, actor_id
    )
    VALUES (
      NEW.id, NEW.assignment_id, NEW.course_id, NEW.user_id,
      OLD.status, NEW.status, OLD.score, NEW.score,
      NEW.feedback, v_action, COALESCE(auth.uid(), NEW.graded_by, NEW.user_id)
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_record_assignment_grading_history
  AFTER INSERT OR UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.record_assignment_grading_history();

CREATE OR REPLACE FUNCTION public.protect_assignment_submission_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN OLD;
  END IF;

  IF OLD.status <> 'draft'
    OR OLD.graded_at IS NOT NULL
    OR EXISTS (
      SELECT 1
      FROM public.assignment_grading_history h
      WHERE h.submission_id = OLD.id
    )
  THEN
    RAISE EXCEPTION 'Submitted or graded assignment submissions cannot be deleted.';
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_protect_assignment_submission_history
  BEFORE DELETE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.protect_assignment_submission_history();

CREATE OR REPLACE FUNCTION public.protect_assignment_grading_history_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  RAISE EXCEPTION 'Assignment grading history records are immutable.';
END;
$$;

CREATE TRIGGER trg_protect_assignment_grading_history_immutable
  BEFORE UPDATE OR DELETE ON public.assignment_grading_history
  FOR EACH ROW EXECUTE FUNCTION public.protect_assignment_grading_history_immutable();

CREATE TRIGGER trg_assignment_submissions_updated_at
  BEFORE UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.can_delete_assignment_submission_object(
  p_bucket_id text,
  p_object_name text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    p_bucket_id = 'assignment-submissions'
    AND (
      public.current_user_is_admin()
      OR (
        public.current_user_is_approved()
        AND (storage.foldername(p_object_name))[1] = auth.uid()::text
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.assignment_submissions s
      WHERE s.attachment_bucket = 'assignment-submissions'
        AND s.attachment_path = p_object_name
        AND s.status IN ('submitted', 'under_review', 'graded')
    )
  );
$$;

-- Private storage bucket for learner assignment uploads (strictly user-prefixed)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'assignment-submissions',
  'assignment-submissions',
  false,
  26214400, -- 25 MB
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "storage_assignment_submissions_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (
      public.current_user_is_admin()
      OR (
        public.current_user_is_approved()
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

CREATE POLICY "storage_assignment_submissions_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'assignment-submissions'
    AND btrim(name) <> ''
    AND name !~ '^/'
    AND name NOT LIKE '%..%'
    AND (
      public.current_user_is_admin()
      OR (
        public.current_user_is_approved()
        AND name LIKE (auth.uid()::text || '/%')
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

CREATE POLICY "storage_assignment_submissions_delete_own_or_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND public.can_delete_assignment_submission_object(bucket_id, name)
  );

-- ----------------------------------------------------------------------------
-- 7. Assessments, Questions, Admin-Only Answer Keys & Server-Side Grading
-- ----------------------------------------------------------------------------
CREATE TABLE public.assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  module_id uuid,
  package_id uuid REFERENCES public.membership_packages(id) ON DELETE RESTRICT,
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  description text NOT NULL DEFAULT '',
  pass_score_percent smallint NOT NULL DEFAULT 70
    CHECK (pass_score_percent BETWEEN 1 AND 100),
  time_limit_minutes integer
    CHECK (time_limit_minutes IS NULL OR time_limit_minutes > 0),
  max_attempts integer
    CHECK (max_attempts IS NULL OR max_attempts > 0),
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_assessments_module_course
    FOREIGN KEY (module_id, course_id)
    REFERENCES public.modules(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_assessments_id_course UNIQUE (id, course_id)
);

COMMENT ON TABLE public.assessments IS
  'Course quizzes and competency assessments.';

CREATE INDEX idx_assessments_course_published
  ON public.assessments (course_id, is_published);

CREATE TRIGGER trg_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.assessment_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  question_order integer NOT NULL
    CHECK (question_order > 0),
  prompt text NOT NULL
    CHECK (char_length(btrim(prompt)) BETWEEN 2 AND 2000),
  options jsonb NOT NULL
    CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 6),
  points integer NOT NULL DEFAULT 1
    CHECK (points BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_assessment_questions_order UNIQUE (assessment_id, question_order),
  CONSTRAINT uq_assessment_questions_id_assessment UNIQUE (id, assessment_id)
);

COMMENT ON TABLE public.assessment_questions IS
  'Learner-readable assessment prompts and choices; answer keys are stored separately in assessment_answer_keys.';

CREATE INDEX idx_assessment_questions_assessment
  ON public.assessment_questions (assessment_id, question_order);

CREATE TRIGGER trg_assessment_questions_updated_at
  BEFORE UPDATE ON public.assessment_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Strictly admin-only answer key table (zero learner SELECT access)
CREATE TABLE public.assessment_answer_keys (
  question_id uuid PRIMARY KEY,
  assessment_id uuid NOT NULL,
  correct_option_index integer NOT NULL
    CHECK (correct_option_index >= 0),
  explanation text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_answer_keys_question_assessment
    FOREIGN KEY (question_id, assessment_id)
    REFERENCES public.assessment_questions(id, assessment_id)
    ON DELETE CASCADE
);

COMMENT ON TABLE public.assessment_answer_keys IS
  'Admin-only answer keys used exclusively by administrators and the server-side submit_assessment_attempt() RPC.';

CREATE INDEX idx_assessment_answer_keys_assessment
  ON public.assessment_answer_keys (assessment_id);

CREATE OR REPLACE FUNCTION public.validate_assessment_answer_key()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_option_count integer;
BEGIN
  SELECT jsonb_array_length(aq.options)
  INTO v_option_count
  FROM public.assessment_questions aq
  WHERE aq.id = NEW.question_id
    AND aq.assessment_id = NEW.assessment_id;

  IF v_option_count IS NULL THEN
    RAISE EXCEPTION 'Matching assessment question not found for answer key.';
  END IF;

  IF NEW.correct_option_index < 0 OR NEW.correct_option_index >= v_option_count THEN
    RAISE EXCEPTION 'correct_option_index (%) out of bounds for % options.',
      NEW.correct_option_index, v_option_count;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_assessment_answer_key
  BEFORE INSERT OR UPDATE ON public.assessment_answer_keys
  FOR EACH ROW EXECUTE FUNCTION public.validate_assessment_answer_key();

CREATE TRIGGER trg_assessment_answer_keys_updated_at
  BEFORE UPDATE ON public.assessment_answer_keys
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_question_options_against_answer_key()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_correct_idx integer;
BEGIN
  SELECT ak.correct_option_index
  INTO v_correct_idx
  FROM public.assessment_answer_keys ak
  WHERE ak.question_id = NEW.id
    AND ak.assessment_id = NEW.assessment_id;

  IF v_correct_idx IS NOT NULL AND v_correct_idx >= jsonb_array_length(NEW.options) THEN
    RAISE EXCEPTION 'Cannot reduce question options below existing answer key index (%).', v_correct_idx;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_question_options_against_answer_key
  AFTER UPDATE OF options ON public.assessment_questions
  FOR EACH ROW EXECUTE FUNCTION public.validate_question_options_against_answer_key();

CREATE TABLE public.assessment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.assessments(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempt_number integer NOT NULL
    CHECK (attempt_number > 0),
  answers jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(answers) = 'object'),
  earned_points integer NOT NULL DEFAULT 0
    CHECK (earned_points >= 0),
  total_points integer NOT NULL DEFAULT 0
    CHECK (total_points >= 0),
  score_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (score_percent BETWEEN 0 AND 100),
  passed boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_assessment_attempts_number UNIQUE (assessment_id, user_id, attempt_number)
);

COMMENT ON TABLE public.assessment_attempts IS
  'Immutable server-graded assessment attempts written exclusively via submit_assessment_attempt().';

CREATE INDEX idx_assessment_attempts_user_assessment
  ON public.assessment_attempts (user_id, assessment_id, submitted_at DESC);

CREATE OR REPLACE FUNCTION public.protect_attempted_assessment_questions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN OLD;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.assessment_attempts aa
    WHERE aa.assessment_id = OLD.assessment_id
  ) THEN
    RAISE EXCEPTION 'Questions cannot be deleted after learners have recorded attempts on this assessment.';
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_protect_attempted_assessment_questions
  BEFORE DELETE ON public.assessment_questions
  FOR EACH ROW EXECUTE FUNCTION public.protect_attempted_assessment_questions();

CREATE OR REPLACE FUNCTION public.protect_assessment_attempts_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF current_setting('app.dwayz_assessment_submit', true) = '1' THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Assessment attempts may only be created through submit_assessment_attempt().';
  END IF;

  RAISE EXCEPTION 'Assessment attempts and grading history are immutable and cannot be modified or deleted.';
END;
$$;

CREATE TRIGGER trg_protect_assessment_attempts_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON public.assessment_attempts
  FOR EACH ROW EXECUTE FUNCTION public.protect_assessment_attempts_immutable();

CREATE OR REPLACE FUNCTION public.current_user_can_access_assessment(p_assessment_id uuid)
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
        FROM public.assessments a
        JOIN public.courses c ON c.id = a.course_id
        WHERE a.id = p_assessment_id
          AND a.is_published = true
          AND c.is_published = true
          AND c.is_archived = false
          AND public.current_user_has_course_access(a.course_id)
          AND (a.package_id IS NULL OR a.package_id = public.current_user_active_package_id())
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
$$;

-- Server-side assessment grading RPC (never exposes answer keys to browser)
CREATE OR REPLACE FUNCTION public.submit_assessment_attempt(
  p_assessment_id uuid,
  p_answers jsonb
)
RETURNS public.assessment_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_assessment public.assessments%ROWTYPE;
  v_existing_attempts integer := 0;
  v_next_attempt_number integer := 1;
  v_total_points integer := 0;
  v_earned_points integer := 0;
  v_question_count integer := 0;
  v_keyed_count integer := 0;
  v_score_percent numeric(5,2) := 0;
  v_passed boolean := false;
  v_clean_answers jsonb := '{}'::jsonb;
  v_ans_key text;
  v_ans_val jsonb;
  v_opt_count integer;
  v_selected_idx integer;
  v_attempt public.assessment_attempts%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit an assessment.';
  END IF;

  IF NOT public.current_user_is_approved() THEN
    RAISE EXCEPTION 'Only approved members may submit assessments.';
  END IF;

  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'Submitted answers must be a JSON object keyed by question ID.';
  END IF;

  -- Serialize concurrent attempt submissions per user + assessment
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || p_assessment_id::text));

  SELECT *
  INTO v_assessment
  FROM public.assessments a
  WHERE a.id = p_assessment_id
  FOR SHARE;

  IF v_assessment.id IS NULL OR NOT public.current_user_can_access_assessment(p_assessment_id) THEN
    RAISE EXCEPTION 'Assessment not found or not accessible under your active package.';
  END IF;

  SELECT COUNT(*), COALESCE(MAX(aa.attempt_number), 0) + 1
  INTO v_existing_attempts, v_next_attempt_number
  FROM public.assessment_attempts aa
  WHERE aa.assessment_id = p_assessment_id
    AND aa.user_id = v_user_id;

  IF v_assessment.max_attempts IS NOT NULL AND v_existing_attempts >= v_assessment.max_attempts THEN
    RAISE EXCEPTION 'Maximum attempt limit (%) reached for this assessment.', v_assessment.max_attempts;
  END IF;

  -- Validate every submitted answer key/value against questions in this assessment
  FOR v_ans_key, v_ans_val IN SELECT key, value FROM jsonb_each(p_answers)
  LOOP
    IF v_ans_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Invalid question identifier in submitted answers.';
    END IF;

    SELECT jsonb_array_length(aq.options)
    INTO v_opt_count
    FROM public.assessment_questions aq
    WHERE aq.id = v_ans_key::uuid
      AND aq.assessment_id = p_assessment_id;

    IF v_opt_count IS NULL THEN
      RAISE EXCEPTION 'Submitted answer references a question outside this assessment.';
    END IF;

    IF jsonb_typeof(v_ans_val) = 'null' THEN
      CONTINUE;
    END IF;

    IF jsonb_typeof(v_ans_val) NOT IN ('number', 'string')
      OR (v_ans_val #>> '{}') !~ '^[0-9]{1,2}$'
    THEN
      RAISE EXCEPTION 'Submitted option index must be a non-negative integer.';
    END IF;

    v_selected_idx := (v_ans_val #>> '{}')::integer;
    IF v_selected_idx < 0 OR v_selected_idx >= v_opt_count THEN
      RAISE EXCEPTION 'Submitted option index (%) is out of bounds for question.', v_selected_idx;
    END IF;

    v_clean_answers := v_clean_answers || jsonb_build_object(v_ans_key, v_selected_idx);
  END LOOP;

  SELECT
    COUNT(aq.id),
    COUNT(ak.question_id),
    COALESCE(SUM(aq.points), 0),
    COALESCE(
      SUM(
        CASE
          WHEN (v_clean_answers ? aq.id::text)
            AND (v_clean_answers ->> aq.id::text)::integer = ak.correct_option_index
          THEN aq.points
          ELSE 0
        END
      ),
      0
    )
  INTO
    v_question_count,
    v_keyed_count,
    v_total_points,
    v_earned_points
  FROM public.assessment_questions aq
  LEFT JOIN public.assessment_answer_keys ak
    ON ak.question_id = aq.id
   AND ak.assessment_id = aq.assessment_id
  WHERE aq.assessment_id = p_assessment_id;

  IF v_question_count = 0 OR v_total_points <= 0 THEN
    RAISE EXCEPTION 'Assessment has no gradable questions yet.';
  END IF;

  IF v_keyed_count < v_question_count THEN
    RAISE EXCEPTION 'Assessment answer keys are incomplete; contact an administrator.';
  END IF;

  v_score_percent := round((v_earned_points::numeric * 100.0) / v_total_points::numeric, 2);
  v_passed := v_score_percent >= v_assessment.pass_score_percent;

  PERFORM set_config('app.dwayz_assessment_submit', '1', true);
  INSERT INTO public.assessment_attempts (
    assessment_id,
    user_id,
    attempt_number,
    answers,
    earned_points,
    total_points,
    score_percent,
    passed,
    started_at,
    submitted_at
  )
  VALUES (
    p_assessment_id,
    v_user_id,
    v_next_attempt_number,
    v_clean_answers,
    v_earned_points,
    v_total_points,
    v_score_percent,
    v_passed,
    now(),
    now()
  )
  RETURNING * INTO v_attempt;
  PERFORM set_config('app.dwayz_assessment_submit', '', true);

  RETURN v_attempt;
END;
$$;

-- Function privilege locks (revoke from PUBLIC, anon, authenticated explicitly)
REVOKE ALL ON FUNCTION public.protect_system_chat_rooms() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_assignment_max_score_reduction() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_assignment_submission_workflow() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_assignment_grading_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_assignment_submission_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_assignment_grading_history_immutable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_assessment_answer_key() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_question_options_against_answer_key() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_attempted_assessment_questions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_assessment_attempts_immutable() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.current_user_can_read_room(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_post_in_room(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_read_lesson_storage(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_read_resource_storage(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_access_video(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_access_assignment(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_delete_assignment_submission_object(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.current_user_can_access_assessment(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_assessment_attempt(uuid, jsonb) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_can_read_room(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_post_in_room(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_read_lesson_storage(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_read_resource_storage(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_access_video(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_access_assignment(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_delete_assignment_submission_object(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_can_access_assessment(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_assessment_attempt(uuid, jsonb) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 8. Row Level Security & Least-Privilege Grants for New LMS Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.community_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_grading_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.community_announcements FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.video_library FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assignments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assignment_submissions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assignment_grading_history FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assessments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assessment_questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assessment_answer_keys FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assessment_attempts FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.community_announcements TO service_role;
GRANT ALL ON public.video_library TO service_role;
GRANT ALL ON public.live_sessions TO service_role;
GRANT ALL ON public.assignments TO service_role;
GRANT ALL ON public.assignment_submissions TO service_role;
GRANT ALL ON public.assignment_grading_history TO service_role;
GRANT ALL ON public.assessments TO service_role;
GRANT ALL ON public.assessment_questions TO service_role;
GRANT ALL ON public.assessment_answer_keys TO service_role;
GRANT ALL ON public.assessment_attempts TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_announcements TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_library TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;
GRANT SELECT ON public.assignment_grading_history TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_answer_keys TO authenticated;
-- Assessment attempts are strictly immutable; only SELECT is granted and RPC handles graded inserts
GRANT SELECT ON public.assessment_attempts TO authenticated;

-- 8.1 community_announcements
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
        OR (target_scope = 'package' AND package_id = public.current_user_active_package_id())
      )
    )
  );

CREATE POLICY "announcements_admin_insert"
  ON public.community_announcements
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "announcements_admin_update"
  ON public.community_announcements
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "announcements_admin_delete"
  ON public.community_announcements
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 8.2 video_library
CREATE POLICY "video_library_select_authorized"
  ON public.video_library
  FOR SELECT
  TO authenticated
  USING (public.current_user_can_access_video(id));

CREATE POLICY "video_library_admin_insert"
  ON public.video_library
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "video_library_admin_update"
  ON public.video_library
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "video_library_admin_delete"
  ON public.video_library
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 8.3 live_sessions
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
      AND (package_id IS NULL OR package_id = public.current_user_active_package_id())
      AND (course_id IS NULL OR public.current_user_has_course_access(course_id))
    )
  );

CREATE POLICY "live_sessions_admin_insert"
  ON public.live_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "live_sessions_admin_update"
  ON public.live_sessions
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "live_sessions_admin_delete"
  ON public.live_sessions
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 8.4 assignments
CREATE POLICY "assignments_select_authorized"
  ON public.assignments
  FOR SELECT
  TO authenticated
  USING (public.current_user_can_access_assignment(id));

CREATE POLICY "assignments_admin_insert"
  ON public.assignments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assignments_admin_update"
  ON public.assignments
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assignments_admin_delete"
  ON public.assignments
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 8.5 assignment_submissions
CREATE POLICY "assignment_submissions_select_own_or_admin"
  ON public.assignment_submissions
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

CREATE POLICY "assignment_submissions_insert_own_or_admin"
  ON public.assignment_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND status IN ('draft', 'submitted')
      AND public.current_user_can_access_assignment(assignment_id)
    )
  );

CREATE POLICY "assignment_submissions_update_own_editable_or_admin"
  ON public.assignment_submissions
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND status IN ('draft', 'resubmit_requested')
      AND public.current_user_can_access_assignment(assignment_id)
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND status IN ('draft', 'submitted')
      AND public.current_user_can_access_assignment(assignment_id)
    )
  );

CREATE POLICY "assignment_submissions_delete_own_draft_or_admin"
  ON public.assignment_submissions
  FOR DELETE
  TO authenticated
  USING (
    status = 'draft'
    AND graded_at IS NULL
    AND (
      public.current_user_is_admin()
      OR (
        user_id = auth.uid()
        AND public.current_user_is_approved()
      )
    )
  );

CREATE POLICY "assignment_grading_history_select_own_or_admin"
  ON public.assignment_grading_history
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

-- 8.6 assessments & assessment_questions
CREATE POLICY "assessments_select_authorized"
  ON public.assessments
  FOR SELECT
  TO authenticated
  USING (public.current_user_can_access_assessment(id));

CREATE POLICY "assessments_admin_insert"
  ON public.assessments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assessments_admin_update"
  ON public.assessments
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assessments_admin_delete"
  ON public.assessments
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

CREATE POLICY "assessment_questions_select_authorized"
  ON public.assessment_questions
  FOR SELECT
  TO authenticated
  USING (public.current_user_can_access_assessment(assessment_id));

CREATE POLICY "assessment_questions_admin_insert"
  ON public.assessment_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assessment_questions_admin_update"
  ON public.assessment_questions
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "assessment_questions_admin_delete"
  ON public.assessment_questions
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 8.7 assessment_answer_keys (STRICTLY ADMIN-ONLY)
CREATE POLICY "assessment_answer_keys_admin_all"
  ON public.assessment_answer_keys
  FOR ALL
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- 8.8 assessment_attempts (SELECT own/admin only; strictly immutable; inserts via RPC only)
CREATE POLICY "assessment_attempts_select_own_or_admin"
  ON public.assessment_attempts
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

-- ----------------------------------------------------------------------------
-- 9. Optional Realtime Publication Enrollment (Safe / Non-Fatal if Absent)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.community_announcements;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

COMMIT;
