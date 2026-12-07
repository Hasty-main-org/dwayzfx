import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Minimize2, PhoneOff, RotateCcw } from 'lucide-react';

interface JitsiExternalApiInstance {
  addListener: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener: (event: string, listener: (...args: unknown[]) => void) => void;
  executeCommand: (command: string, ...args: unknown[]) => void;
  getIFrame?: () => HTMLIFrameElement | null;
  getContentSharingParticipants?: () => Promise<{
    sharingParticipantIds?: string[];
  }>;
  dispose: () => void;
}

interface JitsiExternalApiOptions {
  roomName: string;
  parentNode: HTMLElement;
  width?: string | number;
  height?: string | number;
  jwt?: string;
  onload?: () => void;
  userInfo?: {
    displayName?: string;
  };
  configOverwrite?: Record<string, unknown>;
  interfaceConfigOverwrite?: Record<string, unknown>;
}

type JitsiExternalApiConstructor = new (
  domain: string,
  options: JitsiExternalApiOptions
) => JitsiExternalApiInstance;

declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiExternalApiConstructor;
  }
}

export type JitsiConnState = 'loading' | 'ready' | 'joined' | 'error';

const VALID_HOSTNAME_REGEX =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const SCRIPT_LOAD_TIMEOUT_MS = 15_000;
const IFRAME_READY_TIMEOUT_MS = 18_000;
const MOBILE_BREAKPOINT_QUERY = '(max-width: 767px)';
const scriptLoaderCache = new Map<string, Promise<JitsiExternalApiConstructor>>();

function isCompactMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches;
}

function extractSharingParticipantIds(payload: unknown): string[] {
  if (Array.isArray(payload)) {
    return payload.filter((id): id is string => typeof id === 'string' && id.length > 0);
  }
  if (payload && typeof payload === 'object') {
    const rec = payload as {
      data?: unknown;
      sharingParticipantIds?: unknown;
    };
    if (Array.isArray(rec.data)) {
      return rec.data.filter(
        (id): id is string => typeof id === 'string' && id.length > 0
      );
    }
    if (Array.isArray(rec.sharingParticipantIds)) {
      return rec.sharingParticipantIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0
      );
    }
  }
  return [];
}

function loadJitsiExternalApi(
  domain: string
): Promise<JitsiExternalApiConstructor> {
  const cleanDomain = domain.trim().toLowerCase();
  if (!VALID_HOSTNAME_REGEX.test(cleanDomain)) {
    return Promise.reject(new Error('Invalid video classroom domain configured.'));
  }

  if (typeof window !== 'undefined' && window.JitsiMeetExternalAPI) {
    return Promise.resolve(window.JitsiMeetExternalAPI);
  }

  const cached = scriptLoaderCache.get(cleanDomain);
  if (cached) return cached;

  const promise = new Promise<JitsiExternalApiConstructor>((resolve, reject) => {
    const scriptUrl = `https://${cleanDomain}/external_api.js`;
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptUrl}"]`
    );

    if (existing) {
      const state = existing.dataset.jitsiLoadState;
      if (state === 'loading') {
        const timer = window.setTimeout(() => {
          scriptLoaderCache.delete(cleanDomain);
          existing.dataset.jitsiLoadState = 'error';
          reject(
            new Error(
              `Timed out loading Jitsi Meet from ${cleanDomain}. Check your connection and retry.`
            )
          );
        }, SCRIPT_LOAD_TIMEOUT_MS);

        existing.addEventListener(
          'load',
          () => {
            window.clearTimeout(timer);
            if (window.JitsiMeetExternalAPI) {
              resolve(window.JitsiMeetExternalAPI);
            } else {
              scriptLoaderCache.delete(cleanDomain);
              reject(new Error('Jitsi Meet IFrame API failed to initialize.'));
            }
          },
          { once: true }
        );
        existing.addEventListener(
          'error',
          () => {
            window.clearTimeout(timer);
            scriptLoaderCache.delete(cleanDomain);
            reject(new Error(`Unable to load Jitsi Meet from ${cleanDomain}.`));
          },
          { once: true }
        );
        return;
      }

      // Stale/failed script tag from an earlier attempt without exposing JitsiMeetExternalAPI:
      // remove it so retrying performs a fresh script load instead of hanging forever.
      existing.remove();
    }

    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.dataset.jitsiLoadState = 'loading';

    const timer = window.setTimeout(() => {
      script.dataset.jitsiLoadState = 'error';
      scriptLoaderCache.delete(cleanDomain);
      reject(
        new Error(
          `Timed out loading Jitsi Meet (${cleanDomain}). Check your connection and click Retry.`
        )
      );
    }, SCRIPT_LOAD_TIMEOUT_MS);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.JitsiMeetExternalAPI) {
        script.dataset.jitsiLoadState = 'loaded';
        resolve(window.JitsiMeetExternalAPI);
      } else {
        script.dataset.jitsiLoadState = 'error';
        scriptLoaderCache.delete(cleanDomain);
        reject(new Error('Jitsi Meet IFrame API did not expose JitsiMeetExternalAPI.'));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      script.dataset.jitsiLoadState = 'error';
      scriptLoaderCache.delete(cleanDomain);
      reject(
        new Error(
          `Unable to load Jitsi Meet (${cleanDomain}). Check your internet connection or browser blockers.`
        )
      );
    };

    document.head.appendChild(script);
  });

  scriptLoaderCache.set(cleanDomain, promise);
  return promise;
}

