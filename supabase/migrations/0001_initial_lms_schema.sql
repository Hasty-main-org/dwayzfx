-- ============================================================================
-- DWAYZ Forex Academy - Initial PostgreSQL & Supabase LMS Schema Migration
-- File: supabase/migrations/0001_initial_lms_schema.sql
--
-- Scope:
--   1. Core tables: profiles, courses, modules, lessons, enrollments,
--      lesson_progress, chat_rooms, chat_messages, resources
--   2. Safe course archival & deletion restrictions preserving historical records
--   3. Composite foreign-key hierarchy & resource/storage boundary checks
--   4. Non-recursive SECURITY DEFINER helper functions
--   5. Privilege-escalation protection, archival & integrity triggers
--   6. Row Level Security (RLS) policies for anonymous, pending, approved,
--      rejected, suspended learners and administrators
--
-- Notes:
--   - Does NOT create or seed fake academy content.
--   - Does NOT create hard-coded or invented administrator credentials.
--   - Storage buckets and storage.objects policies live in
--     0002_storage_buckets_and_policies.sql.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Shared Helper Functions
-- ----------------------------------------------------------------------------

-- 1.1 Automatic updated_at Timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 1.2 Safe detection of direct SQL Editor / service_role execution context
CREATE OR REPLACE FUNCTION public.is_privileged_db_context()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claim_role text;
  v_claims_raw text;
BEGIN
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

  IF v_claim_role = 'service_role' THEN
    RETURN true;
  END IF;

  -- SQL Editor / migration runner has no JWT role and no auth.uid()
  IF auth.uid() IS NULL AND v_claim_role IS NULL THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

-- 2.1 Profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'learner'
    CHECK (role IN ('learner', 'admin')),
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  enrolled_track text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  status_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS
  'Application profile, role, and approval status linked 1:1 to auth.users.';

CREATE INDEX idx_profiles_role_status
  ON public.profiles (role, approval_status);

CREATE INDEX idx_profiles_created_at
  ON public.profiles (created_at DESC);

-- 2.2 Courses (archivable; hard-delete blocked for ordinary admin sessions)
CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  subtitle text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT 'Foundation'
    CHECK (level IN ('Foundation', 'Technical Analysis', 'Execution & Mindset')),
  price_ugx integer NOT NULL DEFAULT 0 CHECK (price_ugx >= 0),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  thumbnail_bucket text,
  thumbnail_path text,
  is_published boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  archived_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_courses_thumbnail_pair CHECK (
    (thumbnail_bucket IS NULL AND thumbnail_path IS NULL)
    OR (thumbnail_bucket IS NOT NULL AND thumbnail_path IS NOT NULL)
  ),
  CONSTRAINT chk_courses_thumbnail_bucket CHECK (
    thumbnail_bucket IS NULL OR thumbnail_bucket = 'academy-public-media'
  ),
  CONSTRAINT chk_courses_thumbnail_path_safe CHECK (
    thumbnail_path IS NULL OR (btrim(thumbnail_path) <> '' AND thumbnail_path !~ '^/' AND thumbnail_path NOT LIKE '%..%')
  ),
  CONSTRAINT chk_courses_archived_not_published CHECK (
    NOT (is_archived AND is_published)
  )
);

COMMENT ON TABLE public.courses IS
  'Top-level academy courses and tuition tracks. Courses must be archived rather than deleted.';

CREATE INDEX idx_courses_published_archived_sort
  ON public.courses (is_published, is_archived, sort_order, created_at);

-- 2.3 Modules (belongs to a Course; ON DELETE RESTRICT preserves history)
CREATE TABLE public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  module_order integer NOT NULL CHECK (module_order > 0),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  description text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_modules_course_order UNIQUE (course_id, module_order),
  CONSTRAINT uq_modules_id_course UNIQUE (id, course_id)
);

COMMENT ON TABLE public.modules IS
  'Ordered curriculum modules inside a course.';

CREATE INDEX idx_modules_course_published
  ON public.modules (course_id, is_published, module_order);

