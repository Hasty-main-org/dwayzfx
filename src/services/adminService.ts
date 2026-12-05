import { getSupabaseClient } from '../lib/supabaseConfig';
import { AccountRole, ApprovalStatus } from '../types';

export type CourseLevelDb = 'Foundation' | 'Technical Analysis' | 'Execution & Mindset';
export type LessonContentType = 'video' | 'article' | 'pdf' | 'chart_study';
export type EnrollmentStatus = 'active' | 'completed' | 'revoked';
export type ChatRoomScope = 'general' | 'course' | 'package';
export type ModerationStatus = 'visible' | 'hidden' | 'removed';
export type ResourceTypeDb = 'document' | 'template' | 'video' | 'worksheet' | 'external_link';
export type ResourceAccessLevel =
  | 'public_preview'
  | 'approved_members'
  | 'enrolled_only'
  | 'admin_only';

export interface AdminProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: AccountRole;
  approval_status: ApprovalStatus;
  enrolled_track: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  status_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminCourseRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: CourseLevelDb;
  price_ugx: number;
  sort_order: number;
  thumbnail_bucket: string | null;
  thumbnail_path: string | null;
  is_published: boolean;
  is_archived: boolean;
  archived_at: string | null;
  archived_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminModuleRow {
  id: string;
  course_id: string;
  module_order: number;
  title: string;
  description: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminLessonRow {
  id: string;
  course_id: string;
  module_id: string;
  lesson_order: number;
  title: string;
  summary: string;
  content_markdown: string | null;
  content_type: LessonContentType;
  storage_bucket: string | null;
  storage_path: string | null;
  duration_minutes: number | null;
  is_preview: boolean;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminEnrollmentRow {
  id: string;
  user_id: string;
  course_id: string;
  status: EnrollmentStatus;
  granted_by: string | null;
  enrolled_at: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminLessonProgressRow {
  id: string;
  user_id: string;
  course_id: string;
  lesson_id: string;
  completed: boolean;
  progress_percent: number;
  last_accessed_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminChatRoomRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  room_scope: ChatRoomScope;
  course_id: string | null;
  package_id?: string | null;
  is_system_room?: boolean;
  is_active: boolean;
  is_locked: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminChatMessageRow {
  id: string;
  room_id: string;
  sender_id: string;
  body: string;
  moderation_status: ModerationStatus;
  moderated_by: string | null;
  moderated_at: string | null;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminResourceRow {
  id: string;
  course_id: string | null;
  module_id: string | null;
  title: string;
  category: string;
  description: string;
  resource_type: ResourceTypeDb;
  storage_bucket: string | null;
  storage_path: string | null;
  external_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  access_level: ResourceAccessLevel;
  is_published: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminPortalSnapshot {
  learners: AdminProfileRow[];
  pendingLearners: AdminProfileRow[];
  adminProfiles: AdminProfileRow[];
  courses: AdminCourseRow[];
  modules: AdminModuleRow[];
  lessons: AdminLessonRow[];
  enrollments: AdminEnrollmentRow[];
  lessonProgress: AdminLessonProgressRow[];
  chatRooms: AdminChatRoomRow[];
  chatMessages: AdminChatMessageRow[];
  resources: AdminResourceRow[];
}

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase client is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return client;
}

function mapDbError(error: { code?: string; message?: string } | null, fallback: string): Error {
  if (!error) return new Error(fallback);
  const msg = error.message ?? fallback;
  if (error.code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return new Error(
      'Permission denied by Supabase Row Level Security. Verify your account holds approved administrator status in public.profiles.'
    );
  }
  if (error.code === '23505') {
    return new Error(`Duplicate record conflict: ${msg}`);
  }
  if (error.code === '23503') {
    return new Error(
      'This item is referenced by existing historical records (lessons, enrollments, progress, or resources) and cannot be removed.'
    );
  }
  if (error.code === '23514') {
    return new Error(`Database constraint check failed: ${msg}`);
  }
  return new Error(msg || fallback);
}

export function slugifyValue(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function sanitizeFileName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset';
}

const PROFILE_COLUMNS =
  'id, full_name, email, role, approval_status, enrolled_track, reviewed_by, reviewed_at, status_reason, created_at, updated_at';

export async function fetchPendingLearnerQueue(): Promise<AdminProfileRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('role', 'learner')
    .eq('approval_status', 'pending')
    .order('created_at', { ascending: true });

  if (error) {
    throw mapDbError(error, 'Failed to load pending learner registrations.');
  }
  return (data ?? []) as AdminProfileRow[];
}

export async function fetchAllLearnerProfiles(): Promise<AdminProfileRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('role', 'learner')
    .order('created_at', { ascending: false });

  if (error) {
    throw mapDbError(error, 'Failed to load learner profiles.');
  }
  return (data ?? []) as AdminProfileRow[];
}

export async function fetchAdminSnapshot(): Promise<AdminPortalSnapshot> {
  const client = requireClient();

  const [
    allProfilesRes,
    pendingRes,
    coursesRes,
    modulesRes,
    lessonsRes,
    enrollmentsRes,
    progressRes,
    roomsRes,
    messagesRes,
    resourcesRes,
  ] = await Promise.all([
    client.from('profiles').select(PROFILE_COLUMNS).order('created_at', { ascending: false }),
    client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('role', 'learner')
      .eq('approval_status', 'pending')
      .order('created_at', { ascending: true }),
    client
      .from('courses')
      .select(
        'id, slug, title, subtitle, description, level, price_ugx, sort_order, thumbnail_bucket, thumbnail_path, is_published, is_archived, archived_at, archived_by, created_by, created_at, updated_at'
      )
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    client
      .from('modules')
      .select('id, course_id, module_order, title, description, is_published, created_at, updated_at')
      .order('module_order', { ascending: true }),
    client
      .from('lessons')
      .select(
        'id, course_id, module_id, lesson_order, title, summary, content_markdown, content_type, storage_bucket, storage_path, duration_minutes, is_preview, is_published, created_at, updated_at'
      )
      .order('lesson_order', { ascending: true }),
    client
      .from('enrollments')
      .select('id, user_id, course_id, status, granted_by, enrolled_at, expires_at, created_at, updated_at')
      .order('enrolled_at', { ascending: false }),
    client
      .from('lesson_progress')
      .select(
        'id, user_id, course_id, lesson_id, completed, progress_percent, last_accessed_at, completed_at, created_at, updated_at'
      )
      .order('updated_at', { ascending: false }),
    client
      .from('chat_rooms')
      .select(
        'id, slug, name, description, room_scope, course_id, package_id, is_system_room, is_active, is_locked, created_by, created_at, updated_at'
      )
      .order('created_at', { ascending: true }),
    client
      .from('chat_messages')
      .select(
        'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
      )
      .order('created_at', { ascending: false })
      .limit(200),
    client
      .from('resources')
      .select(
        'id, course_id, module_id, title, category, description, resource_type, storage_bucket, storage_path, external_url, file_name, mime_type, file_size_bytes, access_level, is_published, uploaded_by, created_at, updated_at'
      )
      .order('created_at', { ascending: false }),
  ]);

  if (allProfilesRes.error) {
    throw mapDbError(allProfilesRes.error, 'Failed to query public.profiles.');
  }
  if (pendingRes.error) {
    throw mapDbError(pendingRes.error, 'Failed to query pending learner queue.');
  }
  if (coursesRes.error) {
    throw mapDbError(coursesRes.error, 'Failed to query public.courses.');
  }
  if (modulesRes.error) {
    throw mapDbError(modulesRes.error, 'Failed to query public.modules.');
  }
  if (lessonsRes.error) {
    throw mapDbError(lessonsRes.error, 'Failed to query public.lessons.');
  }
  if (enrollmentsRes.error) {
    throw mapDbError(enrollmentsRes.error, 'Failed to query public.enrollments.');
  }
  if (progressRes.error) {
    throw mapDbError(progressRes.error, 'Failed to query public.lesson_progress.');
  }

  let chatRoomsData: AdminChatRoomRow[] = [];
  if (roomsRes.error) {
    const errMsg = (roomsRes.error.message ?? '').toLowerCase();
    if (
      roomsRes.error.code === '42703' ||
      roomsRes.error.code === 'PGRST204' ||
      (errMsg.includes('column') && errMsg.includes('does not exist'))
    ) {
      const fallbackRoomsRes = await client
        .from('chat_rooms')
        .select(
          'id, slug, name, description, room_scope, course_id, is_active, is_locked, created_by, created_at, updated_at'
        )
        .order('created_at', { ascending: true });
      if (fallbackRoomsRes.error) {
        throw mapDbError(fallbackRoomsRes.error, 'Failed to query public.chat_rooms.');
      }
      chatRoomsData = (fallbackRoomsRes.data ?? []) as AdminChatRoomRow[];
    } else {
      throw mapDbError(roomsRes.error, 'Failed to query public.chat_rooms.');
    }
  } else {
    chatRoomsData = (roomsRes.data ?? []) as AdminChatRoomRow[];
  }

  if (messagesRes.error) {
    throw mapDbError(messagesRes.error, 'Failed to query public.chat_messages.');
  }
  if (resourcesRes.error) {
    throw mapDbError(resourcesRes.error, 'Failed to query public.resources.');
  }

  const allProfiles = (allProfilesRes.data ?? []) as AdminProfileRow[];
  return {
    learners: allProfiles.filter((p) => p.role === 'learner'),
    pendingLearners: (pendingRes.data ?? []) as AdminProfileRow[],
    adminProfiles: allProfiles.filter((p) => p.role === 'admin'),
    courses: (coursesRes.data ?? []) as AdminCourseRow[],
    modules: (modulesRes.data ?? []) as AdminModuleRow[],
    lessons: (lessonsRes.data ?? []) as AdminLessonRow[],
    enrollments: (enrollmentsRes.data ?? []) as AdminEnrollmentRow[],
    lessonProgress: (progressRes.data ?? []) as AdminLessonProgressRow[],
    chatRooms: chatRoomsData,
    chatMessages: (messagesRes.data ?? []) as AdminChatMessageRow[],
    resources: (resourcesRes.data ?? []) as AdminResourceRow[],
  };
}

export async function reviewLearnerProfile(input: {
  profileId: string;
  approvalStatus: ApprovalStatus;
  statusReason?: string | null;
  enrolledTrack?: string | null;
}): Promise<AdminProfileRow> {
  const client = requireClient();

  const updatePayload: {
    approval_status: ApprovalStatus;
    status_reason: string | null;
    enrolled_track?: string | null;
  } = {
    approval_status: input.approvalStatus,
    status_reason: input.statusReason?.trim() ? input.statusReason.trim() : null,
  };

  if (input.enrolledTrack !== undefined) {
    updatePayload.enrolled_track = input.enrolledTrack?.trim()
      ? input.enrolledTrack.trim()
      : null;
  }

  const { data, error } = await client
    .from('profiles')
    .update(updatePayload)
    .eq('id', input.profileId)
    .eq('role', 'learner')
    .select(PROFILE_COLUMNS)
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update learner approval status.');
  }
  return data as AdminProfileRow;
}

export async function grantCourseEnrollment(input: {
  userId: string;
  courseId: string;
  status: EnrollmentStatus;
  grantedBy: string;
}): Promise<AdminEnrollmentRow> {
  const client = requireClient();

  const { data, error } = await client
    .from('enrollments')
    .upsert(
      {
        user_id: input.userId,
        course_id: input.courseId,
        status: input.status,
        granted_by: input.grantedBy,
      },
      { onConflict: 'user_id,course_id' }
    )
    .select('id, user_id, course_id, status, granted_by, enrolled_at, expires_at, created_at, updated_at')
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to save course enrollment.');
  }
  return data as AdminEnrollmentRow;
}

export async function updateEnrollmentStatus(
  enrollmentId: string,
  status: EnrollmentStatus
): Promise<AdminEnrollmentRow> {
  const client = requireClient();

  const { data, error } = await client
    .from('enrollments')
    .update({ status })
    .eq('id', enrollmentId)
    .select('id, user_id, course_id, status, granted_by, enrolled_at, expires_at, created_at, updated_at')
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update enrollment status.');
  }
  return data as AdminEnrollmentRow;
}

