/**
 * DWAYZ Forex Academy — Live Classroom Admin Control Edge Function (Google Meet)
 *
 * Actions (authenticated approved admin only):
 *   - start_session  : Starts a package-isolated Google Meet classroom session.
 *                      Requires confirmSwitch: true if another package is live,
 *                      atomically closing the previous session and its attendance.
 *   - end_session    : Ends the active live session and closes learner access.
 *   - update_session : Updates title, description, Google Meet URL, or reference chart.
 *   - heartbeat      : Updates instructor DWAYZ presence and checks session expiry.
 *   - leave_session  : Marks instructor as having left DWAYZ session view.
 */

import { createClient } from '@supabase/supabase-js';
import {
  asRecord,
  buildClassroomCorsHeaders,
  buildClassroomSessionKey,
  classroomJsonResponse,
  extractBearerToken,
  isValidUuid,
  validateGoogleMeetUrl,
} from '../_shared/classroom.ts';

const SESSION_DURATION_SECONDS = 6 * 60 * 60; // 6 hours max active classroom lifetime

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

      const targetSessionId = body.sessionId.trim();
      const nowIso = new Date().toISOString();

      const { data: liveRow } = await adminClient
        .from('live_class_sessions')
        .select('id, status')
        .eq('id', targetSessionId)
        .eq('status', 'live')
        .maybeSingle();

      if (!liveRow) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          code: 'session_ended',
          error: 'Active live classroom session not found.',
        });
      }

      const { data: existingEndpoint } = await adminClient
        .from('live_class_room_endpoints')
        .select('room_url, expires_at')
        .eq('session_id', targetSessionId)
        .maybeSingle();

      if (existingEndpoint && existingEndpoint.expires_at <= nowIso) {
        await adminClient.rpc('live_class_atomic_end_session', {
          p_session_id: targetSessionId,
          p_reason: 'session_expired',
        });
        return classroomJsonResponse(req, 410, {
          ok: false,
          code: 'session_expired',
          error: 'This live classroom session has expired. Start a new session.',
        });
      }

      const patch: Record<string, unknown> = {};
      if (typeof body.title === 'string') {
        const cleanTitle = body.title.trim();
        if (cleanTitle.length < 2 || cleanTitle.length > 160) {
          return classroomJsonResponse(req, 400, {
            ok: false,
            error: 'Session title must be between 2 and 160 characters.',
          });
        }
        patch.title = cleanTitle;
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

      let updatedMeetingUrl = existingEndpoint?.room_url ?? '';
      if (body.meetingUrl !== undefined) {
        const validated = validateGoogleMeetUrl(body.meetingUrl);
        if (!validated.ok) {
          return classroomJsonResponse(req, 400, {
            ok: false,
            error: validated.error,
          });
        }

        const { error: endpointUpdateErr } = await adminClient
          .from('live_class_room_endpoints')
          .update({
            room_url: validated.value.normalizedUrl,
            provider_room_id: validated.value.meetCode,
          })
          .eq('session_id', targetSessionId);

        if (endpointUpdateErr) {
          return classroomJsonResponse(req, 500, {
            ok: false,
            error: endpointUpdateErr.message || 'Unable to update Google Meet link.',
          });
        }
        updatedMeetingUrl = validated.value.normalizedUrl;
      }

      if (Object.keys(patch).length === 0 && body.meetingUrl === undefined) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'No valid session update fields supplied.',
        });
      }

      let updatedSession: Record<string, unknown> | null = null;
      if (Object.keys(patch).length > 0) {
        const { data: updated, error: updateErr } = await adminClient
          .from('live_class_sessions')
          .update(patch)
          .eq('id', targetSessionId)
          .eq('status', 'live')
          .select('*')
          .maybeSingle();

        if (updateErr || !updated) {
          return classroomJsonResponse(req, 404, {
            ok: false,
            error: updateErr?.message || 'Active live classroom session not found.',
          });
        }
        updatedSession = asRecord(updated);
      } else {
        const { data: fetched, error: fetchErr } = await adminClient
          .from('live_class_sessions')
          .select('*')
          .eq('id', targetSessionId)
          .maybeSingle();

        if (fetchErr || !fetched) {
          return classroomJsonResponse(req, 404, {
            ok: false,
            error: fetchErr?.message || 'Live classroom session not found.',
          });
        }
        updatedSession = asRecord(fetched);
      }

      return classroomJsonResponse(req, 200, {
        ok: true,
        session: updatedSession,
        meetingUrl: updatedMeetingUrl,
      });
    }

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

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 2 || title.length > 160) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Session title must be between 2 and 160 characters.',
        });
      }

      const validatedMeet = validateGoogleMeetUrl(body.meetingUrl);
      if (!validatedMeet.ok) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: validatedMeet.error,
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

      const expiresAtIso = new Date(
        Date.now() + SESSION_DURATION_SECONDS * 1000
      ).toISOString();
      const sessionKey = buildClassroomSessionKey(
        targetPkg.code,
        validatedMeet.value.meetCode
      );

      const { data: sessionRow, error: startRpcErr } = await adminClient.rpc(
        'live_class_atomic_start_session',
        {
          p_package_id: targetPkg.id,
          p_instructor_id: profile.id,
          p_instructor_name: profile.full_name || 'DWAYZ Instructor',
          p_title: title,
          p_description: description,
          p_provider_room_name: sessionKey,
          p_provider_room_id: validatedMeet.value.meetCode,
          p_room_url: validatedMeet.value.normalizedUrl,
          p_room_expires_at: expiresAtIso,
          p_tradingview_enabled: tradingviewEnabled,
          p_tradingview_symbol: tradingviewSymbol,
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

      return classroomJsonResponse(req, 200, {
        ok: true,
        session,
        meetingUrl: validatedMeet.value.normalizedUrl,
        expiresAt: expiresAtIso,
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
