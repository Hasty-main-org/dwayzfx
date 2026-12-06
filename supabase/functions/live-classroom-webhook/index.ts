/**
 * DWAYZ Forex Academy — Daily.co Webhook Synchronization Edge Function
 *
 * Security & Integrity:
 *   - Verifies X-Webhook-Signature & X-Webhook-Timestamp using Base64-decoded
 *     DAILY_WEBHOOK_SECRET against raw unparsed request bytes.
 *   - Deduplicates events via live_class_webhook_events.
 *   - Synchronizes participant.joined, participant.left, and meeting.ended events
 *     to live_class_attendance and live_class_sessions.
 */

import { createClient } from '@supabase/supabase-js';
import { createVideoClassroomProvider } from '../_shared/dailyProvider.ts';
import {
  asRecord,
  classroomJsonResponse,
  isValidUuid,
} from '../_shared/videoProvider.ts';

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return classroomJsonResponse(
      req,
      405,
      { ok: false, error: 'Method not allowed. Use POST.' },
      false
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const webhookSecret = Deno.env.get('DAILY_WEBHOOK_SECRET')?.trim() ?? '';

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    return classroomJsonResponse(
      req,
      503,
      { ok: false, error: 'Daily webhook configuration is incomplete.' },
      false
    );
  }

  const rawBytes = new Uint8Array(await req.arrayBuffer());
  if (rawBytes.byteLength === 0) {
    return classroomJsonResponse(
      req,
      400,
      { ok: false, error: 'Empty webhook payload.' },
      false
    );
  }

  let provider;
  try {
    provider = createVideoClassroomProvider();
  } catch {
    return classroomJsonResponse(
      req,
      503,
      { ok: false, error: 'Daily provider configuration is incomplete.' },
      false
    );
  }

  const sigCheck = await provider.verifyWebhookSignature(req, rawBytes, webhookSecret);
  if (!sigCheck.ok) {
    return classroomJsonResponse(
      req,
      401,
      { ok: false, error: sigCheck.error },
      false
    );
  }

  let event: Record<string, unknown> = {};
  try {
    const rawText = new TextDecoder().decode(rawBytes);
    event = asRecord(JSON.parse(rawText));
  } catch {
    return classroomJsonResponse(
      req,
      400,
      { ok: false, error: 'Invalid JSON webhook payload.' },
      false
    );
  }

  if (event.test === 'test') {
    return classroomJsonResponse(req, 200, { ok: true, test: true }, false);
  }

  const eventType = typeof event.type === 'string' ? event.type.trim() : '';
  const payload = asRecord(event.payload);
  const roomName = typeof payload.room === 'string' ? payload.room.trim() : '';
  const dailySessionId =
    typeof payload.session_id === 'string' ? payload.session_id.trim() : '';
  const userId = typeof payload.user_id === 'string' ? payload.user_id.trim() : '';
  const userName =
    typeof payload.user_name === 'string' ? payload.user_name.trim() : 'Participant';

  if (!eventType || !roomName) {
    return classroomJsonResponse(req, 200, { ok: true, ignored: true }, false);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Daily recommends deduping participant events on (type + payload.session_id)
  const dedupeKey = dailySessionId
    ? `daily:${eventType}:${dailySessionId}`
    : `daily:${eventType}:${roomName}:${req.headers.get('x-webhook-timestamp') ?? ''}`;

  const { error: dedupeErr } = await adminClient
    .from('live_class_webhook_events')
    .insert({
      dedupe_key: dedupeKey,
      event_type: eventType.slice(0, 80),
      provider_room_name: roomName.slice(0, 120),
    });

  if (dedupeErr?.code === '23505') {
    return classroomJsonResponse(req, 200, { ok: true, duplicate: true }, false);
  }

  const { data: session } = await adminClient
    .from('live_class_sessions')
    .select('id, package_id, instructor_id, status, started_at')
    .eq('provider_room_name', roomName)
    .maybeSingle();

  if (!session) {
    return classroomJsonResponse(req, 200, { ok: true, ignored: true }, false);
  }

  const nowIso = new Date().toISOString();

  if (eventType === 'meeting.started') {
    if (!session.started_at) {
      await adminClient
        .from('live_class_sessions')
        .update({ started_at: nowIso })
        .eq('id', session.id);
    }
  } else if (eventType === 'participant.joined' && isValidUuid(userId)) {
    const { data: existingAtt } = await adminClient
      .from('live_class_attendance')
      .select('id, join_count')
      .eq('session_id', session.id)
      .eq('user_id', userId)
      .maybeSingle();

    await adminClient.from('live_class_attendance').upsert(
      {
        session_id: session.id,
        package_id: session.package_id,
        user_id: userId,
        participant_name: userName.slice(0, 120),
        role_in_session: userId === session.instructor_id ? 'instructor' : 'learner',
        is_currently_present: true,
        joined_at: nowIso,
        last_seen_at: nowIso,
        left_at: null,
        join_count: existingAtt ? Number(existingAtt.join_count || 1) + 1 : 1,
      },
      { onConflict: 'session_id,user_id' }
    );
  } else if (eventType === 'participant.left' && isValidUuid(userId)) {
    await adminClient
      .from('live_class_attendance')
      .update({
        is_currently_present: false,
        left_at: nowIso,
        last_seen_at: nowIso,
      })
      .eq('session_id', session.id)
      .eq('user_id', userId);
  } else if (eventType === 'meeting.ended' && session.status === 'live') {
    await adminClient.rpc('live_class_atomic_end_session', {
      p_session_id: session.id,
      p_reason: 'daily_meeting_ended',
    });
  }

  return classroomJsonResponse(req, 200, { ok: true, processed: true }, false);
});
