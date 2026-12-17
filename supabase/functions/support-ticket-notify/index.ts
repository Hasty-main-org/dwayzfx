/**
 * DWAYZ Forex Academy — Support Ticket Notification Edge Function
 *
 * File: supabase/functions/support-ticket-notify/index.ts
 *
 * Responsibilities:
 *   1. Atomically claims pending email notifications for a newly created support
 *      ticket (via ticketId + matching ticketRef) or an approved administrator retry.
 *   2. Sends two server-side emails via Resend (`https://api.resend.com/emails`):
 *      - Admin alert email containing full ticket metadata, message, and direct
 *        deep link to the ticket inside `/admin/support?ticket=<id>`.
 *      - Learner confirmation email containing ticket reference & subject.
 *   3. Records truthful delivery status (`admin_notified_at`, `learner_confirmed_at`,
 *      or truncated diagnostic errors) back into `public.support_tickets`.
 *   4. Never loses ticket rows on email failure and never reports an email as sent
 *      if delivery failed or secrets are missing.
 *
 * Required Edge Function Secrets:
 *   - SUPABASE_URL              (provided automatically by Supabase runtime)
 *   - SUPABASE_SERVICE_ROLE_KEY (provided automatically by Supabase runtime)
 *   - RESEND_API_KEY            (required — Resend API key, server-side only)
 *   - SUPPORT_ADMIN_EMAIL       (optional; defaults to INITIAL_ADMIN_EMAIL or hasty0joel@gmail.com; supports comma-separated recipients)
 *   - SUPPORT_FROM_EMAIL        (optional; defaults to `DWAYZ Forex Academy <support@dwayzfx.com>`)
 *   - PUBLIC_APP_URL            (optional; defaults to `https://dwayzfx.com`)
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
  dispatchSupportTicketEmails,
  SupportTicketEmailRecord,
} from '../_shared/supportEmail.ts';

const DEFAULT_ADMIN_EMAIL = 'hasty0joel@gmail.com';
const DEFAULT_FROM_EMAIL = 'DWAYZ Forex Academy <support@dwayzfx.com>';
const DEFAULT_PUBLIC_APP_URL = 'https://dwayzfx.com';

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

  let body: Record<string, unknown> = {};
  try {
    body = asRecord(await req.json());
  } catch {
    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Invalid JSON request body.',
    });
  }

  const ticketId = typeof body.ticketId === 'string' ? body.ticketId.trim() : '';
  const ticketRef = typeof body.ticketRef === 'string' ? body.ticketRef.trim() : '';
  const isAdminRetry = body.retry === true;

  if (!isValidUuid(ticketId)) {
    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Valid ticketId is required.',
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (isAdminRetry) {
    const jwt = extractBearerToken(req);
    if (!jwt) {
      return classroomJsonResponse(req, 401, {
        ok: false,
        error: 'Administrator authentication is required to retry notifications.',
      });
    }

    const { data: userData, error: authErr } = await adminClient.auth.getUser(jwt);
    const authUser = userData?.user;
    if (authErr || !authUser) {
      return classroomJsonResponse(req, 401, {
        ok: false,
        error: 'Invalid or expired administrator session.',
      });
    }

    const { data: profile, error: profileErr } = await adminClient
      .from('profiles')
      .select('id, role, approval_status')
      .eq('id', authUser.id)
      .maybeSingle();

    if (
      profileErr ||
      !profile ||
      profile.role !== 'admin' ||
      profile.approval_status !== 'approved'
    ) {
      return classroomJsonResponse(req, 403, {
        ok: false,
        error: 'Administrator privileges required.',
      });
    }
  } else if (!/^DWAYZ-SUP-\d{8}-[A-Z0-9]{6}$/i.test(ticketRef)) {
    return classroomJsonResponse(req, 400, {
      ok: false,
      error: 'Valid ticketRef is required.',
    });
  }

  const { data: claimData, error: claimError } = await adminClient.rpc(
    'support_claim_ticket_notifications',
    {
      p_ticket_id: ticketId,
      p_ticket_ref: ticketRef || null,
      p_is_admin_retry: isAdminRetry,
    }
  );

  if (claimError) {
    return classroomJsonResponse(req, 503, {
      ok: false,
      error: 'Support notification schema migration (0019) is required or claim RPC failed.',
    });
  }

  const claim = asRecord(claimData);
  if (claim.ok !== true) {
    const code = typeof claim.code === 'string' ? claim.code : 'claim_failed';
    const status = code === 'not_found' ? 404 : code === 'forbidden' ? 403 : 409;
    return classroomJsonResponse(req, status, {
      ok: false,
      code,
      error: typeof claim.error === 'string' ? claim.error : 'Unable to claim ticket notifications.',
    });
  }

  const ticket = asRecord(claim.ticket) as unknown as SupportTicketEmailRecord;
  if (claim.already_dispatched === true) {
    return classroomJsonResponse(req, 200, {
      ok: true,
      alreadyDispatched: true,
      adminEmailSent: true,
      learnerEmailSent: true,
      adminError: '',
      learnerError: '',
    });
  }

  const sendAdmin = claim.send_admin === true;
  const sendLearner = claim.send_learner === true;

  const resendApiKey = Deno.env.get('RESEND_API_KEY')?.trim() ?? '';
  const fromEmail =
    Deno.env.get('SUPPORT_FROM_EMAIL')?.trim() ||
    Deno.env.get('RESEND_FROM_EMAIL')?.trim() ||
    DEFAULT_FROM_EMAIL;
  const adminEmail =
    Deno.env.get('SUPPORT_ADMIN_EMAIL')?.trim() ||
    Deno.env.get('INITIAL_ADMIN_EMAIL')?.trim() ||
    DEFAULT_ADMIN_EMAIL;
  const publicAppUrl =
    Deno.env.get('PUBLIC_APP_URL')?.trim() || DEFAULT_PUBLIC_APP_URL;

  const summary = await dispatchSupportTicketEmails({
    ticket,
    sendAdmin,
    sendLearner,
    config: {
      resendApiKey,
      fromEmail,
      adminEmail,
      publicAppUrl,
    },
  });

  await adminClient.rpc('support_record_ticket_notification_result', {
    p_ticket_id: ticketId,
    p_provider: summary.provider,
    p_admin_attempted: summary.adminAttempted,
    p_admin_sent: summary.adminSent,
    p_admin_message_id: summary.adminMessageId,
    p_admin_error: summary.adminError,
    p_learner_attempted: summary.learnerAttempted,
    p_learner_sent: summary.learnerSent,
    p_learner_message_id: summary.learnerMessageId,
    p_learner_error: summary.learnerError,
  });

  const adminDelivered = !sendAdmin || summary.adminSent;
  const learnerDelivered = !sendLearner || summary.learnerSent;

  return classroomJsonResponse(req, 200, {
    ok: adminDelivered && learnerDelivered,
    alreadyDispatched: false,
    provider: summary.provider,
    adminEmailSent: adminDelivered,
    learnerEmailSent: learnerDelivered,
    adminError: isAdminRetry
      ? summary.adminError
      : summary.adminError
        ? 'Admin email notification could not be delivered yet.'
        : '',
    learnerError: isAdminRetry
      ? summary.learnerError
      : summary.learnerError
        ? 'Confirmation email could not be delivered.'
        : '',
  });
});
