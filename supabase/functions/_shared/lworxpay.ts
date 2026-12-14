/**
 * Shared security, normalization, HMAC verification, and LworxPay API helpers
 * for DWAYZ Forex Academy Edge Functions.
 */

export const DEFAULT_LWORXPAY_API_BASE_URL = 'https://www.lworx-pay.com/api/lworx-api';

export const LWORXPAY_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function lworxJsonResponse(
  status: number,
  body: Record<string, unknown>,
  withCors = true
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...(withCors ? LWORXPAY_CORS_HEADERS : {}),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function isValidUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.trim()
    )
  );
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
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

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(rawBytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(rawBytes.byteLength);
  copy.set(rawBytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

export async function computeHmacSha256Hex(
  secret: string,
  rawBytes: Uint8Array
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const payloadCopy = new Uint8Array(rawBytes.byteLength);
  payloadCopy.set(rawBytes);
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, payloadCopy.buffer);
  return bytesToHex(new Uint8Array(signatureBuffer));
}

export async function verifyLworxPayWebhookAuth(
  req: Request,
  rawBytes: Uint8Array,
  webhookSecret: string
): Promise<{ ok: true; method: 'hmac_signature' } | { ok: false; error: string }> {
  const signatureHeader = req.headers.get('x-lworxpay-signature')?.trim() ?? '';

  if (!signatureHeader) {
    return { ok: false, error: 'Missing X-LworxPay-Signature header.' };
  }

  const normalizedProvided = signatureHeader.toLowerCase().startsWith('sha256=')
    ? signatureHeader.slice(7).trim().toLowerCase()
    : signatureHeader.trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(normalizedProvided)) {
    return { ok: false, error: 'Malformed X-LworxPay-Signature header.' };
  }

  const expectedHex = (await computeHmacSha256Hex(webhookSecret, rawBytes)).toLowerCase();
  if (!timingSafeEqualString(normalizedProvided, expectedHex)) {
    return { ok: false, error: 'Invalid X-LworxPay-Signature.' };
  }

  return { ok: true, method: 'hmac_signature' };
}

export function extractBearerToken(req: Request): string {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function pickFirstString(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === 'string' && val.trim() !== '') {
      return val.trim();
    }
  }
  return '';
}

export function parsePositiveIntAmount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed);
    }
  }
  return null;
}

export type NormalizedLworxPayEvent =
  | { kind: 'completed'; providerStatus: 'completed' }
  | { kind: 'failed'; providerStatus: 'failed' | 'cancelled' | 'expired' }
  | { kind: 'reversed'; providerStatus: 'reversed' | 'refunded' }
  | { kind: 'pending'; providerStatus: string }
  | { kind: 'unknown'; providerStatus: string };

export function classifyLworxPayWebhookEvent(
  headerEvent: string,
  payload: Record<string, unknown>
): NormalizedLworxPayEvent {
  const data = asRecord(payload.data);
  const eventName = pickFirstString(headerEvent, payload.event, payload.type).toLowerCase();
  const rawStatus = pickFirstString(
    data.status,
    payload.status,
    data.payment_status,
    payload.payment_status,
    data.state,
    payload.state
  ).toLowerCase();

  if (
    eventName.includes('reverse') ||
    eventName.includes('refund') ||
    rawStatus === 'reversed' ||
    rawStatus === 'refunded'
  ) {
    return {
      kind: 'reversed',
      providerStatus: rawStatus === 'reversed' ? 'reversed' : 'refunded',
    };
  }

  if (
    eventName === 'payment.cancelled' ||
    eventName === 'payment.canceled' ||
    eventName === 'collection.cancelled' ||
    rawStatus === 'cancelled' ||
    rawStatus === 'canceled'
  ) {
    return { kind: 'failed', providerStatus: 'cancelled' };
  }

  if (eventName === 'payment.expired' || rawStatus === 'expired') {
    return { kind: 'failed', providerStatus: 'expired' };
  }

  if (
    eventName === 'payment.failed' ||
    eventName === 'collection.failed' ||
    rawStatus === 'failed' ||
    rawStatus === 'error' ||
    rawStatus === 'rejected'
  ) {
    return { kind: 'failed', providerStatus: 'failed' };
  }

  if (
    eventName === 'payment.pending' ||
    eventName === 'collection.pending' ||
    rawStatus === 'pending' ||
    rawStatus === 'initiating' ||
    rawStatus === 'processing'
  ) {
    return { kind: 'pending', providerStatus: rawStatus || 'pending' };
  }

  // Activate memberships only on verified payment.success events with provider status 'completed'
  if (eventName === 'payment.success' && rawStatus === 'completed') {
    return { kind: 'completed', providerStatus: 'completed' };
  }

  return { kind: 'unknown', providerStatus: rawStatus || eventName || 'unknown' };
}

