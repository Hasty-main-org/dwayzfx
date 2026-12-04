import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  CheckCheck,
  Clock,
  Lock,
  MessagesSquare,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AdminChatMessageRow } from '../services/adminService';
import {
  ExtendedChatRoomRow,
  formatPackagePriceUgx,
  MemberMembershipRow,
  MembershipPackageRow,
  RoomParticipantInfo,
} from '../services/membershipService';
import {
  formatWhatsAppDateLabel,
  formatWhatsAppTime,
  getMessageDayKey,
  getRoomInitials,
  getSenderColorClass,
} from '../utils/chatFormatting';
import { TradingViewChartPanel } from './TradingViewChartPanel';

interface LearnerLiveTradingChatWorkspaceProps {
  currentUserId: string;
  currentUserName: string;
  activeMembership: MemberMembershipRow | null;
  activePackage: MembershipPackageRow | null;
  chatRooms: ExtendedChatRoomRow[];
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  selectedRoom: ExtendedChatRoomRow | null;
  roomMessages: AdminChatMessageRow[];
  participantsMap: Map<string, RoomParticipantInfo>;
  isLoadingMessages: boolean;
  chatError: string | null;
  chatDraft: string;
  onChangeDraft: (value: string) => void;
  isSendingChat: boolean;
  failedDraft: string | null;
  onSendChat: (e?: React.FormEvent, overrideBody?: string) => Promise<void>;
  onRefreshRoom: () => Promise<void>;
}

export const LearnerLiveTradingChatWorkspace: React.FC<
  LearnerLiveTradingChatWorkspaceProps
