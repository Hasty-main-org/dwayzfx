/**
 * DWAYZ Forex Academy — Live Classroom Learner Access Edge Function (Jitsi Meet)
 *
 * Security Guarantees:
 *   - Verifies authenticated Supabase user via Bearer JWT.
 *   - Independently resolves caller's approval_status and active, non-expired
 *     package membership from PostgreSQL (never trusts browser packageId).
 *   - Only issues Jitsi room details to learners whose verified package matches
 *     the currently live session and before the session ends or expires.
 *   - Note: Public meet.jit.si rooms are intended for development/testing; switch
 *     JITSI_DOMAIN + provider JWT signing for production room enforcement.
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
      error: 'Invalid or expired user session.',
    });
  }

  const { data: profile, error: profileErr } = await adminClient
    .from('profiles')
    .select('id, full_name, role, approval_status')
    .eq('id', authUser.id)
    .maybeSingle();

  if (profileErr || !profile) {
    return classroomJsonResponse(req, 403, {
      ok: false,
      error: 'Learner profile not found.',
    });
  }

  if (profile.approval_status !== 'approved') {
    return classroomJsonResponse(req, 403, {
      ok: false,
      error: 'Your academy account must be approved before accessing live classrooms.',
    });
  }

  // Resolve learner's active, non-expired package independently from database
  const nowIso = new Date().toISOString();
  const { data: activeMembership } = await adminClient
    .from('member_memberships')
    .select(
      'id, package_id, status, expires_at, membership_packages!inner(id, code, name, is_active)'
    )
    .eq('user_id', profile.id)
    .eq('status', 'active')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const membershipPkgRaw = asRecord(activeMembership?.membership_packages);
  const isMembershipValid = Boolean(
    activeMembership &&
      activeMembership.status === 'active' &&
      (!activeMembership.expires_at || activeMembership.expires_at > nowIso) &&
      membershipPkgRaw.is_active === true
  );

  const verifiedPackageId = isMembershipValid
    ? String(activeMembership!.package_id)
    : null;
  const verifiedPackage = isMembershipValid
    ? {
        id: String(membershipPkgRaw.id),
        code: String(membershipPkgRaw.code),
        name: String(membershipPkgRaw.name),
      }
    : null;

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
    if (action === 'get_package_session') {
      if (!verifiedPackageId) {
        return classroomJsonResponse(req, 200, {
          ok: true,
          hasActiveMembership: false,
          activePackage: null,
          liveSession: null,
          recentSessions: [],
        });
      }

      let { data: liveSession } = await adminClient
        .from('live_class_sessions')
        .select(
          'id, package_id, instructor_id, instructor_name, title, description, provider, status, tradingview_enabled, tradingview_symbol, started_at, ended_at, created_at'
        )
        .eq('package_id', verifiedPackageId)
        .eq('status', 'live')
        .maybeSingle();

      if (liveSession) {
        const { data: endpoint } = await adminClient
          .from('live_class_room_endpoints')
          .select('expires_at')
          .eq('session_id', liveSession.id)
          .maybeSingle();

        if (!endpoint || endpoint.expires_at <= nowIso) {
          await adminClient.rpc('live_class_atomic_end_session', {
            p_session_id: liveSession.id,
            p_reason: 'session_expired',
          });
          liveSession = null;
        }
      }

      const { data: recentSessions } = await adminClient
        .from('live_class_sessions')
        .select(
          'id, package_id, instructor_id, instructor_name, title, description, provider, status, started_at, ended_at, created_at'
        )
        .eq('package_id', verifiedPackageId)
        .in('status', ['ended', 'scheduled'])
        .order('created_at', { ascending: false })
        .limit(5);

      return classroomJsonResponse(req, 200, {
        ok: true,
        hasActiveMembership: true,
        activePackage: verifiedPackage,
        liveSession: liveSession ?? null,
        recentSessions: recentSessions ?? [],
      });
    }

    if (action === 'join_session') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      if (!verifiedPackageId) {
        return classroomJsonResponse(req, 403, {
          ok: false,
          error:
            'An active, non-expired package membership is required to join a live classroom.',
        });
      }

      const { data: session, error: sessionErr } = await adminClient
        .from('live_class_sessions')
        .select(
          'id, package_id, instructor_id, instructor_name, title, description, provider, status, tradingview_enabled, tradingview_symbol, started_at, created_at'
        )
        .eq('id', body.sessionId.trim())
        .maybeSingle();

      if (sessionErr || !session) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Live classroom session not found.',
        });
      }

      if (session.status !== 'live') {
        return classroomJsonResponse(req, 409, {
          ok: false,
          code: 'session_ended',
          error: 'This live classroom session has ended and can no longer be joined.',
        });
      }

      if (session.package_id !== verifiedPackageId) {
        return classroomJsonResponse(req, 403, {
          ok: false,
          code: 'package_mismatch',
          error:
            'Access denied: this classroom belongs to a different course package than your active membership.',
        });
      }

      const { data: endpoint, error: endpointErr } = await adminClient
        .from('live_class_room_endpoints')
        .select('room_url, provider_room_id, provider_room_name, expires_at')
        .eq('session_id', session.id)
        .maybeSingle();

      if (endpointErr || !endpoint) {
        return classroomJsonResponse(req, 404, {
          ok: false,
          error: 'Video classroom room configuration is missing.',
        });
      }

      if (endpoint.expires_at <= nowIso) {
        await adminClient.rpc('live_class_atomic_end_session', {
          p_session_id: session.id,
          p_reason: 'session_expired',
        });
        return classroomJsonResponse(req, 410, {
          ok: false,
          code: 'session_expired',
          error: 'This live classroom session has expired.',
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
          error: 'Classroom room configuration is invalid. Ask your instructor to restart the session.',
        });
      }

      const expiresAtEpoch = Math.floor(new Date(endpoint.expires_at).getTime() / 1000);
      const joinCreds = await videoProvider.issueJoinCredentials({
        roomName: parsedEndpoint.roomName,
        domain: parsedEndpoint.domain,
        userId: profile.id,
        userName: profile.full_name || 'DWAYZ Learner',
        isModerator: false,
        expiresAtEpoch,
      });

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
          participant_name: profile.full_name || 'DWAYZ Learner',
          role_in_session: 'learner',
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
        jitsiDomain: joinCreds.domain,
        roomName: joinCreds.roomName,
        jwt: joinCreds.jwt,
        expiresAt: endpoint.expires_at,
      });
    }

    if (action === 'heartbeat' || action === 'leave_session') {
      if (!isValidUuid(body.sessionId)) {
        return classroomJsonResponse(req, 400, {
          ok: false,
          error: 'Valid sessionId is required.',
        });
      }

      const targetSessionId = body.sessionId.trim();

      if (action === 'heartbeat') {
        const { data: sessionRow } = await adminClient
          .from('live_class_sessions')
          .select('id, package_id, status')
          .eq('id', targetSessionId)
          .maybeSingle();

        const { data: endpoint } = sessionRow
          ? await adminClient
              .from('live_class_room_endpoints')
              .select('expires_at')
              .eq('session_id', targetSessionId)
              .maybeSingle()
          : { data: null };

        const isSessionExpired = Boolean(
          sessionRow?.status === 'live' && (!endpoint || endpoint.expires_at <= nowIso)
        );
        if (isSessionExpired && sessionRow) {
          await adminClient.rpc('live_class_atomic_end_session', {
            p_session_id: sessionRow.id,
            p_reason: 'session_expired',
          });
        }

        const isActiveForLearner = Boolean(
          sessionRow &&
            sessionRow.status === 'live' &&
            !isSessionExpired &&
            verifiedPackageId &&
            sessionRow.package_id === verifiedPackageId
        );

        if (!isActiveForLearner) {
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

        await adminClient
          .from('live_class_attendance')
          .update({
            is_currently_present: true,
            left_at: null,
            last_seen_at: nowIso,
          })
          .eq('session_id', targetSessionId)
          .eq('user_id', profile.id);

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

    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Unsupported classroom session action.',
    });
  } catch (err) {
    return classroomJsonResponse(req, 500, {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected error inside live-classroom-session.',
    });
  }
});
