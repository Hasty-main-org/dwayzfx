import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminProfileRow,
  reviewLearnerProfile,
} from '../../services/adminService';
import { ApprovalStatus } from '../../types';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  ApprovalStatusIndicator,
  formatAdminDate,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminRegistrationSectionProps {
  learners: AdminProfileRow[];
  pendingLearners: AdminProfileRow[];
  adminProfiles: AdminProfileRow[];
  courses: AdminCourseRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

type QueueTab = 'pending' | 'approved' | 'rejected' | 'suspended' | 'all';

const PAGE_SIZE = 10;

export const AdminRegistrationSection: React.FC<AdminRegistrationSectionProps> = ({
  learners,
  pendingLearners,
  adminProfiles,
  courses,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [activeTab, setActiveTab] = useState<QueueTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedLearner, setSelectedLearner] = useState<AdminProfileRow | null>(null);

  const reviewerMap = useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const a of adminProfiles) map.set(a.id, a);
    return map;
  }, [adminProfiles]);

  const trackOptions = useMemo(() => {
    const set = new Set<string>(['Free Course', 'Psychological Part', 'Full Course']);
    for (const c of courses) {
      if (!c.is_archived) set.add(c.title);
    }
    return Array.from(set);
  }, [courses]);

  const counts = useMemo(
    () => ({
      pending: pendingLearners.length,
      approved: learners.filter((l) => l.approval_status === 'approved').length,
      rejected: learners.filter((l) => l.approval_status === 'rejected').length,
      suspended: learners.filter((l) => l.approval_status === 'suspended').length,
      all: learners.length,
    }),
    [learners, pendingLearners]
  );

  const sourceList = useMemo(() => {
    if (activeTab === 'pending') return pendingLearners;
    if (activeTab === 'all') return learners;
    return learners.filter((l) => l.approval_status === activeTab);
  }, [activeTab, learners, pendingLearners]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sourceList;
    return sourceList.filter(
      (l) =>
        l.full_name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.enrolled_track ?? '').toLowerCase().includes(q)
    );
  }, [sourceList, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = filteredList.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const openReviewModal = (
    learner: AdminProfileRow,
    targetStatus: ApprovalStatus
  ) => {
    const isApprove = targetStatus === 'approved';
    const isReject = targetStatus === 'rejected';
    const isSuspend = targetStatus === 'suspended';

    onRequestConfirm({
      title: isApprove
        ? `Approve ${learner.full_name}`
        : isReject
          ? `Reject ${learner.full_name}`
          : `Suspend ${learner.full_name}`,
      description: isApprove
        ? `Approving ${learner.email} grants LMS portal access for authorized curriculum and private academy discussions. PostgreSQL records your administrator ID and review timestamp.`
        : isReject
          ? `Rejecting ${learner.email} blocks LMS lessons, private resources, and community chat while preserving their database profile record.`
          : `Suspending ${learner.email} immediately revokes LMS access while preserving historical enrollments and lesson progress.`,
      confirmLabel: isApprove
        ? 'Confirm Approval'
        : isReject
          ? 'Confirm Rejection'
          : 'Confirm Suspension',
      tone: isApprove ? 'gold' : 'danger',
      showReasonField: true,
      requireReason: isReject || isSuspend,
      reasonLabel: isApprove ? 'Approval Note' : isReject ? 'Rejection Reason' : 'Suspension Reason',
      reasonPlaceholder: isApprove
        ? 'Optional onboarding note...'
        : 'Document why this account is being restricted...',
      initialReason: learner.status_reason ?? '',
      showTrackField: isApprove,
      initialTrack: learner.enrolled_track ?? '',
      trackOptions,
      onConfirm: async ({ reason, enrolledTrack }) => {
        const updated = await reviewLearnerProfile({
          profileId: learner.id,
          approvalStatus: targetStatus,
          statusReason: reason || null,
          enrolledTrack: isApprove ? enrolledTrack ?? null : undefined,
        });
        await onRefresh();
        if (selectedLearner?.id === learner.id) {
          setSelectedLearner(updated);
        }
        onNotify(
          'success',
          `${updated.full_name} (${updated.email}) updated to "${updated.approval_status}".`
        );
      },
    });
  };

  const tabs: { id: QueueTab; label: string; count: number }[] = [
    { id: 'pending', label: 'Pending Queue', count: counts.pending },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
    { id: 'suspended', label: 'Suspended', count: counts.suspended },
    { id: 'all', label: 'All Learners', count: counts.all },
  ];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Admissions & Access Control"
        title="Registration Management"
        description="Review live learner registrations from public.profiles. Approve verified applicants or reject/suspend accounts with server-enforced administrator audit trails."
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

      {/* Filter Tabs + Search */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter registrations by approval status"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#07152B] p-1"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-tabular text-[11px] ${
                    isActive ? 'text-[#030B1C]/80' : 'text-[#94A3B8]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email, or track..."
            aria-label="Search learner registrations"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#07152B] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
          />
        </div>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && learners.length === 0 ? (
        <AdminLoadingRows rows={5} message="Querying public.profiles for learner registrations..." />
      ) : filteredList.length === 0 ? (
        <AdminEmptyState
          title={
            searchQuery.trim()
              ? 'No Matching Learner Profiles'
              : activeTab === 'pending'
                ? 'Pending Registration Queue Is Clear'
                : `No ${activeTab} Learner Accounts`
          }
          description={
            searchQuery.trim()
              ? `No learner profiles matched "${searchQuery.trim()}" in this view.`
              : activeTab === 'pending'
                ? 'All learner applications in public.profiles have been reviewed. New sign-ups appear here automatically.'
                : 'Accounts matching this status filter will appear here once recorded in PostgreSQL.'
          }
          action={
            searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/20 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                Clear Search
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto rounded-xl border border-white/10 bg-[#07152B]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-[#061124] text-xs font-semibold tracking-wider text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-5 py-3.5">Learner</th>
                  <th className="px-5 py-3.5">Registered</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Track / Note</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {paginatedRows.map((learner) => (
                  <tr
                    key={learner.id}
                    className="transition-colors hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white">{learner.full_name}</p>
                      <p className="mt-0.5 font-mono-tabular text-xs text-[#94A3B8]">
                        {learner.email}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#CBD5E1] whitespace-nowrap">
                      {formatAdminDate(learner.created_at)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <ApprovalStatusIndicator status={learner.approval_status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#CBD5E1] max-w-[240px]">
                      <p className="truncate font-medium text-white">
                        {learner.enrolled_track || 'Not assigned'}
                      </p>
                      {learner.status_reason && (
                        <p className="mt-0.5 truncate text-[#94A3B8]">
                          {learner.status_reason}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLearner(learner)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Details</span>
                        </button>

                        {learner.approval_status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => openReviewModal(learner, 'approved')}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                        )}

                        {learner.approval_status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => openReviewModal(learner, 'rejected')}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white whitespace-nowrap cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        )}

                        {learner.approval_status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => openReviewModal(learner, 'suspended')}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-orange-400/35 bg-orange-950/40 px-3 py-1.5 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white whitespace-nowrap cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Suspend</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="space-y-3 lg:hidden">
            {paginatedRows.map((learner) => (
              <div
                key={learner.id}
                className="rounded-xl border border-white/10 bg-[#07152B] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {learner.full_name}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs text-[#94A3B8] truncate">
                      {learner.email}
                    </p>
                  </div>
                  <ApprovalStatusIndicator status={learner.approval_status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                  <span className="font-mono-tabular">
                    Joined {formatAdminDate(learner.created_at)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{learner.enrolled_track || 'No track assigned'}</span>
                </div>

                {learner.status_reason && (
                  <p className="text-xs text-[#CBD5E1]">{learner.status_reason}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedLearner(learner)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Details</span>
                  </button>

                  {learner.approval_status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => openReviewModal(learner, 'approved')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 py-2 text-xs font-bold text-[#030B1C] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                  )}

                  {learner.approval_status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => openReviewModal(learner, 'rejected')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2 text-xs font-semibold text-red-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  )}

                  {learner.approval_status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => openReviewModal(learner, 'suspended')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-orange-400/35 bg-orange-950/40 px-3.5 py-2 text-xs font-semibold text-orange-200 cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Suspend</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-4 sm:flex-row">
              <p className="font-mono-tabular text-xs text-[#94A3B8]">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filteredList.length)} of{' '}
                {filteredList.length} records
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span className="font-mono-tabular text-xs text-[#CBD5E1]">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Profile Detail Inspection Modal */}
      {selectedLearner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="registration-detail-title"
          onClick={() => setSelectedLearner(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <UserCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="registration-detail-title" className="text-lg font-bold text-white">
                    {selectedLearner.full_name}
                  </h2>
                  <p className="font-mono-tabular text-xs text-[#94A3B8]">
                    {selectedLearner.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLearner(null)}
                aria-label="Close learner profile details"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <dt className="text-[#94A3B8]">Approval Status</dt>
                <dd className="mt-1">
                  <ApprovalStatusIndicator status={selectedLearner.approval_status} />
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Database Role</dt>
                <dd className="mt-1 font-mono-tabular font-semibold text-white capitalize">
                  {selectedLearner.role}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Registered At</dt>
                <dd className="mt-1 font-mono-tabular text-white">
                  {formatAdminDateTime(selectedLearner.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Enrolled Track</dt>
                <dd className="mt-1 text-white">
                  {selectedLearner.enrolled_track || 'None assigned'}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Last Reviewed</dt>
                <dd className="mt-1 font-mono-tabular text-white">
                  {formatAdminDateTime(selectedLearner.reviewed_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[#94A3B8]">Reviewed By</dt>
                <dd className="mt-1 text-white">
                  {selectedLearner.reviewed_by
                    ? reviewerMap.get(selectedLearner.reviewed_by)?.full_name ??
                      selectedLearner.reviewed_by
                    : 'Not yet reviewed'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#94A3B8]">Status Note / Reason</dt>
                <dd className="mt-1 text-sm text-[#CBD5E1]">
                  {selectedLearner.status_reason || 'No review note recorded.'}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
              {selectedLearner.approval_status !== 'approved' && (
                <button
                  type="button"
                  onClick={() => openReviewModal(selectedLearner, 'approved')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {selectedLearner.approval_status === 'pending'
                      ? 'Approve Learner'
                      : 'Reinstate as Approved'}
                  </span>
                </button>
              )}
              {selectedLearner.approval_status === 'pending' && (
                <button
                  type="button"
                  onClick={() => openReviewModal(selectedLearner, 'rejected')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject Application</span>
                </button>
              )}
              {selectedLearner.approval_status === 'approved' && (
                <button
                  type="button"
                  onClick={() => openReviewModal(selectedLearner, 'suspended')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-orange-400/35 bg-orange-950/40 px-4 py-2 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Suspend Account</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
