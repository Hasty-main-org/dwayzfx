-- ============================================================================
-- DWAYZ Forex Academy - Allow All File Types for Learning Resources
-- File: supabase/migrations/0007_open_resource_file_types.sql
--
-- Purpose:
--   Removes MIME-type restrictions on learning resource buckets
--   (member-resources and academy-public-media) so administrators can upload
--   any file type (PDFs, Office docs, videos, audio, archives, MT4/MT5/Pine
--   scripts & templates, spreadsheets, images, text files, etc.).
-- ============================================================================

BEGIN;

UPDATE storage.buckets
SET
  allowed_mime_types = NULL,
  file_size_limit = 524288000 -- 500 MB
WHERE id = 'member-resources';

UPDATE storage.buckets
SET
  allowed_mime_types = NULL,
  file_size_limit = 104857600 -- 100 MB
WHERE id = 'academy-public-media';

COMMIT;
