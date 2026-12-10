import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileText,
  FolderLock,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareWarning,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminLiveClassroomSection } from '../components/admin/AdminLiveClassroomSection';
import { useAuth } from '../contexts/AuthContext';
import { ASSETS } from '../data/academyData';
import {
  AdminPortalSnapshot,
  fetchAdminSnapshot,
} from '../services/adminService';
import {
  AdminMembershipSnapshot,
  fetchAdminMembershipSnapshot,
} from '../services/membershipService';
import {
  fetchAdminSupportTickets,
  SupportTicketRow,
} from '../services/supportService';
import { AdminSectionId, PageId } from '../types';
import { AdminAnalyticsSection } from '../components/admin/AdminAnalyticsSection';
import { AdminCommunitySection } from '../components/admin/AdminCommunitySection';
import {
  AdminConfirmConfig,
  AdminConfirmDialog,
} from '../components/admin/AdminConfirmDialog';
import { AdminCourseSection } from '../components/admin/AdminCourseSection';
import { AdminCurriculumSection } from '../components/admin/AdminCurriculumSection';
import { AdminLearnerDirectorySection } from '../components/admin/AdminLearnerDirectorySection';
import { AdminOverviewSection } from '../components/admin/AdminOverviewSection';
import { AdminPaymentsSection } from '../components/admin/AdminPaymentsSection';
import { AdminRegistrationSection } from '../components/admin/AdminRegistrationSection';
import { AdminResourcesSection } from '../components/admin/AdminResourcesSection';
import { AdminSettingsSection } from '../components/admin/AdminSettingsSection';
import { AdminSupportSection } from '../components/admin/AdminSupportSection';

interface AdminDashboardPageProps {
  onNavigate: (page: PageId) => void;
  activeSection?: AdminSectionId;
  onSelectSection?: (section: AdminSectionId) => void;
}

interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV_GROUPS: { group: string; items: AdminNavItem[] }[] = [
  {
    group: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
      {
        id: 'live-classroom',
        label: 'Live Classroom',
        shortLabel: 'Classroom',
        icon: Radio,
      },
      {
        id: 'registration-approvals',
        label: 'Registrations',
        shortLabel: 'Registrations',
        icon: UserCheck,
      },
      {
        id: 'payment-verification',
        label: 'Payments',
        shortLabel: 'Payments',
        icon: CreditCard,
      },
      {
        id: 'learner-management',
        label: 'Learners',
        shortLabel: 'Learners',
        icon: Users,
      },
      {
        id: 'support-tickets',
        label: 'Support',
        shortLabel: 'Support',
        icon: LifeBuoy,
      },
    ],
  },
  {
    group: 'Curriculum & Community',
    items: [
      {
        id: 'course-management',
        label: 'Courses',
        shortLabel: 'Courses',
        icon: BookOpen,
      },
      {
        id: 'lesson-management',
        label: 'Curriculum',
        shortLabel: 'Curriculum',
        icon: FileText,
      },
      {
        id: 'learning-resources',
        label: 'Resources',
        shortLabel: 'Resources',
        icon: FolderLock,
      },
      {
        id: 'chat-moderation',
        label: 'Community',
        shortLabel: 'Community',
        icon: MessageSquareWarning,
      },
    ],
  },
  {
    group: 'Analytics & Settings',
    items: [
      {
        id: 'reports-analytics',
        label: 'Analytics',
        shortLabel: 'Analytics',
        icon: BarChart3,
      },
      {
        id: 'platform-settings',
        label: 'Settings',
        shortLabel: 'Settings',
        icon: Settings,
      },
    ],
  },
];

