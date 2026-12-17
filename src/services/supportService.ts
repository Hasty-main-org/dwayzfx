import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';
import {
  formatSupportCategoryLabel,
  isSupportTicketUnread,
  SUPPORT_CATEGORY_OPTIONS,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketRow,
  SupportTicketSource,
  SupportTicketStatus,
} from '../lib/supportUtils';

export {
  formatSupportCategoryLabel,
  isSupportTicketUnread,
  SUPPORT_CATEGORY_OPTIONS,
};
export type {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketRow,
  SupportTicketSource,
  SupportTicketStatus,
};

export interface SubmitSupportTicketInput {
  requesterName: string;
  requesterEmail: string;
  requesterPhone?: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  source?: SupportTicketSource;
}

export interface SubmitSupportTicketResult {
  ok: true;
  id: string;
  ticket_ref: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  category: SupportTicketCategory;
  created_at: string;
  adminEmailSent: boolean;
  learnerEmailSent: boolean;
  notificationError?: string;
}

export interface SupportNotificationDispatchResponse {
  ok: boolean;
  alreadyDispatched?: boolean;
  provider?: string;
  adminEmailSent: boolean;
  learnerEmailSent: boolean;
  adminError?: string;
  learnerError?: string;
  error?: string;
}

const BASE_SUPPORT_TICKET_COLUMNS =
  'id, ticket_ref, user_id, requester_name, requester_email, requester_phone, category, subject, message, source, status, priority, admin_response, responded_by, responded_at, resolved_at, created_at, updated_at';

const EXTENDED_SUPPORT_TICKET_COLUMNS = `${BASE_SUPPORT_TICKET_COLUMNS}, admin_read_at, admin_notified_at, admin_notification_provider, admin_notification_error, learner_confirmed_at, learner_confirmation_error, email_notification_attempts`;

function isMissingNotificationSchemaError(
  error: { message?: string; code?: string } | null
): boolean {
  const raw = error?.message ?? '';
  const code = error?.code ?? '';
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST202' ||
    code === '42883' ||
    /admin_read_at|admin_notified_at|learner_confirmed_at|admin_mark_support_ticket_read/i.test(
      raw
    )
  );
}

function mapSupportDbError(
  error: { message?: string; code?: string } | null,
  fallback: string
): Error {
  const raw = error?.message ?? '';
  const code = error?.code ?? '';
  if (
    code === 'PGRST202' ||
    code === '42883' ||
    code === '42P01' ||
    /does not exist|could not find the function/i.test(raw)
  ) {
    return new Error(
      'Support ticketing database schema is not yet applied (migration 0016_support_tickets_and_compliance.sql).'
    );
  }
  return new Error(raw || fallback);
}

export async function submitSupportTicket(
  input: SubmitSupportTicketInput
): Promise<SubmitSupportTicketResult> {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Support service is unavailable because Supabase environment variables are not configured.'
    );
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is unavailable.');
  }

  // 1. Persist ticket in Supabase first so email failures never lose ticket records.
  const { data, error } = await client.rpc('submit_support_ticket', {
    p_requester_name: input.requesterName.trim(),
    p_requester_email: input.requesterEmail.trim(),
    p_subject: input.subject.trim(),
    p_message: input.message.trim(),
    p_category: input.category,
    p_requester_phone: input.requesterPhone?.trim() ?? '',
    p_source: input.source ?? 'contact_page',
  });

  if (error) {
    throw mapSupportDbError(error, 'Unable to submit support ticket. Please try again.');
  }

  const saved = data as Omit<
    SubmitSupportTicketResult,
    'adminEmailSent' | 'learnerEmailSent' | 'notificationError'
  >;

  // 2. Trigger server-side Edge Function for admin alert + learner confirmation emails.
  // Never claim an email was sent unless the server function confirms delivery.
  let adminEmailSent = false;
  let learnerEmailSent = false;
  let notificationError: string | undefined;

  try {
    const { data: fnData, error: fnError } = await client.functions.invoke(
      'support-ticket-notify',
      {
        body: {
          ticketId: saved.id,
          ticketRef: saved.ticket_ref,
        },
      }
    );

    if (fnError) {
      notificationError =
        fnError.message || 'Email notification service is currently unavailable.';
    } else if (fnData && typeof fnData === 'object') {
      const parsed = fnData as Partial<SupportNotificationDispatchResponse>;
      adminEmailSent = parsed.adminEmailSent === true;
      learnerEmailSent = parsed.learnerEmailSent === true;
      if (!adminEmailSent || !learnerEmailSent) {
        notificationError =
          parsed.error ||
          parsed.learnerError ||
          parsed.adminError ||
          'Confirmation email could not be delivered.';
      }
    } else {
      notificationError = 'Email notification response was incomplete.';
    }
  } catch (err) {
    notificationError =
      err instanceof Error
        ? err.message
        : 'Email notification service is currently unavailable.';
  }

  return {
    ...saved,
    adminEmailSent,
    learnerEmailSent,
    notificationError,
  };
}

