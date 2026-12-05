/**
 * Shared Kawrie Pay protocol, E.164 Uganda phone normalization,
 * HMAC-SHA256 webhook signature verification, and API client helpers.
 *
 * Uses standard Web APIs only (crypto.subtle, TextEncoder, fetch) so the
 * exact same module executes identically in Deno Edge Functions and Node tests.
 */

export const KAWRIE_API_BASE_URL = 'https://api.kawrie.com/v1';
export const KAWRIE_MAX_TIMESTAMP_AGE_SECONDS = 300; // 5 minutes
export const KAWRIE_MAX_FUTURE_SKEW_SECONDS = 60;  // 1 minute clock skew tolerance

export type KawrieNormalizedStatus =
  | 'completed'
  | 'failed'
  | 'reversed'
  | 'pending';

export interface ParsedKawrieSignatureHeader {
  timestamp: string;
  timestampMs: number;
  v1Hex: string;
}

export interface KawrieCollectRequest {
  amount: number;
  phone: string;
  currency: 'UGX';
  merchant_reference: string;
  description: string;
  customer_name: string;
  metadata?: Record<string, string>;
}

export interface KawrieNormalizedTransaction {
  kawrieReference: string;
  merchantReference: string;
  rawStatus: string;
  normalizedStatus: KawrieNormalizedStatus;
  amount: number | null;
  currency: string;
  failureReason: string;
  rawPayload: Record<string, unknown>;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

const encoder = new TextEncoder();

export function normalizeUgandaPhoneE164(
  rawPhone: string
):
  | { ok: true; phone: string; networkChannel: 'mtn_momo' | 'airtel_money' | 'kawrie_pay' }
  | { ok: false; error: string } {
  const compact = String(rawPhone ?? '').replace(/[\s\-()]/g, '').trim();
  if (!compact) {
    return { ok: false, error: 'Enter your MTN or Airtel Uganda mobile money number.' };
  }

  let normalized = compact;
  if (compact.startsWith('07') && compact.length === 10) {
    normalized = `+256${compact.slice(1)}`;
  } else if (compact.startsWith('2567') && compact.length === 12) {
    normalized = `+${compact}`;
  } else if (compact.startsWith('+25607') && compact.length === 14) {
    normalized = `+256${compact.slice(5)}`;
  }

  if (!/^\+2567\d{8}$/.test(normalized)) {
    return {
      ok: false,
      error:
        'Use a valid Ugandan MTN or Airtel number in E.164 format (+2567XXXXXXXX).',
    };
  }

  const prefix = normalized.slice(4, 6); // e.g. '77', '78', '70', '75'
  let networkChannel: 'mtn_momo' | 'airtel_money' | 'kawrie_pay' = 'kawrie_pay';
  if (['76', '77', '78', '79'].includes(prefix)) {
    networkChannel = 'mtn_momo';
  } else if (['70', '74', '75'].includes(prefix)) {
    networkChannel = 'airtel_money';
  }

  return { ok: true, phone: normalized, networkChannel };
}

export function normalizeKawrieStatus(rawStatus: unknown): KawrieNormalizedStatus {
  const s = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : '';
  if (['completed', 'complete', 'success', 'successful', 'succeeded', 'paid', 'settled'].includes(s)) {
    return 'completed';
  }
  if (['reversed', 'reversal', 'refunded', 'chargeback', 'disputed'].includes(s)) {
    return 'reversed';
  }
  if (['failed', 'fail', 'cancelled', 'canceled', 'expired', 'rejected', 'declined', 'error'].includes(s)) {
    return 'failed';
  }
  return 'pending';
}

export function extractKawrieTransactionFields(
  payload: unknown
): KawrieNormalizedTransaction | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const root = payload as Record<string, unknown>;
  const nested =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.transaction && typeof root.transaction === 'object' && !Array.isArray(root.transaction)
        ? (root.transaction as Record<string, unknown>)
        : null;

  const source = nested ?? root;

  const kawrieReferenceRaw =
    source.kawrie_reference ??
    root.kawrie_reference ??
    source.reference ??
    root.reference ??
    source.transaction_reference ??
    '';

  const kawrieReference =
    typeof kawrieReferenceRaw === 'string' ? kawrieReferenceRaw.trim() : '';

  const merchantReferenceRaw =
    source.merchant_reference ?? root.merchant_reference ?? '';
  const merchantReference =
    typeof merchantReferenceRaw === 'string' ? merchantReferenceRaw.trim() : '';

  const statusRaw =
    source.status ??
    source.transaction_status ??
    root.status ??
    'pending';
  const rawStatus = typeof statusRaw === 'string' ? statusRaw.trim() : 'pending';

