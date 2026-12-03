import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Public Supabase runtime configuration read strictly from Vite client env vars.
 * Private keys (such as SUPABASE_SERVICE_ROLE_KEY) must NEVER be placed here or
 * prefixed with `VITE_`.
 */
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let cachedClient: SupabaseClient | null = null;

/**
 * Lazily returns the Supabase browser client when both `VITE_SUPABASE_URL` and
 * `VITE_SUPABASE_ANON_KEY` are configured in the environment. Returns `null`
 * until the Supabase project is connected, ensuring public pages render cleanly
 * without mock sessions or broken startup errors.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Planned Supabase PostgreSQL tables, Storage buckets, and Row Level Security (RLS)
 * boundaries that govern real backend authorization in the next phase.
 */
export const SUPABASE_INTEGRATION_CONTRACTS = {
  auth: {
    signupRolePolicy:
      'Public registration creates `learner` accounts only (`approval_status = "pending"` enforced via database default/trigger). Administrator roles cannot be self-assigned from the client.',
    sessionVerification:
      'Every authenticated session resolves `profiles.role` and `profiles.approval_status` from PostgreSQL under RLS.',
  },
  tables: {
    profiles: 'id (uuid PK -> auth.users.id), full_name, email, role (learner|admin), approval_status (pending|approved|rejected), created_at',
    courses: 'id, slug, title, tier_ugx, is_published, created_at',
    lessons: 'id, course_id, order_index, title, content_type, storage_path, is_preview',
    enrollments: 'id, user_id, course_id, granted_by_admin_id, status, created_at',
    lessonProgress: 'id, user_id, lesson_id, completed, updated_at',
    communityMessages: 'id, room_id, author_id, body, moderation_status (visible|removed), created_at',
    learningResources: 'id, title, category, storage_bucket, storage_path, required_status',
    platformSettings: 'key, value, updated_by_admin_id, updated_at',
  },
  storageBuckets: {
    lessonMedia: 'lesson-materials (private bucket — signed URLs issued only to approved/enrolled learners)',
    memberResources: 'member-resources (private bucket — signed URLs gated by RLS policy)',
    publicAssets: 'academy-public-media (public course thumbnails only)',
  },
  rlsPolicies: [
    'Anonymous visitors: read-only access strictly to published public previews.',
    'Pending learners: read own profile row only; zero access to lessons, private resources, or community_messages.',
    'Approved learners: read enrolled courses/lessons, manage own lesson_progress, and read/insert community_messages.',
    'Administrators: verified server-side via JWT claims / admin role lookup; approve/reject registrations, manage courses/lessons/resources, moderate chat, and update platform_settings.',
  ],
} as const;
