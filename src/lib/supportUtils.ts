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
  admin_read_at?: string | null;
  admin_notified_at?: string | null;
  admin_notification_provider?: string;
  admin_notification_error?: string;
  learner_confirmed_at?: string | null;
  learner_confirmation_error?: string;
  email_notification_attempts?: number;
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

export function isSupportTicketUnread(ticket: SupportTicketRow): boolean {
  return (
    !ticket.admin_read_at &&
    (ticket.status === 'open' || ticket.status === 'in_progress')
  );
}