> = ({
  currentUserId,
  currentUserName,
  activeMembership,
  activePackage,
  chatRooms,
  selectedRoomId,
  onSelectRoom,
  selectedRoom,
  roomMessages,
  participantsMap,
  isLoadingMessages,
  chatError,
  chatDraft,
  onChangeDraft,
  isSendingChat,
  failedDraft,
  onSendChat,
  onRefreshRoom,
}) => {
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [roomMessages.length, selectedRoomId]);

  const isRoomLocked = Boolean(selectedRoom?.is_locked);
  const isRoomInactive = Boolean(selectedRoom && !selectedRoom.is_active);
  const canCompose = Boolean(selectedRoom && !isRoomLocked && !isRoomInactive);

  return (
    <section
      aria-label="Live TradingView and Package Chat Workspace"
      className="space-y-4"
    >
      {/* Active Package & Room Status Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#F4BE2C]/30 bg-[#030B1C] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              Live Market &amp; Package Desk
            </span>
            {activePackage ? (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>
                  {activePackage.name} ({formatPackagePriceUgx(activePackage.price_ugx)})
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-950/50 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>No Active Package</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#B8C2D2]">
            {selectedRoom
              ? `Connected to ${selectedRoom.name} — real-time messages are strictly isolated to your active membership tier.`
              : 'Your chat channel unlocks automatically when an administrator assigns an active package.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
          {activeMembership && (
            <span className="rounded-lg border border-white/15 bg-[#07152B] px-2.5 py-1 font-mono-tabular text-[11px] text-[#CBD5E1] capitalize">
              Status: {activeMembership.status}
            </span>
          )}
          {selectedRoom && (
            <button
              type="button"
              onClick={() => void onRefreshRoom()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] hover:border-[#F4BE2C] cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingMessages ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Sync Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Side-by-Side 60% Chart / 40% WhatsApp-Style Package Chat Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: TradingView Chart (~60%) */}
        <div className="lg:col-span-7 h-[460px] lg:h-[620px]">
          <TradingViewChartPanel title="Live TradingView Market Chart" />
        </div>

        {/* Right: Single Authorized Package Chat (~40%) */}
        <div className="lg:col-span-5 flex h-[540px] lg:h-[620px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111B21] text-[#E9EDEF] shadow-xl">
          {/* WhatsApp Chat Header */}
          <div className="border-b border-white/10 bg-[#202C33] px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884]/20 text-xs font-bold text-[#00A884] ring-1 ring-[#00A884]/40">
                  <span>{getRoomInitials(selectedRoom?.name)}</span>
                  {selectedRoom && !isRoomInactive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#202C33] bg-[#00A884]"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-sm font-semibold text-[#E9EDEF]">
                      {selectedRoom?.name ?? 'Package Live Chat'}
                    </h2>
                    {isRoomLocked && (
                      <Lock className="h-3 w-3 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#8696A0]">
                    {selectedRoom
                      ? isRoomLocked
                        ? 'Read-only · Locked by administrator'
                        : isRoomInactive
                          ? 'Inactive room'
                          : participantsMap.size > 0
                            ? `${participantsMap.size} members · ${selectedRoom.description || 'Live cohort chat'}`
                            : selectedRoom.description || 'DWAYZ mentors & cohort members'
                      : 'Private cohort discussion with DWAYZ mentors & peers'}
                  </p>
                </div>
              </div>

              {selectedRoom && (
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    isRoomLocked
                      ? 'bg-amber-950/70 text-amber-200 ring-1 ring-amber-400/35'
                      : isRoomInactive
                        ? 'bg-red-950/70 text-red-200 ring-1 ring-red-400/35'
                        : 'bg-[#00A884]/20 text-[#00A884] ring-1 ring-[#00A884]/35'
                  }`}
                >
                  {isRoomLocked ? 'Locked' : isRoomInactive ? 'Inactive' : 'Live'}
                </span>
              )}
            </div>

            {/* Room selector tabs if more than 1 authorized room exists */}
            {chatRooms.length > 1 && (
              <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
                {chatRooms.map((room) => {
                  const isSel = room.id === selectedRoomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onSelectRoom(room.id)}
                      className={`inline-flex min-h-[28px] items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#00A884] text-[#0B141A]'
                          : 'border border-white/10 bg-[#2A3942] text-[#E9EDEF] hover:border-[#00A884]/60'
                      }`}
                    >
                      <span className="truncate max-w-[160px]">{room.name}</span>
                      {room.is_locked && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Error Strip + Retry */}
          {chatError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 border-b border-red-400/30 bg-red-950/60 px-4 py-2 text-xs text-red-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-300" aria-hidden="true" />
                <span className="truncate">{chatError}</span>
              </div>
              {failedDraft && (
                <button
                  type="button"
                  disabled={isSendingChat}
                  onClick={() => void onSendChat(undefined, failedDraft)}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-red-300/40 bg-red-900/40 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* WhatsApp Wallpaper Messages Stream */}
          <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0B141A]">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.045]"
            >
              <defs>
                <pattern
                  id="learner-wa-doodle-bg"
                  width="48"
                  height="48"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="12" cy="12" r="2" fill="#E9EDEF" />
                  <path
                    d="M32 10 L38 16 M38 10 L32 16"
                    stroke="#E9EDEF"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <rect
                    x="10"
                    y="30"
                    width="7"
                    height="7"
                    rx="1.5"
                    fill="none"
                    stroke="#E9EDEF"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M32 36 Q36 30 40 36"
                    fill="none"
                    stroke="#E9EDEF"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#learner-wa-doodle-bg)" />
            </svg>

            <div
              ref={feedRef}
              className="relative z-10 h-full overflow-y-auto px-3.5 py-3"
            >
              {chatRooms.length === 0 || !selectedRoom ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <Lock className="h-8 w-8 text-[#F4BE2C]/80" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-bold text-white">
                    No Authorized Chat Room Available
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#8696A0]">
                    Access unlocks automatically for your assigned package (Free Course → General
                    Community Chat, Psychological Course → Psychological Course Chat, Full Course →
                    Full Course Chat).
                  </p>
                </div>
              ) : isLoadingMessages ? (
                <div className="flex h-full items-center justify-center text-xs text-[#8696A0]">
                  Loading live room messages...
                </div>
              ) : roomMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <MessagesSquare className="h-7 w-7 text-[#00A884]" aria-hidden="true" />
                  <p className="mt-2.5 text-xs font-semibold text-[#E9EDEF]">
                    No messages in {selectedRoom.name} yet
                  </p>
                  <p className="mt-1 text-[11px] text-[#8696A0]">
                    Start the conversation with DWAYZ administrators and cohort members.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {roomMessages.map((msg, index) => {
                    const prevMsg = index > 0 ? roomMessages[index - 1] : null;
                    const currentDayKey = getMessageDayKey(msg.created_at);
                    const prevDayKey = prevMsg ? getMessageDayKey(prevMsg.created_at) : null;
                    const showDateDivider = currentDayKey !== prevDayKey;
                    const isSameSenderGroup =
                      !showDateDivider && prevMsg?.sender_id === msg.sender_id;

                    const isOwn = msg.sender_id === currentUserId;
                    const participant = participantsMap.get(msg.sender_id);
                    const isSenderAdmin = Boolean(participant?.is_admin);
                    const senderName =
                      participant?.display_name ||
                      (isOwn ? currentUserName : 'Academy Member');
                    const isOptimistic = msg.id.startsWith('optimistic-');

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
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] shadow-xs ${
                              isOwn
                                ? `${
                                    isSameSenderGroup ? 'rounded-2xl' : 'rounded-tr-xs'
                                  } bg-[#005C4B] text-[#E9EDEF]`
                                : `${
                                    isSameSenderGroup ? 'rounded-2xl' : 'rounded-tl-xs'
                                  } bg-[#202C33] text-[#E9EDEF]`
                            } ${isOptimistic ? 'opacity-75' : ''}`}
                          >
                            {!isOwn && !isSameSenderGroup && (
                              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[11px] font-bold ${getSenderColorClass(
                                    msg.sender_id,
                                    isSenderAdmin
                                  )}`}
                                >
                                  {senderName}
                                </span>
                                {isSenderAdmin && (
                                  <span className="rounded bg-[#F4BE2C]/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#F4BE2C] uppercase">
                                    Admin
                                  </span>
                                )}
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
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* WhatsApp Bottom Composer */}
          {selectedRoom && (
            <form
              onSubmit={(e) => void onSendChat(e)}
              className="border-t border-white/10 bg-[#202C33] px-3 py-2.5"
            >
              {isRoomLocked ? (
                <div className="flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-950/40 px-3.5 py-2 text-xs text-amber-200">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    This room is currently locked by an administrator (read-only).
                  </span>
                </div>
              ) : isRoomInactive ? (
                <div className="flex items-center gap-2 rounded-full border border-red-400/35 bg-red-950/40 px-3.5 py-2 text-xs text-red-200">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>This room is currently inactive.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={2000}
                    value={chatDraft}
                    onChange={(e) => onChangeDraft(e.target.value)}
                    aria-label={`Message ${selectedRoom.name}`}
                    placeholder={`Type a message in ${selectedRoom.name}...`}
                    disabled={!canCompose}
                    className="h-10 min-w-0 flex-1 rounded-full bg-[#2A3942] px-4 text-[13px] text-[#E9EDEF] placeholder:text-[#8696A0] focus:ring-1 focus:ring-[#00A884] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!canCompose || !chatDraft.trim() || isSendingChat}
                    aria-label={isSendingChat ? 'Sending message' : 'Send message'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-[#0B141A] transition-colors hover:bg-[#06CF9C] disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
