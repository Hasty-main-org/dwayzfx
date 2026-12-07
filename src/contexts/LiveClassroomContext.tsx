import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowUpRight,
  GripHorizontal,
  Maximize2,
  Minimize2,
  PhoneOff,
  Radio,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  JitsiClassroomEmbed,
  JitsiConnState,
} from '../components/JitsiClassroomEmbed';
import { getSupabaseClient } from '../lib/supabaseConfig';
import {
  adminEndLiveClassSession,
  adminGetLiveStageAccess,
  adminStartLiveClassSession,
  adminUpdateLiveAttendance,
  HEARTBEAT_INTERVAL_MS,
  learnerGetPackageLiveSession,
  learnerJoinLiveClassSession,
  learnerUpdateLiveAttendance,
  LiveClassJoinCredentials,
  LiveClassSessionRow,
  sendKeepaliveLeaveSignal,
} from '../services/liveClassroomService';

export type ClassroomCallRole = 'instructor' | 'learner';

export interface ActiveClassroomCall {
  role: ClassroomCallRole;
  userId: string;
  displayName: string;
  creds: LiveClassJoinCredentials;
}

interface StageRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface RecoveryMarker {
  sessionId: string;
  role: ClassroomCallRole;
  userId: string;
  roomName: string;
}

interface LiveClassroomContextValue {
  activeCall: ActiveClassroomCall | null;
  connState: JitsiConnState;
  isScreenSharing: boolean;
  isMinimized: boolean;
  isDocked: boolean;
  isRecovering: boolean;
  recoveryNotice: string | null;
  endedNotice: string | null;
  callError: string | null;
  dismissRecoveryNotice: () => void;
  dismissEndedNotice: () => void;
  clearCallError: () => void;
  setCallMinimized: (minimized: boolean) => void;
  registerReturnHandler: (handler: (role: ClassroomCallRole) => void) => () => void;
  registerStageSlot: (element: HTMLElement | null) => void;
  returnToClassroom: () => void;
  startInstructorCall: (input: {
    packageId: string;
    title?: string;
    description?: string;
    confirmSwitch?: boolean;
  }) => Promise<LiveClassJoinCredentials>;
  joinInstructorCall: (sessionId: string) => Promise<LiveClassJoinCredentials>;
  endInstructorSession: (
    sessionId: string,
    reason?: string
  ) => Promise<LiveClassSessionRow>;
  joinLearnerCall: (sessionId: string) => Promise<LiveClassJoinCredentials>;
  leaveCall: () => Promise<void>;
}

const RECOVERY_STORAGE_KEY = 'dwayz_live_call_recovery_v1';

const FLOATING_WIDTH_DESKTOP = 344;
const FLOATING_HEIGHT_DESKTOP = 246;
const FLOATING_WIDTH_MOBILE = 286;
const FLOATING_HEIGHT_MOBILE = 212;
const MINIMIZED_WIDTH = 312;
const MINIMIZED_HEIGHT = 54;
const VIEWPORT_MARGIN = 14;

const LiveClassroomContext = createContext<LiveClassroomContextValue | null>(null);

function saveRecoveryMarker(marker: RecoveryMarker | null): void {
  try {
    if (!marker) {
      window.sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(marker));
    }
  } catch {
    // Ignore storage quota / private mode restriction
  }
}

