import { getSupabaseClient } from '../lib/supabaseConfig';
import { MembershipPackageRow } from './membershipService';

export type LiveSessionStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';
export type LiveMessageType = 'message' | 'question' | 'answer';
export type LiveModerationStatus = 'visible' | 'hidden' | 'removed';

export interface LiveClassSessionRow {
  id: string;
  package_id: string;
  instructor_id: string;
  instructor_name: string;
  title: string;
  description: string;
  provider: 'jitsi' | 'google_meet' | 'daily';
  provider_room_name?: string;
  status: LiveSessionStatus;
  tradingview_enabled: boolean;
  tradingview_symbol: string;
  recording_enabled?: boolean;
  scheduled_start: string | null;
  started_at: string | null;
  ended_at: string | null;
  ended_reason?: string;
  created_at: string;
  updated_at?: string;
}

export interface LiveClassAttendanceRow {
  id: string;
  session_id: string;
  package_id: string;
  user_id: string;
  participant_name: string;
  role_in_session: 'instructor' | 'learner';
  is_currently_present: boolean;
  joined_at: string;
  last_seen_at: string;
  left_at: string | null;
  join_count: number;
}

export interface LiveClassMessageRow {
  id: string;
  session_id: string;
  package_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: 'instructor' | 'learner';
  message_type: LiveMessageType;
  reply_to_id: string | null;
  body: string;
  moderation_status: LiveModerationStatus;
  created_at: string;
  updated_at: string;
}

export interface LiveClassJoinCredentials {
  session: LiveClassSessionRow;
  jitsiDomain: string;
  roomName: string;
  jwt: string | null;
  expiresAt: string;
}

export interface LearnerPackageSessionOverview {
  hasActiveMembership: boolean;
  activePackage: {
    id: string;
    code: string;
    name: string;
  } | null;
  liveSession: LiveClassSessionRow | null;
  recentSessions: LiveClassSessionRow[];
}

export interface AdminLiveClassroomSnapshot {
  packages: MembershipPackageRow[];
  sessions: LiveClassSessionRow[];
  attendance: LiveClassAttendanceRow[];
  schemaMissing: boolean;
  schemaWarning: string | null;
}

export class LiveClassActionError extends Error {
  readonly code?: string;
  readonly activeSession?: Partial<LiveClassSessionRow> | null;

  constructor(
    message: string,
    code?: string,
    activeSession?: Partial<LiveClassSessionRow> | null
  ) {
    super(message);
    this.name = 'LiveClassActionError';
    this.code = code;
    this.activeSession = activeSession;
  }
}

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const ATTENDANCE_STALE_WINDOW_MS = 90_000;

export function isAttendanceHeartbeatFresh(row: LiveClassAttendanceRow): boolean {
  if (!row.is_currently_present) return false;
  const lastSeenMs = new Date(row.last_seen_at).getTime();
  if (Number.isNaN(lastSeenMs)) return false;
  return Date.now() - lastSeenMs <= ATTENDANCE_STALE_WINDOW_MS;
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

function isMissingLiveClassSchema(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('live_class_sessions') ||
    msg.includes('live_class_messages') ||
    msg.includes('live_class_attendance')
  );
}

async function parseEdgeError(
  error: unknown,
  fallback: string
): Promise<{
  message: string;
  code?: string;
  activeSession?: Partial<LiveClassSessionRow> | null;
}> {
  if (error && typeof error === 'object') {
    const rec = error as { message?: string; context?: unknown };
    if (rec.context && typeof (rec.context as Response).json === 'function') {
      try {
        const parsed = (await (rec.context as Response).clone().json()) as {
          error?: unknown;
          message?: unknown;
          code?: unknown;
          activeSession?: Partial<LiveClassSessionRow> | null;
        };
        const msg =
          (typeof parsed?.error === 'string' && parsed.error.trim()) ||
          (typeof parsed?.message === 'string' && parsed.message.trim()) ||
          '';
        return {
          message: msg || fallback,
          code: typeof parsed?.code === 'string' ? parsed.code.trim() : undefined,
          activeSession: parsed?.activeSession ?? null,
        };
      } catch {
        // Ignore JSON parse error
      }
    }
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return { message: rec.message.trim() };
    }
  }
  return { message: fallback };
}