  const amountVal = source.amount ?? root.amount;
  let amount: number | null = null;
  if (typeof amountVal === 'number' && Number.isFinite(amountVal)) {
    amount = Math.round(amountVal);
  } else if (typeof amountVal === 'string' && /^\d+(\.\d+)?$/.test(amountVal.trim())) {
    amount = Math.round(Number(amountVal.trim()));
  }

  const currencyRaw = source.currency ?? root.currency ?? '';
  const currency =
    typeof currencyRaw === 'string' ? currencyRaw.trim().toUpperCase() : '';

  const reasonRaw =
    source.failure_reason ??
    source.reason ??
    source.message ??
    root.failure_reason ??
    root.reason ??
    root.message ??
    '';
  const failureReason = typeof reasonRaw === 'string' ? reasonRaw.trim() : '';

  return {
    kawrieReference,
    merchantReference,
    rawStatus,
    normalizedStatus: normalizeKawrieStatus(rawStatus),
    amount,
    currency,
    failureReason,
    rawPayload: root,
  };
}

export function parseKawrieSignatureHeader(
  headerValue: string | null | undefined,
  nowMs: number = Date.now()
):
  | { ok: true; parsed: ParsedKawrieSignatureHeader }
  | { ok: false; code: 'missing_header' | 'malformed_header' | 'expired_timestamp' | 'future_timestamp'; error: string } {
  if (!headerValue || typeof headerValue !== 'string' || !headerValue.trim()) {
    return {
      ok: false,
      code: 'missing_header',
      error: 'Missing Kawrie-Signature header.',
    };
  }

  const parts = headerValue
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  let timestamp = '';
  let v1Hex = '';

  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      return {
        ok: false,
        code: 'malformed_header',
        error: 'Malformed Kawrie-Signature header segment.',
      };
    }
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key === 't') {
      if (timestamp) {
        return { ok: false, code: 'malformed_header', error: 'Duplicate t parameter in signature header.' };
      }
      timestamp = val;
    } else if (key === 'v1') {
      if (v1Hex) {
        return { ok: false, code: 'malformed_header', error: 'Duplicate v1 parameter in signature header.' };
      }
      v1Hex = val;
    }
  }

  if (!timestamp || !v1Hex) {
    return {
      ok: false,
      code: 'malformed_header',
      error: 'Kawrie-Signature header must include both t and v1 values.',
    };
  }

  if (!/^\d{9,16}$/.test(timestamp)) {
    return {
      ok: false,
      code: 'malformed_header',
      error: 'Invalid signature timestamp format.',
    };
  }

  if (!/^[0-9a-fA-F]{64}$/.test(v1Hex)) {
    return {
      ok: false,
      code: 'malformed_header',
      error: 'Invalid HMAC-SHA256 signature encoding.',
    };
  }

  const numericTs = Number(timestamp);
  if (!Number.isSafeInteger(numericTs) || numericTs <= 0) {
    return {
      ok: false,
      code: 'malformed_header',
      error: 'Signature timestamp out of numeric bounds.',
    };
  }

  // Standard webhook timestamps are Unix seconds (10 digits), but support ms (13 digits) cleanly.
  const timestampMs = numericTs < 1_000_000_000_000 ? numericTs * 1000 : numericTs;

  if (nowMs - timestampMs > KAWRIE_MAX_TIMESTAMP_AGE_SECONDS * 1000) {
    return {
      ok: false,
      code: 'expired_timestamp',
      error: 'Webhook timestamp expired (older than 5 minutes).',
    };
  }

  if (timestampMs - nowMs > KAWRIE_MAX_FUTURE_SKEW_SECONDS * 1000) {
    return {
      ok: false,
      code: 'future_timestamp',
      error: 'Webhook timestamp is too far in the future.',
    };
  }

  return {
    ok: true,
    parsed: {
      timestamp,
      timestampMs,
      v1Hex: v1Hex.toLowerCase(),
    },
  };
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

/**
 * Exact Kawrie HMAC-SHA256 signing formula:
 *   HMAC-SHA256(secret, timestamp + event + kawrie_reference)
 */
