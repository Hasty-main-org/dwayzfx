import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileText,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Search,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SUPABASE_INTEGRATION_CONTRACTS } from '../lib/supabaseConfig';
import { AdminSectionId, PageId } from '../types';

interface AdminDashboardPageProps {
  onNavigate: (page: PageId) => void;
}

const ADMIN_NAV_ITEMS: {
  id: AdminSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'learner-management', label: 'Learner Management', icon: Users },
  { id: 'registration-approvals', label: 'Approve / Reject Registrations', icon: UserCheck },
  { id: 'course-management', label: 'Course Management', icon: BookOpen },
  { id: 'lesson-management', label: 'Lesson Management', icon: FileText },
  { id: 'chat-moderation', label: 'Chat Moderation', icon: MessageSquareWarning },
  { id: 'learning-resources', label: 'Learning Resources', icon: FolderLock },
  { id: 'platform-settings', label: 'Platform Settings', icon: Settings },
];

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigate,
}) => {
  const { profile, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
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
    ADMIN_NAV_ITEMS.find((item) => item.id === activeSection) ?? ADMIN_NAV_ITEMS[0];

  const handleSelectSection = (id: AdminSectionId) => {
    setActiveSection(id);
    setDrawerOpen(false);
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Admin Top Bar */}
      <div className="border-b border-[#F4BE2C]/35 bg-[#030B1C] text-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#F4BE2C]/35 bg-[#07152B] text-white lg:hidden cursor-pointer shrink-0"
              aria-label="Open administrator menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                Administration Console
              </p>
              <p className="truncate text-sm font-medium text-[#E2E8F0]">
                Admin / {activeItem.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#B8C2D2]">
              {profile?.fullName ?? 'Administrator'}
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

      {/* Main Split Console */}
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Administrator Navigation"
          className="hidden w-[272px] shrink-0 border-r border-[#07152B]/12 bg-white p-4 lg:block"
        >
          <nav className="space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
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
                  Admin Console
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close administrator menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1.5 overflow-y-auto">
                {ADMIN_NAV_ITEMS.map((item) => {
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
        <div className="min-w-0 flex-1 p-4 shadow-[0_18px_45px_-16px_rgba(3,11,28,0.22)] sm:p-6 lg:p-8">
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
                  Administrator Overview
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Operational control plane prepared for Supabase PostgreSQL, Auth, Storage, and RLS.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Pending Registrations', value: 'Awaiting DB', note: 'profiles (pending)' },
                  { label: 'Approved Learners', value: 'Awaiting DB', note: 'profiles (approved)' },
                  { label: 'Published Courses', value: 'Awaiting DB', note: 'courses & lessons' },
                  { label: 'Chat Moderation Queue', value: 'Awaiting DB', note: 'community_messages' },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-[#07152B]/12 bg-white p-5 shadow-[0_14px_32px_-10px_rgba(3,11,28,0.24),0_4px_12px_-4px_rgba(244,190,44,0.22)]"
                  >
                    <p className="text-xs font-medium text-[#64748B]">{metric.label}</p>
                    <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C]">
                      {metric.value}
                    </p>
                    <p className="mt-1 text-xs text-[#D99B13]">{metric.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'learner-management' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    Learner Management
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Inspect learner profiles, account roles, and active course track assignments.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="search"
                    disabled
                    value=""
                    readOnly
                    aria-label="Search learners disabled until Supabase connected"
                    placeholder="Search learners (DB pending)..."
                    className="h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#64748B]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#07152B]/12">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#07152B]/10 bg-[#F8FAFC] text-[#475569] uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Learner Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#64748B]">
                        No learner records loaded yet. Connect Supabase PostgreSQL to query `profiles`.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'registration-approvals' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Approve or Reject Registrations
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  New learner registrations enter `pending` status. Administrators review requests
                  below and trigger server-verified `approved` or `rejected` transitions via Supabase
                  Edge Functions / RLS policies.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#07152B]/12">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#07152B]/10 bg-[#F8FAFC] text-[#475569] uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Applicant</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Submitted</th>
                      <th className="px-4 py-3 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#64748B]">
                        Pending registration queue awaits Supabase `profiles` connection.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'course-management' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    Course Management
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Configure official academy tracks, UGX pricing, and publication states.
                  </p>
                </div>
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-[42px] items-center rounded-lg bg-[#030B1C]/40 px-4 py-2 text-xs font-semibold text-white cursor-not-allowed"
                >
                  New Course (DB Pending)
                </button>
              </div>

              <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                Course management structure binds to `{SUPABASE_INTEGRATION_CONTRACTS.tables.courses}`.
              </div>
            </div>
          )}

          {activeSection === 'lesson-management' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    Lesson Management
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Manage private lesson sequencing and Supabase Storage media paths.
                  </p>
                </div>
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-[42px] items-center rounded-lg bg-[#030B1C]/40 px-4 py-2 text-xs font-semibold text-white cursor-not-allowed"
                >
                  Add Lesson (DB Pending)
                </button>
              </div>

              <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                Lesson catalog binds to `{SUPABASE_INTEGRATION_CONTRACTS.tables.lessons}`.
              </div>
            </div>
          )}

          {activeSection === 'chat-moderation' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">Chat Moderation</h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Review Private Learner Community Chat activity, hide non-compliant posts, or
                  revoke member posting privileges via server-enforced admin RLS policies.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#07152B]/12">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#07152B]/10 bg-[#F8FAFC] text-[#475569] uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Message</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#64748B]">
                        No chat messages loaded. Awaiting Supabase Realtime & RLS connection.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSection === 'learning-resources' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Learning Resources Management
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Upload and govern private member resources in protected Supabase Storage buckets.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                Resource index binds to `{SUPABASE_INTEGRATION_CONTRACTS.tables.learningResources}`.
              </div>
            </div>
          )}

          {activeSection === 'platform-settings' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8">
              <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                Platform Settings & Security Boundaries
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                Registration gates and planned PostgreSQL Row Level Security enforcement rules:
              </p>
              <ul className="mt-4 space-y-2 border-t border-[#07152B]/10 pt-4 text-xs leading-relaxed text-[#334155]">
                {SUPABASE_INTEGRATION_CONTRACTS.rlsPolicies.map((policy) => (
                  <li key={policy} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#D99B13]" />
                    <span>{policy}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
