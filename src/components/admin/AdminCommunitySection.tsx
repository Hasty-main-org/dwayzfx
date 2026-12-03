import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Lock,
  MessageSquare,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  AdminChatMessageRow,
  AdminChatRoomRow,
  AdminCourseRow,
  AdminProfileRow,
  ChatRoomScope,
  createChatRoom,
  moderateChatMessage,
  ModerationStatus,
  slugifyValue,
  updateChatRoomState,
} from '../../services/adminService';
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
  const [selectedRoomId, setSelectedRoomId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ModerationStatus>('all');
  const [roomModalOpen, setRoomModalOpen] = useState(false);

  // Create room state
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

  const filteredMessages = useMemo(() => {
    return chatMessages.filter((m) => {
      const matchesRoom = selectedRoomId === 'all' || m.room_id === selectedRoomId;
      const matchesStatus =
        statusFilter === 'all' || m.moderation_status === statusFilter;
      return matchesRoom && matchesStatus;
    });
  }, [chatMessages, selectedRoomId, statusFilter]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRoom) return;

    const cleanSlug = slugifyValue(roomSlug || roomName);
    if (!roomName.trim()) {
      setRoomError('Room name is required.');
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
        name: roomName,
        slug: cleanSlug,
        description: roomDesc,
        room_scope: roomScope,
        course_id: roomScope === 'course' ? roomCourseId : null,
        is_active: roomActive,
        is_locked: roomLocked,
        created_by: currentAdminId,
      });
      await onRefresh();
      setRoomModalOpen(false);
      setRoomName('');
      setRoomSlug('');
      setSlugTouched(false);
      setRoomDesc('');
      setRoomCourseId('');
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
    try {
      const updated = await updateChatRoomState(room.id, {
        [field]: !room[field],
      });
      await onRefresh();
      onNotify(
        'success',
        `"${updated.name}" ${
          field === 'is_locked'
            ? updated.is_locked
              ? 'locked for posting'
              : 'unlocked for members'
            : updated.is_active
              ? 'activated'
              : 'deactivated'
        }.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update room state.');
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
      initialReason: msg.moderation_reason ?? '',
      onConfirm: async ({ reason }) => {
        await moderateChatMessage({
          messageId: msg.id,
          moderationStatus: targetStatus,
          moderationReason: targetStatus === 'visible' ? null : reason,
        });
        await onRefresh();
        onNotify('success', `Message moderation status updated to "${targetStatus}".`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Community Governance"
        title="Community & Chat Moderation"
        description="Manage private learner discussion rooms and moderate chat_messages with database-tracked moderation states."
        actions={
          <>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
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
              <span>New Chat Room</span>
            </button>
          </>
        }
      />

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && chatRooms.length === 0 && chatMessages.length === 0 ? (
        <AdminLoadingRows rows={4} message="Querying chat_rooms and chat_messages..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Chat Rooms Panel */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Discussion Rooms ({chatRooms.length})
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Control active availability and posting locks.
                  </p>
                </div>
                <MessageSquare className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
              </div>

              {chatRooms.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#94A3B8]">
                  No chat rooms configured yet. Create a general or course room above.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-white/10">
                  {chatRooms.map((room) => {
                    const course = room.course_id ? courseMap.get(room.course_id) : null;
                    return (
                      <div key={room.id} className="py-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {room.name}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-[#94A3B8]">
                              {room.room_scope === 'course'
                                ? `Course: ${course?.title ?? room.course_id}`
                                : 'General Academy Room'}{' '}
                              · /{room.slug}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              room.is_active ? 'text-emerald-300' : 'text-[#94A3B8]'
                            }`}
                          >
                            {room.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </div>

                        {room.description && (
                          <p className="text-xs text-[#CBD5E1]">{room.description}</p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleRoom(room, 'is_locked')}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] cursor-pointer"
                          >
                            {room.is_locked ? (
                              <>
                                <Unlock className="h-3 w-3 text-[#F4BE2C]" aria-hidden="true" />
                                <span>Unlock Room</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                <span>Lock Posting</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleRoom(room, 'is_active')}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] cursor-pointer"
                          >
                            <span>{room.is_active ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Message Moderation Panel */}
          <div className="xl:col-span-7 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'visible', 'hidden', 'removed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#F4BE2C] text-[#030B1C]'
                        : 'border border-white/15 bg-[#07152B] text-[#CBD5E1]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter messages by chat room"
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="h-10 rounded-xl border border-white/15 bg-[#07152B] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
              >
                <option value="all">All Rooms</option>
                {chatRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredMessages.length === 0 ? (
              <AdminEmptyState
                title="No Chat Messages in View"
                description="Approved member discussions from chat_messages appear here for moderation review."
              />
            ) : (
              <div className="space-y-3">
                {filteredMessages.map((msg) => {
                  const sender = profileMap.get(msg.sender_id);
                  const room = roomMap.get(msg.room_id);
                  return (
                    <article
                      key={msg.id}
                      className="rounded-xl border border-white/10 bg-[#07152B] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">
                            {sender?.full_name ?? 'Academy Member'}
                          </span>
                          <span className="text-[#94A3B8]">in {room?.name ?? 'Room'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-[#94A3B8]">
                            {formatAdminDateTime(msg.created_at)}
                          </span>
                        </div>
                        <span
                          className={`font-semibold capitalize ${
                            msg.moderation_status === 'visible'
                              ? 'text-emerald-300'
                              : msg.moderation_status === 'hidden'
                                ? 'text-[#F4BE2C]'
                                : 'text-red-300'
                          }`}
                        >
                          {msg.moderation_status}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-[#E2E8F0]">{msg.body}</p>

                      {msg.moderation_reason && (
                        <p className="text-xs text-[#94A3B8]">
                          <span className="font-semibold text-[#F4BE2C]">Reason: </span>
                          {msg.moderation_reason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                        {msg.moderation_status !== 'visible' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'visible')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#F4BE2C] px-3 py-1 text-xs font-bold text-[#030B1C] cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                        )}
                        {msg.moderation_status !== 'hidden' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'hidden')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] cursor-pointer"
                          >
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Hide</span>
                          </button>
                        )}
                        {msg.moderation_status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() => openModerationConfirm(msg, 'removed')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-400/35 bg-red-950/35 px-3 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Chat Room Modal */}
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
                    Create Community Chat Room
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
                    <option value="general">General (All Approved Members)</option>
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
                  <span>Read-only (locked)</span>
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