export async function computeKawrieWebhookSignature(
  secret: string,
  timestamp: string,
  event: string,
  kawrieReference: string
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${timestamp}${event}${kawrieReference}`;
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return new Uint8Array(mac);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyAndParseKawrieWebhook(input: {
  signatureHeader: string | null | undefined;
  rawBody: string;
  webhookSecret: string;
  nowMs?: number;
}): Promise<
  | {
      ok: true;
      timestamp: string;
      event: 'collection.completed' | 'collection.failed' | 'collection.reversed' | string;
      kawrieReference: string;
      merchantReference: string;
      payloadHash: string;
      payload: Record<string, unknown>;
      tx: KawrieNormalizedTransaction | null;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    }
> {
  if (!input.webhookSecret || !input.webhookSecret.trim()) {
    return {
      ok: false,
      status: 503,
      code: 'missing_secret',
      error: 'Webhook signing secret is not configured.',
    };
  }

  // 1. Validate Kawrie-Signature header & timestamp window BEFORE parsing body
  const headerCheck = parseKawrieSignatureHeader(
    input.signatureHeader,
    input.nowMs ?? Date.now()
  );
  if (!headerCheck.ok) {
    return {
      ok: false,
      status: 401,
      code: headerCheck.code,
      error: headerCheck.error,
    };
  }

  // 2. Decode minimal JSON envelope to retrieve `event` and `kawrie_reference`
  //    strictly for reconstructing `timestamp + event + kawrie_reference`.
  //    No business logic runs until signature comparison passes.
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(input.rawBody);
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'invalid_json',
      error: 'Malformed webhook JSON payload.',
    };
  }

  if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_payload',
      error: 'Webhook payload must be a JSON object.',
    };
  }

  const root = parsedBody as Record<string, unknown>;
  const dataObj =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;

  const eventVal = typeof root.event === 'string' ? root.event.trim() : '';
  const refRaw =
    typeof root.kawrie_reference === 'string'
      ? root.kawrie_reference.trim()
      : dataObj && typeof dataObj.kawrie_reference === 'string'
        ? dataObj.kawrie_reference.trim()
        : typeof root.reference === 'string'
          ? root.reference.trim()
          : dataObj && typeof dataObj.reference === 'string'
            ? dataObj.reference.trim()
            : '';

  if (!eventVal || !refRaw) {
    return {
      ok: false,
      status: 401,
      code: 'missing_signature_fields',
      error: 'Webhook payload missing required event or kawrie_reference for signature verification.',
    };
  }

  // 3. Constant-time HMAC-SHA256 verification
  const expectedMac = await computeKawrieWebhookSignature(
    input.webhookSecret.trim(),
    headerCheck.parsed.timestamp,
    eventVal,
    refRaw
  );
  const providedMac = hexToBytes(headerCheck.parsed.v1Hex);

  if (!timingSafeEqualBytes(expectedMac, providedMac)) {
    return {
      ok: false,
      status: 401,
      code: 'invalid_signature',
      error: 'Invalid Kawrie webhook signature.',
    };
  }

  // 4. Signature verified — safe to inspect payload details
  const tx = extractKawrieTransactionFields(root);
  const payloadHash = await sha256Hex(input.rawBody);

  return {
    ok: true,
    timestamp: headerCheck.parsed.timestamp,
    event: eventVal,
    kawrieReference: refRaw,
    merchantReference: tx?.merchantReference ?? '',
    payloadHash,
    payload: root,
    tx,
  };
}

export async function initiateKawrieCollection(input: {
  apiKey: string;
  idempotencyKey: string;
  body: KawrieCollectRequest;
  fetchFn?: FetchLike;
  baseUrl?: string;
}): Promise<
  | { ok: true; kawrieReference: string; rawStatus: string; rawPayload: Record<string, unknown> }
  | { ok: false; status: number; error: string; rawPayload: Record<string, unknown> }
> {
  const fetcher = input.fetchFn ?? fetch;
  const baseUrl = (input.baseUrl ?? KAWRIE_API_BASE_URL).replace(/\/+$/, '');

  let res: Response;
  try {
    res = await fetcher(`${baseUrl}/collect`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify(input.body),
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Kawrie Pay API.',
      rawPayload: {},
    };
  }

  let json: Record<string, unknown> = {};
  try {
    const parsed = await res.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      json = parsed as Record<string, unknown>;
    }
  } catch {
    json = {};
  }

  if (!res.ok) {
    const errMsg =
      (typeof json.message === 'string' && json.message.trim()) ||
      (typeof json.error === 'string' && json.error.trim()) ||
      `Kawrie Pay collection request failed (HTTP ${res.status}).`;
    return {
      ok: false,
      status: res.status,
      error: errMsg,
      rawPayload: json,
    };
  }

  const parsedTx = extractKawrieTransactionFields(json);
  if (!parsedTx || !parsedTx.kawrieReference) {
    return {
      ok: false,
      status: 502,
      error: 'Kawrie Pay accepted request but did not return a kawrie_reference.',
      rawPayload: json,
    };
  }

  return {
    ok: true,
    kawrieReference: parsedTx.kawrieReference,
    rawStatus: parsedTx.rawStatus || 'pending',
    rawPayload: json,
  };
}

export async function fetchKawrieTransactionStatus(input: {
  apiKey: string;
  kawrieReference: string;
  fetchFn?: FetchLike;
  baseUrl?: string;
}): Promise<
  | { ok: true; tx: KawrieNormalizedTransaction }
  | { ok: false; status: number; error: string }
> {
  const fetcher = input.fetchFn ?? fetch;
  const baseUrl = (input.baseUrl ?? KAWRIE_API_BASE_URL).replace(/\/+$/, '');
  const ref = input.kawrieReference.trim();

  if (!ref) {
    return { ok: false, status: 400, error: 'Missing Kawrie transaction reference.' };
  }

  let res: Response;
  try {
    res = await fetcher(`${baseUrl}/transactions/${encodeURIComponent(ref)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        Accept: 'application/json',
      },
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Kawrie Pay lookup API.',
    };
  }

  let json: Record<string, unknown> = {};
  try {
    const parsed = await res.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      json = parsed as Record<string, unknown>;
    }
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Invalid JSON returned from Kawrie Pay transaction lookup.',
    };
  }

  if (!res.ok) {
    const errMsg =
      (typeof json.message === 'string' && json.message.trim()) ||
      (typeof json.error === 'string' && json.error.trim()) ||
      `Kawrie Pay transaction lookup failed (HTTP ${res.status}).`;
    return { ok: false, status: res.status, error: errMsg };
  }

  const parsedTx = extractKawrieTransactionFields(json);
  if (!parsedTx) {
    return {
      ok: false,
      status: 502,
      error: 'Unrecognized transaction payload from Kawrie Pay lookup.',
    };
  }

  if (!parsedTx.kawrieReference) {
    parsedTx.kawrieReference = ref;
  }

  return { ok: true, tx: parsedTx };
}