export interface UpsertCourseInput {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: CourseLevelDb;
  price_ugx: number;
  sort_order: number;
  is_published: boolean;
  is_archived: boolean;
  created_by?: string;
}

export async function createCourse(input: UpsertCourseInput): Promise<AdminCourseRow> {
  const client = requireClient();
  const safeArchived = Boolean(input.is_archived);
  const safePublished = safeArchived ? false : Boolean(input.is_published);

  const { data, error } = await client
    .from('courses')
    .insert({
      slug: slugifyValue(input.slug || input.title),
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      description: input.description.trim(),
      level: input.level,
      price_ugx: Math.max(0, Math.round(Number(input.price_ugx) || 0)),
      sort_order: Math.max(0, Math.round(Number(input.sort_order) || 0)),
      is_published: safePublished,
      is_archived: safeArchived,
      created_by: input.created_by ?? null,
    })
    .select(
      'id, slug, title, subtitle, description, level, price_ugx, sort_order, thumbnail_bucket, thumbnail_path, is_published, is_archived, archived_at, archived_by, created_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to create course.');
  }
  return data as AdminCourseRow;
}

export async function updateCourse(
  courseId: string,
  input: Partial<UpsertCourseInput>
): Promise<AdminCourseRow> {
  const client = requireClient();

  const payload: Record<string, unknown> = {};
  if (input.slug !== undefined) payload.slug = slugifyValue(input.slug);
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.subtitle !== undefined) payload.subtitle = input.subtitle.trim();
  if (input.description !== undefined) payload.description = input.description.trim();
  if (input.level !== undefined) payload.level = input.level;
  if (input.price_ugx !== undefined) {
    payload.price_ugx = Math.max(0, Math.round(Number(input.price_ugx) || 0));
  }
  if (input.sort_order !== undefined) {
    payload.sort_order = Math.max(0, Math.round(Number(input.sort_order) || 0));
  }
  if (input.is_archived !== undefined) {
    payload.is_archived = input.is_archived;
    if (input.is_archived) {
      payload.is_published = false;
    } else if (input.is_published !== undefined) {
      payload.is_published = input.is_published;
    }
  } else if (input.is_published !== undefined) {
    payload.is_published = input.is_published;
  }

  const { data, error } = await client
    .from('courses')
    .update(payload)
    .eq('id', courseId)
    .select(
      'id, slug, title, subtitle, description, level, price_ugx, sort_order, thumbnail_bucket, thumbnail_path, is_published, is_archived, archived_at, archived_by, created_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update course.');
  }
  return data as AdminCourseRow;
}

