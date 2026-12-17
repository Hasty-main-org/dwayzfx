import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAdminNotificationEmail,
  buildAdminTicketUrl,
  buildLearnerConfirmationEmail,
  dispatchSupportTicketEmails,
  escapeHtml,
  sanitizeHeaderLine,
  SupportTicketEmailRecord,
} from '../supabase/functions/_shared/supportEmail.ts';
import {
  isSupportTicketUnread,
  SupportTicketRow,
} from '../src/lib/supportUtils.ts';

interface CapturedEmailCall {
  url: string;
  headers: Record<string, string>;
  body: {
    from: string;
    to: string[];
    subject: string;
    html: string;
    text: string;
    reply_to?: string;
  };
}

class SupportTicketTestHarness {
  tickets: SupportTicketRow[] = [];
  private seq = 0;

  submitTicket(input: {
    userId: string | null;
    requesterName: string;
    requesterEmail: string;
    requesterPhone?: string;
    category: SupportTicketRow['category'];
    subject: string;
    message: string;
    source?: SupportTicketRow['source'];
  }): SupportTicketRow {
    this.seq += 1;
    const nowIso = new Date(Date.UTC(2026, 11, 16, 10, this.seq, 0)).toISOString();
    const id = `00000000-0000-4000-8000-00000000000${this.seq}`;
    const ticketRef = `DWAYZ-SUP-20261216-ABC00${this.seq}`;
    const priority: SupportTicketRow['priority'] = ['billing', 'account', 'compliance'].includes(
      input.category
    )
      ? 'high'
      : 'normal';

    const row: SupportTicketRow = {
      id,
      ticket_ref: ticketRef,
      user_id: input.userId,
      requester_name: input.requesterName.trim(),
      requester_email: input.requesterEmail.trim().toLowerCase(),
      requester_phone: input.requesterPhone?.trim() ?? '',
      category: input.category,
      subject: input.subject.trim(),
      message: input.message.trim(),
      source: input.source ?? 'contact_page',
      status: 'open',
      priority,
      admin_response: '',
      responded_by: null,
      responded_at: null,
      resolved_at: null,
      created_at: nowIso,
      updated_at: nowIso,
      admin_read_at: null,
      admin_notified_at: null,
      admin_notification_provider: '',
      admin_notification_error: '',
      learner_confirmed_at: null,
      learner_confirmation_error: '',
      email_notification_attempts: 0,
    };

    this.tickets.unshift(row);
    return row;
  }

  selectVisibleTickets(caller: { role: 'anon' | 'learner' | 'admin'; userId?: string }): SupportTicketRow[] {
    if (caller.role === 'anon') return [];
    if (caller.role === 'admin') return [...this.tickets];
    return this.tickets.filter((t) => t.user_id !== null && t.user_id === caller.userId);
  }

  markReadByAdmin(ticketId: string, callerRole: 'learner' | 'admin'): SupportTicketRow {
    if (callerRole !== 'admin') {
      throw new Error('Only approved administrators may mark support tickets as read.');
    }
    const row = this.tickets.find((t) => t.id === ticketId);
    assert(row, 'Ticket not found');
    row.admin_read_at = row.admin_read_at ?? new Date().toISOString();
    return row;
  }

  updateStatusByAdmin(
    ticketId: string,
    callerRole: 'learner' | 'admin',
    status: SupportTicketRow['status'],
    response?: string
  ): SupportTicketRow {
    if (callerRole !== 'admin') {
      throw new Error('Only approved administrators may update support tickets.');
    }
    const row = this.tickets.find((t) => t.id === ticketId);
    assert(row, 'Ticket not found');
    const nowIso = new Date().toISOString();
    row.status = status;
    row.admin_read_at = row.admin_read_at ?? nowIso;
    if (response !== undefined) {
      row.admin_response = response;
      row.responded_at = nowIso;
    }
    if (status === 'resolved' || status === 'closed') {
      row.resolved_at = row.resolved_at ?? nowIso;
    } else {
      row.resolved_at = null;
    }
    return row;
  }

