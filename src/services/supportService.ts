import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';

export type SupportTicketCategory =
  | 'curriculum'
  | 'billing'
  | 'technical'
  | 'account'
  | 'compliance'
  | 'general';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportTicketPriority = 'normal' | 'high';
export type SupportTicketSource = 'contact_page' | 'faq_assistant' | 'learner_portal';

export interface SupportTicketRow {
  id: string;
  ticket_ref: string;
  user_id: string | null;
  requester_name: string;
  requester_email: string;
  requester_phone: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  source: SupportTicketSource;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  admin_response: string;
  responded_by: string | null;
  responded_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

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
}

export const SUPPORT_CATEGORY_OPTIONS: {
  value: SupportTicketCategory;
  label: string;
}[] = [
  { value: 'curriculum', label: 'Curriculum & Courses' },
  { value: 'billing', label: 'Payments & Verification' },
  { value: 'account', label: 'Account & Approval' },
  { value: 'technical', label: 'Technical Support' },
  { value: 'compliance', label: 'Compliance & Privacy' },
  { value: 'general', label: 'General Inquiry' },
];

export function formatSupportCategoryLabel(category: SupportTicketCategory): string {
  return (
    SUPPORT_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    'General Inquiry'
  );
}

function mapSupportDbError(error: { message?: string; code?: string } | null, fallback: string): Error {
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

  return data as SubmitSupportTicketResult;
}

export async function fetchAdminSupportTickets(): Promise<SupportTicketRow[]> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase environment variables are not configured.');
  }
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is unavailable.');
  }

  const { data, error } = await client
    .from('support_tickets')
    .select(
      'id, ticket_ref, user_id, requester_name, requester_email, requester_phone, category, subject, message, source, status, priority, admin_response, responded_by, responded_at, resolved_at, created_at, updated_at'
    )
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    throw mapSupportDbError(error, 'Failed to load support tickets.');
  }

  return (data ?? []) as SupportTicketRow[];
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