export async function fetchAdminLiveClassroomSnapshot(): Promise<AdminLiveClassroomSnapshot> {
  const client = requireClient();

  const [packagesRes, sessionsRes, attendanceRes] = await Promise.all([
    client
      .from('membership_packages')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    client
      .from('live_class_sessions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40),
    client
      .from('live_class_attendance')
      .select('*')
      .order('joined_at', { ascending: false })
      .limit(200),
  ]);

  if (packagesRes.error) {
    throw new Error(packagesRes.error.message || 'Unable to load membership packages.');
  }

  if (sessionsRes.error) {
    if (isMissingLiveClassSchema(sessionsRes.error)) {
      return {
        packages: (packagesRes.data ?? []) as MembershipPackageRow[],
        sessions: [],
        attendance: [],
        schemaMissing: true,
        schemaWarning:
          'Apply migrations 0013_live_classroom_system.sql, 0014_live_classroom_google_meet.sql, and 0015_live_classroom_jitsi.sql in Supabase to enable live classroom persistence.',
      };
    }
    throw new Error(sessionsRes.error.message || 'Unable to load live classroom sessions.');
  }

  return {
    packages: (packagesRes.data ?? []) as MembershipPackageRow[],
    sessions: (sessionsRes.data ?? []) as LiveClassSessionRow[],
    attendance: (attendanceRes.data ?? []) as LiveClassAttendanceRow[],
    schemaMissing: false,
    schemaWarning: null,
  };
}

export async function adminStartLiveClassSession(input: {
  packageId: string;
  title?: string;
  description?: string;
  confirmSwitch?: boolean;
}): Promise<LiveClassJoinCredentials> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'start_session',
      packageId: input.packageId,
      title: input.title ?? '',
      description: input.description ?? '',
      confirmSwitch: Boolean(input.confirmSwitch),
    },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to start live classroom session.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code, parsed.activeSession);
  }

  const payload = data as Partial<
    LiveClassJoinCredentials & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok || !payload.session || !payload.jitsiDomain || !payload.roomName) {
    throw new LiveClassActionError(
      payload?.error || 'Live classroom service did not return a valid Jitsi room.'
    );
  }

  return {
    session: payload.session,
    jitsiDomain: payload.jitsiDomain,
    roomName: payload.roomName,
    jwt: payload.jwt ?? null,
    expiresAt: payload.expiresAt ?? '',
  };
}

export async function adminGetLiveStageAccess(
  sessionId: string
): Promise<LiveClassJoinCredentials> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'get_stage_access',
      sessionId,
    },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to connect to the active Jitsi classroom.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<
    LiveClassJoinCredentials & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok || !payload.session || !payload.jitsiDomain || !payload.roomName) {
    throw new LiveClassActionError(
      payload?.error || 'Live classroom video configuration was incomplete.'
    );
  }

  return {
    session: payload.session,
    jitsiDomain: payload.jitsiDomain,
    roomName: payload.roomName,
    jwt: payload.jwt ?? null,
    expiresAt: payload.expiresAt ?? '',
  };
}

export async function adminEndLiveClassSession(
  sessionId: string,
  reason = 'ended_by_admin'
): Promise<LiveClassSessionRow> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'end_session',
      sessionId,
      reason,
    },
  });

  if (error) {
    const parsed = await parseEdgeError(error, 'Unable to end live classroom session.');
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as { ok?: boolean; session?: LiveClassSessionRow; error?: string } | null;
  if (!payload?.ok || !payload.session) {
    throw new LiveClassActionError(
      payload?.error || 'Failed to confirm session termination.'
    );
  }

  return payload.session;
}

export async function adminUpdateLiveAttendance(
  sessionId: string,
  action: 'heartbeat' | 'leave_session'
): Promise<{ sessionEnded: boolean }> {
  const client = requireClient();
  const { data } = await client.functions.invoke('live-classroom-admin', {
    body: { action, sessionId },
  });
  const payload = data as { sessionEnded?: boolean } | null;
  return { sessionEnded: Boolean(payload?.sessionEnded) };
}