const ALL_ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  onNavigate,
  activeSection: controlledSection,
  onSelectSection,
}) => {
  const { profile, signOut } = useAuth();
  const [internalSection, setInternalSection] = useState<AdminSectionId>('overview');
  const activeSection = controlledSection ?? internalSection;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<AdminPortalSnapshot | null>(null);
  const [membershipSnapshot, setMembershipSnapshot] =
    useState<AdminMembershipSnapshot | null>(null);
  const [supportsMultiMembership, setSupportsMultiMembership] =
    useState<boolean>(false);
  const [membershipSchemaWarning, setMembershipSchemaWarning] = useState<
    string | null
  >(null);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRow[]>([]);
  const [supportError, setSupportError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmConfig, setConfirmConfig] = useState<AdminConfirmConfig | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    setSupportError(null);
    try {
      const [data, membershipRes, ticketsRes] = await Promise.all([
        fetchAdminSnapshot(),
        fetchAdminMembershipSnapshot().catch((err) => ({
          snapshot: null,
          supportsMultiMembership: false,
          schemaWarning:
            err instanceof Error
              ? err.message
              : 'Unable to query membership and payment records.',
        })),
        fetchAdminSupportTickets()
          .then((rows) => ({ rows, error: null as string | null }))
          .catch((err) => ({
            rows: [] as SupportTicketRow[],
            error:
              err instanceof Error
                ? err.message
                : 'Unable to query support tickets.',
          })),
      ]);
      setSnapshot(data);
      setMembershipSnapshot(membershipRes.snapshot);
      setSupportsMultiMembership(membershipRes.supportsMultiMembership);
      setMembershipSchemaWarning(membershipRes.schemaWarning);
      setSupportTickets(ticketsRes.rows);
      setSupportError(ticketsRes.error);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load administrator data from Supabase.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleNotify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  const handleSelectSection = useCallback(
    (id: AdminSectionId) => {
      setInternalSection(id);
      onSelectSection?.(id);
      setMobileDrawerOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [onSelectSection]
  );

  const activeNavItem =
    ALL_ADMIN_NAV_ITEMS.find((item) => item.id === activeSection) ??
    ALL_ADMIN_NAV_ITEMS[0];
  const pendingCount = snapshot?.pendingLearners.length ?? 0;
  const pendingPaymentsCount = (membershipSnapshot?.paymentRecords ?? []).filter(
    (p) => p.verification_status === 'pending'
  ).length;
  const openTicketsCount = supportTickets.filter(
    (t) => t.status === 'open' || t.status === 'in_progress'
  ).length;

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      {/* Sidebar Brand Header */}
      <div
        className={`flex h-16 items-center border-b border-white/10 px-4 ${
          sidebarCollapsed && !isMobile ? 'justify-center' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectSection('overview')}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
          aria-label="DWAYZ Admin Console Overview"
        >
          <img
            src={ASSETS.logo}
            alt="DWAYZ Logo"
            className="h-9 w-9 shrink-0 rounded-lg border border-[#F4BE2C]/40 bg-black object-cover"
          />
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0 leading-none">
              <span className="block truncate text-sm font-bold tracking-tight text-white">
                DWAYZ ADMIN
              </span>
              <span className="mt-1 block truncate text-[10px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Admin Console
              </span>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation drawer"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-7 w-7 items-center justify-center rounded-md border border-white/10 text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white lg:inline-flex cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label="Administrator Portal Navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.group}>
            {(!sidebarCollapsed || isMobile) && (
              <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.16em] text-[#64748B] uppercase">
                {group.group}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const showBadgeCount =
                  item.id === 'registration-approvals'
                    ? pendingCount
                    : item.id === 'payment-verification'
                      ? pendingPaymentsCount
                      : item.id === 'support-tickets'
                        ? openTicketsCount
                        : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed && !isMobile ? item.label : undefined}
                    onClick={() => handleSelectSection(item.id)}
                    className={`flex min-h-[42px] w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                      sidebarCollapsed && !isMobile
                        ? 'justify-center'
                        : 'justify-between gap-2.5'
                    } ${
                      isActive
                        ? 'bg-[#F4BE2C] text-[#030B1C]'
                        : 'text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {(!sidebarCollapsed || isMobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>

                    {showBadgeCount > 0 && (!sidebarCollapsed || isMobile) && (
                      <span
                        className={`font-mono-tabular text-[11px] font-bold ${
                          isActive ? 'text-[#030B1C]' : 'text-[#F4BE2C]'
                        }`}
                      >
                        {showBadgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer: Admin Identity + Public Site + Sign Out */}
      <div className="border-t border-white/10 p-3 space-y-2">
        {(!sidebarCollapsed || isMobile) && (
          <div className="rounded-xl border border-white/10 bg-[#030B1C] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F4BE2C]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{profile?.fullName ?? 'Administrator'}</span>
            </div>
            <p className="mt-1 truncate font-mono-tabular text-[11px] text-[#94A3B8]">
              {profile?.email}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => onNavigate('home')}
          title="Open Public Website"
          className={`flex min-h-[38px] w-full items-center rounded-xl border border-white/10 bg-[#030B1C] px-3 py-2 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer ${
            sidebarCollapsed && !isMobile ? 'justify-center' : 'gap-2.5'
          }`}
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {(!sidebarCollapsed || isMobile) && <span>Public Website</span>}
        </button>

        <button
          type="button"
          onClick={() => void signOut().then(() => onNavigate('login'))}
          title="Sign Out"
          className={`flex min-h-[38px] w-full items-center rounded-xl border border-red-400/25 bg-red-950/25 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer ${
            sidebarCollapsed && !isMobile ? 'justify-center' : 'gap-2.5'
          }`}
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {(!sidebarCollapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#030B1C] text-white">
      {/* Fixed Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-white/10 bg-[#061124] transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#030B1C]/80 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Administrator Mobile Menu"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-72 max-w-[85vw] border-r border-white/10 bg-[#061124]"
          >
            {renderNavContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Dedicated Admin Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-[#061124]/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open administrator navigation"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#07152B] text-white hover:border-[#F4BE2C] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                DWAYZ Admin Portal
              </p>
              <p className="truncate text-sm font-semibold text-white">
                {activeNavItem.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {pendingPaymentsCount > 0 && activeSection !== 'payment-verification' && (
              <button
                type="button"
                onClick={() => handleSelectSection('payment-verification')}
                className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/45 bg-[#0B1B36] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono-tabular">
                  {pendingPaymentsCount} Pending Payments
                </span>
              </button>
            )}

            {pendingCount > 0 && activeSection !== 'registration-approvals' && (
              <button
                type="button"
                onClick={() => handleSelectSection('registration-approvals')}
                className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/45 bg-[#0B1B36] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono-tabular">{pendingCount} Pending Review</span>
              </button>
            )}

            {openTicketsCount > 0 && activeSection !== 'support-tickets' && (
              <button
                type="button"
                onClick={() => handleSelectSection('support-tickets')}
                className="hidden md:inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/45 bg-[#0B1B36] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
              >
                <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono-tabular">{openTicketsCount} Open Tickets</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadSnapshot()}
              aria-label="Refresh administrator workspace"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('login'))}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Action Toast Banner */}
        {toast && (
          <div className="mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-8">
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                toast.type === 'success'
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="text-white/70 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Section Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeSection === 'overview' && (
            <AdminOverviewSection
              snapshot={snapshot}
              membershipSnapshot={membershipSnapshot}
              openTicketsCount={openTicketsCount}
              isLoading={isLoading}
              error={loadError}
              onRefresh={() => void loadSnapshot()}
              onNavigateSection={handleSelectSection}
            />
          )}

          {activeSection === 'live-classroom' && (
            <AdminLiveClassroomSection
              currentAdminId={profile?.id ?? ''}
              currentAdminName={profile?.fullName ?? 'DWAYZ Instructor'}
              onNotify={handleNotify}
            />
          )}

          {activeSection === 'registration-approvals' && (
            <AdminRegistrationSection
              learners={snapshot?.learners ?? []}
              pendingLearners={snapshot?.pendingLearners ?? []}
              adminProfiles={snapshot?.adminProfiles ?? []}
              courses={snapshot?.courses ?? []}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'payment-verification' && (
            <AdminPaymentsSection
              currentAdminId={profile?.id ?? ''}
              learners={snapshot?.learners ?? []}
              adminProfiles={snapshot?.adminProfiles ?? []}
              membershipSnapshot={membershipSnapshot}
              membershipSchemaWarning={membershipSchemaWarning}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'learner-management' && (
            <AdminLearnerDirectorySection
              currentAdminId={profile?.id ?? ''}
              learners={snapshot?.learners ?? []}
              adminProfiles={snapshot?.adminProfiles ?? []}
              courses={snapshot?.courses ?? []}
              enrollments={snapshot?.enrollments ?? []}
              lessonProgress={snapshot?.lessonProgress ?? []}
              membershipSnapshot={membershipSnapshot}
              supportsMultiMembership={supportsMultiMembership}
              membershipSchemaWarning={membershipSchemaWarning}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'course-management' && (
            <AdminCourseSection
              currentAdminId={profile?.id ?? ''}
              courses={snapshot?.courses ?? []}
              modules={snapshot?.modules ?? []}
              lessons={snapshot?.lessons ?? []}
              enrollments={snapshot?.enrollments ?? []}
              membershipSnapshot={membershipSnapshot}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'lesson-management' && (
            <AdminCurriculumSection
              courses={snapshot?.courses ?? []}
              modules={snapshot?.modules ?? []}
              lessons={snapshot?.lessons ?? []}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'learning-resources' && (
            <AdminResourcesSection
              currentAdminId={profile?.id ?? ''}
              courses={snapshot?.courses ?? []}
              modules={snapshot?.modules ?? []}
              resources={snapshot?.resources ?? []}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'chat-moderation' && (
            <AdminCommunitySection
              currentAdminId={profile?.id ?? ''}
              courses={snapshot?.courses ?? []}
              learners={snapshot?.learners ?? []}
              adminProfiles={snapshot?.adminProfiles ?? []}
              chatRooms={snapshot?.chatRooms ?? []}
              chatMessages={snapshot?.chatMessages ?? []}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
              onRequestConfirm={setConfirmConfig}
            />
          )}

          {activeSection === 'reports-analytics' && (
            <AdminAnalyticsSection
              snapshot={snapshot}
              isLoading={isLoading}
              error={loadError}
              onRefresh={loadSnapshot}
            />
          )}

          {activeSection === 'support-tickets' && (
            <AdminSupportSection
              tickets={supportTickets}
              isLoading={isLoading}
              error={supportError}
              onRefresh={loadSnapshot}
              onNotify={handleNotify}
            />
          )}

          {activeSection === 'platform-settings' && (
            <AdminSettingsSection
              onNavigate={onNavigate}
              onNavigateSection={handleSelectSection}
            />
          )}
        </main>
      </div>

      {/* Shared Confirmation Modal */}
      <AdminConfirmDialog
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />
    </div>
  );
};