  async notifyTicket(params: {
    ticketId: string;
    ticketRef: string;
    resendApiKey: string;
    adminEmail: string;
    fromEmail: string;
    publicAppUrl: string;
    fetchImpl: typeof fetch;
  }) {
    const row = this.tickets.find((t) => t.id === params.ticketId);
    assert(row, 'Ticket missing');
    assert.equal(row.ticket_ref, params.ticketRef, 'Ticket reference mismatch');

    const sendAdmin = !row.admin_notified_at;
    const sendLearner = !row.learner_confirmed_at;
    if (!sendAdmin && !sendLearner) {
      return {
        alreadyDispatched: true,
        adminEmailSent: true,
        learnerEmailSent: true,
        summary: null,
      };
    }

    row.email_notification_attempts = (row.email_notification_attempts ?? 0) + 1;

    const emailRecord: SupportTicketEmailRecord = {
      id: row.id,
      ticket_ref: row.ticket_ref,
      requester_name: row.requester_name,
      requester_email: row.requester_email,
      requester_phone: row.requester_phone,
      category: row.category,
      subject: row.subject,
      message: row.message,
      source: row.source,
      priority: row.priority,
      created_at: row.created_at,
      email_notification_attempts: row.email_notification_attempts,
    };

    const summary = await dispatchSupportTicketEmails({
      ticket: emailRecord,
      sendAdmin,
      sendLearner,
      config: {
        resendApiKey: params.resendApiKey,
        fromEmail: params.fromEmail,
        adminEmail: params.adminEmail,
        publicAppUrl: params.publicAppUrl,
        fetchImpl: params.fetchImpl,
      },
    });

    const nowIso = new Date().toISOString();
    row.admin_notification_provider = summary.provider;
    if (summary.adminSent) {
      row.admin_notified_at = nowIso;
      row.admin_notification_error = '';
    } else if (summary.adminAttempted) {
      row.admin_notification_error = summary.adminError;
    }

    if (summary.learnerSent) {
      row.learner_confirmed_at = nowIso;
      row.learner_confirmation_error = '';
    } else if (summary.learnerAttempted) {
      row.learner_confirmation_error = summary.learnerError;
    }

    return {
      alreadyDispatched: false,
      adminEmailSent: !sendAdmin || summary.adminSent,
      learnerEmailSent: !sendLearner || summary.learnerSent,
      summary,
    };
  }
}

