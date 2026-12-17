import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Mail,
  MailCheck,
  MailWarning,
  Phone,
  RefreshCw,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import {
  adminMarkSupportTicketRead,
  adminRetrySupportTicketNotifications,
  adminUpdateSupportTicket,
  formatSupportCategoryLabel,
  isSupportTicketUnread,
  SUPPORT_CATEGORY_OPTIONS,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketRow,
  SupportTicketStatus,
} from '../../services/supportService';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminSupportSectionProps {
  tickets: SupportTicketRow[];
  initialTicketId?: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void | Promise<void>;
  onTicketUpdated?: (ticket: SupportTicketRow) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type SupportStatusFilter = 'all' | 'unread' | SupportTicketStatus;

const STATUS_FILTERS: { value: SupportStatusFilter; label: string }[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'unread', label: 'Unread / New' },
  { value: 'open', label: 'Pending (Open)' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

function renderStatusLabel(status: SupportTicketStatus): React.ReactNode {
  if (status === 'resolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Resolved</span>
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>In Progress</span>
      </span>
    );
  }
  if (status === 'closed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8]">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Closed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4BE2C]">
      <LifeBuoy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
}

function formatSourceLabel(source: SupportTicketRow['source']): string {
  if (source === 'faq_assistant') return 'FAQ Assistant';
  if (source === 'learner_portal') return 'Learner Portal';
  return 'Contact Form';
}

export const AdminSupportSection: React.FC<AdminSupportSectionProps> = ({
  tickets,
  initialTicketId,
  isLoading,
  error,
  onRefresh,
  onTicketUpdated,
  onNotify,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<SupportStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SupportTicketCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialTicketId ?? null);

  const [editStatus, setEditStatus] = useState<SupportTicketStatus>('open');
  const [editPriority, setEditPriority] = useState<SupportTicketPriority>('normal');
  const [editResponse, setEditResponse] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isRetryingEmail, setIsRetryingEmail] = useState(false);
  const readAttemptedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!initialTicketId) return;
    setSelectedId(initialTicketId);
    setStatusFilter('all');
    setCategoryFilter('all');
    setSearchTerm('');
  }, [initialTicketId]);

  const filteredTickets = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'unread' && !isSupportTicketUnread(t)) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'unread' &&
        t.status !== statusFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        t.ticket_ref.toLowerCase().includes(query) ||
        t.requester_name.toLowerCase().includes(query) ||
        t.requester_email.toLowerCase().includes(query) ||
        t.subject.toLowerCase().includes(query)
      );
    });
  }, [tickets, searchTerm, statusFilter, categoryFilter]);

  const selectedTicket = useMemo(() => {
    if (filteredTickets.length === 0) return null;
    return filteredTickets.find((t) => t.id === selectedId) ?? filteredTickets[0];
  }, [filteredTickets, selectedId]);

  useEffect(() => {
    if (!selectedTicket) return;
    setEditStatus(selectedTicket.status);
    setEditPriority(selectedTicket.priority);
    setEditResponse(selectedTicket.admin_response ?? '');
  }, [selectedTicket]);

  // Automatically mark a ticket as read when an admin explicitly opens/inspects it
  // (or arrives via a deep link), keeping initial unselected queue items clearly marked Unread.
  const markTicketAsRead = async (ticket: SupportTicketRow) => {
    if (!isSupportTicketUnread(ticket)) return;
    if (readAttemptedIdsRef.current.has(ticket.id)) return;
    readAttemptedIdsRef.current.add(ticket.id);
    try {
      const updated = await adminMarkSupportTicketRead(ticket.id);
      if (updated) {
        onTicketUpdated?.(updated);
      }
    } catch {
      readAttemptedIdsRef.current.delete(ticket.id);
    }
  };

  useEffect(() => {
    if (!initialTicketId || !selectedTicket) return;
    if (selectedTicket.id === initialTicketId && isSupportTicketUnread(selectedTicket)) {
      void markTicketAsRead(selectedTicket);
    }
  }, [initialTicketId, selectedTicket]);

  const counts = useMemo(() => {
    let unread = 0;
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const t of tickets) {
      if (isSupportTicketUnread(t)) unread += 1;
      if (t.status === 'open') open += 1;
      if (t.status === 'in_progress') inProgress += 1;
      if (t.status === 'resolved' || t.status === 'closed') resolved += 1;
    }
    return { unread, open, inProgress, resolved };
  }, [tickets]);

  const handleSelectTicket = (ticket: SupportTicketRow) => {
    setSelectedId(ticket.id);
    void markTicketAsRead(ticket);
  };

  const handleSaveUpdate = async (overrideStatus?: SupportTicketStatus) => {
    if (!selectedTicket || isSaving) return;
    const nextStatus = overrideStatus ?? editStatus;
    setIsSaving(true);
    try {
      const updated = await adminUpdateSupportTicket({
        ticketId: selectedTicket.id,
        status: nextStatus,
        priority: editPriority,
        adminResponse: editResponse,
      });
      setEditStatus(nextStatus);
      onTicketUpdated?.(updated);
      onNotify(
        'success',
        `Updated ticket ${selectedTicket.ticket_ref} (${nextStatus.replace('_', ' ')}).`
      );
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update support ticket.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRetryNotifications = async () => {
    if (!selectedTicket || isRetryingEmail) return;
    setIsRetryingEmail(true);
    try {
      const res = await adminRetrySupportTicketNotifications(selectedTicket.id);
      if (res.ok) {
        onNotify(
          'success',
          `Email notifications delivered for ${selectedTicket.ticket_ref}.`
        );
      } else {
        const detail = res.adminError || res.learnerError || res.error || 'Email delivery failed.';
        onNotify('error', detail);
      }
      await onRefresh();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to retry email notifications.'
      );
    } finally {
      setIsRetryingEmail(false);
    }
  };

  const hasEmailAudit =
    selectedTicket &&
    ('admin_notified_at' in selectedTicket || 'learner_confirmed_at' in selectedTicket);
  const needsEmailRetry =
    selectedTicket &&
    hasEmailAudit &&
    (!selectedTicket.admin_notified_at || !selectedTicket.learner_confirmed_at);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Operations"
        title="Customer Support Tickets"
        description="Track, prioritize, and resolve inquiries escalated from the Contact desk and FAQ assistant."
        actions={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Queue</span>
          </button>
        }
      />

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-4">
          <p className="text-xs font-medium text-[#94A3B8]">Unread / New</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F4BE2C]">
            {counts.unread}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-4">
          <p className="text-xs font-medium text-[#94A3B8]">Pending (Open)</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-orange-300">
            {counts.open}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-4">
          <p className="text-xs font-medium text-[#94A3B8]">In Progress</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-sky-300">
            {counts.inProgress}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-4">
          <p className="text-xs font-medium text-[#94A3B8]">Resolved / Closed</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-300">
            {counts.resolved}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#07152B] p-4 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by ticket ref (DWAYZ-SUP-...), name, email, or subject"
            aria-label="Search support tickets"
            className="h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] pl-10 pr-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SupportStatusFilter)}
            aria-label="Filter tickets by status"
            className="h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all' | SupportTicketCategory)
            }
            aria-label="Filter tickets by category"
            className="h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue List + Detail Inspector */}
      {isLoading && tickets.length === 0 ? (
        <AdminLoadingRows rows={4} message="Loading customer support queue..." />
      ) : filteredTickets.length === 0 ? (
        <AdminEmptyState
          title="No Support Tickets Match"
          description="No inquiries match your current search or status filters. Adjust filters or check back as visitors submit tickets."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Queue */}
          <div className="xl:col-span-7 overflow-hidden rounded-xl border border-white/10 bg-[#07152B]">
            <div className="divide-y divide-white/10">
              {filteredTickets.map((ticket) => {
                const isSelected = selectedTicket?.id === ticket.id;
                const isUnread = isSupportTicketUnread(ticket);
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => handleSelectTicket(ticket)}
                    className={`flex w-full flex-col gap-2 border-l-4 px-5 py-4 text-left transition-colors cursor-pointer ${
                      isUnread ? 'border-l-[#F4BE2C]' : 'border-l-transparent'
                    } ${
                      isSelected
                        ? 'bg-[#0B1B36]'
                        : isUnread
                          ? 'bg-[#F4BE2C]/[0.05] hover:bg-[#F4BE2C]/[0.09]'
                          : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-xs font-bold text-[#F4BE2C]">
                          {ticket.ticket_ref}
                        </span>
                        {isUnread && (
                          <span className="inline-flex items-center gap-1 rounded border border-[#F4BE2C]/50 bg-[#F4BE2C]/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#F4BE2C] uppercase">
                            <Bell className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span>New</span>
                          </span>
                        )}
                        {ticket.priority === 'high' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-300">
                            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>High</span>
                          </span>
                        )}
                      </div>
                      {renderStatusLabel(ticket.status)}
                    </div>

                    <p
                      className={`truncate text-sm ${
                        isUnread ? 'font-bold text-white' : 'font-semibold text-white/90'
                      }`}
                    >
                      {ticket.subject}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                      <span className="truncate">
                        {ticket.requester_name} · {ticket.requester_email}
                      </span>
                      <span className="font-mono-tabular shrink-0">
                        {formatAdminDateTime(ticket.created_at)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Inspector */}
          {selectedTicket && (
            <div className="xl:col-span-5 rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-5 h-fit">
              <div className="border-b border-white/10 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-[#F4BE2C]">
                      {selectedTicket.ticket_ref}
                    </span>
                    {isSupportTicketUnread(selectedTicket) && (
                      <button
                        type="button"
                        onClick={() => void markTicketAsRead(selectedTicket)}
                        className="rounded border border-[#F4BE2C]/50 bg-[#F4BE2C]/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#F4BE2C] uppercase hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                  {renderStatusLabel(selectedTicket.status)}
                </div>
                <h2 className="mt-2 text-lg font-bold text-white">
                  {selectedTicket.subject}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                  <span>{formatSupportCategoryLabel(selectedTicket.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatSourceLabel(selectedTicket.source)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {formatAdminDateTime(selectedTicket.created_at)}
                  </span>
                </div>
              </div>

              {/* Requester Contact */}
              <div className="space-y-2 rounded-lg border border-white/10 bg-[#030B1C] p-4 text-xs">
                <p className="font-semibold text-white">{selectedTicket.requester_name}</p>
                <div className="flex items-center gap-2 text-[#CBD5E1]">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                  <a
                    href={`mailto:${selectedTicket.requester_email}?subject=${encodeURIComponent(
                      `Re: [${selectedTicket.ticket_ref}] ${selectedTicket.subject}`
                    )}`}
                    className="truncate hover:text-[#F4BE2C] hover:underline"
                  >
                    {selectedTicket.requester_email}
                  </a>
                </div>
                {selectedTicket.requester_phone && (
                  <div className="flex items-center gap-2 text-[#CBD5E1]">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                    <span className="font-mono-tabular">{selectedTicket.requester_phone}</span>
                  </div>
                )}
              </div>

              {/* Message */}
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                  Requester Message
                </p>
                <div className="mt-2 whitespace-pre-wrap rounded-lg border border-white/10 bg-[#030B1C] p-4 text-xs leading-relaxed text-[#E2E8F0]">
                  {selectedTicket.message}
                </div>
              </div>

              {/* Email Notification Audit */}
              {hasEmailAudit && (
                <div className="space-y-2 rounded-lg border border-white/10 bg-[#030B1C] p-4 text-xs">
                  <p className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                    Email Notification Status
                  </p>
                  <div className="flex items-start gap-2">
                    {selectedTicket.admin_notified_at ? (
                      <MailCheck
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <MailWarning
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[#E2E8F0]">
                        Admin Alert:{' '}
                        <span className="font-semibold">
                          {selectedTicket.admin_notified_at
                            ? `Sent (${formatAdminDateTime(selectedTicket.admin_notified_at)})`
                            : 'Not delivered'}
                        </span>
                      </p>
                      {!selectedTicket.admin_notified_at &&
                        selectedTicket.admin_notification_error && (
                          <p className="mt-0.5 text-[11px] text-amber-200">
                            {selectedTicket.admin_notification_error}
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    {selectedTicket.learner_confirmed_at ? (
                      <MailCheck
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <MailWarning
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[#E2E8F0]">
                        Learner Confirmation:{' '}
                        <span className="font-semibold">
                          {selectedTicket.learner_confirmed_at
                            ? `Sent (${formatAdminDateTime(selectedTicket.learner_confirmed_at)})`
                            : 'Not delivered'}
                        </span>
                      </p>
                      {!selectedTicket.learner_confirmed_at &&
                        selectedTicket.learner_confirmation_error && (
                          <p className="mt-0.5 text-[11px] text-amber-200">
                            {selectedTicket.learner_confirmation_error}
                          </p>
                        )}
                    </div>
                  </div>

                  {needsEmailRetry && (
                    <button
                      type="button"
                      disabled={isRetryingEmail}
                      onClick={() => void handleRetryNotifications()}
                      className="mt-1 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/45 bg-[#07152B] px-3 py-1.5 text-[11px] font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${isRetryingEmail ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isRetryingEmail ? 'Sending...' : 'Retry Undelivered Email'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Admin Update Controls */}
              <div className="space-y-4 border-t border-white/10 pt-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-ticket-status"
                      className="block text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase"
                    >
                      Ticket Status
                    </label>
                    <select
                      id="admin-ticket-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as SupportTicketStatus)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                    >
                      <option value="open">Pending (Open)</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-ticket-priority"
                      className="block text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase"
                    >
                      Priority
                    </label>
                    <select
                      id="admin-ticket-priority"
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as SupportTicketPriority)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-ticket-response"
                    className="block text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase"
                  >
                    Resolution / Admin Response Note
                  </label>
                  <textarea
                    id="admin-ticket-response"
                    rows={4}
                    value={editResponse}
                    onChange={(e) => setEditResponse(e.target.value)}
                    placeholder="Record actions taken, verification details, or reply sent to learner..."
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#030B1C] p-3 text-xs leading-relaxed text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveUpdate()}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSaving ? 'Saving...' : 'Save Ticket Update'}</span>
                  </button>

                  {selectedTicket.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveUpdate('resolved')}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-600 hover:text-white disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>

                {selectedTicket.responded_at && (
                  <p className="font-mono-tabular text-[11px] text-[#94A3B8]">
                    Last updated by admin: {formatAdminDateTime(selectedTicket.responded_at)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
