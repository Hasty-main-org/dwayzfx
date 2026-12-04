import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Lock,
  MessageSquare,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseConfig';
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
  updateChatRoomState,
} from '../../services/adminService';
import { OFFICIAL_COURSE_CATALOG } from '../../services/membershipService';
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
  const [updatingRoomId, setUpdatingRoomId] = useState<string | null>(null);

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

  const loadSelectedRoomMessages = useCallback(async (roomId: string) => {
    if (!roomId) {
      setRoomMessages([]);
      setRoomMessagesError(null);
      setIsRoomMessagesLoading(false);
      return;
    }

    setIsRoomMessagesLoading(true);
    setRoomMessagesError(null);
    try {
      const rows = await fetchChatMessages(roomId);
      // Display chronologically inside the live chat stream
      const chronological = [...rows].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      setRoomMessages(chronological);
    } catch (err) {
      setRoomMessagesError(
        err instanceof Error
          ? err.message
          : 'Unable to load messages for selected room.'
      );
    } finally {
      setIsRoomMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSelectedRoomMessages(selectedRoomId);
    setSendError(null);
    setFailedDraft(null);
  }, [selectedRoomId, loadSelectedRoomMessages]);

  // Real-time WebSocket subscription for the active room's messages
  useEffect(() => {
    if (!selectedRoomId) return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`admin-chat-room-${selectedRoomId}`)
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
            const incoming = payload.new as AdminChatMessageRow;
            setRoomMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as AdminChatMessageRow;
            setRoomMessages((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string })?.id;
            if (deletedId) {
              setRoomMessages((prev) => prev.filter((m) => m.id !== deletedId));
            }
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [selectedRoomId]);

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
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [filteredMessages.length, selectedRoomId]);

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

  const handleToggleRoom = async (
    room: AdminChatRoomRow,
    field: 'is_active' | 'is_locked'
  ) => {
    if (updatingRoomId) return;
    setUpdatingRoomId(room.id);
    try {
      const updated = await updateChatRoomState(room.id, {
        [field]: !room[field],
      });
      await handleRefreshAll();
      onNotify(
        'success',
        `"${updated.name}" ${
          field === 'is_locked'
            ? updated.is_locked
              ? 'locked for learners (admins can still post)'
              : 'unlocked for members'
            : updated.is_active
              ? 'activated'
              : 'deactivated'
        }.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Failed to update room state.'
      );
    } finally {
      setUpdatingRoomId(null);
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
      description: `Update message from ${sender?.full_name ?? 'Member'} to "${targetStatus}". PostgreSQL records your administrator ID and moderation timestamp.`,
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
        eyebrow="Curriculum & Community"
        title="Live Market & Community Moderation"
        description="Analyze live TradingView charts side-by-side while exchanging live messages and moderating all three package rooms (Free Pool, Psychological Course, and Full Course)."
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
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          {/* Desktop ~60% (7/12 cols): Shared Live TradingView Chart */}
          <div className="lg:col-span-7 lg:h-[620px]">
            <TradingViewChartPanel title="Live TradingView Market Workspace" />
          </div>

          {/* Desktop ~40% (5/12 cols): 3-Room Selector + Live Chat & Moderation */}
          <section
            aria-label="Package Rooms Live Chat and Moderation"
            className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#07152B] text-white lg:col-span-5 lg:h-[620px]"
          >
            {/* Three-Room Selector Strip */}
            <div className="border-b border-white/10 bg-[#07152B] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#F4BE2C] uppercase">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Package Chat Channels</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                  Admin Access: All 3 Rooms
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
                      className={`flex min-h-[38px] flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSel
                          ? 'border-[#F4BE2C] bg-[#F4BE2C] text-[#030B1C]'
                          : 'border-white/15 bg-[#0A1D3D] text-[#E2E8F0] hover:border-[#F4BE2C]'
                      }`}
                    >
                      <span className="flex w-full items-center justify-between gap-1 text-[11px] font-bold">
                        <span className="truncate">{shortTitle}</span>
                        {room?.is_locked && (
                          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        )}
                      </span>
                      <span
                        className={`truncate text-[10px] ${
                          isSel ? 'text-[#030B1C]/80' : 'text-[#94A3B8]'
                        }`}
                      >
                        {room ? (room.is_active ? 'Active' : 'Inactive') : 'Not seeded'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {customRooms.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="admin-custom-room-select"
                    className="text-[11px] font-semibold text-[#94A3B8] shrink-0"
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
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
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

              {/* Active Room Governance & Filter Bar */}
              {selectedRoom && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold ${
                        selectedRoom.is_active
                          ? 'border-[#16A34A]/40 bg-[#16A34A]/15 text-emerald-300'
                          : 'border-white/15 bg-white/5 text-[#94A3B8]'
                      }`}
                    >
                      {selectedRoom.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold ${
                        selectedRoom.is_locked
                          ? 'border-[#D97706]/50 bg-[#D97706]/15 text-amber-200'
                          : 'border-white/15 bg-[#030B1C] text-[#CBD5E1]'
                      }`}
                    >
                      {selectedRoom.is_locked ? (
                        <>
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Locked</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                          <span>Open</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={updatingRoomId === selectedRoom.id}
                      onClick={() => void handleToggleRoom(selectedRoom, 'is_locked')}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/15 bg-[#0A1D3D] px-2 py-1 text-[11px] font-semibold text-[#E2E8F0] hover:border-[#F4BE2C] disabled:opacity-50 cursor-pointer"
                    >
                      {selectedRoom.is_locked ? (
                        <>
                          <Unlock className="h-3 w-3 text-[#F4BE2C]" aria-hidden="true" />
                          <span>Unlock</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={updatingRoomId === selectedRoom.id}
                      onClick={() => void handleToggleRoom(selectedRoom, 'is_active')}
                      className="inline-flex min-h-[28px] items-center rounded-md border border-white/15 bg-[#0A1D3D] px-2 py-1 text-[11px] font-semibold text-[#E2E8F0] hover:border-[#F4BE2C] disabled:opacity-50 cursor-pointer"
                    >
                      {selectedRoom.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                    <select
                      aria-label="Filter moderation status"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'all' | ModerationStatus)
                      }
                      className="h-[28px] rounded-md border border-white/15 bg-[#030B1C] px-2 text-[11px] font-semibold text-[#CBD5E1] focus:border-[#F4BE2C] focus:outline-none"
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

            {/* Live Message Stream */}
            <div
              ref={chatScrollRef}
              className="flex-1 min-h-[260px] space-y-2.5 overflow-y-auto bg-[#030B1C] p-3.5"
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
                <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 p-6 text-center">
                  <MessageSquare
                    className="h-7 w-7 text-[#F4BE2C]/80"
                    aria-hidden="true"
                  />
                  <p className="mt-2.5 text-sm font-bold text-white">
                    No Messages in {selectedRoom.name}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#94A3B8]">
                    Send an administrator chart update below to start the conversation
                    for members in this tier.
                  </p>
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const sender = profileMap.get(msg.sender_id);
                  const isAdminSender = sender?.role === 'admin';
                  const isOwn = msg.sender_id === currentAdminId;
                  const moderator = msg.moderated_by
                    ? profileMap.get(msg.moderated_by)
                    : null;
                  return (
                    <article
                      key={msg.id}
                      className={`rounded-xl border p-3 text-xs space-y-2 ${
                        msg.moderation_status !== 'visible'
                          ? 'border-[#DC2626]/35 bg-[#07152B]/60 opacity-85'
                          : isAdminSender
                            ? 'border-[#F4BE2C]/40 bg-[#0A1D3D]/80'
                            : 'border-white/10 bg-[#07152B]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white">
                            {isOwn
                              ? `${sender?.full_name ?? 'You'}`
                              : sender?.full_name ?? `Member #${msg.sender_id.slice(0, 6)}`}
                          </span>
                          {isAdminSender && (
                            <span className="rounded border border-[#F4BE2C]/50 bg-[#F4BE2C]/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#F4BE2C] uppercase">
                              Admin
                            </span>
                          )}
                          {msg.moderation_status !== 'visible' && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                msg.moderation_status === 'hidden'
                                  ? 'border-[#D97706]/50 bg-[#D97706]/15 text-amber-200'
                                  : 'border-[#DC2626]/50 bg-[#DC2626]/15 text-red-200'
                              }`}
                            >
                              {msg.moderation_status}
                            </span>
                          )}
                        </div>
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {formatAdminDateTime(msg.created_at)}
                        </span>
                      </div>

                      <p className="whitespace-pre-wrap leading-relaxed text-[#E2E8F0]">
                        {msg.body}
                      </p>

                      {(msg.moderation_reason || msg.moderated_at) && (
                        <div className="rounded-lg border border-white/10 bg-[#030B1C] px-2.5 py-1.5 text-[11px] text-[#94A3B8] space-y-0.5">
                          {msg.moderation_reason && (
                            <p>
                              <span className="font-semibold text-[#F4BE2C]">Reason: </span>
                              {msg.moderation_reason}
                            </p>
                          )}
                          {msg.moderated_at && (
                            <p className="font-mono-tabular text-[10px]">
                              Moderated {formatAdminDateTime(msg.moderated_at)}
                              {moderator ? ` by ${moderator.full_name}` : ''}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                        {msg.moderation_status !== 'visible' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'visible')}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-[#F4BE2C] px-2.5 py-0.5 text-[11px] font-bold text-[#030B1C] cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                        )}
                        {msg.moderation_status !== 'hidden' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'hidden')}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/15 bg-[#030B1C] px-2.5 py-0.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] cursor-pointer"
                          >
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                            <span>Hide</span>
                          </button>
                        )}
                        {msg.moderation_status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'removed')}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#DC2626]/40 bg-[#DC2626]/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-200 hover:bg-[#DC2626] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Admin Live Message Composer */}
            {selectedRoom && (
              <form
                onSubmit={handleSubmitMessage}
                className="border-t border-white/10 bg-[#07152B] p-3 space-y-2"
              >
                {selectedRoom.is_locked && (
                  <p className="text-[11px] text-amber-200">
                    Room is locked for learners. Administrators retain live posting &amp;
                    moderation access.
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
                    placeholder={`Message ${selectedRoom.name} as Admin...`}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSendingMessage || !messageDraft.trim()}
                    className="inline-flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSendingMessage ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>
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
