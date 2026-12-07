import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  Flag,
  FolderLock,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessagesSquare,
  Radio,
  RefreshCw,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { LearnerLiveClassroomSection } from '../components/LearnerLiveClassroomSection';
import { LearnerLiveTradingChatWorkspace } from '../components/LearnerLiveTradingChatWorkspace';
import { PackageCheckoutModal } from '../components/PackageCheckoutModal';
import { ResourceViewerModal } from '../components/ResourceViewerModal';
import { useAuth } from '../contexts/AuthContext';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  SUPABASE_INTEGRATION_CONTRACTS,
} from '../lib/supabaseConfig';
import { AdminChatMessageRow, AdminCourseRow } from '../services/adminService';
import {
  cancelOwnPendingPayment,
  fetchAuthorizedRoomMessages,
  fetchLearnerPortalSnapshot,
  fetchRoomParticipants,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  formatPaymentProviderLabel,
  isMembershipCurrentlyActive,
  LearnerPortalSnapshot,
  markAllMemberNotificationsRead,
  markMemberNotificationRead,
  MembershipPackageRow,
  PaymentRecordRow,
  postLearnerChatMessage,
  resolveProtectedMediaUrl,
  RoomParticipantInfo,
  upsertLearnerLessonProgress,
} from '../services/membershipService';
import { LearnerSectionId, PageId } from '../types';

interface LearnerDashboardPageProps {
  onNavigate: (page: PageId) => void;
  activeSection?: LearnerSectionId;
  onSelectSection?: (section: LearnerSectionId) => void;
}

