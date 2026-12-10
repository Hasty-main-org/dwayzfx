import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Public Supabase runtime configuration read strictly from Vite client env vars.
 * Supports both `VITE_SUPABASE_PUBLISHABLE_KEY` (modern Supabase Publishable key)
 * and `VITE_SUPABASE_ANON_KEY` (legacy anon key name).
 *
 * Private keys (such as SUPABASE_SERVICE_ROLE_KEY) must NEVER be placed here or
 * prefixed with `VITE_`.
 */
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawPublishableKey =
  (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  )?.trim() ?? '';

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isUsablePublicKey(value: string): boolean {
  if (!value) return false;
  if (value.startsWith('[') && value.endsWith(']')) return false;
  return value.length >= 16;
}

const supabaseUrl = isValidHttpUrl(rawUrl) ? rawUrl : '';
const supabasePublicKey = isUsablePublicKey(rawPublishableKey) ? rawPublishableKey : '';

export const isSupabaseUrlConfigured = Boolean(supabaseUrl);
export const isSupabaseKeyConfigured = Boolean(supabasePublicKey);
export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublicKey);

let cachedClient: SupabaseClient | null = null;

/**
 * Lazily returns the Supabase browser client when both `VITE_SUPABASE_URL` and
 * `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) are configured.
 * Returns `null` safely until valid configuration is provided.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export async function syncRealtimeAuthToken(
  clientOverride?: SupabaseClient | null
): Promise<void> {
  const client = clientOverride ?? getSupabaseClient();
  if (!client) return;
  try {
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      await client.realtime.setAuth(token);
    }
  } catch {
    // Non-fatal: channel subscription still falls back to fetch polling
  }
}

export const supabase = getSupabaseClient();

export interface SupabaseConnectionStatus {
  status: 'connected' | 'unconfigured' | 'unreachable';
  urlConfigured: boolean;
  keyConfigured: boolean;
  configured: boolean;
  reachable: boolean;
  message: string;
}

/**
 * Performs a safe, non-table connection-status check without exposing URLs or keys.
 * Uses Auth health endpoint and `auth.getSession()` so no database tables are needed.
 */
export async function testSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  if (!isSupabaseConfigured) {
    const missing: string[] = [];
    if (!isSupabaseUrlConfigured) missing.push('VITE_SUPABASE_URL');
    if (!isSupabaseKeyConfigured) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY');

    return {
      status: 'unconfigured',
      urlConfigured: isSupabaseUrlConfigured,
      keyConfigured: isSupabaseKeyConfigured,
      configured: false,
      reachable: false,
      message: `Supabase environment configuration incomplete. Missing: ${missing.join(', ')}.`,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      status: 'unconfigured',
      urlConfigured: isSupabaseUrlConfigured,
      keyConfigured: isSupabaseKeyConfigured,
      configured: false,
      reachable: false,
      message: 'Supabase client could not be initialized.',
    };
  }

  try {
    const { error: sessionError } = await client.auth.getSession();
    if (sessionError) {
      return {
        status: 'unreachable',
        urlConfigured: true,
        keyConfigured: true,
        configured: true,
        reachable: false,
        message: 'Supabase client initialized, but session verification returned an error.',
      };
    }

    const healthUrl = new URL('/auth/v1/health', supabaseUrl).toString();
    const response = await fetch(healthUrl, {
      method: 'GET',
      headers: {
        apikey: supabasePublicKey,
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return {
        status: 'unreachable',
        urlConfigured: true,
        keyConfigured: true,
        configured: true,
        reachable: false,
        message: `Supabase Auth endpoint responded with HTTP ${response.status}. Verify the publishable key.`,
      };
    }

    return {
      status: 'connected',
      urlConfigured: true,
      keyConfigured: true,
      configured: true,
      reachable: true,
      message: 'Supabase client initialized and Auth service is reachable.',
    };
  } catch {
    return {
      status: 'unreachable',
      urlConfigured: true,
      keyConfigured: true,
      configured: true,
      reachable: false,
      message: 'Unable to reach Supabase Auth service from the current environment.',
    };
  }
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
    profiles:
      'id (uuid PK -> auth.users.id), full_name, email, role (learner|admin), approval_status (pending|approved|rejected|suspended), enrolled_track, status_reason, created_at',
    courses: 'id, slug, title, subtitle, level, price_ugx, is_published, is_archived, created_at',
    lessons: 'id, course_id, module_id, lesson_order, title, content_type, storage_bucket, storage_path, is_preview, is_published',
    enrollments: 'id, user_id, course_id, granted_by, status (active|completed|revoked), enrolled_at, expires_at',
    lessonProgress: 'id, user_id, course_id, lesson_id, completed, progress_percent, completed_at, updated_at',
    communityMessages:
      'chat_rooms & chat_messages: id, room_id, sender_id, body, moderation_status (visible|hidden|removed), created_at',
    learningResources:
      'resources: id, course_id, module_id, title, category, resource_type, storage_bucket, storage_path, external_url, access_level, is_published',
    platformSettings: 'Platform governance & RLS policies enforced in PostgreSQL migrations',
  },
  storageBuckets: {
    lessonMedia:
      'lesson-materials (private bucket — signed URLs issued only to approved/enrolled learners)',
    memberResources:
      'member-resources (private bucket — signed URLs gated by RLS policy)',
    publicAssets: 'academy-public-media (public course thumbnails & public_preview files only)',
  },
  rlsPolicies: [
    'Anonymous visitors: read-only access strictly to published public previews.',
    'Pending, rejected, or suspended learners: read own profile row only; zero access to lessons, private resources, or community chat.',
    'Approved learners: read enrolled courses/lessons, manage own lesson_progress, and read/insert chat_messages in authorized rooms.',
    'Administrators: verified server-side via database profile role lookup; approve/reject/suspend registrations, manage courses/modules/lessons/resources, and moderate chat.',
  ],
} as const;