export async function createModule(input: {
  course_id: string;
  module_order: number;
  title: string;
  description: string;
  is_published: boolean;
}): Promise<AdminModuleRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('modules')
    .insert({
      course_id: input.course_id,
      module_order: Math.max(1, Math.round(input.module_order)),
      title: input.title.trim(),
      description: input.description.trim(),
      is_published: input.is_published,
    })
    .select('id, course_id, module_order, title, description, is_published, created_at, updated_at')
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to create module.');
  }
  return data as AdminModuleRow;
}

export async function updateModule(
  moduleId: string,
  input: Partial<{
    module_order: number;
    title: string;
    description: string;
    is_published: boolean;
  }>
): Promise<AdminModuleRow> {
  const client = requireClient();
  const payload: Record<string, unknown> = {};
  if (input.module_order !== undefined) {
    payload.module_order = Math.max(1, Math.round(input.module_order));
  }
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.description !== undefined) payload.description = input.description.trim();
  if (input.is_published !== undefined) payload.is_published = input.is_published;

  const { data, error } = await client
    .from('modules')
    .update(payload)
    .eq('id', moduleId)
    .select('id, course_id, module_order, title, description, is_published, created_at, updated_at')
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update module.');
  }
  return data as AdminModuleRow;
}

export async function deleteModule(moduleId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('modules').delete().eq('id', moduleId);
  if (error) {
    throw mapDbError(error, 'Failed to delete module.');
  }
}

