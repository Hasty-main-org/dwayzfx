import React, { useCallback, useEffect, useRef, useState } from 'react';
import DailyIframe, {
  DailyCall,
  DailyEventObjectParticipant,
  DailyEventObjectParticipantLeft,
} from '@daily-co/daily-js';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';

export interface LiveParticipantSummary {
  sessionId: string;
  userId: string;
  userName: string;
  isOwner: boolean;
  isLocal: boolean;
  audioOn: boolean;
  videoOn: boolean;
  screenOn: boolean;
}

export type CallConnectionState =
  | 'idle'
  | 'connecting'
  | 'joined'
  | 'left'
  | 'error';

interface LiveClassroomCallEmbedProps {
  roomUrl: string;
  token: string;
  role: 'instructor' | 'learner';
  sessionTitle: string;
  onConnectionChange?: (state: CallConnectionState) => void;
  onParticipantsChange?: (participants: LiveParticipantSummary[]) => void;
  onLeftCall?: () => void;
  onCallError?: (message: string) => void;
}

function mapDailyParticipants(call: DailyCall): LiveParticipantSummary[] {
  const raw = call.participants();
  return Object.values(raw).map((p) => ({
    sessionId: p.session_id,
    userId: p.user_id ?? '',
    userName: p.user_name || (p.owner ? 'DWAYZ Instructor' : 'Learner'),
    isOwner: Boolean(p.owner),
    isLocal: Boolean(p.local),
    audioOn: Boolean(p.audio),
    videoOn: Boolean(p.video),
    screenOn: Boolean(p.screen),
  }));
}

