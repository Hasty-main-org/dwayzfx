import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseConfig';
import {
  adminEndLiveClassSession,
  adminStartLiveClassSession,
  fetchAdminLiveClassroomSnapshot,
  LiveClassActionError,
  LiveClassSessionRow,
  validateGoogleMeetUrl,
} from '../../services/liveClassroomService';
import { MembershipPackageRow } from '../../services/membershipService';
import { LiveClassroomChatPanel } from '../LiveClassroomChatPanel';
import { AdminErrorBanner, AdminLoadingRows } from './AdminUiPrimitives';

interface AdminLiveClassroomSectionProps {
  currentAdminId: string;
  currentAdminName: string;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const PACKAGE_DISPLAY_ORDER = ['free_pool', 'full_course', 'psychological_course'];

export const AdminLiveClassroomSection: React.FC<AdminLiveClassroomSectionProps> = ({
  currentAdminId,
  currentAdminName,
  onNotify,
}) => {
  const [packages, setPackages] = useState<MembershipPackageRow[]>([]);
  const [sessions, setSessions] = useState<LiveClassSessionRow[]>([]);
  const [activeMeetingUrl, setActiveMeetingUrl] = useState<string | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [meetingUrlInput, setMeetingUrlInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [switchConfirmTarget, setSwitchConfirmTarget] =
    useState<MembershipPackageRow | null>(null);

  const orderedPackages = useMemo(() => {
    return [...packages].sort((a, b) => {
      const ia = PACKAGE_DISPLAY_ORDER.indexOf(a.code);
      const ib = PACKAGE_DISPLAY_ORDER.indexOf(b.code);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.sort_order - b.sort_order;
    });
  }, [packages]);

  const packageMap = useMemo(
    () => new Map(orderedPackages.map((p) => [p.id, p])),
    [orderedPackages]
  );

  const liveSession = useMemo(
    () => sessions.find((s) => s.status === 'live') ?? null,
    [sessions]
  );

  const selectedPackage = useMemo(
    () =>
      orderedPackages.find((p) => p.id === selectedPackageId) ??
      orderedPackages[0] ??
      null,
    [orderedPackages, selectedPackageId]
  );

  const meetUrlValidation = useMemo(() => {
    if (!meetingUrlInput.trim()) return null;
    return validateGoogleMeetUrl(meetingUrlInput);
  }, [meetingUrlInput]);

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const snap = await fetchAdminLiveClassroomSnapshot();
      setPackages(snap.packages);
      setSessions(snap.sessions);
      setActiveMeetingUrl(snap.activeMeetingUrl);
      setSchemaWarning(snap.schemaWarning);

      const currentLive = snap.sessions.find((s) => s.status === 'live');
      setSelectedPackageId((prev) => {
        if (prev && snap.packages.some((p) => p.id === prev)) return prev;
        if (currentLive) return currentLive.package_id;
        return snap.packages[0]?.id ?? '';
      });
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load live classroom.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel('admin-live-classroom-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_class_sessions' },
        () => {
          void loadSnapshot();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [loadSnapshot]);

  const executeStartSession = async (
    targetPkg: MembershipPackageRow,
    confirmSwitch: boolean
  ) => {
    const validatedUrl = validateGoogleMeetUrl(meetingUrlInput);
    if (!validatedUrl.ok) {
      setActionError(validatedUrl.error);
      return;
    }

    setIsSubmitting(true);
    setActionError(null);

    try {
      const creds = await adminStartLiveClassSession({
        packageId: targetPkg.id,
        title: `${targetPkg.name} Live Class`,
        meetingUrl: validatedUrl.normalizedUrl,
        confirmSwitch,
      });

      setSelectedPackageId(targetPkg.id);
      setActiveMeetingUrl(creds.meetingUrl);
      setMeetingUrlInput('');
      setSwitchConfirmTarget(null);
      onNotify('success', `${targetPkg.name} live class started.`);
      await loadSnapshot();
    } catch (err) {
      if (
        err instanceof LiveClassActionError &&
        err.code === 'active_session_conflict'
      ) {
        setSwitchConfirmTarget(targetPkg);
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to start live class.';
        setActionError(msg);
        onNotify('error', msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartLiveClass = () => {
    if (!selectedPackage || isSubmitting) return;
    const validatedUrl = validateGoogleMeetUrl(meetingUrlInput);
    if (!validatedUrl.ok) {
      setActionError(validatedUrl.error);
      return;
    }

    if (liveSession && liveSession.package_id !== selectedPackage.id) {
      setSwitchConfirmTarget(selectedPackage);
      return;
    }

    if (liveSession && liveSession.package_id === selectedPackage.id) {
      setActionError('This package already has an active live class.');
      return;
    }

    void executeStartSession(selectedPackage, false);
  };

  const handleEndLiveClass = async () => {
    if (!liveSession || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await adminEndLiveClassSession(liveSession.id, 'ended_by_admin');
      setActiveMeetingUrl(null);
      onNotify('success', 'Live class ended.');
      await loadSnapshot();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to end live class.';
      setActionError(msg);
      onNotify('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const livePackage = liveSession ? packageMap.get(liveSession.package_id) : null;
  const isSelectedAlreadyLive = Boolean(
    liveSession && selectedPackage && liveSession.package_id === selectedPackage.id
  );

  return (
    <div className="space-y-6">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Live Classroom
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Google Meet launcher with package-isolated DWAYZ chat
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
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

      {loadError && (
        <AdminErrorBanner message={loadError} onRetry={() => void loadSnapshot()} />
      )}

      {schemaWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-950/40 p-4 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{schemaWarning}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-400/35 bg-red-950/50 p-4 text-xs text-red-100"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="text-red-200 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Split: Simple Google Meet Controls + Separate DWAYZ Chat */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          {/* Active Session Card */}
          {liveSession && (
            <div className="rounded-xl border border-emerald-400/40 bg-[#07152B] p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>LIVE · {livePackage?.name ?? 'Active Package'}</span>
                  </div>
                  {activeMeetingUrl && (
                    <p className="truncate font-mono-tabular text-xs text-sky-300">
                      {activeMeetingUrl}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeMeetingUrl && (
                    <a
                      href={activeMeetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Meet</span>
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleEndLiveClass()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                    <span>End Live Class</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Start Live Class Form */}
          {isLoading && orderedPackages.length === 0 ? (
            <AdminLoadingRows rows={3} message="Loading packages..." />
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 space-y-5">
              {/* 1. Package Selector */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#CBD5E1]">
                  Package
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {orderedPackages.map((pkg) => {
                    const isSelected = selectedPackage?.id === pkg.id;
                    const isPkgLive = liveSession?.package_id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPackageId(pkg.id)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                          isPkgLive
                            ? 'border-emerald-400/60 bg-[#082032]'
                            : isSelected
                              ? 'border-[#F4BE2C] bg-[#0B1B36]'
                              : 'border-white/10 bg-[#030B1C] hover:border-white/25'
                        }`}
                      >
                        <span className="truncate text-xs font-bold text-white">
                          {pkg.name}
                        </span>
                        {isPkgLive && (
                          <span className="ml-2 shrink-0 text-[10px] font-bold text-emerald-300 uppercase">
                            Live
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Google Meet URL Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="live-session-meet-url"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Google Meet Link
                  </label>
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-white"
                  >
                    <span>New Google Meet</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="relative">
                  <Link2
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="live-session-meet-url"
                    type="url"
                    value={meetingUrlInput}
                    onChange={(e) => {
                      setMeetingUrlInput(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                    maxLength={500}
                    placeholder="https://meet.google.com/abc-defg-hij"
                    className={`h-11 w-full rounded-lg border bg-[#030B1C] pr-3 pl-9 font-mono-tabular text-xs text-white placeholder:text-[#64748B] focus:outline-none ${
                      meetUrlValidation && !meetUrlValidation.ok
                        ? 'border-red-400/70 focus:border-red-400'
                        : meetUrlValidation?.ok
                          ? 'border-emerald-400/50 focus:border-emerald-400'
                          : 'border-white/15 focus:border-sky-400'
                    }`}
                  />
                </div>
                {meetUrlValidation && !meetUrlValidation.ok && (
                  <p className="text-[11px] text-red-300">
                    {meetUrlValidation.error}
                  </p>
                )}
              </div>

              {/* 3. Start Live Class Button */}
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  Boolean(schemaWarning) ||
                  !selectedPackage ||
                  isSelectedAlreadyLive ||
                  !meetingUrlInput.trim() ||
                  (meetUrlValidation !== null && !meetUrlValidation.ok)
                }
                onClick={handleStartLiveClass}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-5 py-2.5 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-45"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                )}
                <span>
                  {isSelectedAlreadyLive
                    ? `${selectedPackage?.name ?? 'Package'} Is Live`
                    : liveSession
                      ? `Switch & Start Live Class (${selectedPackage?.name ?? ''})`
                      : 'Start Live Class'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Separate DWAYZ Classroom Chat */}
        <div className="xl:col-span-5">
          <LiveClassroomChatPanel
            session={liveSession}
            currentUserId={currentAdminId}
            currentUserName={currentAdminName}
            isAdmin={true}
            onNotify={onNotify}
          />
        </div>
      </div>

      {/* Confirm Package Switch Modal */}
      {switchConfirmTarget && liveSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-classroom-title"
          onClick={() => !isSubmitting && setSwitchConfirmTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-[#07152B] p-6 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <h2
                  id="switch-classroom-title"
                  className="text-sm font-bold text-white"
                >
                  End {livePackage?.name ?? 'current'} &amp; start{' '}
                  {switchConfirmTarget.name}?
                </h2>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Only one package can be live at a time.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setSwitchConfirmTarget(null)}
                className="min-h-[38px] rounded-lg border border-white/15 bg-[#030B1C] px-3.5 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void executeStartSession(switchConfirmTarget, true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-4 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>Confirm Switch</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