export async function uploadLessonMaterialFile(
  file: File,
  courseId: string,
  moduleId: string
): Promise<{ storage_bucket: 'lesson-materials'; storage_path: string }> {
  const client = requireClient();
  const objectPath = `courses/${courseId}/modules/${moduleId}/${Date.now()}-${sanitizeFileName(file.name)}`;

  const { error } = await client.storage
    .from('lesson-materials')
    .upload(objectPath, file, { upsert: false, contentType: file.type || undefined });

  if (error) {
    throw new Error(error.message || 'Failed to upload file to private lesson-materials bucket.');
  }

  return {
    storage_bucket: 'lesson-materials',
    storage_path: objectPath,
  };
}

export async function createLesson(input: {
  course_id: string;
  module_id: string;
  lesson_order: number;
  title: string;
  summary: string;
  content_markdown: string | null;
  content_type: LessonContentType;
  storage_bucket: string | null;
  storage_path: string | null;
  duration_minutes: number | null;
  is_preview: boolean;
  is_published: boolean;
}): Promise<AdminLessonRow> {
  const client = requireClient();
  const hasStorage = Boolean(input.storage_path?.trim());

  const { data, error } = await client
    .from('lessons')
    .insert({
      course_id: input.course_id,
      module_id: input.module_id,
      lesson_order: Math.max(1, Math.round(input.lesson_order)),
      title: input.title.trim(),
      summary: input.summary.trim(),
      content_markdown: input.content_markdown?.trim() || null,
      content_type: input.content_type,
      storage_bucket: hasStorage ? 'lesson-materials' : null,
      storage_path: hasStorage ? input.storage_path!.trim() : null,
      duration_minutes:
        input.duration_minutes !== null && input.duration_minutes >= 0
          ? Math.round(input.duration_minutes)
          : null,
      is_preview: input.is_preview,
      is_published: input.is_published,
    })
    .select(
      'id, course_id, module_id, lesson_order, title, summary, content_markdown, content_type, storage_bucket, storage_path, duration_minutes, is_preview, is_published, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to create lesson.');
  }
  return data as AdminLessonRow;
}

