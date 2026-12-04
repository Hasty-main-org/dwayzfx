import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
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

function formatMessageTime(iso: string | null | undefined): string {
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

      {/* Side-by-Side 60% Chart / 40% Live Package Chat Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: TradingView Chart (~60%) */}
        <div className="lg:col-span-7 h-[460px] lg:h-[620px]">
          <TradingViewChartPanel title="Live TradingView Market Chart" />
        </div>

        {/* Right: Single Authorized Package Chat (~40%) */}
        <div className="lg:col-span-5 flex h-[540px] lg:h-[620px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#030B1C] text-white">
          {/* Chat Header */}
          <div className="border-b border-white/10 bg-[#07152B] px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <MessagesSquare
                    className="h-4 w-4 shrink-0 text-[#F4BE2C]"
                    aria-hidden="true"
                  />
                  <h2 className="truncate text-sm font-bold text-white">
                    {selectedRoom?.name ?? 'Package Live Chat'}
                  </h2>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                  {selectedRoom?.description ||
                    'Private cohort discussion with DWAYZ mentors & peers.'}
                </p>
              </div>

              {selectedRoom && (
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    isRoomLocked
                      ? 'border-amber-400/40 bg-amber-950/60 text-amber-200'
                      : isRoomInactive
                        ? 'border-red-400/40 bg-red-950/60 text-red-200'
                        : 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200'
                  }`}
                >
                  {isRoomLocked ? 'Locked' : isRoomInactive ? 'Inactive' : 'Live'}
                </span>
              )}
            </div>

            {/* Room selector tabs if more than 1 authorized room exists (e.g. custom room) */}
            {chatRooms.length > 1 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {chatRooms.map((room) => {
                  const isSel = room.id === selectedRoomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onSelectRoom(room.id)}
                      className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#F4BE2C] text-[#030B1C]'
                          : 'border border-white/15 bg-[#030B1C] text-[#CBD5E1] hover:border-[#F4BE2C]'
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
              className="flex items-center justify-between gap-2 border-b border-red-400/30 bg-red-950/50 px-4 py-2 text-xs text-red-200"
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

          {/* Messages Stream */}
          <div
            ref={feedRef}
            className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5"
          >
            {chatRooms.length === 0 || !selectedRoom ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <Lock className="h-8 w-8 text-[#F4BE2C]/80" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-bold text-white">
                  No Authorized Chat Room Available
                </h3>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#94A3B8]">
                  Access unlocks automatically for your assigned package (Free Course → General
                  Community Chat, Psychological Course → Psychological Course Chat, Full Course →
                  Full Course Chat).
                </p>
              </div>
            ) : isLoadingMessages ? (
              <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
                Loading live room messages...
              </div>
            ) : roomMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <MessagesSquare className="h-7 w-7 text-[#64748B]" aria-hidden="true" />
                <p className="mt-2.5 text-xs font-semibold text-white">
                  No messages in {selectedRoom.name} yet
                </p>
                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  Start the conversation with DWAYZ administrators and cohort members.
                </p>
              </div>
            ) : (
              roomMessages.map((msg) => {
                const isOwn = msg.sender_id === currentUserId;
                const participant = participantsMap.get(msg.sender_id);
                const isSenderAdmin = Boolean(participant?.is_admin);
                const senderName =
                  participant?.display_name ||
                  (isOwn ? currentUserName : 'Academy Member');
                const isOptimistic = msg.id.startsWith('optimistic-');

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 text-xs ${
                      isOwn
                        ? 'border-[#F4BE2C]/40 bg-[#0A1D3D]'
                        : isSenderAdmin
                          ? 'border-[#F4BE2C]/25 bg-[#07152B]'
                          : 'border-white/10 bg-[#07152B]'
                    } ${isOptimistic ? 'opacity-75' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`truncate font-semibold ${
                            isOwn
                              ? 'text-[#F4BE2C]'
                              : isSenderAdmin
                                ? 'text-[#FDE68A]'
                                : 'text-white'
                          }`}
                        >
                          {senderName}
                          {isOwn ? ' (You)' : ''}
                        </span>
                        {isSenderAdmin && (
                          <span className="rounded border border-[#F4BE2C]/45 bg-[#F4BE2C]/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#F4BE2C] uppercase">
                            Admin
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-[10px] text-[#94A3B8] shrink-0">
                        {isOptimistic ? 'Sending...' : formatMessageTime(msg.created_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-[#E2E8F0]">
                      {msg.body}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Composer */}
          {selectedRoom && (
            <form
              onSubmit={(e) => void onSendChat(e)}
              className="border-t border-white/10 bg-[#07152B] p-3"
            >
              {isRoomLocked ? (
                <div className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    This room is currently locked by an administrator (read-only).
                  </span>
                </div>
              ) : isRoomInactive ? (
                <div className="flex items-center gap-2 rounded-lg border border-red-400/35 bg-red-950/40 px-3 py-2 text-xs text-red-200">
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
                    placeholder={`Message ${selectedRoom.name}...`}
                    disabled={!canCompose}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!canCompose || !chatDraft.trim() || isSendingChat}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSendingChat ? 'Sending' : 'Send'}</span>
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