export function verifyTransactionMatchesExpectedPayment(input: {
  tx: KawrieNormalizedTransaction;
  expectedKawrieReference: string;
  expectedAmountUgx: number;
  expectedCurrency?: string;
  expectedMerchantReference?: string | null;
  expectedPaymentRecordId?: string | null;
  expectedUserId?: string | null;
  expectedPackageId?: string | null;
}): { ok: true } | { ok: false; error: string } {
  const expectedCurrency = (input.expectedCurrency ?? 'UGX').toUpperCase();

  if (!input.tx.kawrieReference || input.tx.kawrieReference !== input.expectedKawrieReference) {
    return {
      ok: false,
      error: `Transaction reference mismatch: expected ${input.expectedKawrieReference}, got ${input.tx.kawrieReference || 'missing'}.`,
    };
  }

  if (
    input.expectedMerchantReference &&
    input.tx.merchantReference &&
    input.tx.merchantReference !== input.expectedMerchantReference
  ) {
    return {
      ok: false,
      error: `Merchant reference mismatch: expected ${input.expectedMerchantReference}, got ${input.tx.merchantReference}.`,
    };
  }

  const root = input.tx.rawPayload;
  const nestedData =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;
  const metaObj =
    (nestedData?.metadata && typeof nestedData.metadata === 'object' && !Array.isArray(nestedData.metadata)
      ? (nestedData.metadata as Record<string, unknown>)
      : root.metadata && typeof root.metadata === 'object' && !Array.isArray(root.metadata)
        ? (root.metadata as Record<string, unknown>)
        : null);

  if (metaObj) {
    if (
      input.expectedPaymentRecordId &&
      typeof metaObj.payment_record_id === 'string' &&
      metaObj.payment_record_id.trim() &&
      metaObj.payment_record_id.trim() !== input.expectedPaymentRecordId
    ) {
      return { ok: false, error: 'Transaction metadata payment_record_id mismatch.' };
    }
    if (
      input.expectedUserId &&
      typeof metaObj.user_id === 'string' &&
      metaObj.user_id.trim() &&
      metaObj.user_id.trim() !== input.expectedUserId
    ) {
      return { ok: false, error: 'Transaction metadata user_id mismatch.' };
    }
    if (
      input.expectedPackageId &&
      typeof metaObj.package_id === 'string' &&
      metaObj.package_id.trim() &&
      metaObj.package_id.trim() !== input.expectedPackageId
    ) {
      return { ok: false, error: 'Transaction metadata package_id mismatch.' };
    }
  }

  if (!input.tx.currency || input.tx.currency !== expectedCurrency) {
    return {
      ok: false,
      error: `Currency mismatch: expected ${expectedCurrency}, got ${input.tx.currency || 'missing'}.`,
    };
  }

  if (input.tx.amount === null || input.tx.amount !== input.expectedAmountUgx) {
    return {
      ok: false,
      error: `Amount mismatch: expected ${input.expectedAmountUgx} UGX, got ${input.tx.amount ?? 'missing'} UGX.`,
    };
  }

  return { ok: true };
}