export async function updateLesson(
  lessonId: string,
  input: Partial<{
    lesson_order: number;
    title: string;
    summary: string;
    content_markdown: string | null;
    content_type: LessonContentType;
    storage_bucket: string | null;
    storage_path: string | null;
    duration_minutes: number | null;
    is_preview: boolean;
    is_published: boolean;
  }>
): Promise<AdminLessonRow> {
  const client = requireClient();
  const payload: Record<string, unknown> = {};
  if (input.lesson_order !== undefined) {
    payload.lesson_order = Math.max(1, Math.round(input.lesson_order));
  }
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.summary !== undefined) payload.summary = input.summary.trim();
  if (input.content_markdown !== undefined) {
    payload.content_markdown = input.content_markdown?.trim() || null;
  }
  if (input.content_type !== undefined) payload.content_type = input.content_type;
  if (input.storage_path !== undefined) {
    const trimmed = input.storage_path?.trim() ?? '';
    payload.storage_bucket = trimmed ? 'lesson-materials' : null;
    payload.storage_path = trimmed || null;
  }
  if (input.duration_minutes !== undefined) {
    payload.duration_minutes =
      input.duration_minutes !== null && input.duration_minutes >= 0
        ? Math.round(input.duration_minutes)
        : null;
  }
  if (input.is_preview !== undefined) payload.is_preview = input.is_preview;
  if (input.is_published !== undefined) payload.is_published = input.is_published;

  const { data, error } = await client
    .from('lessons')
    .update(payload)
    .eq('id', lessonId)
    .select(
      'id, course_id, module_id, lesson_order, title, summary, content_markdown, content_type, storage_bucket, storage_path, duration_minutes, is_preview, is_published, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update lesson.');
  }
  return data as AdminLessonRow;
}

