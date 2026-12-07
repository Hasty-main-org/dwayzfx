import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, PhoneOff } from 'lucide-react';

interface JitsiExternalApiInstance {
  addListener: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener: (event: string, listener: (...args: unknown[]) => void) => void;
  executeCommand: (command: string, ...args: unknown[]) => void;
  dispose: () => void;
}

interface JitsiExternalApiOptions {
  roomName: string;
  parentNode: HTMLElement;
  width?: string | number;
  height?: string | number;
  jwt?: string;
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

const VALID_HOSTNAME_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const scriptLoaderCache = new Map<string, Promise<JitsiExternalApiConstructor>>();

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
      existing.addEventListener('load', () => {
        if (window.JitsiMeetExternalAPI) {
          resolve(window.JitsiMeetExternalAPI);
        } else {
          reject(new Error('Jitsi Meet IFrame API failed to initialize.'));
        }
      });
      existing.addEventListener('error', () => {
        scriptLoaderCache.delete(cleanDomain);
        reject(new Error(`Unable to load Jitsi Meet from ${cleanDomain}.`));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.onload = () => {
      if (window.JitsiMeetExternalAPI) {
        resolve(window.JitsiMeetExternalAPI);
      } else {
        scriptLoaderCache.delete(cleanDomain);
        reject(new Error('Jitsi Meet IFrame API did not expose JitsiMeetExternalAPI.'));
      }
    };
    script.onerror = () => {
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

interface JitsiClassroomEmbedProps {
  domain: string;
  roomName: string;
  displayName: string;
  jwt?: string | null;
  role: 'instructor' | 'learner';
  sessionTitle: string;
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
  onLeftCall,
  onCallError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<JitsiExternalApiInstance | null>(null);
  const onLeftCallRef = useRef(onLeftCall);
  const onCallErrorRef = useRef(onCallError);
  onLeftCallRef.current = onLeftCall;
  onCallErrorRef.current = onCallError;

  const [connState, setConnState] = useState<'loading' | 'joined' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !domain || !roomName) return;

    let disposed = false;
    let leftHandled = false;
    setConnState('loading');
    setErrorMessage(null);

    const notifyLeftOnce = () => {
      if (disposed || leftHandled) return;
      leftHandled = true;
      onLeftCallRef.current?.();
    };

    const handleJoined = () => {
      if (disposed) return;
      setConnState('joined');
    };

    const handleLeft = () => {
      notifyLeftOnce();
    };

    void loadJitsiExternalApi(domain)
      .then((JitsiApi) => {
        if (disposed || !containerRef.current) return;

        containerRef.current.innerHTML = '';

        const api = new JitsiApi(domain, {
          roomName,
          parentNode: containerRef.current,
          width: '100%',
          height: '100%',
          ...(jwt ? { jwt } : {}),
          userInfo: {
            displayName: displayName || (role === 'instructor' ? 'DWAYZ Instructor' : 'Learner'),
          },
          configOverwrite: {
            prejoinPageEnabled: false,
            startWithAudioMuted: role === 'learner',
            startWithVideoMuted: role === 'learner',
            disableDeepLinking: true,
            enableWelcomePage: false,
            enableClosePage: false,
          },
          interfaceConfigOverwrite: {
            MOBILE_APP_PROMO: false,
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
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

        const iframe = containerRef.current.querySelector('iframe');
        if (iframe) {
          iframe.setAttribute(
            'allow',
            'camera; microphone; display-capture; autoplay; clipboard-write; fullscreen'
          );
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.style.border = '0';
        }

        api.addListener('videoConferenceJoined', handleJoined);
        api.addListener('videoConferenceLeft', handleLeft);
        api.addListener('readyToClose', handleLeft);
        apiRef.current = api;
      })
      .catch((err) => {
        if (disposed) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load the embedded Jitsi video classroom.';
        setConnState('error');
        setErrorMessage(msg);
        onCallErrorRef.current?.(msg);
      });

    return () => {
      disposed = true;
      const api = apiRef.current;
      apiRef.current = null;
      if (api) {
        try {
          api.removeListener('videoConferenceJoined', handleJoined);
          api.removeListener('videoConferenceLeft', handleLeft);
          api.removeListener('readyToClose', handleLeft);
          api.dispose();
        } catch {
          // Ignore dispose cleanup error
        }
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [domain, roomName, displayName, jwt, role]);

  const handleLeaveClick = () => {
    const api = apiRef.current;
    if (api) {
      try {
        api.executeCommand('hangup');
      } catch {
        onLeftCallRef.current?.();
      }
    } else {
      onLeftCallRef.current?.();
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#030B1C]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#061124] px-3.5 py-2.5">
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
              : connState === 'error'
                ? 'Connection Error'
                : 'Connecting...'}
          </span>
          <span className="text-[#475569]" aria-hidden="true">
            ·
          </span>
          <span className="truncate text-xs text-[#CBD5E1]">{sessionTitle}</span>
        </div>

        <button
          type="button"
          onClick={handleLeaveClick}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/40 px-3 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
        >
          <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Leave Call</span>
        </button>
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

      <div className="relative h-[340px] w-full bg-[#030B1C] sm:h-[440px] lg:h-[520px]">
        {connState === 'loading' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#030B1C]/85 text-xs text-[#CBD5E1]">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" aria-hidden="true" />
            <span>Loading video classroom...</span>
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
    </div>
  );
};
