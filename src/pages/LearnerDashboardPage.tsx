import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  FolderLock,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessagesSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured, SUPABASE_INTEGRATION_CONTRACTS } from '../lib/supabaseConfig';
import { AdminChatMessageRow, AdminCourseRow } from '../services/adminService';
import {
  cancelLearnerUpgradeRequest,
  fetchAuthorizedRoomMessages,
  fetchLearnerPortalSnapshot,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  isMembershipCurrentlyActive,
  LearnerPortalSnapshot,
  MembershipPackageRow,
  PAYMENT_METHOD_OPTIONS,
  postLearnerChatMessage,
  resolveProtectedMediaUrl,
  submitIndependentCourseRequest,
  upsertLearnerLessonProgress,
} from '../services/membershipService';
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

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const LearnerDashboardPage: React.FC<LearnerDashboardPageProps> = ({
  onNavigate,
}) => {
  const { profile, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<LearnerSectionId>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<LearnerPortalSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Course / Lesson workspace state
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [lessonMediaUrl, setLessonMediaUrl] = useState<string | null>(null);
  const [isOpeningMedia, setIsOpeningMedia] = useState(false);
  const [isSavingProgress, setIsSavingProgress] = useState(false);

  // Independent course access request modal state
  const [requestTargetPkg, setRequestTargetPkg] =
    useState<MembershipPackageRow | null>(null);
  const [reqPaymentChannel, setReqPaymentChannel] = useState('mtn_momo');
  const [reqPaymentRef, setReqPaymentRef] = useState('');
  const [reqContact, setReqContact] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  // Private Chat state
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomMessages, setRoomMessages] = useState<AdminChatMessageRow[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);

  const supabaseReady = isSupabaseConfigured;

  const loadWorkspace = useCallback(async () => {
    if (!profile?.id || !supabaseReady) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLearnerPortalSnapshot(profile.id);
      setSnapshot(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load your learner workspace from Supabase.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [profile?.id, supabaseReady]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 5500);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const activeMemberships = useMemo(
    () =>
      (snapshot?.memberships ?? []).filter((m) => isMembershipCurrentlyActive(m)),
    [snapshot?.memberships]
  );

  const packageById = useMemo(
    () => new Map((snapshot?.packages ?? []).map((p) => [p.id, p])),
    [snapshot?.packages]
  );

  const courseById = useMemo(
    () => new Map((snapshot?.courses ?? []).map((c) => [c.id, c])),
    [snapshot?.courses]
  );

  const activePackageIds = useMemo(
    () => new Set(activeMemberships.map((m) => m.package_id)),
    [activeMemberships]
  );

  const authorizedCourseMap = useMemo(() => {
    const map = new Map<
      string,
      {
        course: AdminCourseRow;
        sourceLabel: string;
        packageName: string | null;
        statusLabel: string;
        startedAt: string | null;
        expiresAt: string | null;
      }
    >();

    if (!snapshot) return map;

    // 1. From active independent memberships -> package_courses
    for (const membership of activeMemberships) {
      const pkg = packageById.get(membership.package_id);
      const mapped = snapshot.packageCourses.filter(
        (pc) => pc.package_id === membership.package_id
      );
      for (const pc of mapped) {
        const c = courseById.get(pc.course_id);
        if (c && c.is_published && !c.is_archived && !map.has(c.id)) {
          map.set(c.id, {
            course: c,
            sourceLabel: pkg?.name ?? 'Active Membership',
            packageName: pkg?.name ?? null,
            statusLabel: 'Active',
            startedAt: membership.started_at,
            expiresAt: membership.expires_at,
          });
        }
      }
    }

    // 2. From direct course enrollments
    for (const enr of snapshot.enrollments) {
      const notExpired =
        !enr.expires_at || new Date(enr.expires_at).getTime() > Date.now();
      if (
        (enr.status === 'active' || enr.status === 'completed') &&
        notExpired
      ) {
        const c = courseById.get(enr.course_id);
        if (c && c.is_published && !c.is_archived && !map.has(c.id)) {
          map.set(c.id, {
            course: c,
            sourceLabel: 'Direct Enrollment',
            packageName: null,
            statusLabel: enr.status === 'completed' ? 'Completed' : 'Active',
            startedAt: enr.enrolled_at,
            expiresAt: enr.expires_at,
          });
        }
      }
    }

    return map;
  }, [snapshot, activeMemberships, packageById, courseById]);

  const authorizedCourses = useMemo(
    () => Array.from(authorizedCourseMap.values()),
    [authorizedCourseMap]
  );

  // Courses visible in Lessons tab (authorized courses + any course having preview lessons returned by RLS)
  const studyCourses = useMemo(() => {
    if (!snapshot) return [];
    const allowedIds = new Set(authorizedCourseMap.keys());
    for (const l of snapshot.lessons) {
      allowedIds.add(l.course_id);
    }
    return snapshot.courses.filter((c) => allowedIds.has(c.id));
  }, [snapshot, authorizedCourseMap]);

  useEffect(() => {
    if (studyCourses.length === 0) {
      setSelectedCourseId((prev) => (prev === '' ? prev : ''));
      return;
    }
    setSelectedCourseId((prev) =>
      studyCourses.some((c) => c.id === prev) ? prev : studyCourses[0].id
    );
  }, [studyCourses]);

  const lessonsForSelectedCourse = useMemo(() => {
    if (!snapshot || !selectedCourseId) return [];
    return snapshot.lessons.filter((l) => l.course_id === selectedCourseId);
  }, [snapshot, selectedCourseId]);

  const modulesForSelectedCourse = useMemo(() => {
    if (!snapshot || !selectedCourseId) return [];
    return snapshot.modules.filter((m) => m.course_id === selectedCourseId);
  }, [snapshot, selectedCourseId]);

  useEffect(() => {
    if (lessonsForSelectedCourse.length === 0) {
      setSelectedLessonId((prev) => (prev === '' ? prev : ''));
      return;
    }
    setSelectedLessonId((prev) =>
      lessonsForSelectedCourse.some((l) => l.id === prev)
        ? prev
        : lessonsForSelectedCourse[0].id
    );
  }, [lessonsForSelectedCourse]);

  const selectedLesson = useMemo(
    () => lessonsForSelectedCourse.find((l) => l.id === selectedLessonId) ?? null,
    [lessonsForSelectedCourse, selectedLessonId]
  );

  useEffect(() => {
    setLessonMediaUrl((prev) => (prev === null ? prev : null));
  }, [selectedLessonId]);

  const progressByLessonId = useMemo(
    () => new Map((snapshot?.lessonProgress ?? []).map((p) => [p.lesson_id, p])),
    [snapshot?.lessonProgress]
  );

  // Chat room selection
  const chatRooms = useMemo(() => snapshot?.chatRooms ?? [], [snapshot?.chatRooms]);
  useEffect(() => {
    if (chatRooms.length === 0) {
      setSelectedRoomId((prev) => (prev === '' ? prev : ''));
      setRoomMessages((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    setSelectedRoomId((prev) =>
      chatRooms.some((r) => r.id === prev) ? prev : chatRooms[0].id
    );
  }, [chatRooms]);

  const selectedRoom = useMemo(
    () => chatRooms.find((r) => r.id === selectedRoomId) ?? null,
    [chatRooms, selectedRoomId]
  );

  const loadSelectedRoomMessages = useCallback(async (roomId: string) => {
    if (!roomId) {
      setRoomMessages([]);
      return;
    }
    setIsLoadingMessages(true);
    setChatError(null);
    try {
      const msgs = await fetchAuthorizedRoomMessages(roomId);
      setRoomMessages(msgs);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to load channel messages.'
      );
      setRoomMessages([]);
    } finally {
      setIsLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection === 'private-chat' && selectedRoomId) {
      void loadSelectedRoomMessages(selectedRoomId);
    }
  }, [activeSection, selectedRoomId, loadSelectedRoomMessages]);

  const availableToRequestPackages = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.packages.filter(
      (p) => p.is_active && !activePackageIds.has(p.id)
    );
  }, [snapshot, activePackageIds]);

  const openRequestByPackageId = useMemo(() => {
    const map = new Map<string, (typeof snapshot extends null ? never : NonNullable<typeof snapshot>['upgradeRequests'][number])>();
    for (const r of snapshot?.upgradeRequests ?? []) {
      if (
        (r.status === 'pending' || r.status === 'payment_submitted') &&
        !map.has(r.requested_package_id)
      ) {
        map.set(r.requested_package_id, r);
      }
    }
    return map;
  }, [snapshot?.upgradeRequests]);

  const activeItem =
    LEARNER_NAV_ITEMS.find((item) => item.id === activeSection) ??
    LEARNER_NAV_ITEMS[0];

  const handleSelectSection = (id: LearnerSectionId) => {
    setActiveSection(id);
    setDrawerOpen(false);
  };

  const handleContinueCourse = (courseId?: string) => {
    if (courseId) {
      setSelectedCourseId(courseId);
    }
    setActiveSection('lessons');
  };

  const handleOpenLessonMedia = async () => {
    if (!selectedLesson?.storage_bucket || !selectedLesson.storage_path) return;
    setIsOpeningMedia(true);
    try {
      const url = await resolveProtectedMediaUrl({
        storageBucket: selectedLesson.storage_bucket,
        storagePath: selectedLesson.storage_path,
      });
      setLessonMediaUrl(url);
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to retrieve signed media URL.',
      });
    } finally {
      setIsOpeningMedia(false);
    }
  };

  const handleToggleLessonComplete = async (completed: boolean) => {
    if (!profile?.id || !selectedLesson || isSavingProgress) return;
    setIsSavingProgress(true);
    try {
      await upsertLearnerLessonProgress({
        userId: profile.id,
        courseId: selectedLesson.course_id,
        lessonId: selectedLesson.id,
        completed,
      });
      await loadWorkspace();
      setBanner({
        type: 'success',
        message: completed
          ? `Marked "${selectedLesson.title}" as completed.`
          : `Updated progress for "${selectedLesson.title}".`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to save lesson progress.',
      });
    } finally {
      setIsSavingProgress(false);
    }
  };

  const handleOpenResource = async (res: NonNullable<typeof snapshot>['resources'][number]) => {
    try {
      const url = await resolveProtectedMediaUrl({
        externalUrl: res.external_url,
        storageBucket: res.storage_bucket,
        storagePath: res.storage_path,
      });
      if (!url) {
        setBanner({
          type: 'error',
          message: 'No file or external link is attached to this resource yet.',
        });
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to open protected resource.',
      });
    }
  };

  const handleSubmitCourseRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id || !requestTargetPkg || isSubmittingRequest) return;
    setIsSubmittingRequest(true);
    try {
      await submitIndependentCourseRequest({
        userId: profile.id,
        requestedPackageId: requestTargetPkg.id,
        paymentChannel: reqPaymentChannel,
        paymentReference: reqPaymentRef,
        preferredContact: reqContact,
        learnerNote: reqNote,
      });
      await loadWorkspace();
      setBanner({
        type: 'success',
        message: `Submitted access request for "${requestTargetPkg.name}". Access activates once an administrator verifies your payment.`,
      });
      setRequestTargetPkg(null);
      setReqPaymentRef('');
      setReqContact('');
      setReqNote('');
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to submit course request.',
      });
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleCancelRequest = async (requestId: string, pkgName: string) => {
    try {
      await cancelLearnerUpgradeRequest(requestId);
      await loadWorkspace();
      setBanner({
        type: 'success',
        message: `Cancelled pending request for "${pkgName}".`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to cancel access request.',
      });
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id || !selectedRoom || !chatDraft.trim() || isSendingChat) {
      return;
    }
    setIsSendingChat(true);
    setChatError(null);
    try {
      await postLearnerChatMessage({
        roomId: selectedRoom.id,
        senderId: profile.id,
        body: chatDraft,
      });
      setChatDraft('');
      await loadSelectedRoomMessages(selectedRoom.id);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to send message.'
      );
    } finally {
      setIsSendingChat(false);
    }
  };

  const totalAccessibleLessons = snapshot?.lessons.length ?? 0;
  const completedLessonsCount = (snapshot?.lessonProgress ?? []).filter(
    (p) => p.completed
  ).length;
  const completionPct =
    totalAccessibleLessons > 0
      ? Math.round((completedLessonsCount / totalAccessibleLessons) * 100)
      : 0;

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

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs text-[#B8C2D2]">
              {profile?.fullName ?? 'Approved Learner'}
            </span>
            {supabaseReady && (
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                aria-label="Refresh learner workspace"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">Sync</span>
              </button>
            )}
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
        <div className="min-w-0 flex-1 space-y-5 p-4 sm:p-6 lg:p-8">
          {banner && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                banner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-red-300 bg-red-50 text-red-900'
              }`}
            >
              <span>{banner.message}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss notification"
                className="cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="rounded-lg bg-[#030B1C] px-3 py-1.5 font-semibold text-white hover:text-[#F4BE2C] cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {snapshot?.schemaWarning && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{snapshot.schemaWarning}</span>
            </div>
          )}

          {!supabaseReady && (
            <div className="rounded-xl border border-[#07152B]/15 bg-white p-4 text-xs text-[#475569]">
              Supabase environment variables are not configured in this preview. Connect{' '}
              <span className="font-mono-tabular font-semibold text-[#030B1C]">
                VITE_SUPABASE_URL
              </span>{' '}
              and{' '}
              <span className="font-mono-tabular font-semibold text-[#030B1C]">
                VITE_SUPABASE_PUBLISHABLE_KEY
              </span>{' '}
              to load live courses, memberships, lessons, and private chat rooms.
            </div>
          )}

          {/* OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
                  Learner Dashboard Overview
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Access your independently assigned DWAYZ Forex Academy courses, private
                  curriculum lessons, learning resources, and course community channels.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Membership State</p>
                  <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C] capitalize">
                    {profile?.approvalStatus ?? 'Approved'}
                  </p>
                  <p className="mt-1 text-xs text-[#D99B13]">RLS verified</p>
                </div>

                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Active Memberships</p>
                  <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C]">
                    {activeMemberships.length > 0
                      ? activeMemberships.length
                      : authorizedCourses.length}
                  </p>
                  <p className="mt-1 truncate text-xs text-[#475569]">
                    {activeMemberships.length > 0
                      ? activeMemberships
                          .map((m) => packageById.get(m.package_id)?.name ?? 'Course')
                          .join(', ')
                      : authorizedCourses.length > 0
                        ? authorizedCourses.map((c) => c.course.title).join(', ')
                        : 'No active courses yet'}
                  </p>
                </div>

                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Lessons Completed</p>
                  <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C]">
                    {completedLessonsCount} / {totalAccessibleLessons}
                  </p>
                  <p className="mt-1 text-xs text-[#D99B13]">
                    {completionPct}% completed
                  </p>
                </div>

                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Authorized Chat Rooms</p>
                  <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C]">
                    {chatRooms.length}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Independent channel access
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('my-courses')}
                  className="rounded-xl border border-[#07152B]/12 bg-white p-5 text-left transition-colors hover:border-[#D99B13] cursor-pointer"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#D99B13] uppercase">
                    Independent Courses
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#030B1C]">
                    View My Courses
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Open your active courses or request independent access to Full Course or
                    Psychological Course.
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
                    Open Private Chat ({chatRooms.length})
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Join discussions exclusively for the course memberships assigned to your
                    account.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* MY COURSES (INDEPENDENT COURSE CARDS) */}
          {activeSection === 'my-courses' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    My Courses
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                    Each course membership is independent. You can hold and study Free Course, Full
                    Course, and Psychological Course individually or simultaneously.
                  </p>
                </div>

                {isLoading && !snapshot ? (
                  <p className="text-sm text-[#64748B]">Loading your course memberships...</p>
                ) : activeMemberships.length === 0 && authorizedCourses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                    No active course memberships or enrollments are currently assigned to your
                    account. Request a course below or contact an administrator.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {/* Render independent cards per active membership package */}
                    {activeMemberships.map((membership) => {
                      const pkg = packageById.get(membership.package_id);
                      const mappedCourses = (snapshot?.packageCourses ?? [])
                        .filter((pc) => pc.package_id === membership.package_id)
                        .map((pc) => courseById.get(pc.course_id))
                        .filter((c): c is AdminCourseRow => Boolean(c));
                      const primaryCourse = mappedCourses[0] ?? null;

                      return (
                        <div
                          key={membership.id}
                          className="flex flex-col justify-between rounded-xl border border-[#07152B]/15 bg-[#F8FAFC] p-5"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <span className="rounded-md bg-[#030B1C] px-2.5 py-1 font-mono-tabular text-[11px] font-bold text-[#F4BE2C]">
                                {pkg?.badge_label || 'ACTIVE COURSE'}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Active</span>
                              </span>
                            </div>

                            <div>
                              <h2 className="font-display text-lg font-bold text-[#030B1C]">
                                {pkg?.name ?? primaryCourse?.title ?? 'Course Membership'}
                              </h2>
                              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                                {pkg?.description ||
                                  primaryCourse?.description ||
                                  'Independent DWAYZ Forex Academy course membership.'}
                              </p>
                            </div>

                            {mappedCourses.length > 0 && (
                              <div className="space-y-1 border-t border-[#07152B]/10 pt-2.5">
                                <p className="text-[11px] font-semibold text-[#64748B] uppercase">
                                  Included Curriculum ({mappedCourses.length})
                                </p>
                                <ul className="space-y-1 text-xs text-[#030B1C]">
                                  {mappedCourses.map((c) => (
                                    <li key={c.id} className="truncate font-medium">
                                      • {c.title}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="text-[11px] text-[#64748B] font-mono-tabular">
                              Started {formatShortDate(membership.started_at)}
                              {membership.expires_at
                                ? ` · Expires ${formatShortDate(membership.expires_at)}`
                                : ' · Ongoing access'}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleContinueCourse(primaryCourse?.id)}
                            className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] transition-colors hover:bg-[#0B1B36] cursor-pointer"
                          >
                            <span>Continue Learning</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}

                    {/* Render direct enrollments not already covered by an active package card */}
                    {authorizedCourses
                      .filter((entry) => entry.packageName === null)
                      .map((entry) => (
                        <div
                          key={entry.course.id}
                          className="flex flex-col justify-between rounded-xl border border-[#07152B]/15 bg-[#F8FAFC] p-5"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <span className="rounded-md bg-[#030B1C] px-2.5 py-1 text-[11px] font-bold text-[#F4BE2C]">
                                {entry.course.level}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>{entry.statusLabel}</span>
                              </span>
                            </div>
                            <div>
                              <h2 className="font-display text-lg font-bold text-[#030B1C]">
                                {entry.course.title}
                              </h2>
                              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                                {entry.course.description || entry.course.subtitle}
                              </p>
                            </div>
                            <p className="font-mono-tabular text-[11px] text-[#64748B]">
                              Enrolled {formatShortDate(entry.startedAt)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleContinueCourse(entry.course.id)}
                            className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] transition-colors hover:bg-[#0B1B36] cursor-pointer"
                          >
                            <span>Continue Learning</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Additional Independent Courses Available to Request */}
              {availableToRequestPackages.length > 0 && (
                <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#030B1C]">
                      Additional Independent Courses
                    </h2>
                    <p className="mt-1 text-xs text-[#475569]">
                      Every course can be requested independently. Paid courses remain locked until
                      manual payment verification is completed by an administrator.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {availableToRequestPackages.map((pkg) => {
                      const openReq = openRequestByPackageId.get(pkg.id);
                      const pendingPay = (snapshot?.paymentRecords ?? []).find(
                        (p) =>
                          p.package_id === pkg.id && p.verification_status === 'pending'
                      );
                      return (
                        <div
                          key={pkg.id}
                          className="flex flex-col justify-between rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-base font-bold text-[#030B1C]">
                                {pkg.name}
                              </span>
                              <span className="rounded bg-[#030B1C] px-2.5 py-0.5 font-mono-tabular text-xs font-bold text-[#F4BE2C]">
                                {formatPackagePriceUgx(pkg.price_ugx)}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-[#475569]">
                              {pkg.description || pkg.tagline}
                            </p>
                            {pendingPay && (
                              <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                                Pending payment recorded (Ref: {pendingPay.external_reference}).
                                Access unlocks once verified by an administrator.
                              </p>
                            )}
                          </div>

                          <div className="mt-4">
                            {openReq ? (
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>
                                    Request {openReq.status.replace(/_/g, ' ')}
                                    {openReq.payment_reference
                                      ? ` (${openReq.payment_reference})`
                                      : ''}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCancelRequest(openReq.id, pkg.name)
                                  }
                                  className="font-semibold text-red-700 underline hover:text-red-900 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : pkg.price_ugx > 0 ? (
                              <button
                                type="button"
                                onClick={() => setRequestTargetPkg(pkg)}
                                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-[#030B1C] bg-white px-4 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#030B1C] hover:text-[#F4BE2C] cursor-pointer"
                              >
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Request Course Access</span>
                              </button>
                            ) : (
                              <p className="text-xs text-[#64748B]">
                                Contact an administrator to restore or assign Free Course access.
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* LESSONS (STRICTLY RLS AUTHORIZED) */}
          {activeSection === 'lessons' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    Lessons
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#475569]">
                    Only lessons from your active authorized courses (and published preview lessons)
                    are returned by PostgreSQL Row Level Security.
                  </p>
                </div>

                {studyCourses.length > 0 && (
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    aria-label="Select authorized course"
                    className="h-10 rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                  >
                    {studyCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {studyCourses.length === 0 || lessonsForSelectedCourse.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-[#07152B]/25 bg-[#030B1C] p-6 text-center text-white">
                  <Lock className="h-7 w-7 text-[#F4BE2C]" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-bold">
                    No Authorized Lessons Available
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-[#B8C2D2]">
                    Lessons unlock automatically once you hold an active course membership or
                    enrollment and published lessons exist for that course.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Lesson Stage */}
                  <div className="lg:col-span-8 space-y-4 rounded-xl border border-[#07152B]/12 bg-[#030B1C] p-5 sm:p-6 text-white">
                    {selectedLesson && (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                          <div>
                            <p className="font-mono-tabular text-[11px] font-semibold text-[#F4BE2C] uppercase">
                              {selectedLesson.content_type.replace(/_/g, ' ')}
                              {selectedLesson.duration_minutes
                                ? ` · ${selectedLesson.duration_minutes} min`
                                : ''}
                              {selectedLesson.is_preview ? ' · Preview' : ''}
                            </p>
                            <h2 className="mt-1 font-display text-xl font-bold text-white">
                              {selectedLesson.title}
                            </h2>
                          </div>

                          <button
                            type="button"
                            disabled={isSavingProgress}
                            onClick={() =>
                              void handleToggleLessonComplete(
                                !progressByLessonId.get(selectedLesson.id)?.completed
                              )
                            }
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              progressByLessonId.get(selectedLesson.id)?.completed
                                ? 'bg-emerald-500 text-white'
                                : 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#D99B13]'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isSavingProgress
                                ? 'Saving...'
                                : progressByLessonId.get(selectedLesson.id)?.completed
                                  ? 'Completed'
                                  : 'Mark Complete'}
                            </span>
                          </button>
                        </div>

                        {selectedLesson.summary && (
                          <p className="text-sm leading-relaxed text-[#E2E8F0]">
                            {selectedLesson.summary}
                          </p>
                        )}

                        {selectedLesson.content_markdown && (
                          <div className="rounded-xl border border-white/10 bg-[#07152B] p-4 text-xs leading-relaxed text-[#CBD5E1] whitespace-pre-wrap">
                            {selectedLesson.content_markdown}
                          </div>
                        )}

                        {selectedLesson.storage_bucket && selectedLesson.storage_path && (
                          <div className="space-y-3 rounded-xl border border-white/10 bg-[#07152B] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#F4BE2C]">
                                Protected Lesson Media
                              </span>
                              <button
                                type="button"
                                disabled={isOpeningMedia}
                                onClick={() => void handleOpenLessonMedia()}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>
                                  {isOpeningMedia
                                    ? 'Authorizing URL...'
                                    : 'Load Lesson File'}
                                </span>
                              </button>
                            </div>
                            {lessonMediaUrl && (
                              <a
                                href={lessonMediaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 underline"
                              >
                                <span>Open Authorized Media (90s signed link)</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Curriculum Outline */}
                  <div className="lg:col-span-4 space-y-3 rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-4">
                    <p className="text-xs font-semibold tracking-wider text-[#030B1C] uppercase">
                      Curriculum Outline ({lessonsForSelectedCourse.length})
                    </p>
                    <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                      {modulesForSelectedCourse.length > 0 ? (
                        modulesForSelectedCourse.map((mod) => {
                          const modLessons = lessonsForSelectedCourse.filter(
                            (l) => l.module_id === mod.id
                          );
                          if (modLessons.length === 0) return null;
                          return (
                            <div key={mod.id} className="space-y-1.5">
                              <p className="text-[11px] font-bold text-[#64748B] uppercase">
                                {mod.module_order}. {mod.title}
                              </p>
                              {modLessons.map((lesson) => {
                                const done =
                                  progressByLessonId.get(lesson.id)?.completed ?? false;
                                const isSel = lesson.id === selectedLessonId;
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    onClick={() => setSelectedLessonId(lesson.id)}
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold cursor-pointer ${
                                      isSel
                                        ? 'border-[#D99B13] bg-[#030B1C] text-[#F4BE2C]'
                                        : 'border-[#07152B]/10 bg-white text-[#030B1C] hover:border-[#D99B13]'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {lesson.lesson_order}. {lesson.title}
                                    </span>
                                    {done && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })
                      ) : (
                        <div className="space-y-1.5">
                          {lessonsForSelectedCourse.map((lesson) => {
                            const done =
                              progressByLessonId.get(lesson.id)?.completed ?? false;
                            const isSel = lesson.id === selectedLessonId;
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                onClick={() => setSelectedLessonId(lesson.id)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold cursor-pointer ${
                                  isSel
                                    ? 'border-[#D99B13] bg-[#030B1C] text-[#F4BE2C]'
                                    : 'border-[#07152B]/10 bg-white text-[#030B1C] hover:border-[#D99B13]'
                                }`}
                              >
                                <span className="truncate">
                                  {lesson.lesson_order}. {lesson.title}
                                </span>
                                {done && (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* LEARNING PROGRESS */}
          {activeSection === 'learning-progress' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Learning Progress
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Module completion percentages and completed lesson checkpoints synchronized with
                  PostgreSQL (`lesson_progress`).
                </p>
              </div>

              <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#030B1C]">
                  <span>Overall Authorized Curriculum Progress</span>
                  <span className="font-mono-tabular text-[#D99B13]">
                    {completedLessonsCount} / {totalAccessibleLessons} lessons ({completionPct}%)
                  </span>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#07152B]/10">
                  <div
                    className="h-full bg-[#F4BE2C] transition-all"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>

              {studyCourses.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {studyCourses.map((course) => {
                    const courseLessons = (snapshot?.lessons ?? []).filter(
                      (l) => l.course_id === course.id
                    );
                    const done = courseLessons.filter(
                      (l) => progressByLessonId.get(l.id)?.completed
                    ).length;
                    const pct =
                      courseLessons.length > 0
                        ? Math.round((done / courseLessons.length) * 100)
                        : 0;
                    return (
                      <div
                        key={course.id}
                        className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-4"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#030B1C]">
                          <span className="truncate">{course.title}</span>
                          <span className="font-mono-tabular text-[#D99B13]">{pct}%</span>
                        </div>
                        <p className="mt-1 font-mono-tabular text-[11px] text-[#64748B]">
                          {done} / {courseLessons.length} lessons completed
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PRIVATE CHAT (INDEPENDENT ROOMS BY ACTIVE MEMBERSHIP) */}
          {activeSection === 'private-chat' && (
            <div className="space-y-5">
              <div className="overflow-hidden rounded-2xl border border-[#F4BE2C]/35 bg-[#030B1C] text-white">
                {/* Chat Header */}
                <div className="flex flex-col gap-3 border-b border-white/10 bg-[#07152B] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Lock className="h-5 w-5 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                    <div>
                      <h1 className="font-display text-lg font-bold text-white sm:text-xl">
                        Private Course Community Chat
                      </h1>
                      <p className="text-xs text-[#B8C2D2]">
                        Access is isolated per active membership (`General Community Chat`, `Full
                        Course Chat`, `Psychological Course Chat`).
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F4BE2C]">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>RLS Verified Channels ({chatRooms.length})</span>
                  </div>
                </div>

                {/* Authorized Room Tabs */}
                {chatRooms.length > 0 && (
                  <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#061124] px-5 py-3">
                    {chatRooms.map((room) => {
                      const isSel = room.id === selectedRoomId;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setSelectedRoomId(room.id)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#F4BE2C] text-[#030B1C]'
                              : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-[#F4BE2C]'
                          }`}
                        >
                          <span>{room.name}</span>
                          {room.is_locked && (
                            <Lock className="h-3 w-3 opacity-80" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Channel Feed */}
                {chatRooms.length === 0 ? (
                  <div className="px-5 py-10 text-center sm:px-8">
                    <MessagesSquare
                      className="mx-auto h-9 w-9 text-[#F4BE2C]/80"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 font-display text-xl font-bold text-white">
                      No Authorized Chat Rooms Available
                    </h2>
                    <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#B8C2D2] sm:text-sm">
                      Chat rooms unlock automatically based on your active course memberships
                      (Free Course → General Community Chat, Full Course → Full Course Chat,
                      Psychological Course → Psychological Course Chat).
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between border-b border-white/10 px-5 py-2.5 text-xs text-[#94A3B8]">
                      <span>{selectedRoom?.description || selectedRoom?.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          selectedRoomId && void loadSelectedRoomMessages(selectedRoomId)
                        }
                        className="inline-flex items-center gap-1 text-[#F4BE2C] hover:underline cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isLoadingMessages ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {chatError && (
                      <div className="border-b border-red-400/30 bg-red-950/40 px-5 py-2.5 text-xs text-red-200">
                        {chatError}
                      </div>
                    )}

                    <div className="max-h-[360px] min-h-[220px] space-y-3 overflow-y-auto px-5 py-4">
                      {isLoadingMessages ? (
                        <p className="text-xs text-[#94A3B8]">Loading room messages...</p>
                      ) : roomMessages.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#94A3B8]">
                          No messages posted in {selectedRoom?.name} yet.
                        </div>
                      ) : (
                        roomMessages.map((msg) => {
                          const isOwn = msg.sender_id === profile?.id;
                          return (
                            <div
                              key={msg.id}
                              className={`rounded-xl border p-3 text-xs ${
                                isOwn
                                  ? 'border-[#F4BE2C]/40 bg-[#0B1B36]'
                                  : 'border-white/10 bg-[#07152B]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                                <span
                                  className={`font-semibold ${
                                    isOwn ? 'text-[#F4BE2C]' : 'text-white'
                                  }`}
                                >
                                  {isOwn
                                    ? profile?.fullName ?? 'You'
                                    : `Member #${msg.sender_id.slice(0, 6)}`}
                                </span>
                                <span className="font-mono-tabular">
                                  {formatDateTime(msg.created_at)}
                                </span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[#E2E8F0]">
                                {msg.body}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Composer */}
                    <form
                      onSubmit={(e) => void handleSendChat(e)}
                      className="border-t border-white/10 bg-[#07152B] p-4"
                    >
                      {selectedRoom?.is_locked ? (
                        <p className="text-xs text-amber-200">
                          This room is currently locked by an administrator (read-only).
                        </p>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={2000}
                            value={chatDraft}
                            onChange={(e) => setChatDraft(e.target.value)}
                            aria-label="Message input"
                            placeholder={`Message ${selectedRoom?.name ?? 'channel'}...`}
                            className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!chatDraft.trim() || isSendingChat}
                            className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C] px-4 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                            <span className="hidden sm:inline">
                              {isSendingChat ? 'Sending...' : 'Send'}
                            </span>
                          </button>
                        </div>
                      )}
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {/* LEARNING RESOURCES */}
          {activeSection === 'learning-resources' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Private Learning Resources
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Authorized workbooks, chart templates, and study guides filtered strictly by
                  active membership packages and delivered via short-lived Storage signed URLs.
                </p>
              </div>

              {(snapshot?.resources ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                  No published resources are currently available for your active course
                  memberships.
                </div>
              ) : (
                <div className="divide-y divide-[#07152B]/10 rounded-xl border border-[#07152B]/12">
                  {(snapshot?.resources ?? []).map((res) => (
                    <div
                      key={res.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#030B1C]">
                            {res.title}
                          </span>
                          <span className="rounded bg-[#F8FAFC] border border-[#07152B]/15 px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                            {res.category}
                          </span>
                        </div>
                        {res.description && (
                          <p className="text-xs text-[#475569]">{res.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenResource(res)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[#030B1C] px-3.5 py-1.5 text-xs font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Resource</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <p className="font-mono-tabular text-xs text-[#64748B]">
                Storage Bucket: {SUPABASE_INTEGRATION_CONTRACTS.storageBuckets.memberResources}
              </p>
            </div>
          )}

          {/* MY PROFILE */}
          {activeSection === 'my-profile' && (
            <div className="space-y-5">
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

              {snapshot && snapshot.paymentRecords.length > 0 && (
                <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#030B1C]">
                    <CreditCard className="h-4 w-4 text-[#D99B13]" />
                    <span>My Payment Records</span>
                  </div>
                  <div className="divide-y divide-[#07152B]/10 border-t border-b border-[#07152B]/10">
                    {snapshot.paymentRecords.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col gap-1 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-semibold text-[#030B1C]">
                            {packageById.get(p.package_id)?.name ?? 'Course Package'} ·{' '}
                            <span className="font-mono-tabular">
                              {formatPackagePriceUgx(p.amount_ugx)}
                            </span>
                          </p>
                          <p className="font-mono-tabular text-[#64748B]">
                            Ref: {p.external_reference} ·{' '}
                            {formatPaymentMethodLabel(p.payment_method)} ·{' '}
                            {formatShortDate(p.paid_at)}
                          </p>
                        </div>
                        <span className="font-mono-tabular font-semibold uppercase text-[#D99B13]">
                          {p.verification_status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Independent Course Access Request Modal */}
      {requestTargetPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-request-title"
          onClick={() => !isSubmittingRequest && setRequestTargetPkg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#07152B]/20 bg-white p-6 text-[#030B1C] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#D99B13] uppercase">
                  Independent Course Request
                </p>
                <h2 id="course-request-title" className="mt-1 font-display text-lg font-bold">
                  {requestTargetPkg.name} ({formatPackagePriceUgx(requestTargetPkg.price_ugx)})
                </h2>
              </div>
              <button
                type="button"
                disabled={isSubmittingRequest}
                onClick={() => setRequestTargetPkg(null)}
                aria-label="Close course request modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:text-[#030B1C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitCourseRequest(e)}
              className="mt-4 space-y-3.5 text-xs"
            >
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                {requestTargetPkg.payment_instructions ||
                  `Complete manual payment of ${formatPackagePriceUgx(
                    requestTargetPkg.price_ugx
                  )} and submit your transaction reference below for administrator verification.`}
              </p>

              <div>
                <label className="block font-semibold text-[#334155]" htmlFor="req-channel">
                  Payment Channel
                </label>
                <select
                  id="req-channel"
                  value={reqPaymentChannel}
                  onChange={(e) => setReqPaymentChannel(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-[#07152B]/20 bg-[#F8FAFC] px-3 text-xs text-[#030B1C]"
                >
                  {PAYMENT_METHOD_OPTIONS.filter((o) => o.value !== 'waiver').map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#334155]" htmlFor="req-ref">
                  Payment Reference (optional if paying after request)
                </label>
                <input
                  id="req-ref"
                  type="text"
                  value={reqPaymentRef}
                  onChange={(e) => setReqPaymentRef(e.target.value)}
                  placeholder="e.g. MOMO-2026-XXXXX"
                  className="mt-1 h-10 w-full rounded-lg border border-[#07152B]/20 bg-[#F8FAFC] px-3 font-mono-tabular text-xs text-[#030B1C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#334155]" htmlFor="req-contact">
                  Preferred Contact (Phone / WhatsApp)
                </label>
                <input
                  id="req-contact"
                  type="text"
                  value={reqContact}
                  onChange={(e) => setReqContact(e.target.value)}
                  placeholder="+256 7XX XXX XXX"
                  className="mt-1 h-10 w-full rounded-lg border border-[#07152B]/20 bg-[#F8FAFC] px-3 text-xs text-[#030B1C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#334155]" htmlFor="req-note">
                  Note for Administrator
                </label>
                <textarea
                  id="req-note"
                  rows={2}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Any additional payment or scheduling note..."
                  className="mt-1 w-full rounded-lg border border-[#07152B]/20 bg-[#F8FAFC] px-3 py-2 text-xs text-[#030B1C]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#07152B]/10 pt-3">
                <button
                  type="button"
                  disabled={isSubmittingRequest}
                  onClick={() => setRequestTargetPkg(null)}
                  className="rounded-lg border border-[#07152B]/20 px-4 py-2 font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingRequest ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
