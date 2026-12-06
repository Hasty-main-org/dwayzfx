/**
 * DWAYZ Forex Academy — Daily.co REST API v1 Provider Implementation
 *
 * Official Endpoints Used:
 *   - POST   https://api.daily.co/v1/rooms
 *   - POST   https://api.daily.co/v1/meeting-tokens
 *   - DELETE https://api.daily.co/v1/rooms/{room_name}
 *
 * Webhook HMAC Verification:
 *   - Signed payload = `${X-Webhook-Timestamp}.${rawBody}`
 *   - Secret decoded from Base64 (`DAILY_WEBHOOK_SECRET`), compared in constant time
 *     against Base64-encoded `X-Webhook-Signature`.
 */

import {
  asRecord,
  CreateMeetingTokenParams,
  CreateRoomParams,
  DailyWebhookSummary,
  ProviderConfigurationError,
  ProviderRequestError,
  ProviderRoomResult,
  ProviderTokenResult,
  RegisterWebhookParams,
  RegisterWebhookResult,
  timingSafeEqualBytes,
  VideoClassroomProvider,
} from './videoProvider.ts';

const DAILY_API_BASE_URL = 'https://api.daily.co/v1';

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export class DailyVideoProvider implements VideoClassroomProvider {
  readonly providerName = 'daily' as const;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new ProviderConfigurationError(
        'daily_not_configured',
        'Live classroom video service is not configured yet. Add DAILY_API_KEY in Supabase Edge Function secrets.'
      );
    }
    this.apiKey = trimmed;
  }

  async createPrivateRoom(params: CreateRoomParams): Promise<ProviderRoomResult> {
    const resp = await fetch(`${DAILY_API_BASE_URL}/rooms`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        name: params.roomName,
        privacy: 'private',
        properties: {
          exp: params.expiresAtEpoch,
          eject_at_room_exp: true,
          enable_screenshare: params.enableScreenshare,
          enable_chat: false,
          enable_knocking: false,
          start_video_off: false,
          start_audio_off: false,
        },
      }),
    });

    const rawText = await resp.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = asRecord(JSON.parse(rawText));
    } catch {
      payload = {};
    }

    if (!resp.ok) {
      const errorMsg =
        typeof payload.info === 'string' && payload.info.trim()
          ? payload.info
          : typeof payload.error === 'string' && payload.error.trim()
            ? payload.error
            : `Daily room creation failed (HTTP ${resp.status}).`;
      throw new ProviderRequestError(errorMsg, 502);
    }

    const roomUrl = typeof payload.url === 'string' ? payload.url.trim() : '';
    const roomName = typeof payload.name === 'string' ? payload.name.trim() : params.roomName;
    const roomId = typeof payload.id === 'string' ? payload.id.trim() : '';

    if (!roomUrl.startsWith('https://')) {
      throw new ProviderRequestError(
        'Daily API did not return a valid room URL.',
        502
      );
    }

    return {
      provider: 'daily',
      roomId,
      roomName,
      roomUrl,
      expiresAtEpoch: params.expiresAtEpoch,
    };
  }

  async createMeetingToken(
    params: CreateMeetingTokenParams
  ): Promise<ProviderTokenResult> {
    const resp = await fetch(`${DAILY_API_BASE_URL}/meeting-tokens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        properties: {
          room_name: params.roomName,
          user_id: params.userId,
          user_name: params.userName,
          is_owner: params.isOwner,
          enable_screenshare: params.enableScreenshare,
          start_video_off: params.startVideoOff,
          start_audio_off: params.startAudioOff,
          eject_at_token_exp: true,
          exp: params.expiresAtEpoch,
        },
      }),
    });

    const rawText = await resp.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = asRecord(JSON.parse(rawText));
    } catch {
      payload = {};
    }

    if (!resp.ok) {
      const errorMsg =
        typeof payload.info === 'string' && payload.info.trim()
          ? payload.info
          : typeof payload.error === 'string' && payload.error.trim()
            ? payload.error
            : `Daily meeting token creation failed (HTTP ${resp.status}).`;
      throw new ProviderRequestError(errorMsg, 502);
    }

    const token = typeof payload.token === 'string' ? payload.token.trim() : '';
    if (!token) {
      throw new ProviderRequestError(
        'Daily API did not return a meeting token.',
        502
      );
    }

    return {
      token,
      expiresAtEpoch: params.expiresAtEpoch,
    };
  }

  async deleteRoom(roomName: string): Promise<void> {
    const cleanName = roomName.trim();
    if (!cleanName) return;

    const resp = await fetch(
      `${DAILY_API_BASE_URL}/rooms/${encodeURIComponent(cleanName)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: 'application/json',
        },
      }
    );

    // 404 indicates room was already deleted or expired; treat as cleanly closed.
    if (resp.status === 404) {
      return;
    }

    if (!resp.ok) {
      const rawText = await resp.text();
      throw new ProviderRequestError(
        `Unable to close Daily room (${resp.status}): ${rawText.slice(0, 200)}`,
        502
      );
    }
  }

  private async fetchRawWebhooks(): Promise<Record<string, unknown>[]> {
    const resp = await fetch(`${DAILY_API_BASE_URL}/webhooks`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'application/json',
      },
    });

    const rawText = await resp.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!resp.ok) {
      const rec = asRecord(parsed);
      const errorMsg =
        typeof rec.info === 'string' && rec.info.trim()
          ? rec.info
          : typeof rec.error === 'string' && rec.error.trim()
            ? rec.error
            : `Unable to list Daily webhooks (HTTP ${resp.status}).`;
      throw new ProviderRequestError(errorMsg, 502);
    }

    if (Array.isArray(parsed)) {
      return parsed.map((item) => asRecord(item));
    }
    const rec = asRecord(parsed);
    if (Array.isArray(rec.data)) {
      return rec.data.map((item) => asRecord(item));
    }
    return [];
  }

  private toWebhookSummary(raw: Record<string, unknown>): DailyWebhookSummary {
    const eventTypes = Array.isArray(raw.eventTypes)
      ? raw.eventTypes.filter((v): v is string => typeof v === 'string')
      : [];
    return {
      uuid: typeof raw.uuid === 'string' ? raw.uuid.trim() : '',
      url: typeof raw.url === 'string' ? raw.url.trim() : '',
      eventTypes,
      state: typeof raw.state === 'string' ? raw.state.trim() : 'UNKNOWN',
      failedCount: typeof raw.failedCount === 'number' ? raw.failedCount : 0,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : null,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    };
  }

  async listWebhooks(): Promise<DailyWebhookSummary[]> {
    const rows = await this.fetchRawWebhooks();
    return rows.map((row) => this.toWebhookSummary(row));
  }

  async registerOrSyncWebhook(
    params: RegisterWebhookParams
  ): Promise<RegisterWebhookResult> {
    const targetUrl = params.url.trim();
    const normalizedTargetUrl = targetUrl.replace(/\/+$/, '');
    const desiredEvents = Array.from(
      new Set(params.eventTypes.map((e) => e.trim()).filter(Boolean))
    );
    const hmacSecret = params.hmacSecretBase64.trim();

    if (!hmacSecret) {
      throw new ProviderConfigurationError(
        'webhook_secret_missing',
        'DAILY_WEBHOOK_SECRET is not configured in Supabase Edge Function secrets.',
        412
      );
    }

    const existingRows = await this.fetchRawWebhooks();
    const existing = existingRows.find((row) => {
      const rowUrl = typeof row.url === 'string' ? row.url.trim().replace(/\/+$/, '') : '';
      return rowUrl === normalizedTargetUrl;
    });

    const encoder = new TextEncoder();

    if (existing) {
      const summary = this.toWebhookSummary(existing);
      const existingHmac =
        typeof existing.hmac === 'string' ? existing.hmac.trim() : '';
      const hasAllEvents =
        desiredEvents.every((ev) => summary.eventTypes.includes(ev)) &&
        summary.eventTypes.length === desiredEvents.length;
      const hmacMatches =
        existingHmac.length > 0 &&
        timingSafeEqualBytes(
          encoder.encode(existingHmac),
          encoder.encode(hmacSecret)
        );
      const isActive = summary.state.toUpperCase() === 'ACTIVE';

      if (hasAllEvents && hmacMatches && isActive && summary.uuid) {
        return {
          actionTaken: 'already_configured',
          webhook: summary,
        };
      }

      if (!summary.uuid) {
        throw new ProviderRequestError(
          'Existing Daily webhook record is missing a uuid.',
          502
        );
      }

      const updateResp = await fetch(
        `${DAILY_API_BASE_URL}/webhooks/${encodeURIComponent(summary.uuid)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            url: targetUrl,
            eventTypes: desiredEvents,
            hmac: hmacSecret,
          }),
        }
      );

      const updateRawText = await updateResp.text();
      let updatePayload: Record<string, unknown> = {};
      try {
        updatePayload = asRecord(JSON.parse(updateRawText));
      } catch {
        updatePayload = {};
      }

      if (!updateResp.ok) {
        const errorMsg =
          typeof updatePayload.info === 'string' && updatePayload.info.trim()
            ? updatePayload.info
            : typeof updatePayload.error === 'string' && updatePayload.error.trim()
              ? updatePayload.error
              : `Unable to update Daily webhook (HTTP ${updateResp.status}).`;
        throw new ProviderRequestError(errorMsg, 502);
      }

      const updatedSummary = this.toWebhookSummary(updatePayload);
      if (!updatedSummary.uuid) {
        throw new ProviderRequestError(
          'Daily webhook update response did not include a webhook UUID.',
          502
        );
      }

      return {
        actionTaken: 'updated',
        webhook: updatedSummary,
      };
    }

    const createResp = await fetch(`${DAILY_API_BASE_URL}/webhooks`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        eventTypes: desiredEvents,
        hmac: hmacSecret,
      }),
    });

    const createRawText = await createResp.text();
    let createPayload: Record<string, unknown> = {};
    try {
      createPayload = asRecord(JSON.parse(createRawText));
    } catch {
      createPayload = {};
    }

    if (!createResp.ok) {
      const errorMsg =
        typeof createPayload.info === 'string' && createPayload.info.trim()
          ? createPayload.info
          : typeof createPayload.error === 'string' && createPayload.error.trim()
            ? createPayload.error
            : `Daily webhook registration failed (HTTP ${createResp.status}).`;
      throw new ProviderRequestError(errorMsg, 502);
    }

    const createdSummary = this.toWebhookSummary(createPayload);
    if (!createdSummary.uuid) {
      throw new ProviderRequestError(
        'Daily webhook creation response did not include a webhook UUID.',
        502
      );
    }

    return {
      actionTaken: 'created',
      webhook: createdSummary,
    };
  }

  async verifyWebhookSignature(
    req: Request,
    rawBytes: Uint8Array,
    secret: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const signatureHeader = req.headers.get('x-webhook-signature')?.trim() ?? '';
    const timestampHeader = req.headers.get('x-webhook-timestamp')?.trim() ?? '';

    if (!signatureHeader || !timestampHeader) {
      return {
        ok: false,
        error: 'Missing X-Webhook-Signature or X-Webhook-Timestamp header.',
      };
    }

    let decodedSecret: Uint8Array;
    try {
      decodedSecret = decodeBase64(secret);
    } catch {
      return { ok: false, error: 'Invalid DAILY_WEBHOOK_SECRET format.' };
    }

    // Daily signs `${X-Webhook-Timestamp}.${rawBody}` with no space after the period.
    const encoder = new TextEncoder();
    const prefixBytes = encoder.encode(`${timestampHeader}.`);
    const signedBytes = new Uint8Array(prefixBytes.length + rawBytes.length);
    signedBytes.set(prefixBytes, 0);
    signedBytes.set(rawBytes, prefixBytes.length);

    const secretCopy = new Uint8Array(decodedSecret.byteLength);
    secretCopy.set(decodedSecret);

    const key = await crypto.subtle.importKey(
      'raw',
      secretCopy.buffer,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signedCopy = new Uint8Array(signedBytes.byteLength);
    signedCopy.set(signedBytes);
    const macBuffer = await crypto.subtle.sign('HMAC', key, signedCopy.buffer);
    const computedBase64 = encodeBase64(new Uint8Array(macBuffer));

    const match = timingSafeEqualBytes(
      encoder.encode(computedBase64),
      encoder.encode(signatureHeader)
    );

    if (!match) {
      return { ok: false, error: 'Invalid Daily webhook signature.' };
    }

    return { ok: true };
  }
}

export function createVideoClassroomProvider(): VideoClassroomProvider {
  const dailyApiKey = Deno.env.get('DAILY_API_KEY')?.trim() ?? '';
  return new DailyVideoProvider(dailyApiKey);
}