-- 2.4 Lessons (belongs to a Module and its parent Course)
CREATE TABLE public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL,
  module_id uuid NOT NULL,
  lesson_order integer NOT NULL CHECK (lesson_order > 0),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  summary text NOT NULL DEFAULT '',
  content_markdown text,
  content_type text NOT NULL DEFAULT 'article'
    CHECK (content_type IN ('video', 'article', 'pdf', 'chart_study')),
  storage_bucket text,
  storage_path text,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  is_preview boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_lessons_module_course
    FOREIGN KEY (module_id, course_id)
    REFERENCES public.modules(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_lessons_module_order UNIQUE (module_id, lesson_order),
  CONSTRAINT uq_lessons_id_course UNIQUE (id, course_id),
  CONSTRAINT chk_lessons_storage_pair CHECK (
    (storage_bucket IS NULL AND storage_path IS NULL)
    OR (storage_bucket IS NOT NULL AND storage_path IS NOT NULL)
  ),
  CONSTRAINT chk_lessons_storage_bucket CHECK (
    storage_bucket IS NULL OR storage_bucket = 'lesson-materials'
  ),
  CONSTRAINT chk_lessons_storage_path_safe CHECK (
    storage_path IS NULL OR (btrim(storage_path) <> '' AND storage_path !~ '^/' AND storage_path NOT LIKE '%..%')
  )
);

COMMENT ON TABLE public.lessons IS
  'Individual structured lessons inside a module, optionally referencing private lesson-materials assets.';

CREATE INDEX idx_lessons_course_published
  ON public.lessons (course_id, is_published);

CREATE INDEX idx_lessons_module_order
  ON public.lessons (module_id, lesson_order);

CREATE UNIQUE INDEX uq_lessons_storage_ref
  ON public.lessons (storage_bucket, storage_path)
  WHERE storage_bucket IS NOT NULL AND storage_path IS NOT NULL;

-- 2.5 Enrollments (links Learner Profile to Course; ON DELETE RESTRICT on course)
CREATE TABLE public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'revoked')),
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_enrollments_user_course UNIQUE (user_id, course_id),
  CONSTRAINT chk_enrollments_expiry CHECK (
    expires_at IS NULL OR expires_at > enrolled_at
  )
);

COMMENT ON TABLE public.enrollments IS
  'Admin-granted course enrollments controlling learner access to protected lessons.';

CREATE INDEX idx_enrollments_user_status
  ON public.enrollments (user_id, status);

CREATE INDEX idx_enrollments_course_status
  ON public.enrollments (course_id, status);

-- 2.6 Lesson Progress (links Learner Profile to Lesson & Course)
CREATE TABLE public.lesson_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  progress_percent smallint NOT NULL DEFAULT 0
    CHECK (progress_percent BETWEEN 0 AND 100),
  last_accessed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_lesson_progress_lesson_course
    FOREIGN KEY (lesson_id, course_id)
    REFERENCES public.lessons(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_lesson_progress_user_lesson UNIQUE (user_id, lesson_id)
);

COMMENT ON TABLE public.lesson_progress IS
  'Per-learner completion state and study progress for enrolled or published preview lessons.';

CREATE INDEX idx_lesson_progress_user_course
  ON public.lesson_progress (user_id, course_id, completed);

CREATE INDEX idx_lesson_progress_lesson
  ON public.lesson_progress (lesson_id);

-- 2.7 Chat Rooms (Private Community Channels; explicit room_scope prevents scope drift)
CREATE TABLE public.chat_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  description text NOT NULL DEFAULT '',
  room_scope text NOT NULL DEFAULT 'general'
    CHECK (room_scope IN ('general', 'course')),
  course_id uuid REFERENCES public.courses(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  is_locked boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_chat_rooms_scope_course CHECK (
    (room_scope = 'general' AND course_id IS NULL)
    OR (room_scope = 'course' AND course_id IS NOT NULL)
  )
);

COMMENT ON TABLE public.chat_rooms IS
  'Private community discussion rooms. Course rooms require room_scope = ''course'' and non-null course_id.';

CREATE INDEX idx_chat_rooms_active_scope_course
  ON public.chat_rooms (is_active, room_scope, course_id);

-- 2.8 Chat Messages
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.chat_rooms(id) ON DELETE RESTRICT,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  moderation_status text NOT NULL DEFAULT 'visible'
    CHECK (moderation_status IN ('visible', 'hidden', 'removed')),
  moderated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  moderated_at timestamptz,
  moderation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.chat_messages IS
  'Community chat messages with server-enforced moderation states.';

CREATE INDEX idx_chat_messages_room_created
  ON public.chat_messages (room_id, created_at DESC)
  WHERE moderation_status = 'visible';

CREATE INDEX idx_chat_messages_sender
  ON public.chat_messages (sender_id, created_at DESC);

