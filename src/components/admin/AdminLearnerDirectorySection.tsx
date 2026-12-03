import React, { useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Plus,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminEnrollmentRow,
  AdminLessonProgressRow,
  AdminProfileRow,
  EnrollmentStatus,
  grantCourseEnrollment,
  reviewLearnerProfile,
  updateEnrollmentStatus,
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

interface AdminLearnerDirectorySectionProps {
  currentAdminId: string;
  learners: AdminProfileRow[];
  courses: AdminCourseRow[];
  enrollments: AdminEnrollmentRow[];
  lessonProgress: AdminLessonProgressRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

export const AdminLearnerDirectorySection: React.FC<
  AdminLearnerDirectorySectionProps
> = ({
  currentAdminId,
  learners,
  courses,
  enrollments,
  lessonProgress,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState('');
  const [enrollStatus, setEnrollStatus] = useState<EnrollmentStatus>('active');
  const [isSavingEnrollment, setIsSavingEnrollment] = useState(false);

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  const filteredLearners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learners.filter((l) => {
      const matchesStatus =
        statusFilter === 'all' || l.approval_status === statusFilter;
      const matchesQuery =
        !q ||
        l.full_name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.enrolled_track ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [learners, searchQuery, statusFilter]);

  const selectedLearner = useMemo(
    () => learners.find((l) => l.id === selectedId) ?? filteredLearners[0] ?? null,
    [learners, selectedId, filteredLearners]
  );

  const selectedEnrollments = useMemo(
    () =>
      selectedLearner
        ? enrollments.filter((e) => e.user_id === selectedLearner.id)
        : [],
    [enrollments, selectedLearner]
  );

  const selectedProgress = useMemo(
    () =>
      selectedLearner
        ? lessonProgress.filter((p) => p.user_id === selectedLearner.id)
        : [],
    [lessonProgress, selectedLearner]
  );

  const handleStatusChange = (
    learner: AdminProfileRow,
    nextStatus: ApprovalStatus
  ) => {
    const labelMap: Record<ApprovalStatus, string> = {
      approved: learner.approval_status === 'suspended' ? 'Reinstate Account' : 'Approve Learner',
      rejected: 'Reject Application',
      suspended: 'Suspend Account',
      pending: 'Move to Pending',
    };

    onRequestConfirm({
      title: `${labelMap[nextStatus]}: ${learner.full_name}`,
      description:
        nextStatus === 'suspended'
          ? `Suspending ${learner.email} blocks LMS access immediately while preserving all enrollments and historical lesson progress.`
          : nextStatus === 'rejected'
            ? `Rejecting ${learner.email} marks their registration rejected while keeping their profile record intact.`
            : `Updating ${learner.email} to "${nextStatus}" updates LMS authorization via PostgreSQL RLS.`,
      confirmLabel: labelMap[nextStatus],
      tone: nextStatus === 'approved' ? 'gold' : 'danger',
      showReasonField: true,
      requireReason: nextStatus === 'rejected' || nextStatus === 'suspended',
      initialReason: learner.status_reason ?? '',
      onConfirm: async ({ reason }) => {
        const updated = await reviewLearnerProfile({
          profileId: learner.id,
          approvalStatus: nextStatus,
          statusReason: reason || null,
        });
        await onRefresh();
        onNotify(
          'success',
          `${updated.full_name} status changed to "${updated.approval_status}".`
        );
      },
    });
  };

  const handleGrantEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLearner || !enrollCourseId || isSavingEnrollment) return;

    setIsSavingEnrollment(true);
    try {
      await grantCourseEnrollment({
        userId: selectedLearner.id,
        courseId: enrollCourseId,
        status: enrollStatus,
        grantedBy: currentAdminId,
      });
      await onRefresh();
      setEnrollCourseId('');
      onNotify(
        'success',
        `Saved course enrollment for ${selectedLearner.full_name}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save course enrollment.'
      );
    } finally {
      setIsSavingEnrollment(false);
    }
  };

  const handleEnrollmentToggle = async (
    enrollment: AdminEnrollmentRow,
    status: EnrollmentStatus
  ) => {
    try {
      await updateEnrollmentStatus(enrollment.id, status);
      await onRefresh();
      onNotify('success', `Updated enrollment status to "${status}".`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update enrollment status.'
      );
    }
  };

  const completedLessonsCount = selectedProgress.filter((p) => p.completed).length;
  const activeEnrollmentCount = (userId: string) =>
    enrollments.filter((e) => e.user_id === userId && e.status !== 'revoked').length;

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Member Governance"
        title="Learner Management"
        description="Inspect all learner profiles, review enrollments and lesson progress, and manage account access without deleting historical learning records."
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
            <span>Refresh Learners</span>
          </button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'approved', 'pending', 'rejected', 'suspended'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-white/30'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search learners..."
            aria-label="Search learners"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#07152B] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
          />
        </div>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && learners.length === 0 ? (
        <AdminLoadingRows rows={5} message="Loading learner directory..." />
      ) : filteredLearners.length === 0 ? (
        <AdminEmptyState
          title="No Learner Profiles Found"
          description="No learner records match the selected filter or search query in public.profiles."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Learner List */}
          <div className="xl:col-span-7 overflow-x-auto rounded-xl border border-white/10 bg-[#07152B]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-[#061124] text-xs font-semibold tracking-wider text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-4 py-3.5">Learner</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Courses</th>
                  <th className="px-4 py-3.5 text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredLearners.map((learner) => {
                  const isSelected = selectedLearner?.id === learner.id;
                  return (
                    <tr
                      key={learner.id}
                      onClick={() => setSelectedId(learner.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#0E2142]/85'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-white">{learner.full_name}</p>
                        <p className="mt-0.5 font-mono-tabular text-xs text-[#94A3B8]">
                          {learner.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <ApprovalStatusIndicator status={learner.approval_status} />
                      </td>
                      <td className="px-4 py-3.5 font-mono-tabular text-xs text-[#CBD5E1]">
                        {activeEnrollmentCount(learner.id)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-tabular text-xs text-[#94A3B8] whitespace-nowrap">
                        {formatAdminDate(learner.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Learner Inspector & Enrollment Manager */}
          <div className="xl:col-span-5 space-y-5">
            {selectedLearner && (
              <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                      <User className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-white">
                        {selectedLearner.full_name}
                      </h2>
                      <p className="truncate font-mono-tabular text-xs text-[#94A3B8]">
                        {selectedLearner.email}
                      </p>
                    </div>
                  </div>
                  <ApprovalStatusIndicator status={selectedLearner.approval_status} />
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#94A3B8]">Active Enrollments</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold text-white">
                      {selectedEnrollments.filter((e) => e.status !== 'revoked').length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Completed Lessons</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold text-white">
                      {completedLessonsCount} / {selectedProgress.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Registered</p>
                    <p className="mt-1 font-mono-tabular text-[#CBD5E1]">
                      {formatAdminDateTime(selectedLearner.created_at)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Last Reviewed</p>
                    <p className="mt-1 font-mono-tabular text-[#CBD5E1]">
                      {formatAdminDateTime(selectedLearner.reviewed_at)}
                    </p>
                  </div>
                </div>

                {selectedLearner.status_reason && (
                  <div className="border-t border-white/10 pt-3 text-xs text-[#CBD5E1]">
                    <span className="font-semibold text-[#F4BE2C]">Review Note: </span>
                    {selectedLearner.status_reason}
                  </div>
                )}

                {/* Governance Actions */}
                <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
                  {selectedLearner.approval_status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'approved')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {selectedLearner.approval_status === 'suspended'
                          ? 'Reinstate Learner'
                          : 'Approve Learner'}
                      </span>
                    </button>
                  )}

                  {selectedLearner.approval_status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'rejected')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  )}

                  {selectedLearner.approval_status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'suspended')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-orange-400/40 bg-orange-950/40 px-3.5 py-1.5 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Suspend</span>
                    </button>
                  )}
                </div>

                {/* Grant Course Enrollment */}
                <form
                  onSubmit={(e) => void handleGrantEnrollment(e)}
                  className="space-y-3 border-t border-white/10 pt-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <BookOpen className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                    <span>Enrollments ({selectedEnrollments.length})</span>
                  </div>

                  {selectedEnrollments.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      No course enrollments recorded for this learner yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/10 border-t border-b border-white/10">
                      {selectedEnrollments.map((enr) => {
                        const c = courseMap.get(enr.course_id);
                        return (
                          <div
                            key={enr.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-white">
                                {c?.title ?? 'Course Record'}
                              </p>
                              <p className="font-mono-tabular text-[#94A3B8]">
                                {enr.status} · {formatAdminDate(enr.enrolled_at)}
                              </p>
                            </div>
                            <select
                              aria-label={`Change enrollment status for ${c?.title ?? 'course'}`}
                              value={enr.status}
                              onChange={(e) =>
                                void handleEnrollmentToggle(
                                  enr,
                                  e.target.value as EnrollmentStatus
                                )
                              }
                              className="h-8 rounded-lg border border-white/15 bg-[#030B1C] px-2 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                            >
                              <option value="active">active</option>
                              <option value="completed">completed</option>
                              <option value="revoked">revoked</option>
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {courses.filter((c) => !c.is_archived).length > 0 && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={enrollCourseId}
                        onChange={(e) => setEnrollCourseId(e.target.value)}
                        aria-label="Select course to enroll learner"
                        className="h-10 flex-1 rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                      >
                        <option value="">Select course to grant access...</option>
                        {courses
                          .filter((c) => !c.is_archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                      </select>
                      <select
                        value={enrollStatus}
                        onChange={(e) =>
                          setEnrollStatus(e.target.value as EnrollmentStatus)
                        }
                        aria-label="Enrollment status"
                        className="h-10 rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                      >
                        <option value="active">active</option>
                        <option value="completed">completed</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!enrollCourseId || isSavingEnrollment}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isSavingEnrollment ? 'Saving...' : 'Grant'}</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
