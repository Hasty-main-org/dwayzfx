import React, { useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  AdminPortalSnapshot,
} from '../../services/adminService';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
} from './AdminUiPrimitives';

interface AdminAnalyticsSectionProps {
  snapshot: AdminPortalSnapshot | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
}

type DateRangeKey = '7d' | '30d' | '90d' | 'all';

function isWithinRange(iso: string | null | undefined, range: DateRangeKey): boolean {
  if (range === 'all') return true;
  if (!iso) return false;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return false;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return time >= Date.now() - days * 24 * 60 * 60 * 1000;
}

function escapeCsvField(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export const AdminAnalyticsSection: React.FC<AdminAnalyticsSectionProps> = ({
  snapshot,
  isLoading,
  error,
  onRefresh,
}) => {
  const [range, setRange] = useState<DateRangeKey>('30d');

  const learners = snapshot?.learners ?? [];
  const courses = snapshot?.courses ?? [];
  const modules = snapshot?.modules ?? [];
  const lessons = snapshot?.lessons ?? [];
  const enrollments = snapshot?.enrollments ?? [];
  const lessonProgress = snapshot?.lessonProgress ?? [];

  const filteredLearners = useMemo(
    () => learners.filter((l) => isWithinRange(l.created_at, range)),
    [learners, range]
  );

  const filteredEnrollments = useMemo(
    () => enrollments.filter((e) => isWithinRange(e.enrolled_at, range)),
    [enrollments, range]
  );

  const filteredProgress = useMemo(
    () => lessonProgress.filter((p) => isWithinRange(p.updated_at, range)),
    [lessonProgress, range]
  );

  const statusBreakdown = useMemo(() => {
    const total = filteredLearners.length;
    const rows = [
      {
        label: 'Approved',
        count: filteredLearners.filter((l) => l.approval_status === 'approved').length,
        barColor: 'bg-emerald-400',
      },
      {
        label: 'Pending Review',
        count: filteredLearners.filter((l) => l.approval_status === 'pending').length,
        barColor: 'bg-[#F4BE2C]',
      },
      {
        label: 'Rejected',
        count: filteredLearners.filter((l) => l.approval_status === 'rejected').length,
        barColor: 'bg-red-400',
      },
      {
        label: 'Suspended',
        count: filteredLearners.filter((l) => l.approval_status === 'suspended').length,
        barColor: 'bg-orange-400',
      },
    ];
    return { total, rows };
  }, [filteredLearners]);

  const courseRows = useMemo(() => {
    return courses
      .filter((c) => !c.is_archived)
      .map((c) => {
        const courseEnr = filteredEnrollments.filter((e) => e.course_id === c.id);
        const courseProg = filteredProgress.filter((p) => p.course_id === c.id);
        const completedCount = courseProg.filter((p) => p.completed).length;
        return {
          course: c,
          moduleCount: modules.filter((m) => m.course_id === c.id).length,
          lessonCount: lessons.filter((l) => l.course_id === c.id).length,
          activeEnrollments: courseEnr.filter((e) => e.status === 'active').length,
          completedEnrollments: courseEnr.filter((e) => e.status === 'completed').length,
          completedLessons: completedCount,
        };
      });
  }, [courses, modules, lessons, filteredEnrollments, filteredProgress]);

  const handleExportCsv = () => {
    const header = [
      'Full Name',
      'Email',
      'Approval Status',
      'Enrolled Track',
      'Registered At',
      'Reviewed At',
    ];
    const lines = [
      header.join(','),
      ...filteredLearners.map((l) =>
        [
          escapeCsvField(l.full_name),
          escapeCsvField(l.email),
          escapeCsvField(l.approval_status),
          escapeCsvField(l.enrolled_track ?? ''),
          escapeCsvField(l.created_at),
          escapeCsvField(l.reviewed_at ?? ''),
        ].join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dwayz-learners-${range}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Operational Telemetry"
        title="Reports & Analytics"
        description="Real-time reporting calculated strictly from Supabase learner registrations, course enrollments, and lesson_progress records."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLearners.length === 0}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Learner CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </>
        }
      />

      {/* Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: '90d', label: 'Last 90 Days' },
              { id: 'all', label: 'All Time' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                range === item.id
                  ? 'bg-[#F4BE2C] text-[#030B1C]'
                  : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-white/30'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p className="font-mono-tabular text-xs text-[#94A3B8]">
          {filteredLearners.length} registrations · {filteredEnrollments.length} enrollments ·{' '}
          {filteredProgress.filter((p) => p.completed).length} lesson completions
        </p>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && !snapshot ? (
        <AdminLoadingRows rows={4} message="Computing real database analytics..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Registration Status Breakdown */}
          <div className="xl:col-span-5 rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white">Registration Funnel</h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Distribution of learner accounts by current approval_status.
              </p>
            </div>

            {statusBreakdown.total === 0 ? (
              <AdminEmptyState
                title="No Registrations in Range"
                description="No learner registrations fall within this date window."
              />
            ) : (
              <div className="space-y-4 pt-2">
                {statusBreakdown.rows.map((row) => {
                  const pct =
                    statusBreakdown.total > 0
                      ? Math.round((row.count / statusBreakdown.total) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{row.label}</span>
                        <span className="font-mono-tabular text-[#CBD5E1]">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#030B1C]">
                        <div
                          className={`h-full rounded-full ${row.barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Course Performance Table */}
          <div className="xl:col-span-7 rounded-xl border border-white/10 bg-[#07152B] overflow-hidden">
            <div className="border-b border-white/10 px-5 py-4">
              <h2 className="text-base font-bold text-white">
                Course Enrollment & Progress Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Counts derived strictly from courses, enrollments, and lesson_progress.
              </p>
            </div>

            {courseRows.length === 0 ? (
              <div className="p-6">
                <AdminEmptyState
                  title="No Active Courses"
                  description="Published and draft non-archived courses appear here once created."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#061124] font-semibold tracking-wider text-[#94A3B8] uppercase">
                    <tr>
                      <th className="px-5 py-3">Course</th>
                      <th className="px-4 py-3 text-right">Modules / Lessons</th>
                      <th className="px-4 py-3 text-right">Active</th>
                      <th className="px-4 py-3 text-right">Completed</th>
                      <th className="px-5 py-3 text-right">Lesson Completions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {courseRows.map((row) => (
                      <tr key={row.course.id} className="hover:bg-white/[0.03]">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-white">{row.course.title}</p>
                          <p className="text-[#94A3B8]">{row.course.level}</p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-tabular text-[#CBD5E1]">
                          {row.moduleCount} / {row.lessonCount}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-tabular font-semibold text-[#F4BE2C]">
                          {row.activeEnrollments}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-tabular text-emerald-300">
                          {row.completedEnrollments}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono-tabular text-white">
                          {row.completedLessons}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
