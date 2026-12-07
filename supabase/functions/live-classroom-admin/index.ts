/**
 * DWAYZ Forex Academy — Live Classroom Admin Control Edge Function (Jitsi Meet)
 *
 * Actions (authenticated approved admin only):
 *   - start_session    : Automatically creates a unique Jitsi room for the selected
 *                        package and activates the live session globally.
 *   - get_stage_access : Issues Jitsi room details for an active live session.
 *   - end_session      : Ends the active live session and revokes learner DWAYZ join.
 *   - heartbeat        : Updates instructor DWAYZ presence and checks session expiry.
 *   - leave_session    : Marks instructor as having left the classroom call.
 */

import { createClient } from '@supabase/supabase-js';
import {
  asRecord,
  buildClassroomCorsHeaders,
  classroomJsonResponse,
  extractBearerToken,
  isValidUuid,
} from '../_shared/classroom.ts';
import {
  createJitsiVideoProvider,
  extractJitsiEndpointDetails,
} from '../_shared/jitsiProvider.ts';

const SESSION_DURATION_SECONDS = 6 * 60 * 60; // 6 hours max active session lifetime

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
  const videoProvider = createJitsiVideoProvider();

  try {
    if (action === 'heartbeat' || action === 'leave_session') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      const nowIso = new Date().toISOString();
      const targetSessionId = body.sessionId.trim();

      const { data: sessionRow } = await adminClient
        .from('live_class_sessions')
        .select('id, package_id, status')
        .eq('id', targetSessionId)
        .maybeSingle();

      if (action === 'heartbeat') {
        const { data: endpoint } = sessionRow
          ? await adminClient
              .from('live_class_room_endpoints')
              .select('expires_at')
              .eq('session_id', targetSessionId)
              .maybeSingle()
          : { data: null };

        const isExpired = Boolean(
          sessionRow?.status === 'live' && (!endpoint || endpoint.expires_at <= nowIso)
        );
        if (isExpired && sessionRow) {
          await adminClient.rpc('live_class_atomic_end_session', {
            p_session_id: sessionRow.id,
            p_reason: 'session_expired',
          });
        }

        if (!sessionRow || sessionRow.status !== 'live' || isExpired) {
          await adminClient
            .from('live_class_attendance')
            .update({
              is_currently_present: false,
              left_at: nowIso,
              last_seen_at: nowIso,
            })
            .eq('session_id', targetSessionId)
            .eq('user_id', profile.id);

          return classroomJsonResponse(req, 200, {
            ok: true,
            sessionEnded: true,
          });
        }

        await adminClient.from('live_class_attendance').upsert(
          {
            session_id: targetSessionId,
            package_id: sessionRow.package_id,
            user_id: profile.id,
            participant_name: profile.full_name || 'DWAYZ Instructor',
            role_in_session: 'instructor',
            is_currently_present: true,
            left_at: null,
            last_seen_at: nowIso,
          },
          { onConflict: 'session_id,user_id' }
        );

        return classroomJsonResponse(req, 200, {
          ok: true,
          sessionEnded: false,
        });
      }

      await adminClient
        .from('live_class_attendance')
        .update({
          is_currently_present: false,
          left_at: nowIso,
          last_seen_at: nowIso,
        })
        .eq('session_id', targetSessionId)
        .eq('user_id', profile.id);

      return classroomJsonResponse(req, 200, { ok: true });
    }

    if (action === 'start_session') {
      if (!isValidUuid(body.packageId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid packageId is required.',
        });
      }

      const confirmSwitch = body.confirmSwitch === true;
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

      const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
      const title =
        rawTitle.length >= 2 ? rawTitle.slice(0, 160) : `${targetPkg.name} Live Class`;
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';

      const { data: currentLive } = await adminClient
        .from('live_class_sessions')
        .select('id, package_id, title, started_at')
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

      const expiresAtEpoch = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
      const expiresAtIso = new Date(expiresAtEpoch * 1000).toISOString();
      const createdRoom = videoProvider.createRoom({
        packageCode: targetPkg.code,
        expiresAtEpoch,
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
          p_provider_room_id: createdRoom.domain,
          p_room_url: createdRoom.roomUrl,
          p_room_expires_at: expiresAtIso,
          p_tradingview_enabled: false,
          p_tradingview_symbol: 'FX:EURUSD',
        }
      );

      if (startRpcErr || !sessionRow) {
        return classroomJsonResponse(req, 500, {
          ok: false,
          error: startRpcErr?.message || 'Unable to start classroom session in database.',
        });
      }

      const session = asRecord(sessionRow);
      const sessionId = String(session.id ?? '');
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

      const joinCreds = await videoProvider.issueJoinCredentials({
        roomName: createdRoom.roomName,
        domain: createdRoom.domain,
        userId: profile.id,
        userName: profile.full_name || 'DWAYZ Instructor',
        isModerator: true,
        expiresAtEpoch,
      });

      return classroomJsonResponse(req, 200, {
        ok: true,
        session,
        jitsiDomain: joinCreds.domain,
        roomName: joinCreds.roomName,
        jwt: joinCreds.jwt,
        expiresAt: expiresAtIso,
      });
    }

    if (action === 'get_stage_access') {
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
          code: 'session_ended',
          error: 'Live classroom session is not active.',
        });
      }

      const { data: endpoint } = await adminClient
        .from('live_class_room_endpoints')
        .select('room_url, provider_room_id, provider_room_name, expires_at')
        .eq('session_id', session.id)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      if (!endpoint || endpoint.expires_at <= nowIso) {
        await adminClient.rpc('live_class_atomic_end_session', {
          p_session_id: session.id,
          p_reason: 'session_expired',
        });
        return classroomJsonResponse(req, 410, {
          ok: false,
          code: 'session_expired',
          error: 'This live classroom session has expired. Start a new session.',
        });
      }

      const parsedEndpoint = extractJitsiEndpointDetails(
        endpoint.room_url,
        endpoint.provider_room_id,
        endpoint.provider_room_name
      );
      if (!parsedEndpoint) {
        return classroomJsonResponse(req, 500, {
          ok: false,
          error: 'Active session room endpoint is invalid. End and restart the class.',
        });
      }

      const expiresAtEpoch = Math.floor(new Date(endpoint.expires_at).getTime() / 1000);
      const joinCreds = await videoProvider.issueJoinCredentials({
        roomName: parsedEndpoint.roomName,
        domain: parsedEndpoint.domain,
        userId: profile.id,
        userName: profile.full_name || 'DWAYZ Instructor',
        isModerator: true,
        expiresAtEpoch,
      });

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
          join_count: 1,
        },
        { onConflict: 'session_id,user_id' }
      );

      return classroomJsonResponse(req, 200, {
        ok: true,
        session,
        jitsiDomain: joinCreds.domain,
        roomName: joinCreds.roomName,
        jwt: joinCreds.jwt,
        expiresAt: endpoint.expires_at,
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
        .select('id, status')
        .eq('id', body.sessionId.trim())
        .maybeSingle();

      if (fetchErr || !existingSession) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Live classroom session not found.',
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

    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Unsupported classroom admin action.',
    });
  } catch (err) {
    return classroomJsonResponse(req, 500, {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error inside live-classroom-admin.',
    });
  }
});