export async function fetchAdminSupportTickets(): Promise<SupportTicketRow[]> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase environment variables are not configured.');
  }
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is unavailable.');
  }

  const extended = await client
    .from('support_tickets')
    .select(EXTENDED_SUPPORT_TICKET_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(200);

  if (!extended.error) {
    return (extended.data ?? []) as SupportTicketRow[];
  }

  if (isMissingNotificationSchemaError(extended.error)) {
    const fallback = await client
      .from('support_tickets')
      .select(BASE_SUPPORT_TICKET_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(200);

    if (!fallback.error) {
      return (fallback.data ?? []) as SupportTicketRow[];
    }
    throw mapSupportDbError(fallback.error, 'Failed to load support tickets.');
  }

  throw mapSupportDbError(extended.error, 'Failed to load support tickets.');
}

export async function adminMarkSupportTicketRead(
  ticketId: string
): Promise<SupportTicketRow | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client.rpc('admin_mark_support_ticket_read', {
    p_ticket_id: ticketId,
  });

  if (error) {
    if (isMissingNotificationSchemaError(error)) {
      return null;
    }
    throw mapSupportDbError(error, 'Failed to mark support ticket as read.');
  }

  return (data as SupportTicketRow) ?? null;
}

export async function adminRetrySupportTicketNotifications(
  ticketId: string
): Promise<SupportNotificationDispatchResponse> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is unavailable.');
  }

  const { data, error } = await client.functions.invoke('support-ticket-notify', {
    body: {
      ticketId,
      retry: true,
    },
  });

  if (error) {
    throw new Error(error.message || 'Unable to reach notification service.');
  }

  const parsed = (data ?? {}) as Partial<SupportNotificationDispatchResponse>;
  return {
    ok: parsed.ok === true,
    alreadyDispatched: parsed.alreadyDispatched === true,
    provider: parsed.provider,
    adminEmailSent: parsed.adminEmailSent === true,
    learnerEmailSent: parsed.learnerEmailSent === true,
    adminError: parsed.adminError ?? parsed.error ?? '',
    learnerError: parsed.learnerError ?? parsed.error ?? '',
    error: parsed.error,
  };
}

export async function adminUpdateSupportTicket(input: {
  ticketId: string;
  status: SupportTicketStatus;
  priority?: SupportTicketPriority;
  adminResponse?: string;
}): Promise<SupportTicketRow> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is unavailable.');
  }

  const { data, error } = await client.rpc('admin_update_support_ticket', {
    p_ticket_id: input.ticketId,
    p_status: input.status,
    p_priority: input.priority ?? null,
    p_admin_response: input.adminResponse !== undefined ? input.adminResponse.trim() : null,
  });

  if (error) {
    throw mapSupportDbError(error, 'Failed to update support ticket.');
  }

  return data as SupportTicketRow;
}
