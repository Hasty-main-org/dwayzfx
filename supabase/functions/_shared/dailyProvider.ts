/**
 * DWAYZ Forex Academy — Daily.co REST API v1 Provider Implementation
 *
 * Official Endpoints Used:
 *   - POST   https://api.daily.co/v1/rooms
 *   - POST   https://api.daily.co/v1/meeting-tokens
 *   - DELETE https://api.daily.co/v1/rooms/{room_name}
 */

import {
  asRecord,
  CreateMeetingTokenParams,
  CreateRoomParams,
  ProviderConfigurationError,
  ProviderRequestError,
  ProviderRoomResult,
  ProviderTokenResult,
  VideoClassroomProvider,
} from './videoProvider.ts';

const DAILY_API_BASE_URL = 'https://api.daily.co/v1';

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
}

export function createVideoClassroomProvider(): VideoClassroomProvider {
  const dailyApiKey = Deno.env.get('DAILY_API_KEY')?.trim() ?? '';
  return new DailyVideoProvider(dailyApiKey);
}