export async function deleteLesson(lessonId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('lessons').delete().eq('id', lessonId);
  if (error) {
    throw mapDbError(error, 'Failed to delete lesson.');
  }
}

export async function uploadResourceFile(
  file: File,
  accessLevel: ResourceAccessLevel
): Promise<{
  storage_bucket: 'academy-public-media' | 'member-resources';
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
}> {
  const client = requireClient();
  const bucket =
    accessLevel === 'public_preview' ? 'academy-public-media' : 'member-resources';
  const folder = accessLevel === 'public_preview' ? 'previews' : accessLevel;
  const objectPath = `${folder}/${Date.now()}-${sanitizeFileName(file.name)}`;

  const { error } = await client.storage
    .from(bucket)
    .upload(objectPath, file, {
      upsert: false,
      contentType: file.type || 'application/octet-stream',
    });

  if (error) {
    const msg = error.message || `Failed to upload file to ${bucket}.`;
    if (msg.toLowerCase().includes('mime type')) {
      throw new Error(
        `Storage bucket "${bucket}" rejected "${file.type || file.name}". Run supabase/migrations/0007_open_resource_file_types.sql in Supabase SQL Editor to allow all file types.`
      );
    }
    throw new Error(msg);
  }

  return {
    storage_bucket: bucket,
    storage_path: objectPath,
    file_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    file_size_bytes: file.size,
  };
}

export async function createResource(input: {
  course_id: string | null;
  module_id: string | null;
  title: string;
  category: string;
  description: string;
  resource_type: ResourceTypeDb;
  storage_bucket: string | null;
  storage_path: string | null;
  external_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  access_level: ResourceAccessLevel;
  is_published: boolean;
  uploaded_by: string | null;
}): Promise<AdminResourceRow> {
  const client = requireClient();
  const resolvedCourseId = input.course_id || null;
  const resolvedModuleId = resolvedCourseId ? input.module_id || null : null;

  const { data, error } = await client
    .from('resources')
    .insert({
      course_id: resolvedCourseId,
      module_id: resolvedModuleId,
      title: input.title.trim(),
      category: input.category.trim(),
      description: input.description.trim(),
      resource_type: input.resource_type,
      storage_bucket: input.storage_bucket,
      storage_path: input.storage_path,
      external_url: input.external_url?.trim() || null,
      file_name: input.file_name,
      mime_type: input.mime_type,
      file_size_bytes: input.file_size_bytes,
      access_level: input.access_level,
      is_published: input.is_published,
      uploaded_by: input.uploaded_by,
    })
    .select(
      'id, course_id, module_id, title, category, description, resource_type, storage_bucket, storage_path, external_url, file_name, mime_type, file_size_bytes, access_level, is_published, uploaded_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to create resource.');
  }
  return data as AdminResourceRow;
}

export async function updateResourcePublication(
  resourceId: string,
  isPublished: boolean
): Promise<AdminResourceRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('resources')
    .update({ is_published: isPublished })
    .eq('id', resourceId)
    .select(
      'id, course_id, module_id, title, category, description, resource_type, storage_bucket, storage_path, external_url, file_name, mime_type, file_size_bytes, access_level, is_published, uploaded_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update resource visibility.');
  }
  return data as AdminResourceRow;
}