const LEARNER_NAV_ITEMS: {
  id: LearnerSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live-classroom', label: 'Live Classroom', icon: Radio },
  { id: 'my-courses', label: 'My Courses', icon: BookOpen },
  { id: 'lessons', label: 'Lessons', icon: FileText },
  { id: 'learning-progress', label: 'Progress', icon: BarChart3 },
  { id: 'private-chat', label: 'Private Chat', icon: MessagesSquare },
  { id: 'learning-resources', label: 'Resources', icon: FolderLock },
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

export const LearnerDashboardPage: React.FC<LearnerDashboardPageProps> = ({
  onNavigate,
  activeSection: controlledSection,
  onSelectSection,
}) => {
  const { profile, signOut } = useAuth();
  const [internalSection, setInternalSection] =
    useState<LearnerSectionId>('overview');
  const activeSection = controlledSection ?? internalSection;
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

  // In-site resource viewer modal state
  const [viewingResource, setViewingResource] = useState<
    NonNullable<LearnerPortalSnapshot['resources'][number]> | null
  >(null);
  const [viewingResourceUrl, setViewingResourceUrl] = useState<string | null>(null);
  const [isLoadingResourceUrl, setIsLoadingResourceUrl] = useState(false);
  const [resourceViewError, setResourceViewError] = useState<string | null>(null);

  // Manual MTN & Airtel Merchant Payment modal state
  const [manualPayPkg, setManualPayPkg] =
    useState<MembershipPackageRow | null>(null);
  const [manualInspectPayment, setManualInspectPayment] =
    useState<PaymentRecordRow | null>(null);
  const [isCancellingPaymentId, setIsCancellingPaymentId] = useState<string | null>(null);

  // Private Chat & Realtime state
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomMessages, setRoomMessages] = useState<AdminChatMessageRow[]>([]);
  const [participantsMap, setParticipantsMap] = useState<Map<string, RoomParticipantInfo>>(
    () => new Map()
  );
  const participantsMapRef = useRef<Map<string, RoomParticipantInfo>>(new Map());
  participantsMapRef.current = participantsMap;
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [failedDraft, setFailedDraft] = useState<string | null>(null);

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

  const activeMembership = activeMemberships[0] ?? null;

  const packageById = useMemo(
    () => new Map((snapshot?.packages ?? []).map((p) => [p.id, p])),
    [snapshot?.packages]
  );

  const activePackage = useMemo(
    () => (activeMembership ? packageById.get(activeMembership.package_id) ?? null : null),
    [activeMembership, packageById]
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
      setParticipantsMap(new Map());
      return;
    }
    setIsLoadingMessages(true);
    setChatError(null);
    try {
      const [msgs, participants] = await Promise.all([
        fetchAuthorizedRoomMessages(roomId),
        fetchRoomParticipants(roomId),
      ]);
      setRoomMessages(msgs);
      setParticipantsMap(participants);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to load channel messages.'
      );
      setRoomMessages([]);
    } finally {
      setIsLoadingMessages(false);
    }
  }, []);

  const isLiveWorkspaceVisible =
    activeSection === 'overview' || activeSection === 'private-chat';

  useEffect(() => {
    if (isLiveWorkspaceVisible && selectedRoomId) {
      void loadSelectedRoomMessages(selectedRoomId);
    }
  }, [isLiveWorkspaceVisible, selectedRoomId, loadSelectedRoomMessages]);

  // Realtime subscription for messages in the currently authorized room
  useEffect(() => {
    if (!supabaseReady || !isLiveWorkspaceVisible || !selectedRoomId) return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`learner-room-messages-${selectedRoomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
          filter: `room_id=eq.${selectedRoomId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as AdminChatMessageRow;
            if (inserted.moderation_status !== 'visible') return;
            setRoomMessages((prev) => {
              if (prev.some((m) => m.id === inserted.id)) return prev;
              const filtered = prev.filter(
                (m) =>
                  !(
                    m.id.startsWith('optimistic-') &&
                    m.sender_id === inserted.sender_id &&
                    m.body === inserted.body
                  )
              );
              return [...filtered, inserted];
            });
            if (!participantsMapRef.current.has(inserted.sender_id)) {
              void fetchRoomParticipants(selectedRoomId).then((updatedMap) => {
                if (updatedMap.size > 0) {
                  setParticipantsMap(updatedMap);
                }
              });
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as AdminChatMessageRow;
            if (updated.moderation_status !== 'visible') {
              setRoomMessages((prev) => prev.filter((m) => m.id !== updated.id));
            } else {
              setRoomMessages((prev) =>
                prev.map((m) => (m.id === updated.id ? updated : m))
              );
            }
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setRoomMessages((prev) => prev.filter((m) => m.id !== oldRow.id));
            }
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [supabaseReady, isLiveWorkspaceVisible, selectedRoomId]);

  // Realtime subscription for automatic package switching & room lock updates
  useEffect(() => {
    if (!supabaseReady || !profile?.id) return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`learner-membership-sync-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'member_memberships',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          setRoomMessages([]);
          setParticipantsMap(new Map());
          setSelectedRoomId('');
          setChatError(null);
          setBanner({
            type: 'success',
            message:
              'Your package membership was updated. Authorized courses and live chat room have been refreshed.',
          });
          void loadWorkspace();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'payment_records',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          void loadWorkspace();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'member_notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          void loadWorkspace();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chat_rooms',
        },
        () => {
          void loadWorkspace();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [supabaseReady, profile?.id, loadWorkspace]);

  const availableToRequestPackages = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.packages.filter(
      (p) => p.is_active && !activePackageIds.has(p.id)
    );
  }, [snapshot, activePackageIds]);

  const unreadNotifications = useMemo(
    () => (snapshot?.notifications ?? []).filter((n) => !n.is_read),
    [snapshot?.notifications]
  );

  const activeMerchantCount = useMemo(
    () =>
      (snapshot?.merchantSettings ?? []).filter(
        (m) => m.is_active && m.merchant_code.trim().length >= 3
      ).length,
    [snapshot?.merchantSettings]
  );

  const activeItem =
    LEARNER_NAV_ITEMS.find((item) => item.id === activeSection) ??
    LEARNER_NAV_ITEMS[0];

  const handleSelectSection = useCallback(
    (id: LearnerSectionId) => {
      setInternalSection(id);
      onSelectSection?.(id);
      setDrawerOpen(false);
    },
    [onSelectSection]
  );

  const handleContinueCourse = (courseId?: string) => {
    if (courseId) {
      setSelectedCourseId(courseId);
    }
    handleSelectSection('lessons');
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
    setViewingResource(res);
    setViewingResourceUrl(null);
    setResourceViewError(null);
    setIsLoadingResourceUrl(true);
    try {
      const url = await resolveProtectedMediaUrl({
        externalUrl: res.external_url,
        storageBucket: res.storage_bucket,
        storagePath: res.storage_path,
      });
      if (!url) {
        setResourceViewError('No file or external link is attached to this resource yet.');
        return;
      }
      setViewingResourceUrl(url);
    } catch (err) {
      setResourceViewError(
        err instanceof Error
          ? err.message
          : 'Unable to open protected resource.'
      );
    } finally {
      setIsLoadingResourceUrl(false);
    }
  };

  const handleCancelPendingPayment = async (paymentId: string, pkgName: string) => {
    if (isCancellingPaymentId) return;
    setIsCancellingPaymentId(paymentId);
    try {
      await cancelOwnPendingPayment(paymentId);
      await loadWorkspace();
      setBanner({
        type: 'success',
        message: `Cancelled pending payment submission for "${pkgName}".`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to cancel pending payment.',
      });
    } finally {
      setIsCancellingPaymentId(null);
    }
  };

  const handleDismissNotification = async (notificationId: string) => {
    try {
      await markMemberNotificationRead(notificationId);
      await loadWorkspace();
    } catch {
      // Non-fatal UI refresh
    }
  };

  const handleDismissAllNotifications = async () => {
    if (!profile?.id) return;
    try {
      await markAllMemberNotificationsRead(profile.id);
      await loadWorkspace();
    } catch {
      // Non-fatal UI refresh
    }
  };

  const handleSendChat = async (e?: React.FormEvent, overrideBody?: string) => {
    if (e) e.preventDefault();
    const rawBody = overrideBody ?? chatDraft;
    const trimmed = rawBody.trim();
    if (!profile?.id || !selectedRoom || !trimmed || isSendingChat) {
      return;
    }

    const optimisticId = `optimistic-${Date.now()}`;
    const optimisticMessage: AdminChatMessageRow = {
      id: optimisticId,
      room_id: selectedRoom.id,
      sender_id: profile.id,
      body: trimmed,
      moderation_status: 'visible',
      moderated_by: null,
      moderated_at: null,
      moderation_reason: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!overrideBody) {
      setChatDraft('');
    }
    setFailedDraft(null);
    setChatError(null);
    setIsSendingChat(true);
    setRoomMessages((prev) => [...prev, optimisticMessage]);

    try {
      const saved = await postLearnerChatMessage({
        roomId: selectedRoom.id,
        senderId: profile.id,
        body: trimmed,
      });
      setRoomMessages((prev) => {
        const withoutOptimistic = prev.filter((m) => m.id !== optimisticId);
        if (withoutOptimistic.some((m) => m.id === saved.id)) {
          return withoutOptimistic;
        }
        return [...withoutOptimistic, saved];
      });
    } catch (err) {
      setRoomMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setFailedDraft(trimmed);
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

          {unreadNotifications.length > 0 && (
            <div className="rounded-2xl border border-[#D99B13]/35 bg-white p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#030B1C] uppercase">
                  <Bell className="h-4 w-4 text-[#D99B13]" aria-hidden="true" />
                  <span>Account &amp; Payment Alerts ({unreadNotifications.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDismissAllNotifications()}
                  className="text-[11px] font-semibold text-[#D99B13] hover:text-[#030B1C] cursor-pointer"
                >
                  Mark all as read
                </button>
              </div>
              <div className="divide-y divide-[#07152B]/10">
                {unreadNotifications.slice(0, 4).map((note) => (
                  <div
                    key={note.id}
                    className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#030B1C]">{note.title}</p>
                      <p className="mt-0.5 text-[#475569]">{note.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDismissNotification(note.id)}
                      className="shrink-0 self-start rounded-lg border border-[#07152B]/15 px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:border-[#D99B13] sm:self-center cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
                  Dashboard Overview
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Review live charts, join your cohort chat, and continue your lessons.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Account Status</p>
                  <p className="mt-2 font-mono-tabular text-lg font-bold text-[#030B1C] capitalize">
                    {profile?.approvalStatus ?? 'Approved'}
                  </p>
                  <p className="mt-1 text-xs text-[#D99B13]">Verified member</p>
                </div>

                <div className="rounded-xl border border-[#07152B]/12 bg-white p-5">
                  <p className="text-xs font-medium text-[#64748B]">Active Package</p>
                  <p className="mt-2 truncate font-display text-lg font-bold text-[#030B1C]">
                    {activePackage?.name ??
                      (authorizedCourses.length > 0
                        ? authorizedCourses[0].course.title
                        : 'No Active Package')}
                  </p>
                  <p className="mt-1 truncate font-mono-tabular text-xs text-[#D99B13]">
                    {activePackage
                      ? `${formatPackagePriceUgx(activePackage.price_ugx)} · ${
                          activeMembership?.status ?? 'active'
                        }`
                      : 'No tier assigned yet'}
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
                  <p className="text-xs font-medium text-[#64748B]">Chat Room</p>
                  <p className="mt-2 truncate font-display text-lg font-bold text-[#030B1C]">
                    {selectedRoom?.name ?? 'Locked'}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    {selectedRoom
                      ? selectedRoom.is_locked
                        ? 'Read-only'
                        : 'Live channel'
                      : 'Not assigned'}
                  </p>
                </div>
              </div>

              {/* Embedded Live TradingView + Single-Package Chat Workspace */}
              <LearnerLiveTradingChatWorkspace
                currentUserId={profile?.id ?? ''}
                currentUserName={profile?.fullName ?? 'You'}
                activeMembership={activeMembership}
                activePackage={activePackage}
                chatRooms={chatRooms}
                selectedRoomId={selectedRoomId}
                onSelectRoom={setSelectedRoomId}
                selectedRoom={selectedRoom}
                roomMessages={roomMessages}
                participantsMap={participantsMap}
                isLoadingMessages={isLoadingMessages}
                chatError={chatError}
                chatDraft={chatDraft}
                onChangeDraft={setChatDraft}
                isSendingChat={isSendingChat}
                failedDraft={failedDraft}
                onSendChat={handleSendChat}
                onRefreshRoom={async () => {
                  if (selectedRoomId) {
                    await loadSelectedRoomMessages(selectedRoomId);
                  }
                }}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => handleSelectSection('live-classroom')}
                  className="rounded-xl border border-[#07152B]/15 bg-[#030B1C] p-5 text-left text-white transition-colors hover:border-[#F4BE2C] cursor-pointer"
                >
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#F4BE2C] uppercase">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Live Classes</span>
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-white">
                    Open Live Classroom
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Join live video teaching, screen shares, and Q&amp;A for your active package.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectSection('my-courses')}
                  className="rounded-xl border border-[#07152B]/12 bg-white p-5 text-left transition-colors hover:border-[#D99B13] cursor-pointer"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#D99B13] uppercase">
                    Courses &amp; Upgrades
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#030B1C]">
                    View My Courses
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Review your active package or upgrade via MTN or Airtel Mobile Money.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectSection('lessons')}
                  className="rounded-xl border border-[#07152B]/12 bg-white p-5 text-left transition-colors hover:border-[#D99B13] cursor-pointer"
                >
                  <p className="text-xs font-semibold tracking-wider text-[#D99B13] uppercase">
                    Study Workspace
                  </p>
                  <p className="mt-1 font-display text-lg font-bold text-[#030B1C]">
                    Open Lessons ({totalAccessibleLessons})
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Study modules, preview lessons, and course resources.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* LIVE CLASSROOM (JITSI MEET + PACKAGE ISOLATION) */}
          {activeSection === 'live-classroom' && (
            <LearnerLiveClassroomSection
              userId={profile?.id ?? ''}
              userName={profile?.fullName ?? 'Learner'}
              activePackageId={activePackage?.id ?? null}
              activePackageName={activePackage?.name ?? null}
              onNavigateSection={handleSelectSection}
            />
          )}

          {/* MY COURSES (SINGLE ACTIVE PACKAGE PER LEARNER) */}
          {activeSection === 'my-courses' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                    My Courses
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                    Your account holds one active package at a time. Upgrading transitions your
                    curriculum, resources, and chat room to the new tier.
                  </p>
                </div>

                {isLoading && !snapshot ? (
                  <p className="text-sm text-[#64748B]">Loading your courses...</p>
                ) : activeMemberships.length === 0 && authorizedCourses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                    No active courses assigned yet. Select a tier below or contact an administrator.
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

              {/* Available Package Switch Options */}
              {availableToRequestPackages.length > 0 && (
                <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#030B1C]">
                        Upgrade Options
                      </h2>
                      <p className="mt-1 text-xs text-[#475569]">
                        Pay instantly via MTN or Airtel Mobile Money, or use manual merchant transfer.
                      </p>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#64748B]">
                      Instant LworxPay + {activeMerchantCount} manual channel
                      {activeMerchantCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {availableToRequestPackages.map((pkg) => {
                      const latestPkgPayment =
                        (snapshot?.paymentRecords ?? []).find(
                          (p) => p.package_id === pkg.id
                        ) ?? null;
                      const pendingPay =
                        latestPkgPayment?.verification_status === 'pending'
                          ? latestPkgPayment
                          : null;
                      const retryPay =
                        !pendingPay &&
                        latestPkgPayment &&
                        (latestPkgPayment.verification_status === 'rejected' ||
                          latestPkgPayment.verification_status === 'failed' ||
                          latestPkgPayment.verification_status === 'reversed')
                          ? latestPkgPayment
                          : null;
                      const isPendingLworxPay = pendingPay?.provider === 'lworxpay';

                      return (
                        <div
                          key={pkg.id}
                          className="flex flex-col justify-between rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5"
                        >
                          <div className="space-y-2.5">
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
                              <div
                                className={`rounded-lg border px-3 py-2 text-[11px] font-medium space-y-1 ${
                                  pendingPay.review_flagged
                                    ? 'border-orange-300 bg-orange-50 text-orange-950'
                                    : 'border-amber-300 bg-amber-50 text-amber-900'
                                }`}
                              >
                                <p className="inline-flex items-center gap-1.5 font-bold">
                                  {pendingPay.review_flagged ? (
                                    <Flag className="h-3.5 w-3.5 text-orange-700" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5 text-amber-700" />
                                  )}
                                  <span>
                                    {pendingPay.review_flagged
                                      ? 'Needs Additional Review'
                                      : isPendingLworxPay
                                        ? 'Awaiting PIN Confirmation'
                                        : 'Pending Verification'}
                                  </span>
                                </p>
                                <p className="font-mono-tabular">
                                  {isPendingLworxPay
                                    ? `Ref: ${
                                        pendingPay.merchant_reference ||
                                        pendingPay.lworxpay_reference ||
                                        pendingPay.external_reference
                                      }`
                                    : `TX ID: ${pendingPay.external_reference}${
                                        pendingPay.merchant_reference
                                          ? ` · Ref: ${pendingPay.merchant_reference}`
                                          : ''
                                      }`}
                                </p>
                                {pendingPay.review_flagged && pendingPay.flagged_reason ? (
                                  <p>{pendingPay.flagged_reason}</p>
                                ) : (
                                  <p>
                                    {isPendingLworxPay
                                      ? 'Approve the prompt on your phone or click Check Status.'
                                      : 'Access unlocks once verified.'}
                                  </p>
                                )}
                              </div>
                            )}

                            {retryPay && (
                              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-900 space-y-1">
                                <p className="font-bold capitalize">
                                  Last payment {retryPay.verification_status} (
                                  {retryPay.merchant_reference || retryPay.external_reference})
                                </p>
                                <p>
                                  {retryPay.rejection_reason ||
                                    retryPay.failure_reason ||
                                    retryPay.verification_notes ||
                                    'Please retry your mobile money payment.'}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="mt-4 space-y-2">
                            {pkg.price_ugx > 0 ? (
                              pendingPay ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setManualInspectPayment(pendingPay);
                                      setManualPayPkg(pkg);
                                    }}
                                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] transition-colors hover:bg-[#0B1B36] cursor-pointer"
                                  >
                                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>
                                      {isPendingLworxPay
                                        ? 'Check Status / Resume'
                                        : 'View Submission Status'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isCancellingPaymentId === pendingPay.id}
                                    onClick={() =>
                                      void handleCancelPendingPayment(pendingPay.id, pkg.name)
                                    }
                                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isCancellingPaymentId === pendingPay.id
                                      ? 'Cancelling...'
                                      : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualInspectPayment(null);
                                    setManualPayPkg(pkg);
                                  }}
                                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] transition-colors hover:bg-[#0B1B36] cursor-pointer"
                                >
                                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {retryPay
                                      ? 'Retry Mobile Money Payment'
                                      : 'Pay with Mobile Money'}
                                  </span>
                                </button>
                              )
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
                    Study lessons and preview materials from your active courses.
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
                    No Lessons Unlocked
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-[#B8C2D2]">
                    Lessons unlock once you hold an active course membership with published content.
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
                  Track your completed lessons across active courses.
                </p>
              </div>

              <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#030B1C]">
                  <span>Overall Progress</span>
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

          {/* PRIVATE CHAT & LIVE TRADINGVIEW WORKSPACE */}
          {activeSection === 'private-chat' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Live Charts &amp; Chat
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Real-time discussion for your active membership tier.
                </p>
              </div>

              <LearnerLiveTradingChatWorkspace
                currentUserId={profile?.id ?? ''}
                currentUserName={profile?.fullName ?? 'You'}
                activeMembership={activeMembership}
                activePackage={activePackage}
                chatRooms={chatRooms}
                selectedRoomId={selectedRoomId}
                onSelectRoom={setSelectedRoomId}
                selectedRoom={selectedRoom}
                roomMessages={roomMessages}
                participantsMap={participantsMap}
                isLoadingMessages={isLoadingMessages}
                chatError={chatError}
                chatDraft={chatDraft}
                onChangeDraft={setChatDraft}
                isSendingChat={isSendingChat}
                failedDraft={failedDraft}
                onSendChat={handleSendChat}
                onRefreshRoom={async () => {
                  if (selectedRoomId) {
                    await loadSelectedRoomMessages(selectedRoomId);
                  }
                }}
              />
            </div>
          )}

          {/* LEARNING RESOURCES */}
          {activeSection === 'learning-resources' && (
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#030B1C]">
                  Learning Resources
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
                  Workbooks, chart templates, and study guides for your active courses.
                </p>
              </div>

              {(snapshot?.resources ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#07152B]/25 bg-[#F8FAFC] p-6 text-center text-sm text-[#64748B]">
                  No resources available for your active membership yet.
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
                Protected downloads ({SUPABASE_INTEGRATION_CONTRACTS.storageBuckets.memberResources})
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
                    {snapshot.paymentRecords.map((p) => {
                      const pkg = packageById.get(p.package_id);
                      const isPending = p.verification_status === 'pending';
                      const isRetryable =
                        p.verification_status === 'rejected' ||
                        p.verification_status === 'failed' ||
                        p.verification_status === 'reversed';
                      const isLworx = p.provider === 'lworxpay';
                      return (
                        <div
                          key={p.id}
                          className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-[#030B1C]">
                                {pkg?.name ?? 'Course Package'} ·{' '}
                                <span className="font-mono-tabular">
                                  {formatPackagePriceUgx(p.amount_ugx)}
                                </span>
                              </p>
                              <span className="rounded border border-[#07152B]/15 bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                                {formatPaymentProviderLabel(p.provider)}
                              </span>
                            </div>
                            <p className="font-mono-tabular text-[#64748B]">
                              {isLworx
                                ? `Ref: ${p.merchant_reference || p.lworxpay_reference || p.external_reference}`
                                : `TX ID: ${p.external_reference}${
                                    p.merchant_reference ? ` · Ref: ${p.merchant_reference}` : ''
                                  }`}{' '}
                              · {formatPaymentMethodLabel(p.payment_method)} ·{' '}
                              {p.paid_at
                                ? `Paid ${formatShortDate(p.paid_at)}`
                                : `Submitted ${formatShortDate(p.created_at)}`}
                            </p>
                            {p.review_flagged && p.flagged_reason && (
                              <p className="text-[11px] text-orange-800">
                                Flagged for review: {p.flagged_reason}
                              </p>
                            )}
                            {(p.rejection_reason || p.failure_reason) && (
                              <p className="text-[11px] text-red-700">
                                {p.rejection_reason || p.failure_reason}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {isPending && pkg && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualInspectPayment(p);
                                    setManualPayPkg(pkg);
                                  }}
                                  className="rounded-lg border border-[#030B1C]/20 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#030B1C] hover:border-[#D99B13] cursor-pointer"
                                >
                                  {isLworx ? 'Check Status' : 'Inspect'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isCancellingPaymentId === p.id}
                                  onClick={() =>
                                    void handleCancelPendingPayment(
                                      p.id,
                                      pkg.name ?? 'Course Package'
                                    )
                                  }
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                                >
                                  {isCancellingPaymentId === p.id ? 'Cancelling...' : 'Cancel'}
                                </button>
                              </>
                            )}
                            {isRetryable && pkg && (
                              <button
                                type="button"
                                onClick={() => {
                                  setManualInspectPayment(p.provider === 'lworxpay' ? null : p);
                                  setManualPayPkg(pkg);
                                }}
                                className="rounded-lg border border-[#030B1C]/20 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#030B1C] hover:border-[#D99B13] cursor-pointer"
                              >
                                {isLworx ? 'Retry Payment' : 'Resubmit'}
                              </button>
                            )}
                            <span
                              className={`font-mono-tabular font-semibold uppercase ${
                                p.verification_status === 'verified'
                                  ? 'text-emerald-700'
                                  : p.verification_status === 'failed' ||
                                      p.verification_status === 'rejected' ||
                                      p.verification_status === 'reversed'
                                    ? 'text-red-700'
                                    : p.verification_status === 'cancelled'
                                      ? 'text-[#64748B]'
                                      : p.review_flagged
                                        ? 'text-orange-700'
                                        : 'text-[#D99B13]'
                              }`}
                            >
                              {p.review_flagged && isPending
                                ? 'flagged'
                                : p.verification_status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <PackageCheckoutModal
        targetPackage={manualPayPkg}
        activePackageName={activePackage?.name ?? null}
        merchantSettings={snapshot?.merchantSettings ?? []}
        existingPayment={manualInspectPayment}
        defaultPayerPhone={
          (snapshot?.paymentRecords ?? []).find((p) => p.payer_phone)?.payer_phone ??
          null
        }
        onClose={() => {
          setManualPayPkg(null);
          setManualInspectPayment(null);
        }}
        onRefreshWorkspace={loadWorkspace}
        onOpenPackageChat={() => handleSelectSection('private-chat')}
      />

      <ResourceViewerModal
        resource={viewingResource}
        resolvedUrl={viewingResourceUrl}
        isLoadingUrl={isLoadingResourceUrl}
        urlError={resourceViewError}
        onClose={() => {
          setViewingResource(null);
          setViewingResourceUrl(null);
          setResourceViewError(null);
          setIsLoadingResourceUrl(false);
        }}
      />
    </div>
  );
};