function formatJitsiErrorEvent(payload: unknown): {
  message: string;
  isFatal: boolean;
} {
  if (payload && typeof payload === 'object') {
    const rec = payload as {
      error?: { name?: unknown; message?: unknown; isFatal?: unknown };
      message?: unknown;
      name?: unknown;
      isFatal?: unknown;
    };
    const inner = rec.error ?? rec;
    const rawName = typeof inner.name === 'string' ? inner.name.trim() : '';
    const rawMsg =
      typeof inner.message === 'string' && inner.message.trim()
        ? inner.message.trim()
        : rawName;
    const lowerName = rawName.toLowerCase();
    const isMediaDeviceWarning =
      lowerName.startsWith('gum.') ||
      lowerName.includes('notallowed') ||
      lowerName.includes('notfound') ||
      lowerName.includes('devicenotfound');
    const isFatal =
      inner.isFatal === true || (!isMediaDeviceWarning && inner.isFatal !== false);
    if (rawMsg) {
      return { message: rawMsg, isFatal };
    }
  }
  return {
    message: 'Video classroom connection failed. Click Retry to reconnect.',
    isFatal: true,
  };
}

interface JitsiClassroomEmbedProps {
  domain: string;
  roomName: string;
  displayName: string;
  jwt?: string | null;
  role: 'instructor' | 'learner';
  sessionTitle: string;
  compact?: boolean;
  onMinimize?: () => void;
  onConnStateChange?: (state: JitsiConnState) => void;
  onScreenShareChange?: (isScreenSharing: boolean) => void;
  onLeftCall?: () => void;
  onCallError?: (message: string) => void;
}

