/**
 * DWAYZ Forex Academy — Support Ticket Email Templates & Resend Delivery Helpers
 *
 * Pure TypeScript/Fetch module shared between the `support-ticket-notify`
 * Supabase Edge Function and automated Node/tsx verification tests.
 */

export interface SupportTicketEmailRecord {
  id: string;
  ticket_ref: string;
  requester_name: string;
  requester_email: string;
  requester_phone?: string | null;
  category: string;
  subject: string;
  message: string;
  source?: string | null;
  priority?: string | null;
  created_at: string;
  email_notification_attempts?: number | null;
}

export interface EmailSendResult {
  ok: boolean;
  provider: 'resend';
  messageId: string;
  error: string;
}

export interface SupportEmailDispatchConfig {
  resendApiKey: string;
  fromEmail: string;
  adminEmail: string;
  publicAppUrl: string;
  fetchImpl?: typeof fetch;
}

export interface SupportEmailDispatchSummary {
  provider: 'resend';
  adminAttempted: boolean;
  adminSent: boolean;
  adminMessageId: string;
  adminError: string;
  learnerAttempted: boolean;
  learnerSent: boolean;
  learnerMessageId: string;
  learnerError: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  curriculum: 'Curriculum & Courses',
  billing: 'Payments & Verification',
  account: 'Account & Approval',
  technical: 'Technical Support',
  compliance: 'Compliance & Privacy',
  general: 'General Inquiry',
};

const SOURCE_LABELS: Record<string, string> = {
  contact_page: 'Contact Form',
  faq_assistant: 'FAQ Assistant',
  learner_portal: 'Learner Portal',
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeHeaderLine(value: string, maxLength = 200): string {
  return value
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function formatSupportCategory(category: string): string {
  const key = (category || 'general').trim().toLowerCase();
  return CATEGORY_LABELS[key] ?? 'General Inquiry';
}

export function formatSupportSource(source?: string | null): string {
  const key = (source || 'contact_page').trim().toLowerCase();
  return SOURCE_LABELS[key] ?? 'Contact Form';
}

export function buildAdminTicketUrl(publicAppUrl: string, ticketId: string): string {
  const fallbackBase = 'https://dwayzfx.com';
  const rawBase = (publicAppUrl || '').trim() || fallbackBase;
  let safeBase = fallbackBase;
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    ) {
      safeBase = parsed.origin;
    }
  } catch {
    safeBase = fallbackBase;
  }

  return `${safeBase}/admin/support?ticket=${encodeURIComponent(ticketId.trim())}`;
}

export function formatSubmissionTime(isoTimestamp: string): {
  eatFormatted: string;
  utcIso: string;
} {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return {
      eatFormatted: sanitizeHeaderLine(isoTimestamp || 'Unknown timestamp', 80),
      utcIso: sanitizeHeaderLine(isoTimestamp || '', 80),
    };
  }

  const eatFormatted = new Intl.DateTimeFormat('en-UG', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(parsed);

  return {
    eatFormatted: `${eatFormatted} EAT (UTC+3)`,
    utcIso: parsed.toISOString(),
  };
}