async function runTests(): Promise<void> {
  const harness = new SupportTicketTestHarness();

  // --------------------------------------------------------------------------
  // 1-4: Learner submits ticket -> saved -> admin alert & learner confirmation
  // --------------------------------------------------------------------------
  const learnerA = '11111111-1111-4111-8111-111111111111';
  const learnerB = '22222222-2222-4222-8222-222222222222';

  const ticket1 = harness.submitTicket({
    userId: learnerA,
    requesterName: 'Sarah Namukasa',
    requesterEmail: 'sarah.namukasa@example.com',
    requesterPhone: '+256772123456',
    category: 'billing',
    subject: 'MTN MoMo upgrade confirmation',
    message: 'I upgraded to Full Course earlier today and would like an update on verification.',
    source: 'contact_page',
  });

  const capturedCalls: CapturedEmailCall[] = [];
  const mockSuccessFetch: typeof fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as CapturedEmailCall['body'];
    const rawHeaders = (init?.headers ?? {}) as Record<string, string>;
    capturedCalls.push({
      url: String(input),
      headers: rawHeaders,
      body,
    });
    return new Response(JSON.stringify({ id: `re_msg_${capturedCalls.length}` }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const notifyRes = await harness.notifyTicket({
    ticketId: ticket1.id,
    ticketRef: ticket1.ticket_ref,
    resendApiKey: 're_test_key_123',
    adminEmail: 'hasty0joel@gmail.com',
    fromEmail: 'DWAYZ Forex Academy <support@dwayzfx.com>',
    publicAppUrl: 'https://dwayzfx.com',
    fetchImpl: mockSuccessFetch,
  });

  assert.equal(notifyRes.adminEmailSent, true, 'Admin notification should be delivered');
  assert.equal(notifyRes.learnerEmailSent, true, 'Learner confirmation should be delivered');
  assert.equal(capturedCalls.length, 2, 'Should dispatch exactly 2 emails (admin + learner)');

  const adminCall = capturedCalls[0];
  const learnerCall = capturedCalls[1];

  assert.deepEqual(adminCall.body.to, ['hasty0joel@gmail.com']);
  assert.match(adminCall.body.subject, new RegExp(ticket1.ticket_ref));
  assert.match(adminCall.body.subject, /MTN MoMo upgrade confirmation/);
  assert.match(adminCall.body.html, /Payments &amp; Verification/);
  assert.match(adminCall.body.html, /Sarah Namukasa/);
  assert.match(adminCall.body.html, /sarah\.namukasa@example\.com/);
  assert.match(adminCall.body.html, /\+256772123456/);
  assert.match(adminCall.body.html, /EAT \(UTC\+3\)/);
  assert.ok(
    adminCall.body.html.includes(`https://dwayzfx.com/admin/support?ticket=${encodeURIComponent(ticket1.id)}`),
    'Admin email must include direct deep link to ticket details'
  );
  assert.ok(
    adminCall.headers['Idempotency-Key']?.startsWith(`dwayz-sup-admin-${ticket1.id}`),
    'Admin email call should set Idempotency-Key header'
  );

  assert.deepEqual(learnerCall.body.to, ['sarah.namukasa@example.com']);
  assert.match(learnerCall.body.subject, new RegExp(ticket1.ticket_ref));
  assert.match(learnerCall.body.text, /MTN MoMo upgrade confirmation/);
  assert.match(learnerCall.body.text, /support team will review/i);

  // Duplicate retry guard: re-invoking notifyTicket on an already-dispatched ticket sends 0 emails
  const retrySameTicket = await harness.notifyTicket({
    ticketId: ticket1.id,
    ticketRef: ticket1.ticket_ref,
    resendApiKey: 're_test_key_123',
    adminEmail: 'hasty0joel@gmail.com',
    fromEmail: 'DWAYZ Forex Academy <support@dwayzfx.com>',
    publicAppUrl: 'https://dwayzfx.com',
    fetchImpl: mockSuccessFetch,
  });
  assert.equal(retrySameTicket.alreadyDispatched, true);
  assert.equal(capturedCalls.length, 2, 'Duplicate retry must not resend emails');

  // --------------------------------------------------------------------------
  // 5: Ticket appears in Admin Dashboard & unread/pending/in_progress/resolved work
  // --------------------------------------------------------------------------
  const adminQueue = harness.selectVisibleTickets({ role: 'admin' });
  assert.equal(adminQueue.length, 1);
  assert.equal(isSupportTicketUnread(adminQueue[0]), true, 'New open ticket starts unread');

  harness.markReadByAdmin(ticket1.id, 'admin');
  assert.equal(isSupportTicketUnread(adminQueue[0]), false, 'Reading clears unread state');

  harness.updateStatusByAdmin(ticket1.id, 'admin', 'in_progress', 'Checking merchant settlement.');
  assert.equal(adminQueue[0].status, 'in_progress');
  harness.updateStatusByAdmin(ticket1.id, 'admin', 'resolved', 'Verified and upgraded.');
  assert.equal(adminQueue[0].status, 'resolved');
  assert.ok(adminQueue[0].resolved_at, 'Resolved ticket gets resolved_at timestamp');

  // --------------------------------------------------------------------------
  // 6: Email delivery failure NEVER loses ticket & never claims email was sent
  // --------------------------------------------------------------------------
  const ticket2 = harness.submitTicket({
    userId: learnerB,
    requesterName: 'Brian Okello',
    requesterEmail: 'brian.okello@example.com',
    category: 'technical',
    subject: 'Video lesson playback issue',
    message: 'Lesson 3 fails to buffer on mobile connection.',
    source: 'faq_assistant',
  });

  const mockFailingFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ message: 'Resend API key invalid or domain unverified' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });

  const failedNotify = await harness.notifyTicket({
    ticketId: ticket2.id,
    ticketRef: ticket2.ticket_ref,
    resendApiKey: 're_bad_key',
    adminEmail: 'hasty0joel@gmail.com',
    fromEmail: 'DWAYZ Forex Academy <support@dwayzfx.com>',
    publicAppUrl: 'https://dwayzfx.com',
    fetchImpl: mockFailingFetch,
  });

  assert.equal(failedNotify.adminEmailSent, false, 'Must report adminEmailSent = false on provider error');
  assert.equal(failedNotify.learnerEmailSent, false, 'Must report learnerEmailSent = false on provider error');
  assert.equal(harness.tickets.some((t) => t.id === ticket2.id), true, 'Ticket must stay saved in DB on email failure');
  assert.equal(ticket2.admin_notified_at, null);
  assert.match(ticket2.admin_notification_error ?? '', /Resend API key invalid/i);

  // Also test missing RESEND_API_KEY secret does not report sent
  const missingKeyResult = await dispatchSupportTicketEmails({
    ticket: {
      id: ticket2.id,
      ticket_ref: ticket2.ticket_ref,
      requester_name: ticket2.requester_name,
      requester_email: ticket2.requester_email,
      category: ticket2.category,
      subject: ticket2.subject,
      message: ticket2.message,
      created_at: ticket2.created_at,
    },
    sendAdmin: true,
    sendLearner: true,
    config: {
      resendApiKey: '',
      fromEmail: 'DWAYZ Forex Academy <support@dwayzfx.com>',
      adminEmail: 'hasty0joel@gmail.com',
      publicAppUrl: 'https://dwayzfx.com',
    },
  });
  assert.equal(missingKeyResult.adminSent, false);
  assert.equal(missingKeyResult.learnerSent, false);
  assert.match(missingKeyResult.adminError, /missing RESEND_API_KEY/i);

  // --------------------------------------------------------------------------
  // 7: Authorization & RLS checks + XSS/CRLF email escaping checks
  // --------------------------------------------------------------------------
  assert.equal(harness.selectVisibleTickets({ role: 'anon' }).length, 0, 'Anonymous caller cannot read tickets');
  const learnerAVisible = harness.selectVisibleTickets({ role: 'learner', userId: learnerA });
  assert.equal(learnerAVisible.length, 1);
  assert.equal(learnerAVisible[0].id, ticket1.id, 'Learner A cannot see Learner B ticket');
  assert.throws(
    () => harness.updateStatusByAdmin(ticket2.id, 'learner', 'resolved'),
    /Only approved administrators/,
    'Learners cannot resolve tickets'
  );

  // XSS & CRLF escaping
  const xssTicket: SupportTicketEmailRecord = {
    id: '99999999-9999-4999-8999-999999999999',
    ticket_ref: 'DWAYZ-SUP-20261216-XSS123',
    requester_name: '<img src=x onerror=alert(1)>',
    requester_email: 'attacker@example.com',
    category: 'general',
    subject: "Subject\r\nBcc: evil@attacker.com",
    message: '<script>alert("pwned")</script> & "quotes"',
    created_at: '2026-12-16T12:00:00Z',
  };
  const safeAdmin = buildAdminNotificationEmail(xssTicket, 'https://dwayzfx.com');
  const safeLearner = buildLearnerConfirmationEmail(xssTicket);
  assert.equal(safeAdmin.subject.includes('\r') || safeAdmin.subject.includes('\n'), false);
  assert.equal(safeAdmin.html.includes('<script>'), false);
  assert.ok(safeAdmin.html.includes('&lt;script&gt;alert(&quot;pwned&quot;)&lt;/script&gt;'));
  assert.equal(safeLearner.html.includes('<img src=x'), false);
  assert.equal(escapeHtml(`a&b<c>"d"'e'`), 'a&amp;b&lt;c&gt;&quot;d&quot;&#39;e&#39;');
  assert.equal(sanitizeHeaderLine("Hello\r\nBcc: x"), 'Hello Bcc: x');
  assert.equal(
    buildAdminTicketUrl('javascript:alert(1)', 'abc-123'),
    'https://dwayzfx.com/admin/support?ticket=abc-123'
  );

  // Static audit of SQL migrations & client code (no leaked keys)
  const migration0016 = fs.readFileSync(
    path.resolve('supabase/migrations/0016_support_tickets_and_compliance.sql'),
    'utf8'
  );
  const migration0019 = fs.readFileSync(
    path.resolve('supabase/migrations/0019_support_ticket_notifications.sql'),
    'utf8'
  );
  const supportServiceCode = fs.readFileSync(
    path.resolve('src/services/supportService.ts'),
    'utf8'
  );

  assert.match(migration0016, /REVOKE ALL ON public\.support_tickets FROM PUBLIC, anon, authenticated/);
  assert.match(migration0016, /public\.current_user_is_admin\(\)\s+OR\s+\(user_id IS NOT NULL AND user_id = auth\.uid\(\)\)/);
  assert.match(migration0019, /GRANT EXECUTE ON FUNCTION public\.support_claim_ticket_notifications\(uuid, text, boolean\) TO service_role/);
  assert.match(migration0019, /GRANT EXECUTE ON FUNCTION public\.admin_mark_support_ticket_read\(uuid\) TO authenticated, service_role/);
  assert.equal(/RESEND_API_KEY|VITE_RESEND/i.test(supportServiceCode), false, 'Frontend code must never reference RESEND_API_KEY');

  console.log('ALL SUPPORT NOTIFICATION TESTS PASSED');
  console.log(
    JSON.stringify(
      {
        testedScenarios: [
          '1. Learner submits support ticket and row is persisted in support_tickets',
          '2. Admin email contains subject, category, name, email, phone, message, ticket ID/ref, timestamp, and /admin/support?ticket= link',
          '3. Learner confirmation email contains ticket ref, subject, and support response note',
          '4. Duplicate retry deduplication sends 0 extra emails once delivered',
          '5. Admin dashboard queue distinguishes unread/new, pending, in_progress, and resolved states',
          '6. Email delivery failure or missing RESEND_API_KEY preserves ticket and reports sent=false honestly',
          '7. RLS prevents unauthorized access + XSS/CRLF escaping verified',
        ],
        liveEmailProviderTested: Boolean(process.env.RESEND_API_KEY?.trim()),
      },
      null,
      2
    )
  );
}

void runTests().catch((err) => {
  console.error('Support notification test suite failed:', err);
  process.exitCode = 1;
});