export const JitsiClassroomEmbed: React.FC<JitsiClassroomEmbedProps> = ({
  domain,
  roomName,
  displayName,
  jwt,
  role,
  sessionTitle,
  compact = false,
  onMinimize,
  onConnStateChange,
  onScreenShareChange,
  onLeftCall,
  onCallError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<JitsiExternalApiInstance | null>(null);
  const onLeftCallRef = useRef(onLeftCall);
  const onCallErrorRef = useRef(onCallError);
  const onConnStateChangeRef = useRef(onConnStateChange);
  const onScreenShareChangeRef = useRef(onScreenShareChange);
  onLeftCallRef.current = onLeftCall;
  onCallErrorRef.current = onCallError;
  onConnStateChangeRef.current = onConnStateChange;
  onScreenShareChangeRef.current = onScreenShareChange;

  const [connState, setConnState] = useState<JitsiConnState>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    onConnStateChangeRef.current?.(connState);
  }, [connState]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cleanDomain = domain?.trim() ?? '';
    const cleanRoomName = roomName?.trim() ?? '';

    if (!cleanDomain || !cleanRoomName) {
      const msg = 'Video classroom room details are missing. Click Retry or refresh.';
      setConnState('error');
      setErrorMessage(msg);
      onCallErrorRef.current?.(msg);
      return;
    }

    let disposed = false;
    let leftHandled = false;
    let iframeReadyTimer: number | null = null;
    let attachedIframe: HTMLIFrameElement | null = null;

    let isMobileViewport = isCompactMobileViewport();
    let localParticipantId: string | null = null;
    let sharingParticipantIds: string[] = [];
    let tileViewEnabled = false;
    let filmstripVisible = true;
    let autoCollapsedFilmstripForShare = false;
    let previousTileViewBeforeShare: boolean | null = null;

    setConnState('loading');
    setErrorMessage(null);
    onScreenShareChangeRef.current?.(false);

    const clearReadyTimer = () => {
      if (iframeReadyTimer !== null) {
        window.clearTimeout(iframeReadyTimer);
        iframeReadyTimer = null;
      }
    };

    const failWithError = (msg: string) => {
      if (disposed) return;
      clearReadyTimer();
      onScreenShareChangeRef.current?.(false);
      setConnState('error');
      setErrorMessage(msg);
      onCallErrorRef.current?.(msg);
    };

    const markIframeReady = () => {
      if (disposed) return;
      clearReadyTimer();
      setConnState((prev) => (prev === 'loading' ? 'ready' : prev));
    };

    const notifyLeftOnce = () => {
      if (disposed || leftHandled) return;
      leftHandled = true;
      clearReadyTimer();
      onScreenShareChangeRef.current?.(false);
      onLeftCallRef.current?.();
    };

    const applyMobileScreenShareLayout = (api: JitsiExternalApiInstance) => {
      if (disposed) return;
      const isSharing = sharingParticipantIds.length > 0;
      onScreenShareChangeRef.current?.(isSharing);

      if (isSharing && isMobileViewport) {
        if (previousTileViewBeforeShare === null) {
          previousTileViewBeforeShare = tileViewEnabled;
        }
        try {
          if (tileViewEnabled) {
            api.executeCommand('setTileView', false);
            tileViewEnabled = false;
          } else {
            // Ensure Jitsi is in Stage view even if tileViewChanged hasn't emitted yet
            api.executeCommand('setTileView', false);
          }

          const remoteSharerId = sharingParticipantIds.find(
            (id) => !localParticipantId || !id.startsWith(localParticipantId)
          );
          const primarySharerId =
            remoteSharerId ?? sharingParticipantIds[sharingParticipantIds.length - 1];
          if (primarySharerId) {
            api.executeCommand('setLargeVideoParticipant', primarySharerId);
          }

          if (filmstripVisible) {
            api.executeCommand('toggleFilmStrip');
            filmstripVisible = false;
            autoCollapsedFilmstripForShare = true;
          }
        } catch {
          // Ignore transient Jitsi command errors while room is transitioning
        }
        return;
      }

      // Restore normal layout when screen sharing stops or viewport switches to desktop
      try {
        if (autoCollapsedFilmstripForShare) {
          if (!filmstripVisible) {
            api.executeCommand('toggleFilmStrip');
            filmstripVisible = true;
          }
          autoCollapsedFilmstripForShare = false;
        }
        if (!isSharing && previousTileViewBeforeShare !== null) {
          if (previousTileViewBeforeShare && !tileViewEnabled) {
            api.executeCommand('setTileView', true);
            tileViewEnabled = true;
          }
          previousTileViewBeforeShare = null;
        }
      } catch {
        // Ignore transient Jitsi command errors
      }
    };

    const refreshSharingParticipants = async (api: JitsiExternalApiInstance) => {
      if (disposed || !api.getContentSharingParticipants) return;
      try {
        const res = await api.getContentSharingParticipants();
        if (disposed) return;
        sharingParticipantIds = extractSharingParticipantIds(res);
        applyMobileScreenShareLayout(api);
      } catch {
        // Ignore polling error if call is closing
      }
    };

    const handleJoined = (payload: unknown) => {
      if (disposed) return;
      if (payload && typeof payload === 'object') {
        const id = (payload as { id?: unknown }).id;
        if (typeof id === 'string' && id.trim()) {
          localParticipantId = id.trim();
        }
      }
      clearReadyTimer();
      setErrorMessage(null);
      setConnState('joined');
      if (apiRef.current) {
        void refreshSharingParticipants(apiRef.current);
      }
    };

    const handleLeft = () => {
      notifyLeftOnce();
    };

    const handleContentSharingChanged = (payload: unknown) => {
      if (disposed) return;
      sharingParticipantIds = extractSharingParticipantIds(payload);
      if (apiRef.current) {
        applyMobileScreenShareLayout(apiRef.current);
      }
    };

    const handleScreenSharingStatusChanged = () => {
      if (disposed || !apiRef.current) return;
      void refreshSharingParticipants(apiRef.current);
    };

    const handleParticipantJoinedOrLeft = () => {
      if (disposed || !apiRef.current) return;
      void refreshSharingParticipants(apiRef.current);
    };

    const handleTileViewChanged = (payload: unknown) => {
      if (disposed || !payload || typeof payload !== 'object') return;
      const enabled = (payload as { enabled?: unknown }).enabled;
      if (typeof enabled === 'boolean') {
        tileViewEnabled = enabled;
        if (enabled && isMobileViewport && sharingParticipantIds.length > 0 && apiRef.current) {
          applyMobileScreenShareLayout(apiRef.current);
        }
      }
    };

    const handleFilmstripDisplayChanged = (payload: unknown) => {
      if (disposed || !payload || typeof payload !== 'object') return;
      const visible = (payload as { visible?: unknown }).visible;
      if (typeof visible === 'boolean') {
        filmstripVisible = visible;
      }
    };

    const handleConferenceFailed = (payload: unknown) => {
      if (disposed) return;
      const { message } = formatJitsiErrorEvent(payload);
      failWithError(message);
    };

    const handleErrorOccurred = (payload: unknown) => {
      if (disposed) return;
      const { message, isFatal } = formatJitsiErrorEvent(payload);
      if (isFatal) {
        failWithError(message);
      } else {
        setErrorMessage(message);
      }
    };

    const handleIframeError = () => {
      failWithError(
        `Unable to load the embedded classroom from ${cleanDomain}. Check your connection and retry.`
      );
    };

    const mediaQuery =
      typeof window !== 'undefined'
        ? window.matchMedia(MOBILE_BREAKPOINT_QUERY)
        : null;
    const handleViewportChange = (event: MediaQueryListEvent) => {
      isMobileViewport = event.matches;
      if (apiRef.current) {
        applyMobileScreenShareLayout(apiRef.current);
      }
    };
    mediaQuery?.addEventListener('change', handleViewportChange);

    void loadJitsiExternalApi(cleanDomain)
      .then((JitsiApi) => {
        if (disposed || !containerRef.current) return;

        containerRef.current.innerHTML = '';

        iframeReadyTimer = window.setTimeout(() => {
          failWithError(
            `The video classroom took too long to respond from ${cleanDomain}. Please click Retry.`
          );
        }, IFRAME_READY_TIMEOUT_MS);

        const mobileAtInit = isCompactMobileViewport();

        const api = new JitsiApi(cleanDomain, {
          roomName: cleanRoomName,
          parentNode: containerRef.current,
          width: '100%',
          height: '100%',
          ...(jwt ? { jwt } : {}),
          onload: markIframeReady,
          userInfo: {
            displayName:
              displayName || (role === 'instructor' ? 'DWAYZ Instructor' : 'Learner'),
          },
          configOverwrite: {
            prejoinPageEnabled: false,
            prejoinConfig: {
              enabled: false,
            },
            startWithAudioMuted: role === 'learner',
            startWithVideoMuted: role === 'learner',
            disableDeepLinking: true,
            enableWelcomePage: false,
            welcomePage: {
              disabled: true,
            },
            enableClosePage: false,
          },
          interfaceConfigOverwrite: {
            MOBILE_APP_PROMO: false,
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
            VIDEO_LAYOUT_FIT: 'nocrop',
            ...(mobileAtInit
              ? {
                  VERTICAL_FILMSTRIP: false,
                  FILM_STRIP_MAX_HEIGHT: 76,
                }
              : {}),
            TOOLBAR_BUTTONS: [
              'microphone',
              'camera',
              'desktop',
              'fullscreen',
              'fodeviceselection',
              'hangup',
              'tileview',
              'settings',
              'raisehand',
            ],
          },
        });

        apiRef.current = api;

        const iframe =
          api.getIFrame?.() ?? containerRef.current.querySelector('iframe');
        if (!iframe) {
          failWithError('Embedded Jitsi video frame could not be created.');
          return;
        }

        attachedIframe = iframe;
        const requiredPermissions = [
          'camera',
          'microphone',
          'display-capture',
          'autoplay',
          'clipboard-write',
          'fullscreen',
        ];
        const existingAllow = iframe
          .getAttribute('allow')
          ?.split(';')
          .map((s) => s.trim())
          .filter(Boolean) ?? [];
        const mergedPermissions = Array.from(
          new Set([...existingAllow, ...requiredPermissions])
        );
        iframe.setAttribute('allow', mergedPermissions.join('; '));
        iframe.style.display = 'block';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.style.minHeight = '100%';
        iframe.style.border = '0';

        iframe.addEventListener('load', markIframeReady, { once: true });
        iframe.addEventListener('error', handleIframeError, { once: true });

        api.addListener('prejoinScreenLoaded', markIframeReady);
        api.addListener('videoConferenceJoined', handleJoined);
        api.addListener('videoConferenceLeft', handleLeft);
        api.addListener('readyToClose', handleLeft);
        api.addListener('contentSharingParticipantsChanged', handleContentSharingChanged);
        api.addListener('screenSharingStatusChanged', handleScreenSharingStatusChanged);
        api.addListener('participantJoined', handleParticipantJoinedOrLeft);
        api.addListener('participantLeft', handleParticipantJoinedOrLeft);
        api.addListener('tileViewChanged', handleTileViewChanged);
        api.addListener('filmstripDisplayChanged', handleFilmstripDisplayChanged);
        api.addListener('conferenceFailed', handleConferenceFailed);
        api.addListener('errorOccurred', handleErrorOccurred);
      })
      .catch((err) => {
        if (disposed) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load the embedded Jitsi video classroom.';
        failWithError(msg);
      });

    return () => {
      disposed = true;
      clearReadyTimer();
      onScreenShareChangeRef.current?.(false);
      mediaQuery?.removeEventListener('change', handleViewportChange);
      if (attachedIframe) {
        attachedIframe.removeEventListener('load', markIframeReady);
        attachedIframe.removeEventListener('error', handleIframeError);
        attachedIframe = null;
      }
      const api = apiRef.current;
      apiRef.current = null;
      if (api) {
        try {
          api.removeListener('prejoinScreenLoaded', markIframeReady);
          api.removeListener('videoConferenceJoined', handleJoined);
          api.removeListener('videoConferenceLeft', handleLeft);
          api.removeListener('readyToClose', handleLeft);
          api.removeListener(
            'contentSharingParticipantsChanged',
            handleContentSharingChanged
          );
          api.removeListener(
            'screenSharingStatusChanged',
            handleScreenSharingStatusChanged
          );
          api.removeListener('participantJoined', handleParticipantJoinedOrLeft);
          api.removeListener('participantLeft', handleParticipantJoinedOrLeft);
          api.removeListener('tileViewChanged', handleTileViewChanged);
          api.removeListener('filmstripDisplayChanged', handleFilmstripDisplayChanged);
          api.removeListener('conferenceFailed', handleConferenceFailed);
          api.removeListener('errorOccurred', handleErrorOccurred);
          api.dispose();
        } catch {
          // Ignore dispose cleanup error
        }
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [domain, roomName, displayName, jwt, role, retryCount]);

  const handleRetry = () => {
    const api = apiRef.current;
    apiRef.current = null;
    if (api) {
      try {
        api.dispose();
      } catch {
        // Ignore dispose cleanup error
      }
    }
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }
    setRetryCount((c) => c + 1);
  };

  const handleLeaveClick = () => {
    const api = apiRef.current;
    if (api && connState === 'joined') {
      try {
        api.executeCommand('hangup');
        window.setTimeout(() => {
          onLeftCallRef.current?.();
        }, 450);
        return;
      } catch {
        // Fall through to immediate leave
      }
    }
    onLeftCallRef.current?.();
  };

  return (
    <div className="flex flex-1 min-h-0 h-full w-full flex-col overflow-hidden rounded-xl border border-white/12 bg-[#030B1C]">
      {!compact && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#061124] px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-xs font-semibold ${
                connState === 'joined'
                  ? 'text-emerald-300'
                  : connState === 'error'
                    ? 'text-red-300'
                    : 'text-sky-300'
              }`}
            >
              {connState === 'joined'
                ? 'In Call'
                : connState === 'ready'
                  ? 'Classroom Ready'
                  : connState === 'error'
                    ? 'Connection Error'
                    : 'Loading...'}
            </span>
            <span className="text-[#475569]" aria-hidden="true">
              ·
            </span>
            <span className="truncate text-xs text-[#CBD5E1]">{sessionTitle}</span>
          </div>

          <div className="flex items-center gap-2">
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                title="Float mini classroom player"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
              >
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Float</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLeaveClick}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/40 px-3 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
            >
              <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Leave Call</span>
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-red-400/30 bg-red-950/60 px-3.5 py-2 text-xs text-red-100"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 font-bold text-[#030B1C] hover:bg-[#F4BE2C] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="relative flex-1 min-h-0 w-full bg-[#030B1C]">
        {connState === 'loading' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#030B1C]/85 text-xs text-[#CBD5E1]">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" aria-hidden="true" />
            <span>Loading video classroom...</span>
          </div>
        )}
        {connState === 'error' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#030B1C]/95 p-4 text-center">
            <AlertCircle className="h-7 w-7 text-red-300" aria-hidden="true" />
            <p className="max-w-md text-xs text-red-100">
              {errorMessage || 'Unable to initialize the embedded video classroom.'}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}
        <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  );
};
