/**
 * DWAYZ Forex Academy — Live Classroom Admin Control Edge Function
 *
 * Actions (authenticated approved admin only):
 *   - start_session  : Starts a private Daily classroom for one package.
 *                      Requires confirmSwitch: true if another package is live,
 *                      atomically closing the previous Daily room and DB record.
 *   - end_session    : Ends the active live session and deletes its Daily room.
 *   - update_session : Updates title, description, or TradingView overlay state.
 *   - get_token      : Issues a fresh short-lived owner Daily token for the admin.
 */

import { createClient } from '@supabase/supabase-js';
import { createVideoClassroomProvider } from '../_shared/dailyProvider.ts';
import {
  asRecord,
  buildClassroomCorsHeaders,
  buildDailyRoomName,
  classroomJsonResponse,
  extractBearerToken,
  isValidUuid,
  ProviderConfigurationError,
  ProviderRequestError,
} from '../_shared/videoProvider.ts';

const ROOM_DURATION_SECONDS = 6 * 60 * 60; // 6 hours max private room lifetime
const ADMIN_TOKEN_DURATION_SECONDS = 3 * 60 * 60; // 3 hours owner token
const REQUIRED_DAILY_WEBHOOK_EVENTS = [
  'meeting.started',
  'meeting.ended',
  'participant.joined',
  'participant.left',
];