export const LiveClassroomCallEmbed: React.FC<LiveClassroomCallEmbedProps> = ({
  roomUrl,
  token,
  role,
  sessionTitle,
  onConnectionChange,
  onParticipantsChange,
  onLeftCall,
  onCallError,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const callRef = useRef<DailyCall | null>(null);
  const isMountedRef = useRef(true);

  const [connState, setConnState] = useState<CallConnectionState>('connecting');
  const [micEnabled, setMicEnabled] = useState(role === 'instructor');
  const [camEnabled, setCamEnabled] = useState(role === 'instructor');
  const [screenSharing, setScreenSharing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const syncStateFromCall = useCallback(
    (call: DailyCall) => {
      if (!isMountedRef.current) return;
      const mapped = mapDailyParticipants(call);
      const local = mapped.find((p) => p.isLocal);
      if (local) {
        setMicEnabled(local.audioOn);
        setCamEnabled(local.videoOn);
        setScreenSharing(local.screenOn);
      }
      onParticipantsChange?.(mapped);
    },
    [onParticipantsChange]
  );

  useEffect(() => {
    isMountedRef.current = true;
    const container = mountRef.current;
    if (!container || !roomUrl || !token) return;

    let cancelled = false;
    setConnState('connecting');
    onConnectionChange?.('connecting');
    setErrorMessage(null);

    const frame = DailyIframe.createFrame(container, {
      iframeStyle: {
        width: '100%',
        height: '100%',
        border: '0',
        borderRadius: '10px',
        backgroundColor: '#030B1C',
      },
      showLeaveButton: false,
      showFullscreenButton: true,
      theme: {
        colors: {
          accent: '#38BDF8',
          accentText: '#030B1C',
          background: '#030B1C',
          backgroundAccent: '#07152B',
          baseText: '#F8FAFC',
          border: '#1E293B',
          mainAreaBg: '#030B1C',
          mainAreaBgAccent: '#07152B',
          mainAreaText: '#F8FAFC',
          supportiveText: '#94A3B8',
        },
      },
    });

    callRef.current = frame;

    const handleJoined = () => {
      if (cancelled || !isMountedRef.current) return;
      setConnState('joined');
      onConnectionChange?.('joined');
      syncStateFromCall(frame);
    };

    const handleLeft = () => {
      if (cancelled || !isMountedRef.current) return;
      setConnState('left');
      setScreenSharing(false);
      onConnectionChange?.('left');
      onLeftCall?.();
    };

    const handleParticipantEvent = (
      _ev?: DailyEventObjectParticipant | DailyEventObjectParticipantLeft
    ) => {
      if (cancelled || !isMountedRef.current) return;
      syncStateFromCall(frame);
    };

    const handleScreenStarted = () => {
      if (cancelled || !isMountedRef.current) return;
      setScreenSharing(true);
      syncStateFromCall(frame);
    };

    const handleScreenStopped = () => {
      if (cancelled || !isMountedRef.current) return;
      setScreenSharing(false);
      syncStateFromCall(frame);
    };

    const handleError = (ev?: { errorMsg?: string; error?: { msg?: string } }) => {
      if (cancelled || !isMountedRef.current) return;
      const msg =
        ev?.errorMsg ||
        ev?.error?.msg ||
        'Classroom video connection encountered an error.';
      setConnState('error');
      setErrorMessage(msg);
      onConnectionChange?.('error');
      onCallError?.(msg);
    };

    frame.on('joined-meeting', handleJoined);
    frame.on('left-meeting', handleLeft);
    frame.on('participant-joined', handleParticipantEvent);
    frame.on('participant-updated', handleParticipantEvent);
    frame.on('participant-left', handleParticipantEvent);
    frame.on('local-screen-share-started', handleScreenStarted);
    frame.on('local-screen-share-stopped', handleScreenStopped);
    frame.on('error', handleError);

    frame
      .join({
        url: roomUrl,
        token,
      })
      .catch((err) => {
        if (cancelled || !isMountedRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to connect to the Daily classroom stream.';
        setConnState('error');
        setErrorMessage(msg);
        onConnectionChange?.('error');
        onCallError?.(msg);
      });

    return () => {
      cancelled = true;
      isMountedRef.current = false;
      frame.off('joined-meeting', handleJoined);
      frame.off('left-meeting', handleLeft);
      frame.off('participant-joined', handleParticipantEvent);
      frame.off('participant-updated', handleParticipantEvent);
      frame.off('participant-left', handleParticipantEvent);
      frame.off('local-screen-share-started', handleScreenStarted);
      frame.off('local-screen-share-stopped', handleScreenStopped);
      frame.off('error', handleError);
      callRef.current = null;
      void frame
        .leave()
        .catch(() => undefined)
        .finally(() => {
          void frame.destroy().catch(() => undefined);
        });
    };
  }, [
    roomUrl,
    token,
    onConnectionChange,
    onCallError,
    onLeftCall,
    syncStateFromCall,
  ]);

  const handleToggleMic = async () => {
    const call = callRef.current;
    if (!call || connState !== 'joined') return;
    const next = !micEnabled;
    try {
      call.setLocalAudio(next);
      setMicEnabled(next);
    } catch {
      setErrorMessage('Unable to update microphone state.');
    }
  };

  const handleToggleCamera = async () => {
    const call = callRef.current;
    if (!call || connState !== 'joined') return;
    const next = !camEnabled;
    try {
      call.setLocalVideo(next);
      setCamEnabled(next);
    } catch {
      setErrorMessage('Unable to update camera state.');
    }
  };

  const handleToggleScreenShare = async () => {
    if (role !== 'instructor') return;
    const call = callRef.current;
    if (!call || connState !== 'joined') return;

    setErrorMessage(null);
    try {
      if (screenSharing) {
        call.stopScreenShare();
        setScreenSharing(false);
      } else {
        await call.startScreenShare();
        setScreenSharing(true);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'Screen sharing permission was denied. Enable screen recording/tab capture in your browser settings and retry.'
          : 'Screen share was cancelled or blocked by your browser. Select your TradingView tab or desktop window when prompted.';
      setErrorMessage(msg);
      setScreenSharing(false);
    }
  };

  const handleLeave = async () => {
    const call = callRef.current;
    if (!call) {
      onLeftCall?.();
      return;
    }
    try {
      await call.leave();
    } catch {
      onLeftCall?.();
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#030B1C]">
      {/* Call Stage Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#061124] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              connState === 'joined'
                ? 'text-emerald-300'
                : connState === 'connecting'
                  ? 'text-sky-300'
                  : connState === 'error'
                    ? 'text-red-300'
                    : 'text-[#94A3B8]'
            }`}
          >
            {connState === 'joined'
              ? 'Connected'
              : connState === 'connecting'
                ? 'Connecting...'
                : connState === 'error'
                  ? 'Connection Error'
                  : 'Disconnected'}
          </span>
          <span className="text-[#475569]" aria-hidden="true">
            ·
          </span>
          <span className="truncate text-xs text-[#CBD5E1]">{sessionTitle}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            disabled={connState !== 'joined'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
              micEnabled
                ? 'border-white/15 bg-[#07152B] text-white hover:border-sky-400'
                : 'border-red-400/35 bg-red-950/40 text-red-200 hover:bg-red-900/50'
            }`}
          >
            {micEnabled ? (
              <Mic className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            ) : (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{micEnabled ? 'Mic On' : 'Mic Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            disabled={connState !== 'joined'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
              camEnabled
                ? 'border-white/15 bg-[#07152B] text-white hover:border-sky-400'
                : 'border-white/15 bg-[#07152B] text-[#94A3B8] hover:text-white'
            }`}
          >
            {camEnabled ? (
              <Video className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            ) : (
              <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{camEnabled ? 'Cam On' : 'Cam Off'}</span>
          </button>

          {role === 'instructor' && (
            <button
              type="button"
              onClick={() => void handleToggleScreenShare()}
              disabled={connState !== 'joined'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                screenSharing
                  ? 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#eab308]'
                  : 'border border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
              }`}
            >
              {screenSharing ? (
                <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{screenSharing ? 'Stop Sharing' : 'Share Screen / TradingView'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleLeave()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/40 px-2.5 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
          >
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-red-400/30 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Embedded Daily Prebuilt Stage */}
      <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full bg-[#030B1C]">
        {connState === 'connecting' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#030B1C]/85 text-xs text-[#CBD5E1]">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" aria-hidden="true" />
            <span>Connecting to encrypted Daily classroom...</span>
          </div>
        )}
        <div ref={mountRef} className="h-full w-full" />
      </div>
    </div>
  );
};