export function buildAdminNotificationEmail(
  ticket: SupportTicketEmailRecord,
  publicAppUrl: string
): {
  subject: string;
  replyTo: string;
  html: string;
  text: string;
  adminTicketUrl: string;
} {
  const ref = sanitizeHeaderLine(ticket.ticket_ref, 48);
  const rawSubject = sanitizeHeaderLine(ticket.subject, 160);
  const categoryLabel = formatSupportCategory(ticket.category);
  const sourceLabel = formatSupportSource(ticket.source);
  const priorityLabel = ticket.priority === 'high' ? 'High Priority' : 'Normal';
  const senderName = sanitizeHeaderLine(ticket.requester_name, 120);
  const senderEmail = sanitizeHeaderLine(ticket.requester_email, 180);
  const senderPhone = sanitizeHeaderLine(ticket.requester_phone ?? '', 40);
  const submissionTime = formatSubmissionTime(ticket.created_at);
  const adminTicketUrl = buildAdminTicketUrl(publicAppUrl, ticket.id);
  const escapedMessageHtml = escapeHtml(ticket.message).replace(/\r?\n/g, '<br />');

  const emailSubject = `[DWAYZ Support · ${ref}] ${rawSubject}`;

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#030B1C;font-family:Arial,Helvetica,sans-serif;color:#E2E8F0;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px;margin:0 auto;background-color:#07152B;border:1px solid #1E293B;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background-color:#030B1C;border-bottom:2px solid #F4BE2C;">
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#F4BE2C;">DWAYZ Forex Academy · Support Notification</p>
          <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;color:#FFFFFF;">New Support Ticket: ${escapeHtml(ref)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#CBD5E1;">
            A new support inquiry has been logged in Supabase and requires administrator review.
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background-color:#030B1C;border:1px solid #1E293B;border-radius:8px;">
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;width:150px;">Ticket ID</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;font-weight:700;color:#F4BE2C;">${escapeHtml(ref)} <span style="font-weight:400;color:#94A3B8;">(${escapeHtml(ticket.id)})</span></td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">Subject</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;font-weight:700;color:#FFFFFF;">${escapeHtml(ticket.subject)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">Category &amp; Priority</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;color:#E2E8F0;">${escapeHtml(categoryLabel)} · ${escapeHtml(priorityLabel)} (${escapeHtml(sourceLabel)})</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">Sender Name</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;color:#FFFFFF;">${escapeHtml(senderName)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">Sender Email</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;color:#E2E8F0;"><a href="mailto:${escapeHtml(senderEmail)}" style="color:#F4BE2C;text-decoration:none;">${escapeHtml(senderEmail)}</a></td>
            </tr>
            ${
              senderPhone
                ? `<tr>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">Phone / WhatsApp</td>
              <td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:13px;color:#E2E8F0;">${escapeHtml(senderPhone)}</td>
            </tr>`
                : ''
            }
            <tr>
              <td style="padding:10px 14px;font-size:12px;color:#94A3B8;">Submitted At</td>
              <td style="padding:10px 14px;font-size:13px;color:#E2E8F0;">${escapeHtml(submissionTime.eatFormatted)} (${escapeHtml(submissionTime.utcIso)})</td>
            </tr>
          </table>

          <div style="margin-top:18px;padding:14px 16px;background-color:#030B1C;border:1px solid #1E293B;border-radius:8px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#94A3B8;">Message</p>
            <p style="margin:0;font-size:13px;line-height:1.65;color:#E2E8F0;">${escapedMessageHtml}</p>
          </div>

          <div style="margin-top:22px;">
            <a href="${escapeHtml(adminTicketUrl)}" style="display:inline-block;padding:12px 20px;background-color:#F4BE2C;color:#030B1C;font-size:13px;font-weight:700;text-decoration:none;border-radius:8px;">
              Open Ticket in Admin Dashboard
            </a>
          </div>
          <p style="margin:12px 0 0;font-size:11px;line-height:1.5;color:#94A3B8;">
            Direct link: <a href="${escapeHtml(adminTicketUrl)}" style="color:#F4BE2C;">${escapeHtml(adminTicketUrl)}</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    `DWAYZ Forex Academy — New Support Ticket (${ref})`,
    '',
    `Ticket ID: ${ref} (${ticket.id})`,
    `Subject: ${rawSubject}`,
    `Category: ${categoryLabel} (${priorityLabel}, ${sourceLabel})`,
    `Sender Name: ${senderName}`,
    `Sender Email: ${senderEmail}`,
    ...(senderPhone ? [`Sender Phone: ${senderPhone}`] : []),
    `Submitted At: ${submissionTime.eatFormatted} (${submissionTime.utcIso})`,
    '',
    'Message:',
    ticket.message,
    '',
    `Open Ticket in Admin Dashboard: ${adminTicketUrl}`,
  ];

  return {
    subject: emailSubject,
    replyTo: senderEmail,
    html,
    text: textLines.join('\n'),
    adminTicketUrl,
  };
}

export function buildLearnerConfirmationEmail(ticket: SupportTicketEmailRecord): {
  subject: string;
  html: string;
  text: string;
} {
  const ref = sanitizeHeaderLine(ticket.ticket_ref, 48);
  const rawSubject = sanitizeHeaderLine(ticket.subject, 160);
  const categoryLabel = formatSupportCategory(ticket.category);
  const senderName = sanitizeHeaderLine(ticket.requester_name, 120);
  const submissionTime = formatSubmissionTime(ticket.created_at);

  const emailSubject = `[${ref}] Support Ticket Received — DWAYZ Forex Academy`;

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#F6F8FB;font-family:Arial,Helvetica,sans-serif;color:#030B1C;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background-color:#030B1C;border-bottom:2px solid #F4BE2C;">
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#F4BE2C;">DWAYZ Forex Academy</p>
          <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;color:#FFFFFF;">We Received Your Support Ticket</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
            Hello <strong>${escapeHtml(senderName)}</strong>,
          </p>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
            Thank you for contacting DWAYZ Forex Academy. Your support ticket has been logged in our system and our support team will review your inquiry and respond as soon as possible (target SLA: under 24 business hours, Monday–Saturday 08:30–18:00 EAT).
          </p>

          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#64748B;width:150px;">Ticket Reference</td>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:14px;font-weight:700;color:#030B1C;">${escapeHtml(ref)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#64748B;">Subject</td>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:600;color:#030B1C;">${escapeHtml(ticket.subject)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#64748B;">Category</td>
              <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#334155;">${escapeHtml(categoryLabel)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:12px;color:#64748B;">Submitted At</td>
              <td style="padding:10px 14px;font-size:13px;color:#334155;">${escapeHtml(submissionTime.eatFormatted)}</td>
            </tr>
          </table>

          <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#64748B;">
            Please keep your ticket reference <strong>${escapeHtml(ref)}</strong> handy if you follow up with our desk.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hello ${senderName},`,
    '',
    'Thank you for contacting DWAYZ Forex Academy. Your support ticket has been received and logged.',
    'Our support team will review your request and respond within 24 business hours (Monday-Saturday, 08:30-18:00 EAT).',
    '',
    `Ticket Reference: ${ref}`,
    `Subject: ${rawSubject}`,
    `Category: ${categoryLabel}`,
    `Submitted At: ${submissionTime.eatFormatted}`,
    '',
    'Please keep your ticket reference for future follow-up.',
    '',
    'DWAYZ Forex Academy Support Desk',
  ].join('\n');

  return {
    subject: emailSubject,
    html,
    text,
  };
}

export async function sendResendEmail(params: {
  apiKey: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<EmailSendResult> {
  const apiKey = params.apiKey.trim();
  const from = params.from.trim();
  const to = params.to.map((addr) => sanitizeHeaderLine(addr, 180)).filter(Boolean);

  if (!apiKey) {
    return {
      ok: false,
      provider: 'resend',
      messageId: '',
      error: 'Email delivery is not configured (missing RESEND_API_KEY secret).',
    };
  }
  if (!from) {
    return {
      ok: false,
      provider: 'resend',
      messageId: '',
      error: 'Email sender address is not configured (missing SUPPORT_FROM_EMAIL).',
    };
  }
  if (to.length === 0) {
    return {
      ok: false,
      provider: 'resend',
      messageId: '',
      error: 'Recipient email address is missing.',
    };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (params.idempotencyKey) {
    headers['Idempotency-Key'] = params.idempotencyKey;
  }

  const payload: Record<string, unknown> = {
    from,
    to,
    subject: sanitizeHeaderLine(params.subject, 220),
    html: params.html,
    text: params.text,
  };
  if (params.replyTo) {
    payload.reply_to = sanitizeHeaderLine(params.replyTo, 180);
  }

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const response = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const parsed = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
      error?: string;
    } | null;

    if (!response.ok || !parsed?.id) {
      const detail =
        parsed?.message ||
        parsed?.error ||
        `Email provider rejected delivery (HTTP ${response.status}).`;
      return {
        ok: false,
        provider: 'resend',
        messageId: '',
        error: detail.slice(0, 450),
      };
    }

    return {
      ok: true,
      provider: 'resend',
      messageId: parsed.id,
      error: '',
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'resend',
      messageId: '',
      error:
        err instanceof Error
          ? err.message.slice(0, 450)
          : 'Network failure contacting email provider.',
    };
  }
}

export async function dispatchSupportTicketEmails(params: {
  ticket: SupportTicketEmailRecord;
  sendAdmin: boolean;
  sendLearner: boolean;
  config: SupportEmailDispatchConfig;
}): Promise<SupportEmailDispatchSummary> {
  const { ticket, sendAdmin, sendLearner, config } = params;
  const attemptNum = Math.max(1, Number(ticket.email_notification_attempts ?? 1));

  let adminResult: EmailSendResult = {
    ok: false,
    provider: 'resend',
    messageId: '',
    error: '',
  };
  if (sendAdmin) {
    const adminRecipients = config.adminEmail
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const adminEmail = buildAdminNotificationEmail(ticket, config.publicAppUrl);
    adminResult = await sendResendEmail({
      apiKey: config.resendApiKey,
      from: config.fromEmail,
      to: adminRecipients,
      subject: adminEmail.subject,
      html: adminEmail.html,
      text: adminEmail.text,
      replyTo: adminEmail.replyTo,
      idempotencyKey: `dwayz-sup-admin-${ticket.id}-a${attemptNum}`,
      fetchImpl: config.fetchImpl,
    });
  }

  let learnerResult: EmailSendResult = {
    ok: false,
    provider: 'resend',
    messageId: '',
    error: '',
  };
  if (sendLearner) {
    const learnerEmail = buildLearnerConfirmationEmail(ticket);
    learnerResult = await sendResendEmail({
      apiKey: config.resendApiKey,
      from: config.fromEmail,
      to: [ticket.requester_email],
      subject: learnerEmail.subject,
      html: learnerEmail.html,
      text: learnerEmail.text,
      replyTo: config.adminEmail.split(',')[0]?.trim() || undefined,
      idempotencyKey: `dwayz-sup-learner-${ticket.id}-a${attemptNum}`,
      fetchImpl: config.fetchImpl,
    });
  }

  return {
    provider: 'resend',
    adminAttempted: sendAdmin,
    adminSent: sendAdmin ? adminResult.ok : false,
    adminMessageId: adminResult.messageId,
    adminError: sendAdmin ? adminResult.error : '',
    learnerAttempted: sendLearner,
    learnerSent: sendLearner ? learnerResult.ok : false,
    learnerMessageId: learnerResult.messageId,
    learnerError: sendLearner ? learnerResult.error : '',
  };
}
