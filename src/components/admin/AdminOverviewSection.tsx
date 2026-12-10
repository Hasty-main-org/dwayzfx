import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  CreditCard,
  FolderLock,
  LifeBuoy,
  MessageSquareWarning,
  Radio,
  RefreshCw,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AdminPortalSnapshot,
  AdminProfileRow,
} from '../../services/adminService';
import { AdminMembershipSnapshot } from '../../services/membershipService';
import { AdminSectionId } from '../../types';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminOverviewSectionProps {
  snapshot: AdminPortalSnapshot | null;
  membershipSnapshot?: AdminMembershipSnapshot | null;
  openTicketsCount?: number;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigateSection: (section: AdminSectionId) => void;
}

interface ActivityEntry {
  id: string;
  timestamp: string;
  category: string;
  summary: string;
  detail: string;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  snapshot,
  membershipSnapshot,
  openTicketsCount = 0,
  isLoading,
  error,
  onRefresh,
  onNavigateSection,
}) => {
  const learners = snapshot?.learners ?? [];
  const pendingLearners = snapshot?.pendingLearners ?? [];
  const pendingPayments = (membershipSnapshot?.paymentRecords ?? []).filter(
    (p) => p.verification_status === 'pending'
  );
  const approvedLearners = learners.filter((l) => l.approval_status === 'approved');
  const rejectedLearners = learners.filter((l) => l.approval_status === 'rejected');
  const suspendedLearners = learners.filter((l) => l.approval_status === 'suspended');
  const courses = snapshot?.courses ?? [];
  const publishedCourses = courses.filter((c) => c.is_published && !c.is_archived);
  const activeEnrollments = (snapshot?.enrollments ?? []).filter(
    (e) => e.status === 'active' || e.status === 'completed'
  );

  const profileMap = new Map<string, AdminProfileRow>();
  for (const p of [...learners, ...(snapshot?.adminProfiles ?? [])]) {
    profileMap.set(p.id, p);
  }
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const recentActivity: ActivityEntry[] = [];
  for (const learner of learners.slice(0, 8)) {
    recentActivity.push({
      id: `reg-${learner.id}`,
      timestamp: learner.created_at,
      category: 'Registration',
      summary: `${learner.full_name} registered (${learner.email})`,
      detail: `Current status: ${learner.approval_status}`,
    });
    if (learner.reviewed_at) {
      const reviewer = learner.reviewed_by ? profileMap.get(learner.reviewed_by) : null;
      recentActivity.push({
        id: `rev-${learner.id}`,
        timestamp: learner.reviewed_at,
        category: 'Account Review',
        summary: `${learner.full_name} marked ${learner.approval_status}`,
        detail: reviewer ? `Reviewed by ${reviewer.full_name}` : 'Reviewed by administrator',
      });
    }
  }

  for (const enr of (snapshot?.enrollments ?? []).slice(0, 6)) {
    const learner = profileMap.get(enr.user_id);
    const course = courseMap.get(enr.course_id);
    recentActivity.push({
      id: `enr-${enr.id}`,
      timestamp: enr.enrolled_at,
      category: 'Enrollment',
      summary: `${learner?.full_name ?? 'Learner'} — ${course?.title ?? 'Course'}`,
      detail: `Enrollment status: ${enr.status}`,
    });
  }

  for (const msg of (snapshot?.chatMessages ?? []).slice(0, 5)) {
    const sender = profileMap.get(msg.sender_id);
    recentActivity.push({
      id: `msg-${msg.id}`,
      timestamp: msg.created_at,
      category: 'Community',
      summary: `${sender?.full_name ?? 'Member'} posted in community chat`,
      detail: `Moderation state: ${msg.moderation_status}`,
    });
  }

  recentActivity.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const topActivity = recentActivity.slice(0, 8);

  const metrics = [
    {
      label: 'Total Learners',
      value: learners.length,
      note: 'Registered profiles',
      section: 'learner-management' as AdminSectionId,
    },
    {
      label: 'Pending Registrations',
      value: pendingLearners.length,
      note: pendingLearners.length > 0 ? 'Needs review' : 'All clear',
      highlight: pendingLearners.length > 0,
      section: 'registration-approvals' as AdminSectionId,
    },
    {
      label: 'Approved Learners',
      value: approvedLearners.length,
      note: 'Active members',
      section: 'learner-management' as AdminSectionId,
    },
    {
      label: 'Restricted Accounts',
      value: rejectedLearners.length + suspendedLearners.length,
      note: `${rejectedLearners.length} rejected / ${suspendedLearners.length} suspended`,
      section: 'registration-approvals' as AdminSectionId,
    },
    {
      label: 'Total Courses',
      value: courses.length,
      note: `${courses.filter((c) => c.is_archived).length} archived`,
      section: 'course-management' as AdminSectionId,
    },
    {
      label: 'Pending Payments',
      value: pendingPayments.length,
      note: pendingPayments.length > 0 ? 'Needs verification' : 'All clear',
      highlight: pendingPayments.length > 0,
      section: 'payment-verification' as AdminSectionId,
    },
    {
      label: 'Published Courses',
      value: publishedCourses.length,
      note: `${activeEnrollments.length} enrollments`,
      section: 'course-management' as AdminSectionId,
    },
    {
      label: 'Open Support Tickets',
      value: openTicketsCount,
      note: openTicketsCount > 0 ? 'Needs response' : 'Queue clear',
      highlight: openTicketsCount > 0,
      section: 'support-tickets' as AdminSectionId,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Operations"
        title="Academy Overview"
        description="Live admissions, curriculum, enrollments, and community activity."
        actions={
          <>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Metrics</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('registration-approvals')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Review Queue ({pendingLearners.length})
              </span>
            </button>
          </>
        }
      />

      {error && <AdminErrorBanner message={error} onRetry={onRefresh} />}

      {isLoading && !snapshot ? (
        <AdminLoadingRows rows={5} message="Fetching academy overview from Supabase..." />
      ) : (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {metrics.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => onNavigateSection(m.section)}
                className={`group flex flex-col justify-between rounded-xl border p-5 text-left transition-colors cursor-pointer ${
                  m.highlight
                    ? 'border-[#F4BE2C]/50 bg-[#0B1B36] hover:border-[#F4BE2C]'
                    : 'border-white/10 bg-[#07152B] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#94A3B8]">{m.label}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#F4BE2C]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-3 font-mono-tabular text-3xl font-bold text-white">
                  {m.value}
                </p>
                <p
                  className={`mt-1.5 font-mono-tabular text-xs ${
                    m.highlight ? 'text-[#F4BE2C]' : 'text-[#94A3B8]'
                  }`}
                >
                  {m.note}
                </p>
              </button>
            ))}
          </div>

          {/* Activity Feed + Quick Actions */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Recent Platform Activity */}
            <div className="xl:col-span-7 rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Recent Activity
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Latest registrations, reviews, enrollments, and messages.
                  </p>
                </div>
                <Clock className="h-4 w-4 text-[#F4BE2C] shrink-0" aria-hidden="true" />
              </div>

              {topActivity.length === 0 ? (
                <div className="py-10">
                  <AdminEmptyState
                    title="No Activity Yet"
                    description="Registrations, enrollments, and community activity will appear here."
                  />
                </div>
              ) : (
                <div className="divide-y divide-white/10">
                  {topActivity.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                          <span className="font-semibold text-[#F4BE2C]">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{item.detail}</span>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-white">
                          {item.summary}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs text-[#94A3B8] shrink-0">
                        {formatAdminDateTime(item.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Management Actions & Registration Snapshot */}
            <div className="xl:col-span-5 space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6">
                <h2 className="text-base font-bold text-white">Quick Actions</h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Open core management workflows.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                  {[
                    {
                      section: 'live-classroom' as AdminSectionId,
                      title: 'Live Classroom Control Room',
                      meta: 'Start & host package video classes',
                      icon: Radio,
                    },
                    {
                      section: 'registration-approvals' as AdminSectionId,
                      title: 'Pending Registrations Queue',
                      meta: `${pendingLearners.length} waiting review`,
                      icon: UserCheck,
                    },
                    {
                      section: 'payment-verification' as AdminSectionId,
                      title: 'Verify MTN & Airtel Payments',
                      meta: `${pendingPayments.length} pending verification`,
                      icon: CreditCard,
                    },
                    {
                      section: 'support-tickets' as AdminSectionId,
                      title: 'Customer Support Tickets',
                      meta: `${openTicketsCount} active tickets`,
                      icon: LifeBuoy,
                    },
                    {
                      section: 'learner-management' as AdminSectionId,
                      title: 'Learner Directory & Enrollments',
                      meta: `${learners.length} learner profiles`,
                      icon: Users,
                    },
                    {
                      section: 'course-management' as AdminSectionId,
                      title: 'Manage Academy Courses',
                      meta: `${courses.length} total courses`,
                      icon: BookOpen,
                    },
                    {
                      section: 'learning-resources' as AdminSectionId,
                      title: 'Upload Study Resources',
                      meta: `${snapshot?.resources.length ?? 0} files & links`,
                      icon: FolderLock,
                    },
                    {
                      section: 'chat-moderation' as AdminSectionId,
                      title: 'Community & Chat Moderation',
                      meta: `${snapshot?.chatMessages.length ?? 0} recent messages`,
                      icon: MessageSquareWarning,
                    },
                    {
                      section: 'reports-analytics' as AdminSectionId,
                      title: 'View Reports & Analytics',
                      meta: 'Admission & progress stats',
                      icon: BarChart3,
                    },
                  ].map((shortcut) => {
                    const Icon = shortcut.icon;
                    return (
                      <button
                        key={shortcut.section}
                        type="button"
                        onClick={() => onNavigateSection(shortcut.section)}
                        className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#030B1C] px-4 py-2.5 text-left transition-colors hover:border-[#F4BE2C]/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className="h-4 w-4 text-[#F4BE2C] shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">
                              {shortcut.title}
                            </p>
                            <p className="truncate font-mono-tabular text-xs text-[#94A3B8]">
                              {shortcut.meta}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 text-[#64748B] shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
