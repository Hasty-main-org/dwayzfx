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
  provider: 'daily';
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
  roomUrl: string;
  token: string;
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
          'Apply migration 0013_live_classroom_system.sql in Supabase to enable live classroom persistence.',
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
  title: string;
  description?: string;
  confirmSwitch?: boolean;
  tradingviewEnabled?: boolean;
  tradingviewSymbol?: string;
}): Promise<LiveClassJoinCredentials> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'start_session',
      packageId: input.packageId,
      title: input.title,
      description: input.description ?? '',
      confirmSwitch: Boolean(input.confirmSwitch),
      tradingviewEnabled: Boolean(input.tradingviewEnabled),
      tradingviewSymbol: input.tradingviewSymbol ?? 'FX:EURUSD',
    },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to start live classroom session.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code, parsed.activeSession);
  }

  const payload = data as Partial<LiveClassJoinCredentials & { ok?: boolean; error?: string }> | null;
  if (!payload?.ok || !payload.session || !payload.roomUrl || !payload.token) {
    throw new LiveClassActionError(
      payload?.error || 'Live classroom service did not return valid room credentials.'
    );
  }

  return {
    session: payload.session,
    roomUrl: payload.roomUrl,
    token: payload.token,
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

export async function adminUpdateLiveClassSession(input: {
  sessionId: string;
  title?: string;
  description?: string;
  tradingviewEnabled?: boolean;
  tradingviewSymbol?: string;
}): Promise<LiveClassSessionRow> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'update_session',
      ...input,
    },
  });

  if (error) {
    const parsed = await parseEdgeError(error, 'Unable to update live classroom settings.');
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as { ok?: boolean; session?: LiveClassSessionRow; error?: string } | null;
  if (!payload?.ok || !payload.session) {
    throw new LiveClassActionError(payload?.error || 'Failed to update classroom session.');
  }

  return payload.session;
}

export async function adminGetLiveClassToken(
  sessionId: string
): Promise<LiveClassJoinCredentials> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: {
      action: 'get_token',
      sessionId,
    },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to obtain instructor classroom token.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<LiveClassJoinCredentials & { ok?: boolean; error?: string }> | null;
  if (!payload?.ok || !payload.session || !payload.roomUrl || !payload.token) {
    throw new LiveClassActionError(
      payload?.error || 'Classroom token response was incomplete.'
    );
  }

  return {
    session: payload.session,
    roomUrl: payload.roomUrl,
    token: payload.token,
    expiresAt: payload.expiresAt ?? '',
  };
}

export interface DailyWebhookInfo {
  uuid: string;
  url: string;
  eventTypes: string[];
  state: string;
  failedCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DailyWebhookStatusResponse {
  dailyApiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrl: string;
  requiredEvents: string[];
  webhook: DailyWebhookInfo | null;
  actionTaken?: 'created' | 'updated' | 'already_configured';
}

export async function adminGetDailyWebhookStatus(): Promise<DailyWebhookStatusResponse> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: { action: 'get_webhook_status' },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to check Daily webhook configuration.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<
    DailyWebhookStatusResponse & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok || !payload.webhookUrl) {
    throw new LiveClassActionError(
      payload?.error || 'Webhook status response was incomplete.'
    );
  }

  return {
    dailyApiKeyConfigured: Boolean(payload.dailyApiKeyConfigured),
    webhookSecretConfigured: Boolean(payload.webhookSecretConfigured),
    webhookUrl: payload.webhookUrl,
    requiredEvents: payload.requiredEvents ?? [],
    webhook: payload.webhook ?? null,
  };
}

export async function adminRegisterDailyWebhook(): Promise<DailyWebhookStatusResponse> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('live-classroom-admin', {
    body: { action: 'register_webhook' },
  });

  if (error) {
    const parsed = await parseEdgeError(
      error,
      'Unable to register Daily webhook.'
    );
    throw new LiveClassActionError(parsed.message, parsed.code);
  }

  const payload = data as Partial<
    DailyWebhookStatusResponse & { ok?: boolean; error?: string }
  > | null;
  if (!payload?.ok || !payload.webhookUrl) {
    throw new LiveClassActionError(
      payload?.error || 'Daily webhook registration did not complete.'
    );
  }

  return {
    dailyApiKeyConfigured: Boolean(payload.dailyApiKeyConfigured),
    webhookSecretConfigured: Boolean(payload.webhookSecretConfigured),
    webhookUrl: payload.webhookUrl,
    requiredEvents: payload.requiredEvents ?? [],
    webhook: payload.webhook ?? null,
    actionTaken: payload.actionTaken,
  };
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

  const payload = data as Partial<LiveClassJoinCredentials & { ok?: boolean; error?: string }> | null;
  if (!payload?.ok || !payload.session || !payload.roomUrl || !payload.token) {
    throw new LiveClassActionError(
      payload?.error || 'Classroom join credentials were not issued.'
    );
  }

  return {
    session: payload.session,
    roomUrl: payload.roomUrl,
    token: payload.token,
    expiresAt: payload.expiresAt ?? '',
  };
}

export async function learnerUpdateLiveAttendance(
  sessionId: string,
  action: 'heartbeat' | 'leave_session'
): Promise<void> {
  const client = requireClient();
  await client.functions.invoke('live-classroom-session', {
    body: { action, sessionId },
  });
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