function isValidBase64String(value: string): boolean {
  try {
    const clean = value.trim();
    if (!clean) return false;
    atob(clean);
    return true;
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildClassroomCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return classroomJsonResponse(req, 405, {
      ok: false,
      error: 'Method not allowed. Use POST.',
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return classroomJsonResponse(req, 503, {
      ok: false,
      error: 'Supabase server configuration is incomplete.',
    });
  }

  const jwt = extractBearerToken(req);
  if (!jwt) {
    return classroomJsonResponse(req, 401, {
      ok: false,
      error: 'Authentication required.',
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: authError } = await adminClient.auth.getUser(jwt);
  const authUser = userData?.user;
  if (authError || !authUser) {
    return classroomJsonResponse(req, 401, {
      ok: false,
      error: 'Invalid or expired session.',
    });
  }

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('id, full_name, role, approval_status')
    .eq('id', authUser.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.role !== 'admin' ||
    profile.approval_status !== 'approved'
  ) {
    return classroomJsonResponse(req, 403, {
      ok: false,
      error: 'Administrator privileges are required to control the live classroom.',
    });
  }

  let body: Record<string, unknown> = {};
  try {
    body = asRecord(await req.json());
  } catch {
    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Invalid JSON request body.',
    });
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  try {
    if (action === 'update_session') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      const patch: Record<string, unknown> = {};
      if (typeof body.title === 'string' && body.title.trim().length >= 2) {
        patch.title = body.title.trim().slice(0, 160);
      }
      if (typeof body.description === 'string') {
        patch.description = body.description.trim().slice(0, 600);
      }
      if (typeof body.tradingviewEnabled === 'boolean') {
        patch.tradingview_enabled = body.tradingviewEnabled;
      }
      if (
        typeof body.tradingviewSymbol === 'string' &&
        /^[A-Z0-9:_-]{2,40}$/i.test(body.tradingviewSymbol.trim())
      ) {
        patch.tradingview_symbol = body.tradingviewSymbol.trim().toUpperCase();
      }

      if (Object.keys(patch).length === 0) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'No valid session update fields supplied.',
        });
      }

      const { data: updated, error: updateErr } = await adminClient
        .from('live_class_sessions')
        .update(patch)
        .eq('id', body.sessionId.trim())
        .eq('status', 'live')
        .select('*')
        .maybeSingle();

      if (updateErr || !updated) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: updateErr?.message || 'Active live classroom session not found.',
        });
      }

      return classroomJsonResponse(req, 200, {
        ok: true,
        session: updated,
      });
    }

    if (action === 'get_webhook_status') {
      const dailyApiKeyConfigured = Boolean(Deno.env.get('DAILY_API_KEY')?.trim());
      const webhookSecretConfigured = Boolean(
        Deno.env.get('DAILY_WEBHOOK_SECRET')?.trim()
      );
      const webhookUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/live-classroom-webhook`;
      const normalizedWebhookUrl = webhookUrl.replace(/\/+$/, '');

      let matchedWebhook = null;
      if (dailyApiKeyConfigured) {
        const provider = createVideoClassroomProvider();
        const hooks = await provider.listWebhooks();
        matchedWebhook =
          hooks.find(
            (h) => h.url.trim().replace(/\/+$/, '') === normalizedWebhookUrl
          ) ?? null;
      }

      return classroomJsonResponse(req, 200, {
        ok: true,
        dailyApiKeyConfigured,
        webhookSecretConfigured,
        webhookUrl,
        requiredEvents: REQUIRED_DAILY_WEBHOOK_EVENTS,
        webhook: matchedWebhook,
      });
    }

    const provider = createVideoClassroomProvider();

    if (action === 'register_webhook') {
      const webhookSecret = Deno.env.get('DAILY_WEBHOOK_SECRET')?.trim() ?? '';
      const webhookUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/live-classroom-webhook`;

      if (!webhookSecret) {
        return classroomJsonResponse(req, 412, {
          ok: false,
          code: 'webhook_secret_missing',
          error:
            'DAILY_WEBHOOK_SECRET is not set in Supabase Edge Function secrets. Edge Functions cannot write project secrets at runtime; set a Base64 32-byte DAILY_WEBHOOK_SECRET in Supabase Secrets first so Daily and live-classroom-webhook share the exact same signing key.',
          webhookUrl,
          requiredEvents: REQUIRED_DAILY_WEBHOOK_EVENTS,
        });
      }

      if (!isValidBase64String(webhookSecret)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          code: 'invalid_webhook_secret_format',
          error:
            'DAILY_WEBHOOK_SECRET must be a valid Base64-encoded secret (e.g. generated via openssl rand -base64 32).',
        });
      }

      const result = await provider.registerOrSyncWebhook({
        url: webhookUrl,
        eventTypes: REQUIRED_DAILY_WEBHOOK_EVENTS,
        hmacSecretBase64: webhookSecret,
      });

      return classroomJsonResponse(req, 200, {
        ok: true,
        actionTaken: result.actionTaken,
        webhook: result.webhook,
        dailyApiKeyConfigured: true,
        webhookSecretConfigured: true,
        webhookUrl,
        requiredEvents: REQUIRED_DAILY_WEBHOOK_EVENTS,
      });
    }

    if (action === 'start_session') {
      if (!isValidUuid(body.packageId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid packageId is required.',
        });
      }

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 2 || title.length > 160) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Session title must be between 2 and 160 characters.',
        });
      }

      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';
      const confirmSwitch = body.confirmSwitch === true;
      const tradingviewEnabled = body.tradingviewEnabled === true;
      const tradingviewSymbol =
        typeof body.tradingviewSymbol === 'string' &&
        /^[A-Z0-9:_-]{2,40}$/i.test(body.tradingviewSymbol.trim())
          ? body.tradingviewSymbol.trim().toUpperCase()
          : 'FX:EURUSD';

      const { data: targetPkg, error: pkgErr } = await adminClient
        .from('membership_packages')
        .select('id, code, name, is_active')
        .eq('id', body.packageId.trim())
        .maybeSingle();

      if (pkgErr || !targetPkg || !targetPkg.is_active) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Selected membership package does not exist or is inactive.',
        });
      }

      const { data: currentLive } = await adminClient
        .from('live_class_sessions')
        .select('id, package_id, title, provider_room_name, started_at')
        .eq('status', 'live')
        .maybeSingle();

      if (currentLive && !confirmSwitch) {
        return classroomJsonResponse(req, 409, {
          ok: false,
          code: 'active_session_conflict',
          error:
            'Another live classroom is currently active. Confirm switching to end the current session first.',
          activeSession: currentLive,
        });
      }

      // Close previous Daily room before activating the new package classroom
      if (currentLive?.provider_room_name) {
        await provider.deleteRoom(currentLive.provider_room_name).catch((err) => {
          console.error('Failed to delete previous Daily room during switch:', err);
        });
      }

      const nowEpoch = Math.floor(Date.now() / 1000);
      const roomExpiresEpoch = nowEpoch + ROOM_DURATION_SECONDS;
      const tokenExpiresEpoch = nowEpoch + ADMIN_TOKEN_DURATION_SECONDS;
      const roomName = buildDailyRoomName(targetPkg.code);

      const createdRoom = await provider.createPrivateRoom({
        roomName,
        expiresAtEpoch: roomExpiresEpoch,
        enableScreenshare: true,
        enableRecording: false,
      });

      const { data: sessionRow, error: startRpcErr } = await adminClient.rpc(
        'live_class_atomic_start_session',
        {
          p_package_id: targetPkg.id,
          p_instructor_id: profile.id,
          p_instructor_name: profile.full_name || 'DWAYZ Instructor',
          p_title: title,
          p_description: description,
          p_provider_room_name: createdRoom.roomName,
          p_provider_room_id: createdRoom.roomId,
          p_room_url: createdRoom.roomUrl,
          p_room_expires_at: new Date(roomExpiresEpoch * 1000).toISOString(),
          p_tradingview_enabled: tradingviewEnabled,
          p_tradingview_symbol: tradingviewSymbol,
        }
      );

      if (startRpcErr || !sessionRow) {
        await provider.deleteRoom(createdRoom.roomName).catch(() => undefined);
        return classroomJsonResponse(req, 500, {
          ok: false,
          error: startRpcErr?.message || 'Unable to start classroom session in database.',
        });
      }

      const session = asRecord(sessionRow);
      const sessionId = String(session.id ?? '');

      const tokenResult = await provider.createMeetingToken({
        roomName: createdRoom.roomName,
        userId: profile.id,
        userName: profile.full_name || 'DWAYZ Instructor',
        isOwner: true,
        enableScreenshare: true,
        startVideoOff: false,
        startAudioOff: false,
        expiresAtEpoch: tokenExpiresEpoch,
      });

      const nowIso = new Date().toISOString();
      await adminClient.from('live_class_attendance').upsert(
        {
          session_id: sessionId,
          package_id: targetPkg.id,
          user_id: profile.id,
          participant_name: profile.full_name || 'DWAYZ Instructor',
          role_in_session: 'instructor',
          is_currently_present: true,
          joined_at: nowIso,
          last_seen_at: nowIso,
          left_at: null,
          join_count: 1,
        },
        { onConflict: 'session_id,user_id' }
      );

      return classroomJsonResponse(req, 200, {
        ok: true,
        session,
        roomUrl: createdRoom.roomUrl,
        token: tokenResult.token,
        expiresAt: new Date(tokenResult.expiresAtEpoch * 1000).toISOString(),
      });
    }

    if (action === 'end_session') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 120)
          : 'ended_by_admin';

      const { data: existingSession, error: fetchErr } = await adminClient
        .from('live_class_sessions')
        .select('id, provider_room_name, status')
        .eq('id', body.sessionId.trim())
        .maybeSingle();

      if (fetchErr || !existingSession) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Live classroom session not found.',
        });
      }

      if (existingSession.provider_room_name) {
        await provider.deleteRoom(existingSession.provider_room_name).catch((err) => {
          console.error('Failed to delete Daily room on end_session:', err);
        });
      }

      const { data: endedSession, error: endRpcErr } = await adminClient.rpc(
        'live_class_atomic_end_session',
        {
          p_session_id: existingSession.id,
          p_reason: reason,
        }
      );

      if (endRpcErr) {
        return classroomJsonResponse(req, 500, {
          ok: false,
          error: endRpcErr.message || 'Unable to mark classroom session as ended.',
        });
      }

      return classroomJsonResponse(req, 200, {
        ok: true,
        session: endedSession,
      });
    }

    if (action === 'get_token') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      const { data: session, error: sessionErr } = await adminClient
        .from('live_class_sessions')
        .select('*')
        .eq('id', body.sessionId.trim())
        .eq('status', 'live')
        .maybeSingle();

      if (sessionErr || !session) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Live classroom session is not active.',
        });
      }

      const { data: endpoint, error: endpointErr } = await adminClient
        .from('live_class_room_endpoints')
        .select('room_url, provider_room_name, expires_at')
        .eq('session_id', session.id)
        .maybeSingle();

      if (endpointErr || !endpoint) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Classroom room endpoint configuration is missing.',
        });
      }

      const nowEpoch = Math.floor(Date.now() / 1000);
      const roomExpEpoch = Math.floor(new Date(endpoint.expires_at).getTime() / 1000);
      const tokenExpEpoch = Math.min(
        nowEpoch + ADMIN_TOKEN_DURATION_SECONDS,
        roomExpEpoch > nowEpoch ? roomExpEpoch : nowEpoch + ADMIN_TOKEN_DURATION_SECONDS
      );

      const tokenResult = await provider.createMeetingToken({
        roomName: endpoint.provider_room_name,
        userId: profile.id,
        userName: profile.full_name || 'DWAYZ Instructor',
        isOwner: true,
        enableScreenshare: true,
        startVideoOff: false,
        startAudioOff: false,
        expiresAtEpoch: tokenExpEpoch,
      });

      const nowIso = new Date().toISOString();
      const { data: existingAtt } = await adminClient
        .from('live_class_attendance')
        .select('id, join_count')
        .eq('session_id', session.id)
        .eq('user_id', profile.id)
        .maybeSingle();

      await adminClient.from('live_class_attendance').upsert(
        {
          session_id: session.id,
          package_id: session.package_id,
          user_id: profile.id,
          participant_name: profile.full_name || 'DWAYZ Instructor',
          role_in_session: 'instructor',
          is_currently_present: true,
          joined_at: nowIso,
          last_seen_at: nowIso,
          left_at: null,
          join_count: existingAtt ? Number(existingAtt.join_count || 1) + 1 : 1,
        },
        { onConflict: 'session_id,user_id' }
      );

      return classroomJsonResponse(req, 200, {
        ok: true,
        session,
        roomUrl: endpoint.room_url,
        token: tokenResult.token,
        expiresAt: new Date(tokenResult.expiresAtEpoch * 1000).toISOString(),
      });
    }

    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Unsupported classroom admin action.',
    });
  } catch (err) {
    if (err instanceof ProviderConfigurationError) {
      return classroomJsonResponse(req, err.status, {
        ok: false,
        code: err.code,
        error: err.message,
      });
    }
    if (err instanceof ProviderRequestError) {
      return classroomJsonResponse(req, err.status, {
        ok: false,
        error: err.message,
      });
    }
    return classroomJsonResponse(req, 500, {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error inside live-classroom-admin.',
    });
  }
});
