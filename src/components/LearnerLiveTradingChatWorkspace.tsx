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
import { TradingCandlestickWallpaper } from './TradingCandlestickWallpaper';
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
  syncStatus?: 'connecting' | 'live' | 'syncing';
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
  syncStatus = 'live',
  chatError,
  chatDraft,
  onChangeDraft,
  isSendingChat,
  failedDraft,
  onSendChat,
  onRefreshRoom,
}) => {
  const feedRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledRoomRef = useRef<string>('');
  const [mobilePane, setMobilePane] = React.useState<'chat' | 'chart'>('chat');

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;

    const isRoomSwitch = lastScrolledRoomRef.current !== selectedRoomId;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 160;
    const lastMsg = roomMessages[roomMessages.length - 1];
    const isOwnLatest = Boolean(lastMsg && lastMsg.sender_id === currentUserId);

    if (isRoomSwitch || isNearBottom || isOwnLatest) {
      lastScrolledRoomRef.current = selectedRoomId;
      window.requestAnimationFrame(() => {
        if (feedRef.current) {
          feedRef.current.scrollTop = feedRef.current.scrollHeight;
        }
      });
    }
  }, [roomMessages, selectedRoomId, currentUserId, mobilePane]);

  const isRoomLocked = Boolean(selectedRoom?.is_locked);
  const isRoomInactive = Boolean(selectedRoom && !selectedRoom.is_active);
  const canCompose = Boolean(selectedRoom && !isRoomLocked && !isRoomInactive);

  return (
    <section
      aria-label="Live TradingView and Package Chat Workspace"
      className="space-y-4"
    >
      {/* Active Package & Room Status Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#F4BE2C]/30 bg-[#030B1C] px-4 py-3.5 sm:px-5 sm:py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              Live Desk
            </span>
            <span aria-hidden="true" className="text-white/30">·</span>
            {activePackage ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activePackage.name} ({formatPackagePriceUgx(activePackage.price_ugx)})
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>No Active Package</span>
              </span>
            )}
          </div>
          <p className="text-xs text-[#B8C2D2]">
            {selectedRoom
              ? `${selectedRoom.name} · Private tier channel`
              : 'Your chat room unlocks once an active package is assigned.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
          {activeMembership && (
            <span className="font-mono-tabular text-[11px] font-semibold text-[#CBD5E1] capitalize">
              Status: {activeMembership.status}
            </span>
          )}
          {selectedRoom && (
            <button
              type="button"
              onClick={() => void onRefreshRoom()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] hover:border-[#F4BE2C] cursor-pointer"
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

      {/* Mobile View Switcher (Chat Room first on phones so messages are immediately visible) */}
      <div
        role="tablist"
        aria-label="Mobile workspace view"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#07152B]/15 bg-[#030B1C] p-1 lg:hidden"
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
          <span>Chat Room</span>
          {roomMessages.length > 0 && (
            <span className="font-mono-tabular text-[11px] opacity-80">
              ({roomMessages.length})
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

      {/* Side-by-Side 60% Chart / 40% WhatsApp-Style Package Chat Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: TradingView Chart (~60%) */}
        <div
          className={`${
            mobilePane === 'chart' ? 'block' : 'hidden lg:block'
          } lg:col-span-7 h-[520px] sm:h-[560px] lg:h-[640px]`}
        >
          <TradingViewChartPanel title="Live Market Chart" />
        </div>

        {/* Right: Single Authorized Package Chat (~40%) */}
        <div
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          } lg:col-span-5 h-[70dvh] min-h-[440px] max-h-[620px] lg:h-[640px] lg:max-h-none flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111B21] text-[#E9EDEF] shadow-xl`}
        >
          {/* WhatsApp Chat Header */}
          <div className="shrink-0 border-b border-white/10 bg-[#202C33] px-4 py-3 space-y-2.5">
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
                        ? 'Read-only · Locked'
                        : isRoomInactive
                          ? 'Inactive room'
                          : participantsMap.size > 0
                            ? `${participantsMap.size} members · ${selectedRoom.description || 'Live chat'}`
                            : selectedRoom.description || 'Mentors & cohort members'
                      : 'Cohort discussion with mentors & peers'}
                  </p>
                </div>
              </div>

              {selectedRoom && (
                <span
                  className={`shrink-0 font-mono-tabular text-[11px] font-bold uppercase ${
                    isRoomLocked
                      ? 'text-amber-300'
                      : isRoomInactive
                        ? 'text-red-300'
                        : syncStatus === 'syncing'
                          ? 'text-sky-300'
                          : 'text-[#00A884]'
                  }`}
                >
                  {isRoomLocked
                    ? 'Locked'
                    : isRoomInactive
                      ? 'Inactive'
                      : syncStatus === 'syncing'
                        ? 'Syncing'
                        : 'Live'}
                </span>
              )}
            </div>

            {/* Room selector tabs if more than 1 authorized room exists */}
            {chatRooms.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/10 pt-2">
                {chatRooms.map((room) => {
                  const isSel = room.id === selectedRoomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onSelectRoom(room.id)}
                      className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className="shrink-0 flex items-center justify-between gap-2 border-b border-red-400/30 bg-red-950/60 px-4 py-2 text-xs text-red-200"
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

          {/* Trading Candlestick Wallpaper Messages Stream */}
          <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0B141A]">
            <TradingCandlestickWallpaper patternId="learner-candles-bg" />

            <div
              ref={feedRef}
              className="absolute inset-0 z-10 overflow-y-auto overscroll-contain px-3.5 py-3"
            >
              {chatRooms.length === 0 || !selectedRoom ? (
                <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                  <Lock className="h-8 w-8 text-[#F4BE2C]/80" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-bold text-white">
                    No Chat Room Assigned
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#8696A0]">
                    Access unlocks automatically for your active tier: Free Course, Psychological
                    Course, or Full Course.
                  </p>
                </div>
              ) : isLoadingMessages && roomMessages.length === 0 ? (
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
                    This room is read-only.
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
