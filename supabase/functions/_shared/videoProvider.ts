/**
 * DWAYZ Forex Academy — Video Classroom Provider Abstraction & Security Helpers
 *
 * Isolates all room lifecycle, token issuance, and webhook verification behind
 * a provider-agnostic interface so Daily Prebuilt can be swapped cleanly later.
 */

export interface CreateRoomParams {
  roomName: string;
  expiresAtEpoch: number;
  enableScreenshare: boolean;
  enableRecording?: boolean;
}

export interface ProviderRoomResult {
  provider: 'daily';
  roomId: string;
  roomName: string;
  roomUrl: string;
  expiresAtEpoch: number;
}

export interface CreateMeetingTokenParams {
  roomName: string;
  userId: string;
  userName: string;
  isOwner: boolean;
  enableScreenshare: boolean;
  startVideoOff: boolean;
  startAudioOff: boolean;
  expiresAtEpoch: number;
}

export interface ProviderTokenResult {
  token: string;
  expiresAtEpoch: number;
}

export interface DailyWebhookSummary {
  uuid: string;
  url: string;
  eventTypes: string[];
  state: string;
  failedCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RegisterWebhookParams {
  url: string;
  eventTypes: string[];
  hmacSecretBase64: string;
}

export interface RegisterWebhookResult {
  actionTaken: 'created' | 'updated' | 'already_configured';
  webhook: DailyWebhookSummary;
}

export interface VideoClassroomProvider {
  readonly providerName: 'daily';
  createPrivateRoom(params: CreateRoomParams): Promise<ProviderRoomResult>;
  createMeetingToken(params: CreateMeetingTokenParams): Promise<ProviderTokenResult>;
  deleteRoom(roomName: string): Promise<void>;
  listWebhooks(): Promise<DailyWebhookSummary[]>;
  registerOrSyncWebhook(params: RegisterWebhookParams): Promise<RegisterWebhookResult>;
  verifyWebhookSignature(
    req: Request,
    rawBytes: Uint8Array,
    secret: string
  ): Promise<{ ok: true } | { ok: false; error: string }>;
}

export class ProviderConfigurationError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 503) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = 'ProviderConfigurationError';
  }
}

export class ProviderRequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    this.name = 'ProviderRequestError';
  }
}

const DEFAULT_ALLOWED_ORIGIN_PATTERNS: RegExp[] = [
  /^https:\/\/(?:[a-z0-9-]+\.)?dwayzfx\.com$/i,
  /^http:\/\/localhost(?::\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/i,
  /^https:\/\/[a-z0-9-]+\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i,
  /^https:\/\/[a-z0-9-]+\.aistudio\.google\.com$/i,
  /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/i,
  /^https:\/\/[a-z0-9-]+\.usercontent\.goog$/i,
];

function isAllowedOrigin(origin: string): boolean {
  const customRaw = Deno.env.get('ALLOWED_CLASSROOM_ORIGINS')?.trim() ?? '';
  if (customRaw) {
    const allowedSet = customRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowedSet.includes(origin.toLowerCase())) {
      return true;
    }
  }
  return DEFAULT_ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin));
}

export function buildClassroomCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin')?.trim() ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };

  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

export function classroomJsonResponse(
  req: Request,
  status: number,
  body: Record<string, unknown>,
  withCors = true
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...(withCors ? buildClassroomCorsHeaders(req) : {}),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function extractBearerToken(req: Request): string {
  const authHeader =
    req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

export function isValidUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.trim()
    )
  );
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function sanitizeRoomSlugSegment(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'class'
  );
}

export function buildDailyRoomName(packageCode: string): string {
  const slug = sanitizeRoomSlugSegment(packageCode.replace(/_/g, '-'));
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `dwayz-${slug}-${suffix}`;
}

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const x = i < a.length ? a[i] : 0;
    const y = i < b.length ? b[i] : 0;
    diff |= x ^ y;
  }
  return diff === 0;
}
