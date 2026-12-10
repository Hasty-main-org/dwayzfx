import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getSupabaseClient, syncRealtimeAuthToken } from '../lib/supabaseConfig';
import {
  fetchLiveClassMessages,
  LiveClassMessageRow,
  LiveClassSessionRow,
  LiveMessageType,
  LiveModerationStatus,
  moderateLiveClassMessage,
  postLiveClassMessage,
} from '../services/liveClassroomService';
import {
  mergeChatMessagesChronologically,
  parseSafeTimestampMs,
} from '../utils/chatFormatting';

interface LiveClassroomChatPanelProps {
  session: LiveClassSessionRow | null;
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

function formatChatTime(iso: string): string {
  const ms = parseSafeTimestampMs(iso);
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const LiveClassroomChatPanel: React.FC<LiveClassroomChatPanelProps> = ({
  session,
  currentUserId,
  currentUserName,
  isAdmin,
  onNotify,
}) => {
  const [messages, setMessages] = useState<LiveClassMessageRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [messageType, setMessageType] = useState<LiveMessageType>('message');
  const [replyTarget, setReplyTarget] = useState<LiveClassMessageRow | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'questions'>('all');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const loadedSessionRef = useRef<string>('');
  const lastScrolledSessionRef = useRef<string>('');

  const loadMessages = async (
    sessionId: string,
    options?: { background?: boolean }
  ) => {
    const background = Boolean(options?.background);
    const isSessionChange = loadedSessionRef.current !== sessionId;
    if (isSessionChange) {
      loadedSessionRef.current = sessionId;
      setMessages([]);
    }
    if (!background || isSessionChange) {
      setIsLoading(true);
    }
    if (!background) {
      setError(null);
    }
    try {
      const rows = await fetchLiveClassMessages(sessionId);
      if (loadedSessionRef.current !== sessionId) return;
      setMessages((prev) =>
        mergeChatMessagesChronologically(prev, rows, {
          replaceFromServer: true,
        })
      );
      setError(null);
    } catch (err) {
      if (loadedSessionRef.current !== sessionId) return;
      if (!background || isSessionChange) {
        setError(err instanceof Error ? err.message : 'Unable to load classroom chat.');
      }
    } finally {
      if (!background || isSessionChange) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!session?.id) {
      loadedSessionRef.current = '';
      setMessages([]);
      setReplyTarget(null);
      return;
    }

    const activeSessionId = session.id;
    const activePackageId = session.package_id;
    void loadMessages(activeSessionId);

    const client = getSupabaseClient();
    if (!client) return;

    let active = true;
    let isRealtimeHealthy = false;

    const syncCatchUp = () => {
      if (!active) return;
      void loadMessages(activeSessionId, { background: true });
    };

    const channel = client
      .channel(`live-class-chat-${activeSessionId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_class_messages',
          filter: `session_id=eq.${activeSessionId}`,
        },
        (payload) => {
          if (!active) return;
          if (payload.eventType === 'INSERT') {
            const next = payload.new as LiveClassMessageRow;
            if (next.package_id !== activePackageId) return;
            setMessages((prev) => mergeChatMessagesChronologically(prev, [next]));
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as LiveClassMessageRow;
            setMessages((prev) =>
              mergeChatMessagesChronologically(prev, [updated])
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string })?.id;
            if (deletedId) {
              setMessages((prev) => prev.filter((m) => m.id !== deletedId));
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
          syncCatchUp();
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          isRealtimeHealthy = false;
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
  }, [session?.id, session?.package_id]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sessionId = session?.id ?? '';
    const isSessionSwitch = lastScrolledSessionRef.current !== sessionId;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 160;
    const lastMsg = messages[messages.length - 1];
    const isOwnLatest = Boolean(lastMsg && lastMsg.sender_id === currentUserId);

    if (isSessionSwitch || isNearBottom || isOwnLatest) {
      lastScrolledSessionRef.current = sessionId;
      window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      });
    }
  }, [messages, filterMode, session?.id, currentUserId]);

  const messageMap = useMemo(
    () => new Map(messages.map((m) => [m.id, m])),
    [messages]
  );

  const visibleMessages = useMemo(() => {
    return messages.filter((m) => {
      if (!isAdmin && m.moderation_status !== 'visible') return false;
      if (filterMode === 'questions') {
        return m.message_type === 'question' || m.message_type === 'answer';
      }
      return true;
    });
  }, [messages, isAdmin, filterMode]);

  const isSessionLive = session?.status === 'live';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!session || !isSessionLive || !trimmed || isSending) return;

    const effectiveType: LiveMessageType = isAdmin
      ? replyTarget?.message_type === 'question'
        ? 'answer'
        : messageType
      : messageType === 'question'
        ? 'question'
        : 'message';

    const optimisticId = `opt-${Date.now()}`;
    const optimisticRow: LiveClassMessageRow = {
      id: optimisticId,
      session_id: session.id,
      package_id: session.package_id,
      sender_id: currentUserId,
      sender_name: currentUserName,
      sender_role: isAdmin ? 'instructor' : 'learner',
      message_type: effectiveType,
      reply_to_id: replyTarget?.id ?? null,
      body: trimmed,
      moderation_status: 'visible',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setDraft('');
    setIsSending(true);
    setError(null);
    setMessages((prev) => [...prev, optimisticRow]);

    try {
      const saved = await postLiveClassMessage({
        sessionId: session.id,
        packageId: session.package_id,
        senderId: currentUserId,
        senderName: currentUserName,
        senderRole: isAdmin ? 'instructor' : 'learner',
        body: trimmed,
        messageType: effectiveType,
        replyToId: replyTarget?.id ?? null,
      });

      setMessages((prev) =>
        mergeChatMessagesChronologically(
          prev.filter((m) => m.id !== optimisticId),
          [saved]
        )
      );
      setReplyTarget(null);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setDraft(trimmed);
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleModerate = async (
    msg: LiveClassMessageRow,
    nextStatus: LiveModerationStatus
  ) => {
    try {
      const updated = await moderateLiveClassMessage(msg.id, nextStatus);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      onNotify?.(
        'error',
        err instanceof Error ? err.message : 'Unable to moderate classroom message.'
      );
    }
  };

  return (
    <div className="flex h-[68dvh] min-h-[420px] max-h-[600px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#061124] text-white lg:h-full lg:max-h-[600px]">
      {/* Chat Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
          <span className="truncate text-xs font-bold text-white">
            Classroom Chat &amp; Q&amp;A
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-white/10 bg-[#030B1C] p-0.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('questions')}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                filterMode === 'questions'
                  ? 'bg-[#F4BE2C]/20 text-[#F4BE2C]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Questions
            </button>
          </div>

          {session && (
            <button
              type="button"
              onClick={() => void loadMessages(session.id)}
              aria-label="Refresh classroom chat"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#030B1C] text-[#94A3B8] hover:border-sky-400 hover:text-white cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="shrink-0 flex items-center gap-2 border-b border-red-400/25 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Message Stream */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3.5 py-3 text-xs"
      >
        {!session ? (
          <div className="flex h-full items-center justify-center text-center text-[#64748B]">
            Messages appear here once a live session starts for this package.
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[#64748B]">
            {filterMode === 'questions'
              ? 'No questions submitted in this session yet.'
              : 'Session chat is open. Ask a question or share a chart note.'}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isInstructor = msg.sender_role === 'instructor';
            const isOwn = msg.sender_id === currentUserId;
            const repliedMsg = msg.reply_to_id
              ? messageMap.get(msg.reply_to_id)
              : undefined;
            const isHiddenOrRemoved = msg.moderation_status !== 'visible';

            return (
              <div
                key={msg.id}
                className={`rounded-lg border px-3 py-2 ${
                  isInstructor
                    ? 'border-[#F4BE2C]/30 bg-[#0B1B36]'
                    : msg.message_type === 'question'
                      ? 'border-sky-400/30 bg-[#071B36]'
                      : isOwn
                        ? 'border-white/15 bg-[#0A1931]'
                        : 'border-white/10 bg-[#030B1C]'
                } ${isHiddenOrRemoved ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isInstructor && (
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`truncate font-semibold ${
                        isInstructor ? 'text-[#F4BE2C]' : 'text-white'
                      }`}
                    >
                      {msg.sender_name}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      {isInstructor
                        ? 'Instructor'
                        : msg.message_type === 'question'
                          ? 'Question'
                          : 'Learner'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono-tabular text-[10px] text-[#64748B]">
                      {formatChatTime(msg.created_at)}
                    </span>

                    {isSessionLive && msg.moderation_status === 'visible' && (
                      <button
                        type="button"
                        onClick={() => setReplyTarget(msg)}
                        title="Reply to message"
                        aria-label={`Reply to ${msg.sender_name}`}
                        className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-sky-300 cursor-pointer"
                      >
                        <Reply className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}

                    {isAdmin && (
                      <>
                        {msg.moderation_status === 'visible' ? (
                          <button
                            type="button"
                            onClick={() => void handleModerate(msg, 'hidden')}
                            title="Hide message"
                            aria-label="Hide message"
                            className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                          >
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleModerate(msg, 'visible')}
                            title="Restore message"
                            aria-label="Restore message"
                            className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-emerald-300 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        {msg.moderation_status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() => void handleModerate(msg, 'removed')}
                            title="Remove message"
                            aria-label="Remove message"
                            className="rounded p-1 text-[#94A3B8] hover:bg-white/10 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {repliedMsg && (
                  <div className="mt-1.5 rounded border border-white/10 bg-black/25 px-2 py-1 text-[11px] text-[#94A3B8]">
                    <span className="font-semibold text-sky-300">
                      Replying to {repliedMsg.sender_name}:
                    </span>{' '}
                    <span className="line-clamp-1">{repliedMsg.body}</span>
                  </div>
                )}

                <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-[#E2E8F0]">
                  {msg.body}
                </p>

                {isAdmin && isHiddenOrRemoved && (
                  <p className="mt-1 text-[10px] font-semibold text-amber-300 uppercase">
                    {msg.moderation_status}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="border-t border-white/10 bg-[#030B1C] p-3 space-y-2"
      >
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-400/30 bg-sky-950/30 px-2.5 py-1.5 text-[11px]">
            <span className="truncate text-sky-200">
              Replying to <strong>{replyTarget.sender_name}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              aria-label="Cancel reply"
              className="text-sky-200 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!isSessionLive}
              onClick={() => setMessageType('message')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45 ${
                messageType === 'message'
                  ? 'bg-white/12 text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Message
            </button>
            <button
              type="button"
              disabled={!isSessionLive}
              onClick={() => setMessageType(isAdmin ? 'answer' : 'question')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45 ${
                messageType === 'question' || messageType === 'answer'
                  ? 'bg-[#F4BE2C]/20 text-[#F4BE2C]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <HelpCircle className="h-3 w-3" aria-hidden="true" />
              <span>{isAdmin ? 'Instructor Answer' : 'Ask Question'}</span>
            </button>
          </div>

          <span className="font-mono-tabular text-[10px] text-[#64748B]">
            {draft.length}/1200
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1200}
            disabled={!isSessionLive || isSending}
            placeholder={
              !session
                ? 'Start a session to open chat...'
                : !isSessionLive
                  ? 'Chat closed — session has ended'
                  : messageType === 'question'
                    ? 'Ask a trading question for this class...'
                    : 'Send message to this package classroom...'
            }
            className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#07152B] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-sky-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isSessionLive || isSending || !draft.trim()}
            aria-label="Send classroom message"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
};
