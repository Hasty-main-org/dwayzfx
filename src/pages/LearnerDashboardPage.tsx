import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileText,
  FolderLock,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessagesSquare,
  Send,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUPABASE_INTEGRATION_CONTRACTS } from '../lib/supabaseConfig';
import { LearnerSectionId, PageId } from '../types';

interface LearnerDashboardPageProps {
  onNavigate: (page: PageId) => void;
}

const LEARNER_NAV_ITEMS: {
  id: LearnerSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'my-courses', label: 'My Courses', icon: BookOpen },
  { id: 'lessons', label: 'Lessons', icon: FileText },
  { id: 'learning-progress', label: 'Learning Progress', icon: BarChart3 },
  { id: 'private-chat', label: 'Private Chat', icon: MessagesSquare },
  { id: 'learning-resources', label: 'Learning Resources', icon: FolderLock },
  { id: 'my-profile', label: 'My Profile', icon: User },
];

export const LearnerDashboardPage: React.FC<LearnerDashboardPageProps> = ({
  onNavigate,
}) => {
  const { profile, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<LearnerSectionId>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const activeItem =
    LEARNER_NAV_ITEMS.find((item) => item.id === activeSection) ?? LEARNER_NAV_ITEMS[0];

  const handleSelectSection = (id: LearnerSectionId) => {
    setActiveSection(id);
    setDrawerOpen(false);
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* LMS Top Bar */}
      <div className="border-b border-[#07152B]/15 bg-[#030B1C] text-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#F4BE2C]/35 bg-[#07152B] text-white lg:hidden cursor-pointer shrink-0"
              aria-label="Open learner menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                Learner Portal
              </p>
              <p className="truncate text-sm font-medium text-[#E2E8F0]">
                Dashboard / {activeItem.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#B8C2D2]">
              {profile?.fullName ?? 'Approved Learner'}
            </span>
            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('home'))}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#07152B] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Learner Navigation"
          className="hidden w-[260px] shrink-0 border-r border-[#07152B]/12 bg-white p-4 lg:block"
        >
          <nav className="space-y-1">
            {LEARNER_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#030B1C] text-[#F4BE2C]'
                      : 'text-[#334155] hover:bg-[#F6F8FB] hover:text-[#030B1C]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-[#030B1C]/75 backdrop-blur-xs lg:hidden"
            onClick={() => setDrawerOpen(false)}
          >
            <div
              className="flex h-full w-72 max-w-[85vw] flex-col border-r border-[#F4BE2C]/30 bg-[#030B1C] p-4 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  Learner Menu
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close learner menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1.5 overflow-y-auto">
                {LEARNER_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeSection;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold cursor-pointer ${
                        isActive
                          ? 'bg-[#F4BE2C] text-[#030B1C]'
                          : 'text-[#E2E8F0] hover:bg-[#07152B]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Section Content Viewport */}
        <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
                  Learner Dashboard Overview
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Authenticated member workspace structured for PostgreSQL enrollments, private
                  lessons, progress tracking, and moderated learner chat.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Membership State', value: 'Approved Learner', hint: 'RLS verified' },
                  { label: 'Enrolled Courses', value: 'Awaiting Sync', hint: 'enrollments table' },
                  { label: 'Lessons Completed', value: '—', hint: 'lesson_progress table' },
                  { label: 'Private Chat Access', value: 'Authorized Only', hint: 'Realtime channel' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#07152B]/12 bg-white p-5"
                  >
                    <p className="text-xs font-medium text-[#64748B]">{stat.label}</p>
                    <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C]">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs text-[#D99B13]">{stat.hint}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('lessons')}
                  className="rounded-xl border border-[#07152B]/12 bg-white p-5 text-left transition-colors hover:border-[#D99B13] cursor-pointer"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#D99B13] uppercase">
                    Study Workspace
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#030B1C]">
                    Open Lessons Structure
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    View the authenticated lesson stage prepared for Supabase Storage delivery.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('private-chat')}
                  className="rounded-xl border border-[#07152B]/12 bg-white p-5 text-left transition-colors hover:border-[#D99B13] cursor-pointer"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#D99B13] uppercase">
                    Member Community
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#030B1C]">
                    Open Private Chat Structure
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Inspect the moderated, approved-learner community chat workspace.
                  </p>
                </button>
              </div>
            </div>
          )}

          {activeSection === 'my-courses' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">My Courses</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Enrolled UGX tracks (`Free Course`, `Psychological Part`, or `Full Course`) load
                  here from PostgreSQL once backend enrollment records are connected.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#07152B]/12">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#07152B]/10 bg-[#F8FAFC] text-[#475569] uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Course Track</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Lessons</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#64748B]">
                        No enrollments synchronized yet. Awaiting Supabase `enrollments` query.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="font-mono-tabular text-xs text-[#64748B]">
                Integration Target: {SUPABASE_INTEGRATION_CONTRACTS.tables.enrollments}
              </p>
            </div>
          )}

          {activeSection === 'lessons' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">Lessons</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Private lesson videos, annotated chart notes, and module steps load inside this
                  protected workspace via short-lived Supabase Storage signed URLs—never exposed to
                  public routes.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-8 flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-[#07152B]/25 bg-[#030B1C] p-6 text-center text-white">
                  <Lock className="h-7 w-7 text-[#F4BE2C]" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-bold">
                    Authenticated Lesson Player Stage
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-[#B8C2D2]">
                    Lesson media renders strictly after PostgreSQL enrollment verification and
                    private Storage signed-URL retrieval.
                  </p>
                </div>

                <div className="lg:col-span-4 rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-4">
                  <p className="text-xs font-semibold tracking-wider text-[#030B1C] uppercase">
                    Curriculum Outline Queue
                  </p>
                  <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
                    Module lesson sequence will populate from PostgreSQL (`lessons`) filtered by
                    approved enrollment.
                  </p>
                </div>
              </div>

              <p className="font-mono-tabular text-xs text-[#64748B]">
                Storage Bucket: {SUPABASE_INTEGRATION_CONTRACTS.storageBuckets.lessonMedia}
              </p>
            </div>
          )}

          {activeSection === 'learning-progress' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Learning Progress
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Module completion percentages, completed lesson checkpoints, and stage progression
                  metrics synchronize with PostgreSQL (`lesson_progress`) per authenticated learner.
                </p>
              </div>

              <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#030B1C]">
                  <span>Overall Curriculum Progress</span>
                  <span className="font-mono-tabular text-[#D99B13]">Awaiting DB Sync</span>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#07152B]/10">
                  <div className="h-full w-0 bg-[#F4BE2C]" />
                </div>
              </div>

              <p className="font-mono-tabular text-xs text-[#64748B]">
                Integration Target: {SUPABASE_INTEGRATION_CONTRACTS.tables.lessonProgress}
              </p>
            </div>
          )}

          {activeSection === 'private-chat' && (
            <div className="space-y-5">
              <div className="overflow-hidden rounded-2xl border border-[#F4BE2C]/35 bg-[#030B1C] text-white">
                {/* Chat Header */}
                <div className="flex flex-col gap-2 border-b border-white/10 bg-[#07152B] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Lock className="h-5 w-5 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                    <div>
                      <h1 className="font-display text-lg font-bold text-white sm:text-xl">
                        Private Learner Community Chat
                      </h1>
                      <p className="text-xs text-[#B8C2D2]">
                        Approved Members Only · Administrator Moderated · No localStorage Storage
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F4BE2C]">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>RLS Policy Ready</span>
                  </div>
                </div>

                {/* Channel Feed Placeholder (Zero Fake Messages) */}
                <div className="px-5 py-10 text-center sm:px-8">
                  <MessagesSquare
                    className="mx-auto h-9 w-9 text-[#F4BE2C]/80"
                    aria-hidden="true"
                  />
                  <h2 className="mt-3 font-display text-xl font-bold text-white">
                    Awaiting Supabase Realtime Connection
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#B8C2D2] sm:text-sm">
                    Messages in this private community require an authenticated Supabase session and{' '}
                    <span className="font-mono-tabular text-white">
                      approval_status = &apos;approved&apos;
                    </span>
                    . Conversations are never mocked or persisted inside browser{' '}
                    <span className="font-mono-tabular text-white">localStorage</span>.
                  </p>
                </div>

                {/* Moderation & Security Rules Grid */}
                <div className="grid grid-cols-1 gap-3 border-t border-white/10 bg-[#07152B]/60 px-5 py-4 md:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-[#030B1C] p-3.5">
                    <p className="text-xs font-semibold text-[#F4BE2C]">Access Verification</p>
                    <p className="mt-1 text-xs text-[#B8C2D2]">
                      Server RLS blocks anonymous or pending accounts from reading or posting.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#030B1C] p-3.5">
                    <p className="text-xs font-semibold text-[#F4BE2C]">Administrator Moderation</p>
                    <p className="mt-1 text-xs text-[#B8C2D2]">
                      Admins can remove messages or revoke access (`moderation_status`).
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#030B1C] p-3.5">
                    <p className="text-xs font-semibold text-[#F4BE2C]">Data Boundary</p>
                    <p className="mt-1 text-xs text-[#B8C2D2]">
                      Binds to `{SUPABASE_INTEGRATION_CONTRACTS.tables.communityMessages}`.
                    </p>
                  </div>
                </div>

                {/* Disabled Composer Structure Until Realtime Connected */}
                <div className="border-t border-white/10 bg-[#07152B] p-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled
                      value=""
                      readOnly
                      aria-label="Private community message input disabled until backend connected"
                      placeholder="Message input activates once Supabase Realtime & RLS are connected..."
                      className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3.5 text-sm text-[#94A3B8] opacity-70"
                    />
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C]/40 px-4 text-xs font-bold text-[#030B1C] opacity-60 cursor-not-allowed"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'learning-resources' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Private Learning Resources
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Private member downloads—chart markup templates, risk sizing sheets, and trading
                  journal workbooks—serve via time-limited signed URLs from private Supabase Storage.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                No private resources loaded yet. Awaiting PostgreSQL `learning_resources` + Storage
                signed URL endpoint.
              </div>

              <p className="font-mono-tabular text-xs text-[#64748B]">
                Storage Bucket: {SUPABASE_INTEGRATION_CONTRACTS.storageBuckets.memberResources}
              </p>
            </div>
          )}

          {activeSection === 'my-profile' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8">
              <h1 className="font-display text-2xl font-bold text-[#030B1C]">My Profile</h1>
              <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-[#07152B]/10 pt-5 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                    Full Name
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#030B1C]">
                    {profile?.fullName ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                    Email Address
                  </dt>
                  <dd className="mt-1 text-sm text-[#030B1C] break-all">
                    {profile?.email ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                    Account Role
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-sm font-semibold text-[#030B1C] capitalize">
                    {profile?.role ?? 'learner'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                    Approval Status
                  </dt>
                  <dd className="mt-1 font-mono-tabular text-sm font-semibold text-[#D99B13] capitalize">
                    {profile?.approvalStatus ?? 'approved'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