export async function sendKeepaliveLeaveSignal(
  role: 'instructor' | 'learner',
  sessionId: string
): Promise<void> {
  const client = getSupabaseClient();
  const supabaseUrl =
    (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const publishableKey =
    (
      (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
    )?.trim() ?? '';

  if (!client || !supabaseUrl || !publishableKey || !sessionId) return;

  try {
    const { data } = await client.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) return;

    const fnName =
      role === 'instructor' ? 'live-classroom-admin' : 'live-classroom-session';
    const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/${fnName}`;

    await fetch(endpoint, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        action: 'leave_session',
        sessionId,
      }),
    });
  } catch {
    // Best-effort unload signal
  }
}

export async function learnerGetPackageLiveSession(): Promise<LearnerPackageSessionOverview> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-session', {
    body: { action: 'get_package_session' },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to check live classroom status for your package.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<
    LearnerPackageSessionOverview & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok) {
    throw new LiveClassActionError(
      payload?.error || 'Unable to retrieve classroom session status.'
    );
  }

  return {
    hasActiveMembership: Boolean(payload.hasActiveMembership),
    activePackage: payload.activePackage ?? null,
    liveSession: payload.liveSession ?? null,
    recentSessions: payload.recentSessions ?? [],
  };
}

export async function learnerJoinLiveClassSession(
  sessionId: string
): Promise<LiveClassJoinCredentials> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-session', {
    body: {
      action: 'join_session',
      sessionId,
    },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to join this live classroom session.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<
    LiveClassJoinCredentials & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok || !payload.session || !payload.jitsiDomain || !payload.roomName) {
    throw new LiveClassActionError(
      payload?.error || 'Video classroom join details were not issued.'
    );
  }

  return {
    session: payload.session,
    jitsiDomain: payload.jitsiDomain,
    roomName: payload.roomName,
    jwt: payload.jwt ?? null,
    expiresAt: payload.expiresAt ?? '',
  };
}

export async function learnerUpdateLiveAttendance(
  sessionId: string,
  action: 'heartbeat' | 'leave_session'
): Promise<{ sessionEnded: boolean }> {
  const client = requireClient();
  const { data } = await client.functions.invoke('live-classroom-session', {
    body: { action, sessionId },
  });
  const payload = data as { sessionEnded?: boolean } | null;
  return { sessionEnded: Boolean(payload?.sessionEnded) };
}

export async function fetchLiveClassMessages(
  sessionId: string
): Promise<LiveClassMessageRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('live_class_messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) {
    if (isMissingLiveClassSchema(error)) return [];
    throw new Error(error.message || 'Unable to load classroom messages.');
  }

  return (data ?? []) as LiveClassMessageRow[];
}

export async function postLiveClassMessage(input: {
  sessionId: string;
  packageId: string;
  senderId: string;
  senderName: string;
  senderRole: 'instructor' | 'learner';
  body: string;
  messageType?: LiveMessageType;
  replyToId?: string | null;
}): Promise<LiveClassMessageRow> {
  const client = requireClient();
  const cleanBody = input.body.trim();
  if (!cleanBody) {
    throw new Error('Message cannot be empty.');
  }

  const { data, error } = await client
    .from('live_class_messages')
    .insert({
      session_id: input.sessionId,
      package_id: input.packageId,
      sender_id: input.senderId,
      sender_name: input.senderName,
      sender_role: input.senderRole,
      message_type: input.messageType ?? 'message',
      reply_to_id: input.replyToId ?? null,
      body: cleanBody,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to send classroom message.');
  }

  return data as LiveClassMessageRow;
}

export async function moderateLiveClassMessage(
  messageId: string,
  moderationStatus: LiveModerationStatus
): Promise<LiveClassMessageRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('live_class_messages')
    .update({ moderation_status: moderationStatus })
    .eq('id', messageId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to update classroom message status.');
  }

  return data as LiveClassMessageRow;
}
