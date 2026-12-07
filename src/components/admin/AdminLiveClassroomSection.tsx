import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  Loader2,
  Maximize2,
  PhoneOff,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
  Video,
  X,
} from 'lucide-react';
import { useLiveClassroom } from '../../contexts/LiveClassroomContext';
import { getSupabaseClient } from '../../lib/supabaseConfig';
import {
  fetchAdminLiveClassroomSnapshot,
  LiveClassActionError,
  LiveClassSessionRow,
} from '../../services/liveClassroomService';
import { MembershipPackageRow } from '../../services/membershipService';
import { LiveClassroomChatPanel } from '../LiveClassroomChatPanel';
import { LiveClassroomStageSlot } from '../LiveClassroomStageSlot';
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
  const {
    activeCall,
    isMinimized,
    recoveryNotice,
    callError,
    dismissRecoveryNotice,
    clearCallError,
    setCallMinimized,
    startInstructorCall,
    joinInstructorCall,
    endInstructorSession,
    leaveCall,
  } = useLiveClassroom();

  const [packages, setPackages] = useState<MembershipPackageRow[]>([]);
  const [sessions, setSessions] = useState<LiveClassSessionRow[]>([]);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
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

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const snap = await fetchAdminLiveClassroomSnapshot();
      setPackages(snap.packages);
      setSessions(snap.sessions);
      setSchemaWarning(snap.schemaWarning);

      const currentLive = snap.sessions.find((s) => s.status === 'live');
      setSelectedPackageId((prev) => {
        if (prev && snap.packages.some((p) => p.id === prev)) return prev;
        if (currentLive) return currentLive.package_id;
        return snap.packages[0]?.id ?? '';
      });
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load live classroom.'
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

  const activeCallMatchesSession = Boolean(
    activeCall &&
      activeCall.role === 'instructor' &&
      liveSession &&
      activeCall.creds.session.id === liveSession.id
  );

  const executeStartSession = async (
    targetPkg: MembershipPackageRow,
    confirmSwitch: boolean
  ) => {
    setIsSubmitting(true);
    setActionError(null);
    clearCallError();

    try {
      await startInstructorCall({
        packageId: targetPkg.id,
        title: `${targetPkg.name} Live Class`,
        confirmSwitch,
      });

      setSelectedPackageId(targetPkg.id);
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
          err instanceof Error ? err.message : 'Unable to start live class.';
        setActionError(msg);
        onNotify('error', msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartLiveClass = () => {
    if (!selectedPackage || isSubmitting) return;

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

  const handleJoinActiveStage = async () => {
    if (!liveSession || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);
    clearCallError();
    try {
      await joinInstructorCall(liveSession.id);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to join classroom video.';
      setActionError(msg);
      onNotify('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndLiveClass = async () => {
    if (!liveSession || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await endInstructorSession(liveSession.id, 'ended_by_admin');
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
  const displayedError = actionError || callError;

  return (
    <div className="space-y-6">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Live Classroom
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Embedded Jitsi video call persists across DWAYZ navigation · Package-isolated chat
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

      {recoveryNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-sky-400/35 bg-sky-950/45 p-4 text-xs text-sky-100"
        >
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
            <span>{recoveryNotice}</span>
          </div>
          <button
            type="button"
            onClick={dismissRecoveryNotice}
            aria-label="Dismiss notice"
            className="text-sky-200 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {displayedError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-400/35 bg-red-950/50 p-4 text-xs text-red-100"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              clearCallError();
            }}
            aria-label="Dismiss error"
            className="text-red-200 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Package Controls */}
      {isLoading && orderedPackages.length === 0 ? (
        <AdminLoadingRows rows={3} message="Loading packages..." />
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {orderedPackages.map((pkg) => {
              const isSelected = selectedPackage?.id === pkg.id;
              const isPkgLive = liveSession?.package_id === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <Radio
                className={`h-3.5 w-3.5 ${
                  liveSession ? 'text-emerald-300' : 'text-[#64748B]'
                }`}
                aria-hidden="true"
              />
              <span className={liveSession ? 'font-bold text-emerald-300' : 'text-[#94A3B8]'}>
                {liveSession
                  ? `LIVE · ${livePackage?.name ?? 'Active Package'}`
                  : 'No active live class'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isSelectedAlreadyLive && (
                <button
                  type="button"
                  disabled={isSubmitting || Boolean(schemaWarning) || !selectedPackage}
                  onClick={handleStartLiveClass}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-45"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  )}
                  <span>
                    {liveSession
                      ? `Switch to ${selectedPackage?.name ?? ''}`
                      : 'Start Live Class'}
                  </span>
                </button>
              )}

              {liveSession && !activeCallMatchesSession && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleJoinActiveStage()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer disabled:opacity-50"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>Join Call</span>
                </button>
              )}

              {liveSession && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleEndLiveClass()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer disabled:opacity-50"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>End Live Class</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Docked Persistent Video Stage + Separate DWAYZ Chat */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {activeCallMatchesSession ? (
            isMinimized ? (
              <div className="flex h-[395px] sm:h-[495px] lg:h-[575px] flex-col items-center justify-center rounded-xl border border-emerald-400/35 bg-[#061124] p-6 text-center space-y-4">
                <Radio className="h-8 w-8 text-emerald-300 animate-pulse" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    Live call is running in the floating mini-player
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Your microphone, camera, and screen share remain active.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCallMinimized(false)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
                  >
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    <span>Dock Video Here</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void leaveCall()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-red-400/35 bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                  >
                    <PhoneOff className="h-4 w-4" aria-hidden="true" />
                    <span>Leave Call</span>
                  </button>
                </div>
              </div>
            ) : (
              <LiveClassroomStageSlot active={true} />
            )
          ) : (
            <div className="flex min-h-[340px] sm:min-h-[440px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#061124] p-6 text-center space-y-3">
              <Video className="h-9 w-9 text-sky-400" aria-hidden="true" />
              <p className="text-sm font-bold text-white">
                {liveSession
                  ? `${livePackage?.name ?? 'Package'} class is live`
                  : 'Select a package and click Start Live Class'}
              </p>
              {liveSession && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleJoinActiveStage()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>Join Call</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="xl:col-span-4">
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