CREATE INDEX idx_chat_messages_moderation
  ON public.chat_messages (moderation_status, created_at DESC);

-- 2.9 Resources (Downloadable Templates, Guides, & Study Materials)
CREATE TABLE public.resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid REFERENCES public.courses(id) ON DELETE RESTRICT,
  module_id uuid REFERENCES public.modules(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  description text NOT NULL DEFAULT '',
  resource_type text NOT NULL DEFAULT 'document'
    CHECK (resource_type IN ('document', 'template', 'video', 'worksheet', 'external_link')),
  storage_bucket text,
  storage_path text,
  external_url text,
  file_name text,
  mime_type text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  access_level text NOT NULL DEFAULT 'approved_members'
    CHECK (access_level IN ('public_preview', 'approved_members', 'enrolled_only', 'admin_only')),
  is_published boolean NOT NULL DEFAULT false,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_resources_module_course
    FOREIGN KEY (module_id, course_id)
    REFERENCES public.modules(id, course_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_resources_storage_pair CHECK (
    (storage_bucket IS NULL AND storage_path IS NULL)
    OR (storage_bucket IS NOT NULL AND storage_path IS NOT NULL)
  ),
  CONSTRAINT chk_resources_delivery_by_access_level CHECK (
    (
      access_level = 'public_preview'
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
      access_level IN ('approved_members', 'enrolled_only', 'admin_only')
      AND resource_type <> 'external_link'
      AND storage_bucket = 'member-resources'
      AND storage_path IS NOT NULL
      AND external_url IS NULL
    )
  ),
  CONSTRAINT chk_resources_storage_path_safe CHECK (
    storage_path IS NULL OR (btrim(storage_path) <> '' AND storage_path !~ '^/' AND storage_path NOT LIKE '%..%')
  ),
  CONSTRAINT chk_resources_module_requires_course CHECK (
    module_id IS NULL OR course_id IS NOT NULL
  ),
  CONSTRAINT chk_resources_enrolled_requires_course CHECK (
    access_level <> 'enrolled_only' OR course_id IS NOT NULL
  ),
  CONSTRAINT chk_resources_external_url_scheme CHECK (
    external_url IS NULL OR external_url ~* '^https?://'
  )
);

COMMENT ON TABLE public.resources IS
  'Learning resources. External links and public previews require access_level = ''public_preview''; protected resources require private member-resources storage.';

CREATE INDEX idx_resources_published_access
  ON public.resources (is_published, access_level, course_id, module_id);

CREATE UNIQUE INDEX uq_resources_storage_ref
  ON public.resources (storage_bucket, storage_path)
  WHERE storage_bucket IS NOT NULL AND storage_path IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. updated_at Triggers
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_courses_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_modules_updated_at
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_lessons_updated_at
  BEFORE UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_enrollments_updated_at
  BEFORE UPDATE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_lesson_progress_updated_at
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_chat_rooms_updated_at
  BEFORE UPDATE ON public.chat_rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_chat_messages_updated_at
  BEFORE UPDATE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_resources_updated_at
  BEFORE UPDATE ON public.resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Non-Recursive SECURITY DEFINER Authorization Helpers
-- ----------------------------------------------------------------------------
-- All helpers run with SECURITY DEFINER and locked search_path so policies on
-- public.profiles and child tables never trigger recursive RLS evaluation.

CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_approved()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_restricted()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.approval_status IN ('pending', 'rejected', 'suspended')
  );