export async function deleteResource(resourceId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('resources').delete().eq('id', resourceId);
  if (error) {
    throw mapDbError(error, 'Failed to delete resource.');
  }
}

export async function resolveResourceDownloadUrl(resource: AdminResourceRow): Promise<string | null> {
  if (resource.external_url) {
    return resource.external_url;
  }
  if (!resource.storage_bucket || !resource.storage_path) {
    return null;
  }
  const client = requireClient();
  if (resource.storage_bucket === 'academy-public-media') {
    const { data } = client.storage
      .from('academy-public-media')
      .getPublicUrl(resource.storage_path);
    return data.publicUrl;
  }

  const { data, error } = await client.storage
    .from(resource.storage_bucket)
    .createSignedUrl(resource.storage_path, 300);
  if (error) {
    throw new Error(error.message || 'Unable to generate short-lived signed URL.');
  }
  return data.signedUrl;
}

export async function fetchChatMessages(roomId?: string): Promise<AdminChatMessageRow[]> {
  const client = requireClient();
  let query = client
    .from('chat_messages')
    .select(
      'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
    )
    .order('created_at', { ascending: false })
    .limit(200);

  if (roomId && roomId !== 'all') {
    query = query.eq('room_id', roomId);
  }

  const { data, error } = await query;
  if (error) {
    throw mapDbError(error, 'Failed to query public.chat_messages.');
  }
  return (data ?? []) as AdminChatMessageRow[];
}

export async function createChatRoom(input: {
  slug: string;
  name: string;
  description: string;
  room_scope: ChatRoomScope;
  course_id: string | null;
  is_active: boolean;
  is_locked: boolean;
  created_by: string | null;
}): Promise<AdminChatRoomRow> {
  const client = requireClient();
  const createdBy = input.created_by?.trim() ? input.created_by.trim() : null;
  const { data, error } = await client
    .from('chat_rooms')
    .insert({
      slug: slugifyValue(input.slug || input.name),
      name: input.name.trim(),
      description: input.description.trim(),
      room_scope: input.room_scope,
      course_id: input.room_scope === 'course' ? input.course_id : null,
      is_active: input.is_active,
      is_locked: input.is_locked,
      created_by: createdBy,
    })
    .select(
      'id, slug, name, description, room_scope, course_id, is_active, is_locked, created_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to create chat room.');
  }
  return data as AdminChatRoomRow;
}

export async function updateChatRoomState(
  roomId: string,
  updates: Partial<{ is_active: boolean; is_locked: boolean; name: string; description: string }>
): Promise<AdminChatRoomRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('chat_rooms')
    .update(updates)
    .eq('id', roomId)
    .select(
      'id, slug, name, description, room_scope, course_id, is_active, is_locked, created_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to update chat room.');
  }
  return data as AdminChatRoomRow;
}

export async function moderateChatMessage(input: {
  messageId: string;
  moderationStatus: ModerationStatus;
  moderationReason?: string | null;
}): Promise<AdminChatMessageRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('chat_messages')
    .update({
      moderation_status: input.moderationStatus,
      moderation_reason: input.moderationReason?.trim()
        ? input.moderationReason.trim()
        : null,
    })
    .eq('id', input.messageId)
    .select(
      'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to moderate chat message.');
  }
  return data as AdminChatMessageRow;
}

export async function postAdminChatMessage(input: {
  roomId: string;
  senderId: string;
  body: string;
}): Promise<AdminChatMessageRow> {
  const client = requireClient();
  const trimmed = input.body.trim();
  if (!trimmed) {
    throw new Error('Message cannot be empty.');
  }

  const { data, error } = await client
    .from('chat_messages')
    .insert({
      room_id: input.roomId,
      sender_id: input.senderId,
      body: trimmed,
    })
    .select(
      'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapDbError(error, 'Failed to send administrator message.');
  }
  return data as AdminChatMessageRow;
}
