import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  Loader2,
  Lock,
  Radio,
  RefreshCw,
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
import { LiveClassroomChatPanel } from './LiveClassroomChatPanel';

interface LearnerLiveClassroomSectionProps {
  userId: string;
  userName: string;
  activePackageId: string | null;
  activePackageName: string | null;
  onNavigateSection: (section: LearnerSectionId) => void;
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
  const [popupBlockedNotice, setPopupBlockedNotice] = useState(false);
  const [sessionEndedNotice, setSessionEndedNotice] = useState<string | null>(
    null
  );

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
          setPopupBlockedNotice(false);
          setSessionEndedNotice('The live class has ended.');
        }
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to check live classroom status.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, activePackageId]);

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

  useEffect(() => {
    const sessionId = joinCreds?.session.id;
    if (!sessionId) return;

    const sendBeat = () => {
      void learnerUpdateLiveAttendance(sessionId, 'heartbeat')
        .then((res) => {
          if (res.sessionEnded && joinedSessionIdRef.current === sessionId) {
            setJoinCreds(null);
            setPopupBlockedNotice(false);
            setSessionEndedNotice('The live class has ended.');
            void loadOverview();
          }
        })
        .catch(() => undefined);
    };

    sendBeat();
    const interval = window.setInterval(sendBeat, HEARTBEAT_INTERVAL_MS);

    const handlePageHide = () => {
      void sendKeepaliveLeaveSignal('learner', sessionId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [joinCreds?.session.id, loadOverview]);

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

  const handleJoinGoogleMeet = async () => {
    const targetSession = overview?.liveSession;
    if (!targetSession || isJoining) return;
    setIsJoining(true);
    setJoinError(null);
    setPopupBlockedNotice(false);
    setSessionEndedNotice(null);

    try {
      const creds = await learnerJoinLiveClassSession(targetSession.id);
      setJoinCreds(creds);

      const opened = window.open(
        creds.meetingUrl,
        '_blank',
        'noopener,noreferrer'
      );
      if (!opened) {
        setPopupBlockedNotice(true);
      }
    } catch (err) {
      if (
        err instanceof LiveClassActionError &&
        (err.code === 'session_ended' ||
          err.code === 'session_expired' ||
          err.code === 'session_not_live')
      ) {
        setSessionEndedNotice('This live class has ended.');
        void loadOverview();
      } else {
        setJoinError(
          err instanceof Error
            ? err.message
            : 'Unable to open Google Meet.'
        );
      }
    } finally {
      setIsJoining(false);
    }
  };

  const liveSession = overview?.liveSession ?? null;
  const resolvedPackageName =
    overview?.activePackage?.name ?? activePackageName ?? 'Your Package';

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/12 bg-[#030B1C] p-5 sm:p-6 text-white space-y-5">
        {/* Minimal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-[#F4BE2C] uppercase">
              {resolvedPackageName}
            </p>
            <h1 className="mt-1 font-display text-xl font-bold text-white">
              Live Classroom
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={isLoading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>

        {sessionEndedNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-950/50 px-4 py-3 text-xs text-amber-100"
          >
            <span>{sessionEndedNotice}</span>
            <button
              type="button"
              onClick={() => setSessionEndedNotice(null)}
              aria-label="Dismiss notice"
              className="text-amber-200 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-400/35 bg-red-950/50 px-4 py-3 text-xs text-red-100"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
              <span>{loadError}</span>
            </span>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="rounded-lg bg-white px-3 py-1 font-bold text-[#030B1C] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading && !overview ? (
          <div className="flex min-h-[180px] items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" aria-hidden="true" />
          </div>
        ) : overview && (!overview.hasActiveMembership || !overview.activePackage) ? (
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-white/10 bg-[#061124] p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4BE2C]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Active Package Required</span>
              </div>
              <p className="text-sm font-semibold text-white">
                Activate a package in My Courses to access Live Classroom.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('my-courses')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
            >
              <span>My Courses</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Simple Join Card */}
            <div className="lg:col-span-6 space-y-4">
              {liveSession ? (
                <div className="rounded-xl border border-emerald-400/35 bg-[#061124] p-6 space-y-5">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>LIVE NOW</span>
                    </span>
                    <h2 className="text-lg font-bold text-white">
                      {resolvedPackageName} Live Class
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleJoinGoogleMeet()}
                    disabled={isJoining}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#eab308] cursor-pointer disabled:opacity-55"
                  >
                    {isJoining ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Video className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {isJoining ? 'Opening...' : 'Join Google Meet'}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  {popupBlockedNotice && joinCreds && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-400/35 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-100">
                      <span>Pop-up blocked. Open directly:</span>
                      <a
                        href={joinCreds.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-bold text-[#F4BE2C] hover:underline"
                      >
                        <span>Open Meet</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  )}

                  {joinError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-red-400/35 bg-red-950/50 p-3 text-xs text-red-100"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                      <span>{joinError}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#061124] p-6 text-center space-y-2">
                  <Video className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-white">
                    No active live class
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Your Join Google Meet button will appear here when your instructor starts a session.
                  </p>
                </div>
              )}
            </div>

            {/* Separate DWAYZ Chat */}
            <div className="lg:col-span-6">
              <LiveClassroomChatPanel
                session={liveSession}
                currentUserId={userId}
                currentUserName={userName}
                isAdmin={false}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