$$;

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
        FROM public.enrollments e
        JOIN public.courses c ON c.id = e.course_id
        WHERE e.user_id = auth.uid()
          AND e.course_id = p_course_id
          AND e.status IN ('active', 'completed')
          AND (e.expires_at IS NULL OR e.expires_at > now())
          AND c.is_published = true
          AND c.is_archived = false
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_can_access_lesson(
  p_lesson_id uuid,
  p_course_id uuid
)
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
        FROM public.lessons l
        JOIN public.modules m
          ON m.id = l.module_id
         AND m.course_id = l.course_id
        JOIN public.courses c
          ON c.id = l.course_id
        WHERE l.id = p_lesson_id
          AND l.course_id = p_course_id
          AND l.is_published = true
          AND m.is_published = true
          AND c.is_published = true
          AND c.is_archived = false
          AND (
            public.current_user_has_course_access(l.course_id)
            OR l.is_preview = true
          )
      )
    )
  );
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
            (r.room_scope = 'general' AND r.course_id IS NULL)
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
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
            (r.room_scope = 'general' AND r.course_id IS NULL)
            OR (
              r.room_scope = 'course'
              AND r.course_id IS NOT NULL
              AND public.current_user_has_course_access(r.course_id)
            )
          )
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.is_privileged_db_context() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_is_approved() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_is_restricted() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_has_course_access(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_can_access_lesson(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_can_read_room(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_can_post_in_room(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_user_is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_is_approved() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_is_restricted() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_has_course_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_can_access_lesson(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_can_read_room(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_can_post_in_room(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Security, Archival & Integrity Triggers
-- ----------------------------------------------------------------------------

-- 5.1 Auto-create pending learner profile when a user registers in auth.users.
-- Strictly ignores any client-supplied role or approval status metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_full_name text;
BEGIN
  v_full_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  IF v_full_name IS NULL OR char_length(v_full_name) < 2 THEN
    v_full_name := 'DWAYZ Learner';
  END IF;

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    role,
    approval_status
  )
  VALUES (
    NEW.id,
    left(v_full_name, 120),
    COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local'),
    'learner',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5.2 Keep profiles.email synced if auth.users.email is updated
CREATE OR REPLACE FUNCTION public.handle_auth_user_email_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_synced_email text;
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    v_synced_email := COALESCE(NULLIF(btrim(NEW.email), ''), NEW.id::text || '@no-email.local');
    PERFORM set_config('app.dwayz_sync_auth_email', NEW.id::text, true);
    UPDATE public.profiles
    SET email = v_synced_email
    WHERE id = NEW.id;
    PERFORM set_config('app.dwayz_sync_auth_email', '', true);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_email_update();

-- 5.3 Prevent self-assignment of admin privileges or approval bypasses
CREATE OR REPLACE FUNCTION public.protect_profile_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_email_sync_authorized boolean := false;
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.current_user_is_admin() THEN
      NEW.role := 'learner';
      NEW.approval_status := 'pending';
      NEW.enrolled_track := NULL;
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
      NEW.status_reason := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NOT public.current_user_is_admin() THEN
      IF NEW.email IS DISTINCT FROM OLD.email THEN
        v_email_sync_authorized := (
          pg_trigger_depth() >= 2
          AND current_setting('app.dwayz_sync_auth_email', true) = NEW.id::text
          AND EXISTS (
            SELECT 1
            FROM auth.users u
            WHERE u.id = NEW.id
              AND COALESCE(NULLIF(btrim(u.email), ''), u.id::text || '@no-email.local') = NEW.email
          )
        );
      END IF;

      IF NEW.id IS DISTINCT FROM OLD.id
        OR (NEW.email IS DISTINCT FROM OLD.email AND NOT v_email_sync_authorized)
        OR NEW.role IS DISTINCT FROM OLD.role
        OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
        OR NEW.enrolled_track IS DISTINCT FROM OLD.enrolled_track
        OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
        OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
        OR NEW.status_reason IS DISTINCT FROM OLD.status_reason
      THEN
        RAISE EXCEPTION 'Unauthorized modification of protected profile fields.';
      END IF;
    ELSE
      IF NEW.id = auth.uid()
        AND (
          NEW.role IS DISTINCT FROM OLD.role
          OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
        )
      THEN
        RAISE EXCEPTION 'Administrators cannot modify their own role or approval status.';
      END IF;

      IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
        NEW.reviewed_by := auth.uid();
        NEW.reviewed_at := now();
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_privilege_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privilege_columns();

-- 5.4 Keep course archival state and publication consistent
CREATE OR REPLACE FUNCTION public.sync_course_archival_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.is_archived = true THEN
    NEW.is_published := false;
    IF TG_OP = 'INSERT' OR OLD.is_archived = false THEN
      NEW.archived_at := COALESCE(NEW.archived_at, now());
      NEW.archived_by := COALESCE(NEW.archived_by, auth.uid());
    END IF;
  ELSE
    NEW.archived_at := NULL;
    NEW.archived_by := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_course_archival_state
  BEFORE INSERT OR UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.sync_course_archival_state();

-- 5.5 Keep lesson_progress.completed / completed_at synced & keys immutable for learners
CREATE OR REPLACE FUNCTION public.sync_lesson_progress_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND NOT public.is_privileged_db_context()
    AND NOT public.current_user_is_admin()
  THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.course_id IS DISTINCT FROM OLD.course_id
      OR NEW.lesson_id IS DISTINCT FROM OLD.lesson_id
    THEN
      RAISE EXCEPTION 'Unauthorized modification of lesson_progress identity keys.';
    END IF;
  END IF;

  IF NEW.completed = true THEN
    NEW.progress_percent := 100;
    IF NEW.completed_at IS NULL THEN
      NEW.completed_at := now();
    END IF;
  ELSE
    NEW.completed_at := NULL;
  END IF;

  NEW.last_accessed_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_lesson_progress_state
  BEFORE INSERT OR UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.sync_lesson_progress_state();

-- 5.6 Protect chat_messages moderation fields from learner tampering
CREATE OR REPLACE FUNCTION public.protect_chat_message_moderation_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_privileged_db_context() THEN
    RETURN NEW;
  END IF;

  IF NOT public.current_user_is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.moderation_status := 'visible';
      NEW.moderated_by := NULL;
      NEW.moderated_at := NULL;
      NEW.moderation_reason := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.room_id IS DISTINCT FROM OLD.room_id
        OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
        OR NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
        OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
        OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
        OR NEW.moderation_reason IS DISTINCT FROM OLD.moderation_reason
      THEN
        RAISE EXCEPTION 'Unauthorized modification of protected chat message fields.';
      END IF;
    END IF;
  ELSE
    IF TG_OP = 'UPDATE' AND NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
      NEW.moderated_by := auth.uid();
      NEW.moderated_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_chat_message_moderation_columns
  BEFORE INSERT OR UPDATE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_chat_message_moderation_columns();

-- Restrict trigger functions from direct RPC execution by anon/authenticated
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_auth_user_email_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_profile_privilege_columns() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_course_archival_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_lesson_progress_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_chat_message_moderation_columns() FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS), Least-Privilege Table Grants & Policies
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;

-- Enforce least-privilege table grants alongside RLS
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.courses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.modules FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.lessons FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.enrollments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.lesson_progress FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.chat_rooms FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.chat_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.resources FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.profiles TO service_role;
GRANT ALL ON public.courses TO service_role;
GRANT ALL ON public.modules TO service_role;
GRANT ALL ON public.lessons TO service_role;
GRANT ALL ON public.enrollments TO service_role;
GRANT ALL ON public.lesson_progress TO service_role;
GRANT ALL ON public.chat_rooms TO service_role;
GRANT ALL ON public.chat_messages TO service_role;
GRANT ALL ON public.resources TO service_role;

-- Anonymous role: strictly read-only catalog & public_preview resources
GRANT SELECT ON public.courses TO anon;
GRANT SELECT ON public.resources TO anon;

-- Authenticated role: minimal operations matching RLS policies (no DELETE on profiles/courses)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.courses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.modules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lessons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_progress TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources TO authenticated;

-- 6.1 profiles
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.current_user_is_admin()
  );

CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      id = auth.uid()
      AND approval_status IN ('pending', 'approved')
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      id = auth.uid()
      AND approval_status IN ('pending', 'approved')
    )
  );

-- 6.2 courses (public catalog excludes archived; enrolled learners see historical title)
CREATE POLICY "courses_select_public_published"
  ON public.courses
  FOR SELECT
  TO anon
  USING (
    is_published = true
    AND is_archived = false
  );

CREATE POLICY "courses_select_authenticated"
  ON public.courses
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      is_published = true
      AND is_archived = false
    )
    OR (
      public.current_user_is_approved()
      AND EXISTS (
        SELECT 1
        FROM public.enrollments e
        WHERE e.user_id = auth.uid()
          AND e.course_id = courses.id
      )
    )
  );

CREATE POLICY "courses_insert_admin"
  ON public.courses
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "courses_update_admin"
  ON public.courses
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

-- Intentionally NO DELETE policy on public.courses: admins archive courses via UPDATE.

-- 6.3 modules (approved learners & admins only; blocked for pending/rejected/suspended/archived)
CREATE POLICY "modules_select_approved_or_admin"
  ON public.modules
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND is_published = true
      AND EXISTS (
        SELECT 1
        FROM public.courses c
        WHERE c.id = course_id
          AND c.is_published = true
          AND c.is_archived = false
      )
    )
  );

