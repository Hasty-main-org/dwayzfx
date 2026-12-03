-- ============================================================================
-- DWAYZ Forex Academy - Supabase Storage Buckets & RLS Policies
-- File: supabase/migrations/0002_storage_buckets_and_policies.sql
--
-- Depends on:
--   supabase/migrations/0001_initial_lms_schema.sql
--
-- Buckets & Delivery Distinction:
--   1. academy-public-media (public = true)
--      -> Explicitly public delivery mechanism for course thumbnails and
--         public_preview resources (PDF/image previews). Never holds private
--         learner files.
--   2. lesson-materials     (public = false)
--      -> Private bucket for lesson videos, PDFs, and chart studies.
--         Served only to admins or approved learners enrolled in (or viewing
--         an is_preview of) the published, non-archived lesson.
--   3. member-resources     (public = false)
--      -> Private bucket for approved_members, enrolled_only, and admin_only
--         resources. Never exposed to anonymous, pending, rejected, or
--         suspended users; public_preview rows are blocked from referencing
--         this bucket by chk_resources_delivery_by_access_level.
--
-- Security Model & Signed URL Lifecycle:
--   - Only approved administrators can upload, overwrite, or delete files.
--   - SVG uploads are excluded from all buckets to avoid stored-XSS risk.
--   - Private bucket reads require signed URLs or authenticated Storage
--     requests authorized by enrollment / approval status.
--   - IMPORTANT (Signed URL Limitation): Supabase signed URLs authorize via a
--     self-contained time-limited token and remain usable until expiry even if
--     a learner is subsequently suspended, rejected, or loses course enrollment.
--     Always mint signed URLs with short TTLs on demand (60-120s for private
--     downloads in member-resources; 60-300s for chart/PDF lesson assets;
--     300-900s max for video streaming) so revocation takes effect quickly.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Create or Sync Storage Buckets
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'academy-public-media',
    'academy-public-media',
    true,
    20971520, -- 20 MB
    ARRAY[
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf'
    ]
  ),
  (
    'lesson-materials',
    'lesson-materials',
    false,
    524288000, -- 500 MB
    ARRAY[
      'video/mp4',
      'video/webm',
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp'
    ]
  ),
  (
    'member-resources',
    'member-resources',
    false,
    52428800, -- 50 MB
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

-- ----------------------------------------------------------------------------
-- 2. Non-Recursive Storage Access Helpers
-- ----------------------------------------------------------------------------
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
        AND EXISTS (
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
      )
    )
  );
$$;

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
        AND EXISTS (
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
              r.access_level = 'approved_members'
              OR (
                r.access_level = 'enrolled_only'
                AND r.course_id IS NOT NULL
                AND public.current_user_has_course_access(r.course_id)
              )
            )
        )
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.current_user_can_read_lesson_storage(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_can_read_resource_storage(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_user_can_read_lesson_storage(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_can_read_resource_storage(text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. storage.objects RLS Policies
-- (Supabase enables RLS on storage.objects by default.)
-- ----------------------------------------------------------------------------

-- 3.1 academy-public-media (explicitly public read for thumbnails & public_preview files; admin-only write)
CREATE POLICY "storage_public_media_select"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'academy-public-media');

CREATE POLICY "storage_public_media_insert_admin"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'academy-public-media'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_public_media_update_admin"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'academy-public-media'
    AND public.current_user_is_admin()
  )
  WITH CHECK (
    bucket_id = 'academy-public-media'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_public_media_delete_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'academy-public-media'
    AND public.current_user_is_admin()
  );

-- 3.2 lesson-materials (private; enrolled/preview approved learners + admins)
CREATE POLICY "storage_lesson_materials_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'lesson-materials'
    AND public.current_user_can_read_lesson_storage(bucket_id, name)
  );

CREATE POLICY "storage_lesson_materials_insert_admin"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'lesson-materials'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_lesson_materials_update_admin"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'lesson-materials'
    AND public.current_user_is_admin()
  )
  WITH CHECK (
    bucket_id = 'lesson-materials'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_lesson_materials_delete_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'lesson-materials'
    AND public.current_user_is_admin()
  );

-- 3.3 member-resources (private; strictly approved_members/enrolled_only/admin_only + admins)
CREATE POLICY "storage_member_resources_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'member-resources'
    AND public.current_user_can_read_resource_storage(bucket_id, name)
  );

CREATE POLICY "storage_member_resources_insert_admin"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'member-resources'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_member_resources_update_admin"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'member-resources'
    AND public.current_user_is_admin()
  )
  WITH CHECK (
    bucket_id = 'member-resources'
    AND public.current_user_is_admin()
  );

CREATE POLICY "storage_member_resources_delete_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'member-resources'
    AND public.current_user_is_admin()
  );

COMMIT;