function readRecoveryMarker(): RecoveryMarker | null {
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecoveryMarker>;
    if (
      typeof parsed?.sessionId === 'string' &&
      (parsed.role === 'instructor' || parsed.role === 'learner') &&
      typeof parsed.userId === 'string' &&
      typeof parsed.roomName === 'string'
    ) {
      return {
        sessionId: parsed.sessionId,
        role: parsed.role,
        userId: parsed.userId,
        roomName: parsed.roomName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getFloatingDimensions(minimized: boolean): { width: number; height: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  if (minimized) {
    return {
      width: Math.min(MINIMIZED_WIDTH, Math.max(240, vw - VIEWPORT_MARGIN * 2)),
      height: MINIMIZED_HEIGHT,
    };
  }
  const isCompactViewport = vw < 640;
  return {
    width: isCompactViewport ? FLOATING_WIDTH_MOBILE : FLOATING_WIDTH_DESKTOP,
    height: isCompactViewport ? FLOATING_HEIGHT_MOBILE : FLOATING_HEIGHT_DESKTOP,
  };
}

function clampFloatingOrigin(
  pos: { x: number; y: number } | null,
  width: number,
  height: number
): { x: number; y: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const maxX = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, vh - height - VIEWPORT_MARGIN);

  if (!pos) {
    return { x: maxX, y: maxY };
  }

  return {
    x: Math.min(Math.max(VIEWPORT_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(VIEWPORT_MARGIN, pos.y), maxY),
  };
}

export const LiveClassroomProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, profile, session, accessState, isLoading: authLoading } = useAuth();

  const [activeCall, setActiveCall] = useState<ActiveClassroomCall | null>(null);
  const [connState, setConnState] = useState<JitsiConnState>('loading');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);

  const [stageElement, setStageElement] = useState<HTMLElement | null>(null);
  const [dockRect, setDockRect] = useState<StageRect | null>(null);

  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    startPointerX: number;
    startPointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const activeCallRef = useRef<ActiveClassroomCall | null>(null);
  activeCallRef.current = activeCall;
  const lastAccessTokenRef = useRef<string | null>(null);
  if (session?.access_token) {
    lastAccessTokenRef.current = session.access_token;
  }

  const returnHandlerRef = useRef<((role: ClassroomCallRole) => void) | null>(null);
  const recoveryAttemptedForUserRef = useRef<string | null>(null);

  const registerReturnHandler = useCallback(
    (handler: (role: ClassroomCallRole) => void) => {
      returnHandlerRef.current = handler;
      return () => {
        if (returnHandlerRef.current === handler) {
          returnHandlerRef.current = null;
        }
      };
    },
    []
  );

  const registerStageSlot = useCallback((element: HTMLElement | null) => {
    setStageElement((prev) => (prev === element ? prev : element));
  }, []);

  // Measure docked classroom slot geometry without moving the Jitsi iframe in the DOM
  useLayoutEffect(() => {
    if (!stageElement || !activeCall || isMinimized) {
      setDockRect(null);
      return;
    }

    const measure = () => {
      const rect = stageElement.getBoundingClientRect();
      if (rect.width >= 80 && rect.height >= 80) {
        setDockRect((prev) => {
          if (
            prev &&
            Math.abs(prev.top - rect.top) < 0.5 &&
            Math.abs(prev.left - rect.left) < 0.5 &&
            Math.abs(prev.width - rect.width) < 0.5 &&
            Math.abs(prev.height - rect.height) < 0.5
          ) {
            return prev;
          }
          return {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          };
        });
      } else {
        setDockRect(null);
      }
    };

    measure();

    // Follow entrance page animation frames briefly when docking
    let rafId = 0;
    const startMs = performance.now();
    const tickAnimation = () => {
      measure();
      if (performance.now() - startMs < 320) {
        rafId = window.requestAnimationFrame(tickAnimation);
      }
    };
    rafId = window.requestAnimationFrame(tickAnimation);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measure())
        : null;
    resizeObserver?.observe(stageElement);
    if (document.body) {
      resizeObserver?.observe(document.body);
    }

    window.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
    };
  }, [stageElement, activeCall, isMinimized]);

  // Keep dragged floating coordinates clamped when window resizes or panel toggles
  useEffect(() => {
    const handleResize = () => {
      setDragOffset((prev) => {
        if (!prev) return prev;
        const dims = getFloatingDimensions(isMinimized);
        return clampFloatingOrigin(prev, dims.width, dims.height);
      });
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, [isMinimized]);

  // Destroy call immediately on sign-out or role/account mismatch
  useEffect(() => {
    const current = activeCallRef.current;
    if (!current) return;

    const authorizedForCall =
      Boolean(user?.id) &&
      user?.id === current.userId &&
      ((current.role === 'instructor' && accessState === 'admin') ||
        (current.role === 'learner' && accessState === 'approved_learner'));

    if (!authorizedForCall) {
      saveRecoveryMarker(null);
      const token = lastAccessTokenRef.current;
      const supabaseUrl =
        (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
      const publishableKey =
        (
          (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
          (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
        )?.trim() ?? '';

      if (token && supabaseUrl && publishableKey) {
        const fnName =
          current.role === 'instructor'
            ? 'live-classroom-admin'
            : 'live-classroom-session';
        void fetch(`${supabaseUrl.replace(/\/+$/, '')}/functions/v1/${fnName}`, {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            apikey: publishableKey,
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'leave_session',
            sessionId: current.creds.session.id,
          }),
        }).catch(() => undefined);
      }

      lastAccessTokenRef.current = null;
      setActiveCall(null);
      setIsScreenSharing(false);
      setIsMinimized(false);
    }
  }, [user?.id, accessState]);

  // Accidental page refresh recovery (does NOT create a new room; rejoins existing live room)
  useEffect(() => {
    if (authLoading || !user?.id || activeCallRef.current) return;
    if (accessState !== 'admin' && accessState !== 'approved_learner') return;
    if (recoveryAttemptedForUserRef.current === user.id) return;

    const marker = readRecoveryMarker();
    if (!marker || marker.userId !== user.id) {
      recoveryAttemptedForUserRef.current = user.id;
      return;
    }

    const expectedRole: ClassroomCallRole =
      accessState === 'admin' ? 'instructor' : 'learner';
    if (marker.role !== expectedRole) {
      saveRecoveryMarker(null);
      recoveryAttemptedForUserRef.current = user.id;
      return;
    }

    recoveryAttemptedForUserRef.current = user.id;
    let cancelled = false;
    setIsRecovering(true);

    const recover = async () => {
      try {
        if (marker.role === 'instructor') {
          const creds = await adminGetLiveStageAccess(marker.sessionId);
          if (cancelled || creds.session.status !== 'live') return;
          setActiveCall({
            role: 'instructor',
            userId: user.id,
            displayName: profile?.fullName || 'DWAYZ Instructor',
            creds,
          });
          setRecoveryNotice(
            'Reconnected to your active classroom after page refresh. Your browser stops active screen sharing on a full page reload, so start screen sharing again if needed.'
          );
        } else {
          const overview = await learnerGetPackageLiveSession();
          if (
            cancelled ||
            !overview.liveSession ||
            overview.liveSession.id !== marker.sessionId
          ) {
            saveRecoveryMarker(null);
            return;
          }
          const creds = await learnerJoinLiveClassSession(marker.sessionId);
          if (cancelled) return;
          setActiveCall({
            role: 'learner',
            userId: user.id,
            displayName: profile?.fullName || 'Learner',
            creds,
          });
          setRecoveryNotice('Reconnected to your active live classroom after page refresh.');
        }
      } catch {
        saveRecoveryMarker(null);
      } finally {
        if (!cancelled) {
          setIsRecovering(false);
        }
      }
    };

    void recover();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id, profile?.fullName, accessState]);

  // Persistent attendance heartbeat + pagehide unload signal (independent of dashboard routes)
  useEffect(() => {
    if (!activeCall) return;
    const sessionId = activeCall.creds.session.id;
    const callRole = activeCall.role;

    const sendBeat = () => {
      const fn =
        callRole === 'instructor'
          ? adminUpdateLiveAttendance(sessionId, 'heartbeat')
          : learnerUpdateLiveAttendance(sessionId, 'heartbeat');

      void fn
        .then((res) => {
          if (res.sessionEnded && activeCallRef.current?.creds.session.id === sessionId) {
            saveRecoveryMarker(null);
            setActiveCall(null);
            setIsScreenSharing(false);
            setIsMinimized(false);
            setEndedNotice('The live class has ended.');
          }
        })
        .catch(() => undefined);
    };

    sendBeat();
    const interval = window.setInterval(sendBeat, HEARTBEAT_INTERVAL_MS);

    const handlePageHide = () => {
      void sendKeepaliveLeaveSignal(callRole, sessionId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [activeCall]);

  // Realtime watch for session termination while navigating across any page
  useEffect(() => {
    const sessionId = activeCall?.creds.session.id;
    if (!sessionId) return;

    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`persistent-live-session-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'live_class_sessions',
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          const updated = payload.new as { status?: string } | null;
          if (updated && updated.status && updated.status !== 'live') {
            saveRecoveryMarker(null);
            setActiveCall(null);
            setIsScreenSharing(false);
            setIsMinimized(false);
            setEndedNotice('The live class has ended.');
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [activeCall?.creds.session.id]);

  const startInstructorCall = useCallback(
    async (input: {
      packageId: string;
      title?: string;
      description?: string;
      confirmSwitch?: boolean;
    }): Promise<LiveClassJoinCredentials> => {
      const creds = await adminStartLiveClassSession(input);
      if (user?.id) {
        saveRecoveryMarker({
          sessionId: creds.session.id,
          role: 'instructor',
          userId: user.id,
          roomName: creds.roomName,
        });
      }
      setEndedNotice(null);
      setCallError(null);
      setRecoveryNotice(null);
      setIsMinimized(false);
      setActiveCall({
        role: 'instructor',
        userId: user?.id ?? '',
        displayName: profile?.fullName || 'DWAYZ Instructor',
        creds,
      });
      return creds;
    },
    [user?.id, profile?.fullName]
  );

  const joinInstructorCall = useCallback(
    async (sessionId: string): Promise<LiveClassJoinCredentials> => {
      const existing = activeCallRef.current;
      if (
        existing &&
        existing.role === 'instructor' &&
        existing.creds.session.id === sessionId
      ) {
        setIsMinimized(false);
        return existing.creds;
      }

      const creds = await adminGetLiveStageAccess(sessionId);
      if (user?.id) {
        saveRecoveryMarker({
          sessionId: creds.session.id,
          role: 'instructor',
          userId: user.id,
          roomName: creds.roomName,
        });
      }
      setEndedNotice(null);
      setCallError(null);
      setRecoveryNotice(null);
      setIsMinimized(false);
      setActiveCall({
        role: 'instructor',
        userId: user?.id ?? '',
        displayName: profile?.fullName || 'DWAYZ Instructor',
        creds,
      });
      return creds;
    },
    [user?.id, profile?.fullName]
  );

  const endInstructorSession = useCallback(
    async (sessionId: string, reason = 'ended_by_admin'): Promise<LiveClassSessionRow> => {
      const ended = await adminEndLiveClassSession(sessionId, reason);
      saveRecoveryMarker(null);
      if (activeCallRef.current?.creds.session.id === sessionId) {
        setActiveCall(null);
        setIsScreenSharing(false);
        setIsMinimized(false);
      }
      setRecoveryNotice(null);
      return ended;
    },
    []
  );

  const joinLearnerCall = useCallback(
    async (sessionId: string): Promise<LiveClassJoinCredentials> => {
      const existing = activeCallRef.current;
      if (
        existing &&
        existing.role === 'learner' &&
        existing.creds.session.id === sessionId
      ) {
        setIsMinimized(false);
        return existing.creds;
      }

      const creds = await learnerJoinLiveClassSession(sessionId);
      if (user?.id) {
        saveRecoveryMarker({
          sessionId: creds.session.id,
          role: 'learner',
          userId: user.id,
          roomName: creds.roomName,
        });
      }
      setEndedNotice(null);
      setCallError(null);
      setRecoveryNotice(null);
      setIsMinimized(false);
      setActiveCall({
        role: 'learner',
        userId: user?.id ?? '',
        displayName: profile?.fullName || 'Learner',
        creds,
      });
      return creds;
    },
    [user?.id, profile?.fullName]
  );

  const leaveCall = useCallback(async () => {
    const current = activeCallRef.current;
    saveRecoveryMarker(null);
    setActiveCall(null);
    setIsScreenSharing(false);
    setIsMinimized(false);
    setRecoveryNotice(null);
    if (!current) return;

    const sessionId = current.creds.session.id;
    try {
      if (current.role === 'instructor') {
        await adminUpdateLiveAttendance(sessionId, 'leave_session');
      } else {
        await learnerUpdateLiveAttendance(sessionId, 'leave_session');
      }
    } catch {
      // Best-effort attendance update
    }
  }, []);

  const returnToClassroom = useCallback(() => {
    const current = activeCallRef.current;
    if (!current) return;
    setIsMinimized(false);
    returnHandlerRef.current?.(current.role);
  }, []);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();

    const dims = getFloatingDimensions(isMinimized);
    const origin = clampFloatingOrigin(dragOffset, dims.width, dims.height);

    dragStateRef.current = {
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startX: origin.x,
      startY: origin.y,
    };

    const onPointerMove = (moveEvt: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const next = clampFloatingOrigin(
        {
          x: ds.startX + (moveEvt.clientX - ds.startPointerX),
          y: ds.startY + (moveEvt.clientY - ds.startPointerY),
        },
        dims.width,
        dims.height
      );
      setDragOffset(next);
    };

    const onPointerUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const isDocked = Boolean(activeCall && dockRect && !isMinimized);
  const floatingDims = getFloatingDimensions(isMinimized);
  const floatingPos = clampFloatingOrigin(
    dragOffset,
    floatingDims.width,
    floatingDims.height
  );

  const stageOuterStyle: React.CSSProperties =
    isDocked && dockRect
      ? {
          position: 'fixed',
          top: `${dockRect.top}px`,
          left: `${dockRect.left}px`,
          width: `${dockRect.width}px`,
          height: `${dockRect.height}px`,
          zIndex: 20,
        }
      : {
          position: 'fixed',
          top: `${floatingPos.y}px`,
          left: `${floatingPos.x}px`,
          width: `${floatingDims.width}px`,
          height: `${floatingDims.height}px`,
          zIndex: 55,
        };

  return (
    <LiveClassroomContext.Provider
      value={{
        activeCall,
        connState,
        isScreenSharing,
        isMinimized,
        isDocked,
        isRecovering,
        recoveryNotice,
        endedNotice,
        callError,
        dismissRecoveryNotice: () => setRecoveryNotice(null),
        dismissEndedNotice: () => setEndedNotice(null),
        clearCallError: () => setCallError(null),
        setCallMinimized: setIsMinimized,
        registerReturnHandler,
        registerStageSlot,
        returnToClassroom,
        startInstructorCall,
        joinInstructorCall,
        endInstructorSession,
        joinLearnerCall,
        leaveCall,
      }}
    >
      {children}

      {/* Site-Wide Persistent Jitsi Stage: NEVER unmounts or re-parents during navigation */}
      {activeCall && (
        <div
          style={stageOuterStyle}
          aria-label="Persistent Live Classroom"
          className={`flex flex-col overflow-hidden rounded-xl bg-[#030B1C] ${
            isDocked
              ? 'border border-white/12'
              : 'border border-emerald-400/50 shadow-[0_20px_50px_rgba(0,0,0,0.65)]'
          }`}
        >
          {/* Floating / Minimized Chrome Bar (hidden while docked inside full classroom stage) */}
          {!isDocked && (
            <div
              onPointerDown={handleHeaderPointerDown}
              className={`flex h-[54px] shrink-0 items-center justify-between gap-2 bg-[#061124] px-3 text-white select-none cursor-grab active:cursor-grabbing ${
                isMinimized ? '' : 'border-b border-white/10'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripHorizontal
                  className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                  aria-hidden="true"
                />
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
                  <Radio className="h-2.5 w-2.5 animate-pulse" aria-hidden="true" />
                  <span>LIVE</span>
                </span>
                <span className="truncate text-xs font-semibold text-white">
                  {activeCall.creds.session.title}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={returnToClassroom}
                  title="Return to full Live Classroom"
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#F4BE2C] px-2 text-[11px] font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
                >
                  <span>Classroom</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsMinimized((m) => !m)}
                  aria-label={
                    isMinimized
                      ? 'Expand floating video panel'
                      : 'Minimize floating video panel'
                  }
                  title={isMinimized ? 'Expand' : 'Minimize'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                >
                  {isMinimized ? (
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void leaveCall()}
                  aria-label="Leave live call"
                  title="Leave Call"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-400/35 bg-red-950/50 text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                >
                  <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Keep iframe mounted with real geometry even when minimized so screen share & audio stay alive */}
          <div
            className={
              !isDocked && isMinimized
                ? 'relative flex h-[180px] w-full flex-col opacity-0 pointer-events-none shrink-0'
                : 'relative flex flex-1 min-h-0 w-full flex-col'
            }
          >
            <JitsiClassroomEmbed
              key={`${activeCall.creds.session.id}:${activeCall.creds.roomName}:${activeCall.role}:${activeCall.userId}`}
              domain={activeCall.creds.jitsiDomain}
              roomName={activeCall.creds.roomName}
              displayName={activeCall.displayName}
              jwt={activeCall.creds.jwt}
              role={activeCall.role}
              sessionTitle={activeCall.creds.session.title}
              compact={!isDocked}
              onMinimize={() => setIsMinimized(true)}
              onConnStateChange={setConnState}
              onScreenShareChange={setIsScreenSharing}
              onLeftCall={() => void leaveCall()}
              onCallError={(msg) => setCallError(msg)}
            />
          </div>
        </div>
      )}
    </LiveClassroomContext.Provider>
  );
};

export function useLiveClassroom(): LiveClassroomContextValue {
  const ctx = useContext(LiveClassroomContext);
  if (!ctx) {
    throw new Error('useLiveClassroom must be used inside LiveClassroomProvider');
  }
  return ctx;
}