CREATE POLICY "modules_insert_admin"
  ON public.modules
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "modules_update_admin"
  ON public.modules
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "modules_delete_admin"
  ON public.modules
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 6.4 lessons (approved + enrolled learners, or approved + preview; admins full CRUD)
CREATE POLICY "lessons_select_enrolled_or_admin"
  ON public.lessons
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_can_access_lesson(id, course_id)
  );

CREATE POLICY "lessons_insert_admin"
  ON public.lessons
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "lessons_update_admin"
  ON public.lessons
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "lessons_delete_admin"
  ON public.lessons
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 6.5 enrollments (approved learners read own enrollments; admins manage all)
CREATE POLICY "enrollments_select_own_approved_or_admin"
  ON public.enrollments
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

CREATE POLICY "enrollments_insert_admin"
  ON public.enrollments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "enrollments_update_admin"
  ON public.enrollments
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "enrollments_delete_admin"
  ON public.enrollments
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 6.6 lesson_progress (approved learners track enrolled & published preview lessons only)
CREATE POLICY "lesson_progress_select_own_or_admin"
  ON public.lesson_progress
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_is_approved()
    )
  );

CREATE POLICY "lesson_progress_insert_accessible_or_admin"
  ON public.lesson_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_can_access_lesson(lesson_id, course_id)
    )
  );