export function classifyLworxPayStatusResponse(
  payload: Record<string, unknown>
): NormalizedLworxPayEvent {
  const data = asRecord(payload.data);
  const rawStatus = pickFirstString(
    data.status,
    payload.status,
    data.payment_status,
    payload.payment_status,
    data.state,
    payload.state
  ).toLowerCase();

  if (rawStatus === 'reversed' || rawStatus === 'refunded') {
    return { kind: 'reversed', providerStatus: rawStatus };
  }

  if (rawStatus === 'cancelled' || rawStatus === 'canceled') {
    return { kind: 'failed', providerStatus: 'cancelled' };
  }

  if (rawStatus === 'expired') {
    return { kind: 'failed', providerStatus: 'expired' };
  }

  if (rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'rejected') {
    return { kind: 'failed', providerStatus: 'failed' };
  }

  if (rawStatus === 'pending' || rawStatus === 'initiating' || rawStatus === 'processing') {
    return { kind: 'pending', providerStatus: rawStatus };
  }

  if (rawStatus === 'completed') {
    return { kind: 'completed', providerStatus: 'completed' };
  }

  return { kind: 'unknown', providerStatus: rawStatus || 'unknown' };
}

export function buildMerchantReference(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `DWAYZ-LWX-${y}${m}${d}-${suffix}`;
}

export const SAFE_LWORXPAY_FALLBACK_TITLE = 'Complete Your Payment';
export const SAFE_LWORXPAY_FALLBACK_MESSAGE =
  "We're unable to complete your mobile money payment automatically. You can continue securely using our merchant-code payment option.";
export const SAFE_LWORXPAY_PENDING_MESSAGE =
  'Waiting for confirmation on your phone. Please approve the prompt or check status again shortly.';

export type LworxPayFallbackCategory =
  | 'initiation_rejected'
  | 'provider_failed'
  | 'provider_cancelled'
  | 'gateway_unavailable';

export interface LworxPayInitiationFailureDecision {
  shouldFallback: boolean;
  category: LworxPayFallbackCategory;
  providerStatus: 'failed';
  internalReason: string;
}

export function classifyLworxPayInitiationFailure(
  httpStatus: number,
  payload: Record<string, unknown>,
  networkError = false
): LworxPayInitiationFailureDecision | null {
  if (networkError) {
    return {
      shouldFallback: true,
      category: 'gateway_unavailable',
      providerStatus: 'failed',
      internalReason: 'Could not reach LworxPay gateway during payment initiation.',
    };
  }

  const data = asRecord(payload.data);
  const rawBodyStatus = pickFirstString(
    data.status,
    payload.status,
    data.payment_status,
    payload.payment_status,
    data.state,
    payload.state
  ).toLowerCase();

  const gatewayExplicitFailure =
    payload.success === false ||
    payload.ok === false ||
    rawBodyStatus === 'failed' ||
    rawBodyStatus === 'rejected' ||
    rawBodyStatus === 'error' ||
    rawBodyStatus === 'cancelled' ||
    rawBodyStatus === 'canceled';

  if (httpStatus < 400 && !gatewayExplicitFailure) {
    return null;
  }

  const gatewayReason =
    pickFirstString(
      payload.message,
      payload.error,
      data.message,
      data.error
    ) || `LworxPay declined payment initiation (HTTP ${httpStatus || 502}).`;

  const category: LworxPayFallbackCategory =
    httpStatus >= 400 && httpStatus < 500
      ? 'initiation_rejected'
      : gatewayExplicitFailure
        ? 'initiation_rejected'
        : 'gateway_unavailable';

  return {
    shouldFallback: true,
    category,
    providerStatus: 'failed',
    internalReason: gatewayReason,
  };
}

export interface LworxPayPollingFallbackDecision {
  action: 'verified' | 'switch_manual' | 'offer_manual' | 'keep_pending' | 'terminal_other';
  fallbackToManual: boolean;
  category?: LworxPayFallbackCategory;
  safeTitle?: string;
  safeMessage?: string;
}

export function evaluateLworxPayPollingFallback(
  verificationStatus: string,
  _providerStatus?: string | null
): LworxPayPollingFallbackDecision {
  const status = (verificationStatus || '').trim().toLowerCase();

  if (status === 'verified') {
    return { action: 'verified', fallbackToManual: false };
  }

  if (status === 'failed') {
    return {
      action: 'switch_manual',
      fallbackToManual: true,
      category: 'provider_failed',
      safeTitle: SAFE_LWORXPAY_FALLBACK_TITLE,
      safeMessage: SAFE_LWORXPAY_FALLBACK_MESSAGE,
    };
  }

  if (status === 'cancelled') {
    return {
      action: 'offer_manual',
      fallbackToManual: true,
      category: 'provider_cancelled',
      safeTitle: SAFE_LWORXPAY_FALLBACK_TITLE,
      safeMessage: SAFE_LWORXPAY_FALLBACK_MESSAGE,
    };
  }

  if (status === 'rejected' || status === 'reversed') {
    return { action: 'terminal_other', fallbackToManual: false };
  }

  // Strictly preserve pending / unknown outcomes without triggering fallback or duplicate requests
  return { action: 'keep_pending', fallbackToManual: false };
}

