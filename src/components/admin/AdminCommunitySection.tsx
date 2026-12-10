import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  MessageSquare,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getSupabaseClient, syncRealtimeAuthToken } from '../../lib/supabaseConfig';
import {
  AdminChatMessageRow,
  AdminChatRoomRow,
  AdminCourseRow,
  AdminProfileRow,
  ChatRoomScope,
  createChatRoom,
  fetchChatMessages,
  moderateChatMessage,
  ModerationStatus,
  postAdminChatMessage,
  slugifyValue,
} from '../../services/adminService';
import { OFFICIAL_COURSE_CATALOG } from '../../services/membershipService';
import {
  formatWhatsAppDateLabel,
  formatWhatsAppTime,
  getMessageDayKey,
  getRoomInitials,
  getSenderColorClass,
  mergeChatMessagesChronologically,
} from '../../utils/chatFormatting';
import { TradingCandlestickWallpaper } from '../TradingCandlestickWallpaper';
import { TradingViewChartPanel } from '../TradingViewChartPanel';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminCommunitySectionProps {
  currentAdminId: string;
  courses: AdminCourseRow[];
  learners: AdminProfileRow[];
  adminProfiles: AdminProfileRow[];
  chatRooms: AdminChatRoomRow[];
  chatMessages: AdminChatMessageRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

const PRIMARY_PACKAGE_ROOM_SLUGS = [
  'general-community-chat',
  'psychological-course-chat',
  'full-course-chat',
] as const;

export const AdminCommunitySection: React.FC<AdminCommunitySectionProps> = ({
  currentAdminId,
  courses,
  learners,
  adminProfiles,
  chatRooms,
  chatMessages,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | ModerationStatus>('all');
  const [roomModalOpen, setRoomModalOpen] = useState(false);

  // Live room messages & Realtime state
  const [roomMessages, setRoomMessages] = useState<AdminChatMessageRow[]>([]);
  const [isRoomMessagesLoading, setIsRoomMessagesLoading] = useState(false);
  const [roomMessagesError, setRoomMessagesError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'live' | 'syncing'>('connecting');
  const [mobilePane, setMobilePane] = useState<'chat' | 'chart'>('chat');
  const loadedRoomRef = useRef<string>('');
  const lastScrolledRoomRef = useRef<string>('');

  // Admin live message composer
  const [messageDraft, setMessageDraft] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [failedDraft, setFailedDraft] = useState<string | null>(null);

  // Create custom room modal state
  const [roomName, setRoomName] = useState('');
  const [roomSlug, setRoomSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [roomScope, setRoomScope] = useState<ChatRoomScope>('general');
  const [roomCourseId, setRoomCourseId] = useState('');
  const [roomDesc, setRoomDesc] = useState('');
  const [roomActive, setRoomActive] = useState(true);
  const [roomLocked, setRoomLocked] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isSavingRoom, setIsSavingRoom] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const profileMap = useMemo(() => {
    const map = new Map<string, AdminProfileRow>();
    for (const p of [...learners, ...adminProfiles]) map.set(p.id, p);
    return map;
  }, [learners, adminProfiles]);

  const roomMap = useMemo(
    () => new Map(chatRooms.map((r) => [r.id, r])),
    [chatRooms]
  );

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  // Order primary 3 package rooms first, followed by any custom rooms
  const orderedRooms = useMemo(() => {
    const slugRank = new Map<string, number>(
      PRIMARY_PACKAGE_ROOM_SLUGS.map((slug, idx) => [slug, idx])
    );
    return [...chatRooms].sort((a, b) => {
      const rankA = slugRank.get(a.slug) ?? 99;
      const rankB = slugRank.get(b.slug) ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      return a.name.localeCompare(b.name);
    });
  }, [chatRooms]);

  const primaryRooms = useMemo(() => {
    return OFFICIAL_COURSE_CATALOG.map((meta) => {
      const matched =
        chatRooms.find((r) => r.slug === meta.roomSlug) ??
        (meta.code === 'free_pool'
          ? chatRooms.find((r) => r.room_scope === 'general')
          : undefined) ??
        null;
      return { meta, room: matched };
    });
  }, [chatRooms]);

  const customRooms = useMemo(
    () =>
      orderedRooms.filter(
        (r) =>
          !PRIMARY_PACKAGE_ROOM_SLUGS.includes(
            r.slug as (typeof PRIMARY_PACKAGE_ROOM_SLUGS)[number]
          ) && !primaryRooms.some((pr) => pr.room?.id === r.id)
      ),
    [orderedRooms, primaryRooms]
  );

  // Automatically select first available room (preferring Free Pool)
  useEffect(() => {
    if (orderedRooms.length === 0) {
      setSelectedRoomId((prev) => (prev === '' ? prev : ''));
      return;
    }
    setSelectedRoomId((prev) =>
      prev && orderedRooms.some((r) => r.id === prev) ? prev : orderedRooms[0].id
    );
  }, [orderedRooms]);

  const loadSelectedRoomMessages = useCallback(
    async (roomId: string, options?: { background?: boolean }) => {
      const background = Boolean(options?.background);
      if (!roomId) {
        loadedRoomRef.current = '';
        setRoomMessages([]);
        setRoomMessagesError(null);
        setIsRoomMessagesLoading(false);
        return;
      }

      const isRoomChange = loadedRoomRef.current !== roomId;
      if (isRoomChange) {
        loadedRoomRef.current = roomId;
        setRoomMessages([]);
      }

      if (!background || isRoomChange) {
        setIsRoomMessagesLoading(true);
      }
      if (!background) {
        setRoomMessagesError(null);
      }

      try {
        const rows = await fetchChatMessages(roomId);
        if (loadedRoomRef.current !== roomId) return;
        setRoomMessages((prev) =>
          mergeChatMessagesChronologically(prev, rows, {
            replaceFromServer: true,
          })
        );
        setRoomMessagesError(null);
      } catch (err) {
        if (loadedRoomRef.current !== roomId) return;
        if (!background || isRoomChange) {
          setRoomMessagesError(
            err instanceof Error
              ? err.message
              : 'Unable to load messages for selected room.'
          );
        }
      } finally {
        if (!background || isRoomChange) {
          setIsRoomMessagesLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void loadSelectedRoomMessages(selectedRoomId);
    setSendError(null);
    setFailedDraft(null);
  }, [selectedRoomId, loadSelectedRoomMessages]);

  // Resilient Realtime + reconnect/visibility/fallback sync for active room
  useEffect(() => {
    if (!selectedRoomId) return;
    const client = getSupabaseClient();
    if (!client) return;

    let active = true;
    let isRealtimeHealthy = false;
    setSyncStatus('connecting');

    const syncCatchUp = () => {
      if (!active) return;
      void loadSelectedRoomMessages(selectedRoomId, { background: true });
    };

    const channel = client
      .channel(`admin-chat-room-${selectedRoomId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
          filter: `room_id=eq.${selectedRoomId}`,
        },
        (payload) => {
          if (!active) return;
          if (payload.eventType === 'INSERT') {
            const incoming = payload.new as AdminChatMessageRow;
            setRoomMessages((prev) =>
              mergeChatMessagesChronologically(prev, [incoming])
            );
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as AdminChatMessageRow;
            setRoomMessages((prev) =>
              mergeChatMessagesChronologically(prev, [updated])
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string })?.id;
            if (deletedId) {
              setRoomMessages((prev) => prev.filter((m) => m.id !== deletedId));
            }
          }
        }
      );

    void syncRealtimeAuthToken(client).finally(() => {
      if (!active) return;
      channel.subscribe((status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          isRealtimeHealthy = true;
          setSyncStatus('live');
          syncCatchUp();
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          isRealtimeHealthy = false;
          setSyncStatus('syncing');
          syncCatchUp();
        }
      });
    });

    const handleResumeSync = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') {
        return;
      }
      void syncRealtimeAuthToken(client);
      syncCatchUp();
    };

    const handleOnline = () => {
      void syncRealtimeAuthToken(client);
      syncCatchUp();
    };

    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('pageshow', handleResumeSync);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleResumeSync);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      if (!isRealtimeHealthy) {
        syncCatchUp();
      }
    }, 6_000);

    const safetySyncInterval = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      syncCatchUp();
    }, 20_000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      window.clearInterval(safetySyncInterval);
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('pageshow', handleResumeSync);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleResumeSync);
      void client.removeChannel(channel);
    };
  }, [selectedRoomId, loadSelectedRoomMessages]);

  useEffect(() => {
    if (!roomModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingRoom) {
        setRoomModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roomModalOpen, isSavingRoom]);

  const handleRefreshAll = useCallback(async () => {
    await onRefresh();
    if (selectedRoomId) {
      await loadSelectedRoomMessages(selectedRoomId);
    }
  }, [onRefresh, selectedRoomId, loadSelectedRoomMessages]);

  const activeSourceMessages = useMemo(() => {
    if (!selectedRoomId) return [];
    if (roomMessages.length > 0 || !isRoomMessagesLoading) {
      return roomMessages;
    }
    return [...chatMessages]
      .filter((m) => m.room_id === selectedRoomId)
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  }, [selectedRoomId, roomMessages, isRoomMessagesLoading, chatMessages]);

  const filteredMessages = useMemo(() => {
    return activeSourceMessages.filter((m) => {
      if (statusFilter === 'all') return true;
      return m.moderation_status === statusFilter;
    });
  }, [activeSourceMessages, statusFilter]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const isRoomSwitch = lastScrolledRoomRef.current !== selectedRoomId;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 160;
    const lastMsg = filteredMessages[filteredMessages.length - 1];
    const isOwnLatest = Boolean(lastMsg && lastMsg.sender_id === currentAdminId);

    if (isRoomSwitch || isNearBottom || isOwnLatest) {
      lastScrolledRoomRef.current = selectedRoomId;
      window.requestAnimationFrame(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      });
    }
  }, [filteredMessages, selectedRoomId, currentAdminId, mobilePane]);

  const selectedRoom = selectedRoomId ? roomMap.get(selectedRoomId) ?? null : null;

  const sendAdminMessage = async (textToSend: string) => {
    if (!selectedRoom || isSendingMessage) return;
    const trimmed = textToSend.trim();
    if (!trimmed) {
      setSendError('Enter a message before sending.');
      return;
    }
    if (!currentAdminId) {
      setSendError('Administrator profile is not loaded yet.');
      return;
    }

    setSendError(null);
    setFailedDraft(null);
    setIsSendingMessage(true);

    const optimisticId = `optimistic-admin-${Date.now()}`;
    const optimisticRow: AdminChatMessageRow = {
      id: optimisticId,
      room_id: selectedRoom.id,
      sender_id: currentAdminId,
      body: trimmed,
      moderation_status: 'visible',
      moderated_by: null,
      moderated_at: null,
      moderation_reason: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setRoomMessages((prev) => [...prev, optimisticRow]);
    setMessageDraft('');

    try {
      const saved = await postAdminChatMessage({
        roomId: selectedRoom.id,
        senderId: currentAdminId,
        body: trimmed,
      });
      setRoomMessages((prev) =>
        mergeChatMessagesChronologically(
          prev.filter((m) => m.id !== optimisticId),
          [saved]
        )
      );
    } catch (err) {
      setRoomMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setFailedDraft(trimmed);
      setSendError(
        err instanceof Error ? err.message : 'Unable to send administrator message.'
      );
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleSubmitMessage = (e: React.FormEvent) => {
    e.preventDefault();
    void sendAdminMessage(messageDraft);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRoom) return;

    const trimmedName = roomName.trim();
    const cleanSlug = slugifyValue(roomSlug || trimmedName);
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setRoomError('Room name must be between 2 and 100 characters.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      setRoomError('Slug must use lowercase letters, numbers, and hyphens only.');
      return;
    }
    if (roomScope === 'course' && !roomCourseId) {
      setRoomError('Course-scoped chat rooms must reference a course.');
      return;
    }

    setRoomError(null);
    setIsSavingRoom(true);
    try {
      const created = await createChatRoom({
        name: trimmedName,
        slug: cleanSlug,
        description: roomDesc,
        room_scope: roomScope === 'package' ? 'general' : roomScope,
        course_id: roomScope === 'course' ? roomCourseId : null,
        is_active: roomActive,
        is_locked: roomLocked,
        created_by: currentAdminId || null,
      });
      await onRefresh();
      setSelectedRoomId(created.id);
      setRoomModalOpen(false);
      setRoomName('');
      setRoomSlug('');
      setSlugTouched(false);
      setRoomDesc('');
      setRoomCourseId('');
      setRoomScope('general');
      setRoomActive(true);
      setRoomLocked(false);
      onNotify('success', `Created chat room "${created.name}".`);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Unable to create chat room.');
    } finally {
      setIsSavingRoom(false);
    }
  };

  const openModerationConfirm = (
    msg: AdminChatMessageRow,
    targetStatus: ModerationStatus
  ) => {
    const sender = profileMap.get(msg.sender_id);
    onRequestConfirm({
      title:
        targetStatus === 'visible'
          ? 'Restore Chat Message'
          : targetStatus === 'hidden'
            ? 'Hide Chat Message'
            : 'Remove Chat Message',
      description: `Set message from ${sender?.full_name ?? 'Member'} to "${targetStatus}".`,
      confirmLabel:
        targetStatus === 'visible'
          ? 'Restore Message'
          : targetStatus === 'hidden'
            ? 'Hide Message'
            : 'Remove Message',
      tone: targetStatus === 'visible' ? 'gold' : 'danger',
      showReasonField: true,
      requireReason: targetStatus !== 'visible',
      reasonLabel: 'Moderation Reason',
      reasonPlaceholder:
        targetStatus === 'visible'
          ? 'Optional note explaining why this message was restored...'
          : 'Document the moderation reason for audit clarity...',
      initialReason: targetStatus === 'visible' ? '' : (msg.moderation_reason ?? ''),
      onConfirm: async ({ reason }) => {
        await moderateChatMessage({
          messageId: msg.id,
          moderationStatus: targetStatus,
          moderationReason: reason.trim() ? reason.trim() : null,
        });
        await handleRefreshAll();
        onNotify('success', `Message moderation status updated to "${targetStatus}".`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Community"
        title="Live Charts & Moderation"
        description="Monitor live charts while moderating all three package rooms."
        actions={
          <>
            <button
              type="button"
              onClick={() => void handleRefreshAll()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading || isRoomMessagesLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRoomError(null);
                setRoomModalOpen(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Custom Room</span>
            </button>
          </>
        }
      />

      {error && <AdminErrorBanner message={error} onRetry={() => void handleRefreshAll()} />}
      {roomMessagesError && (
        <AdminErrorBanner
          message={roomMessagesError}
          onRetry={() => void loadSelectedRoomMessages(selectedRoomId)}
        />
      )}

      {isLoading && chatRooms.length === 0 ? (
        <AdminLoadingRows rows={4} message="Loading chat_rooms and live workspace..." />
      ) : (
        <div className="space-y-4">
          {/* Mobile View Switcher (keeps Chat Room immediately visible on all phones) */}
          <div
            role="tablist"
            aria-label="Mobile community workspace view"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#07152B] p-1 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'chat'}
              onClick={() => setMobilePane('chat')}
              className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mobilePane === 'chat'
                  ? 'bg-[#00A884] text-[#030B1C]'
                  : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              <span>Package Chat</span>
              {filteredMessages.length > 0 && (
                <span className="font-mono-tabular text-[11px] opacity-80">
                  ({filteredMessages.length})
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'chart'}
              onClick={() => setMobilePane('chart')}
              className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mobilePane === 'chart'
                  ? 'bg-[#F4BE2C] text-[#030B1C]'
                  : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              <span>Market Chart</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
            {/* Desktop ~60% (7/12 cols): Shared Live TradingView Chart */}
            <div
              className={`${
                mobilePane === 'chart' ? 'block' : 'hidden lg:block'
              } lg:col-span-7 h-[500px] sm:h-[560px] lg:h-[620px]`}
            >
              <TradingViewChartPanel title="Live Market Chart" />
            </div>

            {/* Desktop ~40% (5/12 cols): WhatsApp-Style Package Rooms Live Chat & Moderation */}
            <section
              aria-label="Package Rooms Live Chat and Moderation"
              className={`${
                mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
              } flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111B21] text-[#E9EDEF] shadow-xl h-[70dvh] min-h-[460px] max-h-[640px] lg:col-span-5 lg:h-[620px] lg:max-h-none`}
            >
              {/* Package Channel Switcher + WhatsApp Chat Header */}
              <div className="shrink-0 border-b border-white/10 bg-[#202C33] px-3.5 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#F4BE2C] uppercase">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Package Chats</span>
                  </span>
                  <span
                    className={`font-mono-tabular text-[10px] font-semibold ${
                      syncStatus === 'syncing' ? 'text-sky-300' : 'text-[#8696A0]'
                    }`}
                  >
                    {syncStatus === 'syncing' ? 'Catch-up sync active' : 'Admin Access: All 3 Channels'}
                  </span>
                </div>

              <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Package rooms">
                {primaryRooms.map(({ meta, room }) => {
                  const isSel = Boolean(room && room.id === selectedRoomId);
                  const shortTitle =
                    meta.code === 'free_pool'
                      ? 'Free Pool'
                      : meta.code === 'psychological_course'
                        ? 'Psychological'
                        : 'Full Course';
                  return (
                    <button
                      key={meta.code}
                      type="button"
                      role="tab"
                      aria-selected={isSel}
                      disabled={!room}
                      onClick={() => room && setSelectedRoomId(room.id)}
                      className={`flex min-h-[34px] items-center justify-between gap-1.5 rounded-full border px-3 py-1 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSel
                          ? 'border-[#00A884] bg-[#00A884] text-[#0B141A]'
                          : 'border-white/10 bg-[#2A3942] text-[#E9EDEF] hover:border-[#00A884]/60'
                      }`}
                    >
                      <span className="truncate text-[11px] font-bold">{shortTitle}</span>
                      {room?.is_locked && (
                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {customRooms.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="admin-custom-room-select"
                    className="text-[11px] font-semibold text-[#8696A0] shrink-0"
                  >
                    Other Rooms:
                  </label>
                  <select
                    id="admin-custom-room-select"
                    value={
                      customRooms.some((r) => r.id === selectedRoomId)
                        ? selectedRoomId
                        : ''
                    }
                    onChange={(e) => e.target.value && setSelectedRoomId(e.target.value)}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#2A3942] px-2.5 text-xs text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                  >
                    <option value="">Select custom room...</option>
                    {customRooms.map((r) => {
                      const course = r.course_id ? courseMap.get(r.course_id) : null;
                      return (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {course ? ` (${course.title})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Active WhatsApp Chat Contact Header + Moderation Filter */}
              {selectedRoom && (
                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#00A884]/20 text-xs font-bold text-[#00A884] ring-1 ring-[#00A884]/40">
                      <span>{getRoomInitials(selectedRoom.name)}</span>
                      {selectedRoom.is_active && (
                        <span
                          aria-hidden="true"
                          className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#202C33] bg-[#00A884]"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-[#E9EDEF]">
                          {selectedRoom.name}
                        </h3>
                        {selectedRoom.is_locked && (
                          <Lock className="h-3 w-3 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#8696A0]">
                        {selectedRoom.is_active ? 'Active' : 'Inactive'}
                        {selectedRoom.is_locked ? ' · Read-only for learners' : ' · Live cohort chat'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Filter moderation status"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'all' | ModerationStatus)
                      }
                      className="h-[30px] rounded-full border border-white/10 bg-[#2A3942] px-2.5 text-[11px] font-semibold text-[#E9EDEF] focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="all">All ({activeSourceMessages.length})</option>
                      <option value="visible">Visible</option>
                      <option value="hidden">Hidden</option>
                      <option value="removed">Removed</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Trading Candlestick Wallpaper Message Canvas */}
            <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0B141A]">
              <TradingCandlestickWallpaper patternId="admin-candles-bg" />

              <div
                ref={chatScrollRef}
                className="absolute inset-0 z-10 overflow-y-auto overscroll-contain px-3.5 py-3"
              >
                {!selectedRoom ? (
                  <AdminEmptyState
                    title="No Package Chat Room Found"
                    description="Apply migrations 0004/0005 or create a room to start live chat and moderation."
                  />
                ) : isRoomMessagesLoading && filteredMessages.length === 0 ? (
                  <AdminLoadingRows
                    rows={3}
                    message={`Loading messages for ${selectedRoom.name}...`}
                  />
                ) : filteredMessages.length === 0 ? (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#111B21]/70 p-6 text-center">
                    <MessageSquare
                      className="h-7 w-7 text-[#00A884]"
                      aria-hidden="true"
                    />
                    <p className="mt-2.5 text-sm font-bold text-[#E9EDEF]">
                      No Messages in {selectedRoom.name}
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-[#8696A0]">
                      Send a message below to start the conversation.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredMessages.map((msg, index) => {
                      const prevMsg = index > 0 ? filteredMessages[index - 1] : null;
                      const currentDayKey = getMessageDayKey(msg.created_at);
                      const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created_at) : null;
                      const showDateDivider = currentDayKey !== prevDayKey;
                      const isSameSenderGroup =
                        !showDateDivider && prevMsg?.sender_id === msg.sender_id;

                      const sender = profileMap.get(msg.sender_id);
                      const isAdminSender = sender?.role === 'admin';
                      const isOwn = msg.sender_id === currentAdminId;
                      const isOptimistic = msg.id.startsWith('optimistic-');
                      const moderator = msg.moderated_by
                        ? profileMap.get(msg.moderated_by)
                        : null;
                      const senderDisplayName = isOwn
                        ? sender?.full_name ?? 'You'
                        : sender?.full_name ?? `Member #${msg.sender_id.slice(0, 6)}`;
                      const isModerated = msg.moderation_status !== 'visible';

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateDivider && (
                            <div className="flex justify-center py-2.5">
                              <span className="rounded-lg bg-[#182229] px-3 py-1 text-[11px] font-medium text-[#8696A0] shadow-xs">
                                {formatWhatsAppDateLabel(msg.created_at)}
                              </span>
                            </div>
                          )}

                          <div
                            className={`flex ${isOwn ? 'justify-end' : 'justify-start'} ${
                              isSameSenderGroup ? 'mt-0.5' : 'mt-2.5'
                            }`}
                          >
                            <article
                              className={`group relative max-w-[85%] rounded-2xl px-3 py-2 text-[13px] shadow-xs ${
                                isOwn
                                  ? `${
                                      isSameSenderGroup ? 'rounded-2xl' : 'rounded-tr-xs'
                                    } ${
                                      isModerated
                                        ? 'border border-[#DC2626]/50 bg-[#005C4B]/45 opacity-85'
                                        : 'bg-[#005C4B] text-[#E9EDEF]'
                                    }`
                                  : `${
                                      isSameSenderGroup ? 'rounded-2xl' : 'rounded-tl-xs'
                                    } ${
                                      isModerated
                                        ? 'border border-[#DC2626]/50 bg-[#202C33]/55 opacity-85'
                                        : 'bg-[#202C33] text-[#E9EDEF]'
                                    }`
                              } ${isOptimistic ? 'opacity-75' : ''}`}
                            >
                              {(!isSameSenderGroup || isModerated) && !isOwn && (
                                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[11px] font-bold ${getSenderColorClass(
                                      msg.sender_id,
                                      isAdminSender
                                    )}`}
                                  >
                                    {senderDisplayName}
                                  </span>
                                  {isAdminSender && (
                                    <span className="rounded bg-[#F4BE2C]/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#F4BE2C] uppercase">
                                      Admin
                                    </span>
                                  )}
                                  {isModerated && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                        msg.moderation_status === 'hidden'
                                          ? 'bg-[#D97706]/25 text-amber-200'
                                          : 'bg-[#DC2626]/25 text-red-200'
                                      }`}
                                    >
                                      {msg.moderation_status}
                                    </span>
                                  )}
                                </div>
                              )}

                              {isOwn && isModerated && (
                                <div className="mb-1 flex justify-end">
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                      msg.moderation_status === 'hidden'
                                        ? 'bg-[#D97706]/25 text-amber-200'
                                        : 'bg-[#DC2626]/25 text-red-200'
                                    }`}
                                  >
                                    {msg.moderation_status}
                                  </span>
                                </div>
                              )}

                              <div className="flex flex-wrap items-end gap-x-2.5 gap-y-0.5">
                                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-[#E9EDEF]">
                                  {msg.body}
                                </p>
                                <span className="ml-auto inline-flex shrink-0 items-center gap-1 self-end pt-0.5 font-mono-tabular text-[10px] text-[#8696A0]">
                                  <span>
                                    {isOptimistic
                                      ? 'Sending'
                                      : formatWhatsAppTime(msg.created_at)}
                                  </span>
                                  {isOwn &&
                                    (isOptimistic ? (
                                      <Clock className="h-3 w-3 text-[#8696A0]" aria-hidden="true" />
                                    ) : (
                                      <CheckCheck
                                        className="h-3.5 w-3.5 text-[#53BDEB]"
                                        aria-hidden="true"
                                      />
                                    ))}
                                </span>
                              </div>

                              {(msg.moderation_reason || msg.moderated_at) && (
                                <div className="mt-1.5 rounded-lg bg-[#0B141A]/60 px-2 py-1 text-[10px] text-[#CBD5E1] space-y-0.5">
                                  {msg.moderation_reason && (
                                    <p>
                                      <span className="font-semibold text-[#F4BE2C]">Reason: </span>
                                      {msg.moderation_reason}
                                    </p>
                                  )}
                                  {msg.moderated_at && (
                                    <p className="font-mono-tabular text-[9px] text-[#8696A0]">
                                      Moderated {formatAdminDateTime(msg.moderated_at)}
                                      {moderator ? ` by ${moderator.full_name}` : ''}
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-white/10 pt-1.5 opacity-85 transition-opacity group-hover:opacity-100">
                                {msg.moderation_status !== 'visible' && (
                                  <button
                                    type="button"
                                    onClick={() => openModerationConfirm(msg, 'visible')}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#F4BE2C] px-2 py-0.5 text-[10px] font-bold text-[#030B1C] cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Restore</span>
                                  </button>
                                )}
                                {msg.moderation_status !== 'hidden' && (
                                  <button
                                    type="button"
                                    onClick={() => openModerationConfirm(msg, 'hidden')}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#0B141A]/45 px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:bg-[#0B141A]/75 hover:text-[#F4BE2C] cursor-pointer"
                                  >
                                    <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Hide</span>
                                  </button>
                                )}
                                {msg.moderation_status !== 'removed' && (
                                  <button
                                    type="button"
                                    onClick={() => openModerationConfirm(msg, 'removed')}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#DC2626]/20 px-2 py-0.5 text-[10px] font-medium text-red-200 hover:bg-[#DC2626] hover:text-white cursor-pointer"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </div>
                            </article>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* WhatsApp-Style Bottom Message Composer */}
            {selectedRoom && (
              <form
                onSubmit={handleSubmitMessage}
                className="shrink-0 border-t border-white/10 bg-[#202C33] px-3 py-2.5 space-y-2"
              >
                {selectedRoom.is_locked && (
                  <p className="px-1 text-[11px] text-amber-200">
                    Read-only for learners. Admins can still post and moderate.
                  </p>
                )}

                {sendError && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/15 px-2.5 py-1.5 text-[11px] text-red-100">
                    <span>{sendError}</span>
                    {failedDraft && (
                      <button
                        type="button"
                        onClick={() => void sendAdminMessage(failedDraft)}
                        className="font-bold text-[#F4BE2C] underline shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={2000}
                    value={messageDraft}
                    onChange={(e) => setMessageDraft(e.target.value)}
                    aria-label={`Message ${selectedRoom.name} as Administrator`}
                    placeholder={`Type a message in ${selectedRoom.name}...`}
                    className="h-10 min-w-0 flex-1 rounded-full bg-[#2A3942] px-4 text-[13px] text-[#E9EDEF] placeholder:text-[#8696A0] focus:ring-1 focus:ring-[#00A884] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSendingMessage || !messageDraft.trim()}
                    aria-label={isSendingMessage ? 'Sending message' : 'Send message'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-[#0B141A] transition-colors hover:bg-[#06CF9C] disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </section>
          </div>
        </div>
      )}

      {/* Create Custom Room Modal */}
      {roomModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-modal-title"
          onClick={() => !isSavingRoom && setRoomModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateRoom(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <MessageSquareWarning className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="room-modal-title" className="text-lg font-bold text-white">
                    Create Custom Chat Room
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Persisted to public.chat_rooms
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingRoom}
                onClick={() => setRoomModalOpen(false)}
                aria-label="Close room modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="room-name" className="block text-xs font-semibold text-[#CBD5E1]">
                  Room Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setRoomName(next);
                    if (!slugTouched) setRoomSlug(slugifyValue(next));
                  }}
                  placeholder="e.g. London Session Trade Desk"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="room-slug" className="block text-xs font-semibold text-[#CBD5E1]">
                    Room Slug
                  </label>
                  <input
                    id="room-slug"
                    type="text"
                    required
                    value={roomSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setRoomSlug(e.target.value);
                    }}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="room-scope" className="block text-xs font-semibold text-[#CBD5E1]">
                    Room Scope
                  </label>
                  <select
                    id="room-scope"
                    value={roomScope}
                    onChange={(e) => setRoomScope(e.target.value as ChatRoomScope)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="general">Free Pool (General Scope)</option>
                    <option value="course">Course-Specific (Enrolled Only)</option>
                  </select>
                </div>
              </div>

              {roomScope === 'course' && (
                <div>
                  <label htmlFor="room-course" className="block text-xs font-semibold text-[#CBD5E1]">
                    Linked Course
                  </label>
                  <select
                    id="room-course"
                    required
                    value={roomCourseId}
                    onChange={(e) => setRoomCourseId(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="">Select course...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="room-desc" className="block text-xs font-semibold text-[#CBD5E1]">
                  Description
                </label>
                <textarea
                  id="room-desc"
                  rows={2}
                  value={roomDesc}
                  onChange={(e) => setRoomDesc(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomActive}
                    onChange={(e) => setRoomActive(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                  />
                  <span>Active room</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roomLocked}
                    onChange={(e) => setRoomLocked(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                  />
                  <span>Read-only for learners (locked)</span>
                </label>
              </div>

              {roomError && (
                <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {roomError}
                </p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={isSavingRoom}
                onClick={() => setRoomModalOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/20 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingRoom}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#F4BE2C] px-5 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                {isSavingRoom ? 'Creating...' : 'Create Room'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