CREATE POLICY "lesson_progress_update_accessible_or_admin"
  ON public.lesson_progress
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_can_access_lesson(lesson_id, course_id)
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      user_id = auth.uid()
      AND public.current_user_can_access_lesson(lesson_id, course_id)
    )
  );

CREATE POLICY "lesson_progress_delete_admin"
  ON public.lesson_progress
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 6.7 chat_rooms (approved learners & admins only; course rooms stay course-scoped)
CREATE POLICY "chat_rooms_select_approved_or_admin"
  ON public.chat_rooms
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_can_read_room(id)
  );

CREATE POLICY "chat_rooms_insert_admin"
  ON public.chat_rooms
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "chat_rooms_update_admin"
  ON public.chat_rooms
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "chat_rooms_delete_admin"
  ON public.chat_rooms
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

-- 6.8 chat_messages (approved learners post/read/edit/delete visible messages in accessible rooms)
CREATE POLICY "chat_messages_select_approved_or_admin"
  ON public.chat_messages
  FOR SELECT
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      public.current_user_is_approved()
      AND moderation_status = 'visible'
      AND public.current_user_can_read_room(room_id)
    )
  );

CREATE POLICY "chat_messages_insert_approved_or_admin"
  ON public.chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      sender_id = auth.uid()
      AND moderation_status = 'visible'
      AND moderated_by IS NULL
      AND moderated_at IS NULL
      AND moderation_reason IS NULL
      AND public.current_user_can_post_in_room(room_id)
    )
  );

CREATE POLICY "chat_messages_update_own_or_admin"
  ON public.chat_messages
  FOR UPDATE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      sender_id = auth.uid()
      AND moderation_status = 'visible'
      AND public.current_user_can_post_in_room(room_id)
    )
  )
  WITH CHECK (
    public.current_user_is_admin()
    OR (
      sender_id = auth.uid()
      AND moderation_status = 'visible'
      AND public.current_user_can_post_in_room(room_id)
    )
  );

CREATE POLICY "chat_messages_delete_own_or_admin"
  ON public.chat_messages
  FOR DELETE
  TO authenticated
  USING (
    public.current_user_is_admin()
    OR (
      sender_id = auth.uid()
      AND moderation_status = 'visible'
      AND public.current_user_can_post_in_room(room_id)
    )
  );

-- 6.9 resources (public_preview uses public bucket/URL; private files require approval/enrollment)
CREATE POLICY "resources_select_public_preview"
  ON public.resources
  FOR SELECT
  TO anon
  USING (
    is_published = true
    AND access_level = 'public_preview'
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
  );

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
          AND NOT public.current_user_is_restricted()
        )
        OR (
          public.current_user_is_approved()
          AND (
            access_level = 'approved_members'
            OR (
              access_level = 'enrolled_only'
              AND course_id IS NOT NULL
              AND public.current_user_has_course_access(course_id)
            )
          )
        )
      )
    )
  );

CREATE POLICY "resources_insert_admin"
  ON public.resources
  FOR INSERT
  TO authenticated
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "resources_update_admin"
  ON public.resources
  FOR UPDATE
  TO authenticated
  USING (public.current_user_is_admin())
  WITH CHECK (public.current_user_is_admin());

CREATE POLICY "resources_delete_admin"
  ON public.resources
  FOR DELETE
  TO authenticated
  USING (public.current_user_is_admin());

COMMIT;
