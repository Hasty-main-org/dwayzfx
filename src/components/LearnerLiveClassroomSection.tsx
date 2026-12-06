import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Loader2,
  Lock,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../lib/supabaseConfig';
import {
  HEARTBEAT_INTERVAL_MS,
  LearnerPackageSessionOverview,
  learnerGetPackageLiveSession,
  learnerJoinLiveClassSession,
  learnerUpdateLiveAttendance,
  LiveClassActionError,
  LiveClassJoinCredentials,
  sendKeepaliveLeaveSignal,
} from '../services/liveClassroomService';
import { LearnerSectionId } from '../types';
import {
  CallConnectionState,
  LiveClassroomCallEmbed,
} from './LiveClassroomCallEmbed';
import { LiveClassroomChatPanel } from './LiveClassroomChatPanel';
import {
  TradingViewChartPanel,
  WORKSPACE_TRADINGVIEW_INSTRUMENTS,
} from './TradingViewChartPanel';

interface LearnerLiveClassroomSectionProps {
  userId: string;
  userName: string;
  activePackageId: string | null;
  activePackageName: string | null;
  onNavigateSection: (section: LearnerSectionId) => void;
}

function formatDuration(startedAt: string | null): string {
  if (!startedAt) return '00:00:00';
  const startMs = new Date(startedAt).getTime();
  if (Number.isNaN(startMs)) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatTimestamp(iso: string | null | undefined): string {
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

export const LearnerLiveClassroomSection: React.FC<
  LearnerLiveClassroomSectionProps
> = ({
  userId,
  userName,
  activePackageId,
  activePackageName,
  onNavigateSection,
}) => {
  const [overview, setOverview] = useState<LearnerPackageSessionOverview | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinCreds, setJoinCreds] = useState<LiveClassJoinCredentials | null>(
    null
  );
  const [callState, setCallState] = useState<CallConnectionState>('idle');
  const [sessionEndedNotice, setSessionEndedNotice] = useState<string | null>(
    null
  );
  const [clockTick, setClockTick] = useState(0);

  const joinedSessionIdRef = useRef<string | null>(null);
  joinedSessionIdRef.current = joinCreds?.session.id ?? null;

  const loadOverview = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await learnerGetPackageLiveSession();
      setOverview(data);

      const activeJoinedId = joinedSessionIdRef.current;
      if (activeJoinedId) {
        const stillLive =
          data.liveSession && data.liveSession.id === activeJoinedId;
        if (!stillLive) {
          setJoinCreds(null);
          setCallState('idle');
          setSessionEndedNotice(
            'The live session has ended or your package classroom was closed by the instructor.'
          );
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to check live classroom status right now.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, activePackageId]);

  // Subscribe to session lifecycle updates for this learner's verified package only
  const verifiedPackageId = overview?.activePackage?.id ?? activePackageId;
  useEffect(() => {
    if (!verifiedPackageId) return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`learner-live-class-session-${verifiedPackageId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_class_sessions',
          filter: `package_id=eq.${verifiedPackageId}`,
        },
        () => {
          void loadOverview();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [verifiedPackageId, loadOverview]);

  // Live session elapsed timer
  useEffect(() => {
    if (!overview?.liveSession) return;
    const timer = window.setInterval(() => {
      setClockTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [overview?.liveSession?.id]);

  // Application-level attendance heartbeat (30s) & graceful ended/expired detection
  useEffect(() => {
    const sessionId = joinCreds?.session.id;
    if (!sessionId) return;

    const sendBeat = () => {
      void learnerUpdateLiveAttendance(sessionId, 'heartbeat')
        .then((res) => {
          if (res.sessionEnded && joinedSessionIdRef.current === sessionId) {
            setJoinCreds(null);
            setCallState('idle');
            setSessionEndedNotice(
              'This live classroom session has ended or expired.'
            );
            void loadOverview();
          }
        })
        .catch(() => undefined);
    };

    if (callState === 'joined') {
      sendBeat();
    }

    const interval = window.setInterval(sendBeat, HEARTBEAT_INTERVAL_MS);

    const handlePageHide = () => {
      void sendKeepaliveLeaveSignal('learner', sessionId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [joinCreds?.session.id, callState, loadOverview]);

  // Leave attendance cleanup on unmount if still joined
  useEffect(() => {
    return () => {
      const activeId = joinedSessionIdRef.current;
      if (activeId) {
        void learnerUpdateLiveAttendance(activeId, 'leave_session').catch(
          () => undefined
        );
      }
    };
  }, []);

  const handleJoinSession = async () => {
    const targetSession = overview?.liveSession;
    if (!targetSession || isJoining) return;
    setIsJoining(true);
    setJoinError(null);
    setSessionEndedNotice(null);

    try {
      const creds = await learnerJoinLiveClassSession(targetSession.id);
      setJoinCreds(creds);
      setCallState('connecting');
    } catch (err) {
      if (
        err instanceof LiveClassActionError &&
        (err.code === 'session_ended' ||
          err.code === 'session_expired' ||
          err.code === 'session_not_live')
      ) {
        setSessionEndedNotice(
          'This live session has just ended. Refreshing classroom status.'
        );
        void loadOverview();
      } else {
        setJoinError(
          err instanceof Error
            ? err.message
            : 'Unable to join the live classroom session.'
        );
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeftCall = useCallback(() => {
    const activeId = joinedSessionIdRef.current;
    setJoinCreds(null);
    setCallState('idle');
    if (activeId) {
      void learnerUpdateLiveAttendance(activeId, 'leave_session').catch(
        () => undefined
      );
    }
    void loadOverview();
  }, [loadOverview]);

  const liveSession = overview?.liveSession ?? null;
  const resolvedPackageName =
    overview?.activePackage?.name ?? activePackageName ?? 'Your Package';

  const matchedTvInstrumentId = useMemo(() => {
    const sym = liveSession?.tradingview_symbol;
    if (!sym) return 'eurusd';
    return (
      WORKSPACE_TRADINGVIEW_INSTRUMENTS.find((item) => item.tvSymbol === sym)
        ?.id ?? 'eurusd'
    );
  }, [liveSession?.tradingview_symbol]);

  const elapsedDisplay = useMemo(
    () => formatDuration(liveSession?.started_at ?? null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveSession?.started_at, clockTick]
  );

  return (
    <div className="space-y-5">
      {/* Dark Fintech Live Classroom Container */}
      <section
        aria-label="Live Classroom Workspace"
        className="overflow-hidden rounded-2xl border border-white/12 bg-[#030B1C] text-white"
      >
        {/* Header Bar */}
        <div className="flex flex-col gap-3 border-b border-white/10 bg-[#061124] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
              <span className="font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Live Classroom
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate font-semibold text-white">
                {resolvedPackageName}
              </span>
              {liveSession && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>LIVE</span>
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-xl font-bold text-white sm:text-2xl">
              {liveSession ? liveSession.title : `${resolvedPackageName} Classroom`}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {liveSession && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#030B1C] px-3 py-1.5 font-mono-tabular text-xs text-[#CBD5E1]">
                <Clock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>{elapsedDisplay}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={isLoading}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#F4BE2C] hover:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Dismissible Session Ended Notice */}
        {sessionEndedNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-amber-400/30 bg-amber-950/50 px-5 py-3 text-xs text-amber-100"
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-[#F4BE2C]"
                aria-hidden="true"
              />
              <span>{sessionEndedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setSessionEndedNotice(null)}
              aria-label="Dismiss classroom notice"
              className="text-amber-200 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-5">
          {loadError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-red-400/35 bg-red-950/50 p-4 text-xs text-red-100 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="rounded-lg bg-white px-3 py-1.5 font-bold text-[#030B1C] hover:bg-[#F4BE2C] cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {isLoading && !overview ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#061124] p-8 text-center">
              <Loader2
                className="h-6 w-6 animate-spin text-sky-400"
                aria-hidden="true"
              />
              <p className="text-xs text-[#94A3B8]">
                Checking live classroom status for your package...
              </p>
            </div>
          ) : overview && (!overview.hasActiveMembership || !overview.activePackage) ? (
            /* Inactive or Expired Membership State */
            <div className="flex flex-col items-start justify-between gap-5 rounded-xl border border-white/10 bg-[#061124] p-6 sm:flex-row sm:items-center">
              <div className="max-w-xl space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F4BE2C]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Active Package Required</span>
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  Activate a package to unlock Live Classroom
                </h2>
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  Live trading classes are isolated per membership tier. Select or
                  activate your course package in My Courses to attend live sessions
                  with your instructor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('my-courses')}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#eab308] cursor-pointer"
              >
                <span>Open My Courses</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : liveSession ? (
            /* Active Live Session Available for Learner's Package */
            <div className="space-y-5">
              {/* Session Summary + Join Bar */}
              <div className="flex flex-col gap-4 rounded-xl border border-sky-400/30 bg-[#061124] p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1]">
                    <span className="inline-flex items-center gap-1 font-semibold text-sky-300">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Instructor: {liveSession.instructor_name}</span>
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular text-[#94A3B8]">
                      Started {formatTimestamp(liveSession.started_at)}
                    </span>
                  </div>
                  {liveSession.description && (
                    <p className="max-w-2xl text-xs leading-relaxed text-[#CBD5E1]">
                      {liveSession.description}
                    </p>
                  )}
                </div>

                {!joinCreds ? (
                  <button
                    type="button"
                    onClick={() => void handleJoinSession()}
                    disabled={isJoining}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-5 py-2.5 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#eab308] cursor-pointer disabled:opacity-55"
                  >
                    {isJoining ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {isJoining ? 'Joining Classroom...' : 'Join Live Classroom'}
                    </span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 shrink-0">
                    <Video className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {callState === 'joined'
                        ? 'In Live Session'
                        : 'Connecting to Stage'}
                    </span>
                  </div>
                )}
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-400/35 bg-red-950/50 p-3.5 text-xs text-red-100"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{joinError}</span>
                </div>
              )}

              {/* Joined Classroom Stage + Isolated Q&A Chat */}
              {joinCreds ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                    <div className="xl:col-span-8">
                      <LiveClassroomCallEmbed
                        roomUrl={joinCreds.roomUrl}
                        token={joinCreds.token}
                        role="learner"
                        sessionTitle={liveSession.title}
                        onConnectionChange={setCallState}
                        onLeftCall={handleLeftCall}
                        onCallError={(msg) => {
                          setJoinError(msg);
                          void loadOverview();
                        }}
                      />
                    </div>

                    <div className="xl:col-span-4">
                      <LiveClassroomChatPanel
                        session={liveSession}
                        currentUserId={userId}
                        currentUserName={userName}
                        isAdmin={false}
                      />
                    </div>
                  </div>

                  {/* Optional Reference TradingView Chart when Instructor Enables It */}
                  {liveSession.tradingview_enabled && (
                    <div className="space-y-2">
                      <p className="text-xs text-[#94A3B8]">
                        Optional self-service market chart enabled by your instructor.
                        Live chart walk-throughs shared by your instructor appear inside
                        the video window above.
                      </p>
                      <TradingViewChartPanel
                        initialInstrumentId={matchedTvInstrumentId}
                        title="Optional Reference Chart"
                      />
                    </div>
                  )}
                </div>
              ) : (
                /* Pre-join Preview Notice */
                <div className="rounded-xl border border-white/10 bg-[#061124] p-5 text-xs leading-relaxed text-[#94A3B8]">
                  Click <strong className="text-white">Join Live Classroom</strong>{' '}
                  above to open the encrypted Daily video room, view your
                  instructor&apos;s shared TradingView charts, and participate in
                  real-time Q&amp;A for <strong className="text-white">{resolvedPackageName}</strong>.
                </div>
              )}
            </div>
          ) : (
            /* Waiting / Idle State when No Session Is Live for Learner's Package */
            <div className="rounded-xl border border-dashed border-white/15 bg-[#061124] p-6 sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-xl space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    <span>Waiting for Instructor</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-white">
                    No live session is running for {resolvedPackageName}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#94A3B8]">
                    Your classroom stays automatically synced to your active package.
                    As soon as your instructor goes live, the Join button and
                    classroom chat will appear here without needing to reload the page.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Check for Live Session</span>
                </button>
              </div>
            </div>
          )}

          {/* Package-Scoped Recent Sessions History */}
          {overview &&
            overview.hasActiveMembership &&
            overview.recentSessions.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-[#061124] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <p className="text-xs font-bold tracking-wider text-[#CBD5E1] uppercase">
                    Recent {resolvedPackageName} Sessions
                  </p>
                  <span className="font-mono-tabular text-[11px] text-[#64748B]">
                    {overview.recentSessions.length} recorded
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {overview.recentSessions.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          Instructor: {item.instructor_name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-[#94A3B8] shrink-0">
                        <span>{formatTimestamp(item.started_at || item.created_at)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize text-[#CBD5E1]">{item.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>
      </section>
    </div>
  );
};
