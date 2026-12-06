import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CandlestickChart,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Monitor,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
  Users,
  Video,
  Webhook,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../../lib/supabaseConfig';
import {
  adminEndLiveClassSession,
  adminGetDailyWebhookStatus,
  adminGetLiveClassToken,
  adminRegisterDailyWebhook,
  adminStartLiveClassSession,
  adminUpdateLiveClassSession,
  DailyWebhookStatusResponse,
  fetchAdminLiveClassroomSnapshot,
  LiveClassActionError,
  LiveClassAttendanceRow,
  LiveClassJoinCredentials,
  LiveClassSessionRow,
} from '../../services/liveClassroomService';
import {
  formatPackagePriceUgx,
  MembershipPackageRow,
} from '../../services/membershipService';
import {
  CallConnectionState,
  LiveClassroomCallEmbed,
  LiveParticipantSummary,
} from '../LiveClassroomCallEmbed';
import { LiveClassroomChatPanel } from '../LiveClassroomChatPanel';
import {
  TradingViewChartPanel,
  WORKSPACE_TRADINGVIEW_INSTRUMENTS,
} from '../TradingViewChartPanel';
import {
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminLiveClassroomSectionProps {
  currentAdminId: string;
  currentAdminName: string;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const PACKAGE_DISPLAY_ORDER = ['free_pool', 'full_course', 'psychological_course'];

function formatDurationSeconds(startedAt: string | null, endedAt?: string | null): string {
  if (!startedAt) return '00:00:00';
  const startMs = new Date(startedAt).getTime();
  const endMs = endedAt ? new Date(endedAt).getTime() : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return '00:00:00';
  }
  const totalSec = Math.floor((endMs - startMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export const AdminLiveClassroomSection: React.FC<AdminLiveClassroomSectionProps> = ({
  currentAdminId,
  currentAdminName,
  onNotify,
}) => {
  const [packages, setPackages] = useState<MembershipPackageRow[]>([]);
  const [sessions, setSessions] = useState<LiveClassSessionRow[]>([]);
  const [attendance, setAttendance] = useState<LiveClassAttendanceRow[]>([]);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [tvEnabledInput, setTvEnabledInput] = useState(false);
  const [tvSymbolInput, setTvSymbolInput] = useState('FX:EURUSD');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [switchConfirmTarget, setSwitchConfirmTarget] =
    useState<MembershipPackageRow | null>(null);

  const [activeJoinCreds, setActiveJoinCreds] =
    useState<LiveClassJoinCredentials | null>(null);
  const [callState, setCallState] = useState<CallConnectionState>('idle');
  const [sdkParticipants, setSdkParticipants] = useState<LiveParticipantSummary[]>([]);
  const [rightTab, setRightTab] = useState<'chat' | 'participants'>('chat');
  const [durationTick, setDurationTick] = useState(0);

  const [webhookStatus, setWebhookStatus] =
    useState<DailyWebhookStatusResponse | null>(null);
  const [isLoadingWebhook, setIsLoadingWebhook] = useState(false);
  const [isRegisteringWebhook, setIsRegisteringWebhook] = useState(false);
  const [webhookError, setWebhookError] = useState<string | null>(null);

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

  const isViewingLivePackage = Boolean(
    liveSession && selectedPackage && liveSession.package_id === selectedPackage.id
  );

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const snap = await fetchAdminLiveClassroomSnapshot();
      setPackages(snap.packages);
      setSessions(snap.sessions);
      setAttendance(snap.attendance);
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
          : 'Unable to load live classroom state.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadWebhookStatus = useCallback(async () => {
    setIsLoadingWebhook(true);
    setWebhookError(null);
    try {
      const status = await adminGetDailyWebhookStatus();
      setWebhookStatus(status);
    } catch (err) {
      setWebhookError(
        err instanceof Error
          ? err.message
          : 'Unable to verify Daily webhook registration status.'
      );
    } finally {
      setIsLoadingWebhook(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    void loadWebhookStatus();
  }, [loadSnapshot, loadWebhookStatus]);

  // Pre-fill default title when package or live session ID changes
  useEffect(() => {
    if (!selectedPackage) return;
    if (liveSession && liveSession.package_id === selectedPackage.id) {
      setTitleInput(liveSession.title);
      setDescriptionInput(liveSession.description);
      setTvEnabledInput(liveSession.tradingview_enabled);
      setTvSymbolInput(liveSession.tradingview_symbol || 'FX:EURUSD');
    } else if (!titleInput.trim() || titleInput.endsWith('Live Session')) {
      setTitleInput(`${selectedPackage.name} Live Session`);
      setDescriptionInput('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPackage?.id, liveSession?.id]);

  // Realtime sync for sessions & attendance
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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_class_attendance' },
        () => {
          void loadSnapshot();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [loadSnapshot]);

  // Live elapsed clock ticker while a session is live
  useEffect(() => {
    if (!liveSession) return;
    const id = window.setInterval(() => {
      setDurationTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [liveSession?.id]);

  // Clear local call credentials if active session ends or changes
  useEffect(() => {
    if (!liveSession) {
      setActiveJoinCreds(null);
      setSdkParticipants([]);
      setCallState('idle');
    } else if (
      activeJoinCreds &&
      activeJoinCreds.session.id !== liveSession.id
    ) {
      setActiveJoinCreds(null);
      setSdkParticipants([]);
    }
  }, [liveSession, activeJoinCreds]);

  const executeStartSession = async (
    targetPkg: MembershipPackageRow,
    confirmSwitch: boolean
  ) => {
    const cleanTitle =
      titleInput.trim().length >= 2
        ? titleInput.trim()
        : `${targetPkg.name} Live Session`;

    setIsSubmitting(true);
    setActionError(null);

    try {
      const creds = await adminStartLiveClassSession({
        packageId: targetPkg.id,
        title: cleanTitle,
        description: descriptionInput.trim(),
        confirmSwitch,
        tradingviewEnabled: tvEnabledInput,
        tradingviewSymbol: tvSymbolInput,
      });

      setSelectedPackageId(targetPkg.id);
      setActiveJoinCreds(creds);
      setSwitchConfirmTarget(null);
      onNotify('success', `${targetPkg.name} classroom is now live.`);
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
            : 'Unable to start the live classroom.';
        setActionError(msg);
        onNotify('error', msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestStartOrSwitch = (targetPkg: MembershipPackageRow) => {
    if (liveSession && liveSession.package_id !== targetPkg.id) {
      setSwitchConfirmTarget(targetPkg);
      return;
    }
    if (liveSession && liveSession.package_id === targetPkg.id) {
      return;
    }
    void executeStartSession(targetPkg, false);
  };

  const handleEndActiveSession = async () => {
    if (!liveSession) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await adminEndLiveClassSession(liveSession.id, 'ended_by_admin');
      setActiveJoinCreds(null);
      setSdkParticipants([]);
      onNotify('success', 'Live classroom ended and room access closed.');
      await loadSnapshot();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to end live session.';
      setActionError(msg);
      onNotify('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReconnectInstructorVideo = async () => {
    if (!liveSession) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      const creds = await adminGetLiveClassToken(liveSession.id);
      setActiveJoinCreds(creds);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to connect to classroom video.';
      setActionError(msg);
      onNotify('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleTradingViewOverlay = async (nextEnabled: boolean) => {
    setTvEnabledInput(nextEnabled);
    if (!liveSession || !isViewingLivePackage) return;
    try {
      await adminUpdateLiveClassSession({
        sessionId: liveSession.id,
        tradingviewEnabled: nextEnabled,
        tradingviewSymbol: tvSymbolInput,
      });
      await loadSnapshot();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update TradingView overlay.'
      );
    }
  };

  const handleChangeTradingViewSymbol = async (nextSymbol: string) => {
    setTvSymbolInput(nextSymbol);
    if (!liveSession || !isViewingLivePackage) return;
    try {
      await adminUpdateLiveClassSession({
        sessionId: liveSession.id,
        tradingviewSymbol: nextSymbol,
      });
      await loadSnapshot();
    } catch {
      // Non-fatal
    }
  };

  const handleRegisterWebhook = async () => {
    if (isRegisteringWebhook) return;
    setIsRegisteringWebhook(true);
    setWebhookError(null);
    try {
      const result = await adminRegisterDailyWebhook();
      setWebhookStatus(result);
      const label =
        result.actionTaken === 'created'
          ? 'Daily webhook registered'
          : result.actionTaken === 'updated'
            ? 'Daily webhook updated and synced'
            : 'Daily webhook already active';
      onNotify(
        'success',
        `${label} (UUID: ${result.webhook?.uuid ?? 'verified'}, State: ${
          result.webhook?.state ?? 'ACTIVE'
        }).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to register Daily webhook.';
      setWebhookError(msg);
      onNotify('error', msg);
    } finally {
      setIsRegisteringWebhook(false);
    }
  };

  const liveAttendance = useMemo(() => {
    if (!liveSession) return [];
    return attendance.filter((a) => a.session_id === liveSession.id);
  }, [attendance, liveSession]);

  const activeParticipantCount = useMemo(() => {
    if (sdkParticipants.length > 0) return sdkParticipants.length;
    return liveAttendance.filter((a) => a.is_currently_present).length;
  }, [sdkParticipants.length, liveAttendance]);

  const attendanceBySessionCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of attendance) {
      map.set(row.session_id, (map.get(row.session_id) ?? 0) + 1);
    }
    return map;
  }, [attendance]);

  const livePackage = liveSession ? packageMap.get(liveSession.package_id) : null;

  const selectedTvInstrumentId = useMemo(() => {
    const found = WORKSPACE_TRADINGVIEW_INSTRUMENTS.find(
      (i) => i.tvSymbol === tvSymbolInput
    );
    return found?.id ?? 'eurusd';
  }, [tvSymbolInput]);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Live Teaching Desk"
        title="Live Classroom Control Room"
        description="Manage Free Course, Full Course, and Psychological Course live streams from one terminal. Only one classroom may run live globally."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://www.tradingview.com/chart/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-400/35 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-sky-200 hover:border-sky-400 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open TradingView Tab</span>
            </a>
            <button
              type="button"
              onClick={() => void loadSnapshot()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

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

      {/* Active Global Live Session Banner */}
      <div className="rounded-xl border border-white/10 bg-[#07152B] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-bold ${
                  liveSession ? 'text-emerald-300' : 'text-[#94A3B8]'
                }`}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {liveSession ? 'LIVE ON AIR' : 'STANDBY'}
              </span>
              {liveSession && livePackage && (
                <>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-[#F4BE2C]">
                    {livePackage.name}
                  </span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    key={durationTick}
                    className="font-mono-tabular text-sky-300"
                  >
                    {formatDurationSeconds(liveSession.started_at)}
                  </span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-tabular text-[#CBD5E1]">
                    {activeParticipantCount} active
                  </span>
                </>
              )}
            </div>
            <p className="text-base font-bold text-white">
              {liveSession
                ? liveSession.title
                : 'No classroom is currently broadcasting'}
            </p>
            <p className="text-xs text-[#94A3B8]">
              {liveSession
                ? 'Only learners with an active, verified membership for this package can join or view chat.'
                : 'Select a package below, set your session title, and go live.'}
            </p>
          </div>

          {liveSession && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!activeJoinCreds && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleReconnectInstructorVideo()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-sky-400/45 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer disabled:opacity-50"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>Connect Instructor Stage</span>
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleEndActiveSession()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-400/40 bg-red-600/20 px-4 py-2 text-xs font-bold text-red-100 hover:bg-red-600 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>End Session</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Prominent Single-Terminal Package Selector */}
      {isLoading && orderedPackages.length === 0 ? (
        <AdminLoadingRows rows={3} message="Loading academy packages..." />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-[0.14em] text-[#94A3B8] uppercase">
              1. Select Package Classroom
            </h2>
            <span className="text-xs text-[#94A3B8]">
              Strict 1-active-classroom policy
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {orderedPackages.map((pkg) => {
              const isSelected = selectedPackage?.id === pkg.id;
              const isPkgLive = liveSession?.package_id === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => {
                    setSelectedPackageId(pkg.id);
                    if (liveSession && liveSession.package_id !== pkg.id) {
                      setTitleInput(`${pkg.name} Live Session`);
                    }
                  }}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    isPkgLive
                      ? 'border-emerald-400/60 bg-[#082032]'
                      : isSelected
                        ? 'border-[#F4BE2C] bg-[#0B1B36]'
                        : 'border-white/10 bg-[#07152B] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {pkg.name}
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-xs text-[#F4BE2C]">
                        {formatPackagePriceUgx(pkg.price_ugx)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-bold uppercase ${
                        isPkgLive
                          ? 'text-emerald-300'
                          : isSelected
                            ? 'text-sky-300'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {isPkgLive ? 'Live Now' : isSelected ? 'Selected' : 'Idle'}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-[#94A3B8]">
                    {pkg.tagline || pkg.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Session Launch / Switch Controls */}
      {selectedPackage && (
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                {isViewingLivePackage
                  ? `${selectedPackage.name} — Live Controls`
                  : liveSession
                    ? `Switch Classroom to ${selectedPackage.name}`
                    : `Start ${selectedPackage.name} Classroom`}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Private Daily room with short-lived instructor token, isolated chat, and screen sharing.
              </p>
            </div>

            {!isViewingLivePackage && (
              <button
                type="button"
                disabled={isSubmitting || Boolean(schemaWarning)}
                onClick={() => handleRequestStartOrSwitch(selectedPackage)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                )}
                <span>
                  {liveSession
                    ? `Switch to ${selectedPackage.name}`
                    : `Start ${selectedPackage.name} Classroom`}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="live-session-title"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                Session Title
              </label>
              <input
                id="live-session-title"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                maxLength={160}
                placeholder={`e.g. ${selectedPackage.name} Market Structure Breakdown`}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="live-session-desc"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                Session Focus (Optional)
              </label>
              <input
                id="live-session-desc"
                type="text"
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                maxLength={400}
                placeholder="Topics, currency pairs, or risk drills covered today"
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tvEnabledInput}
                  onChange={(e) => void handleToggleTradingViewOverlay(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                />
                <span>Include optional TradingView reference chart for learners</span>
              </label>

              {tvEnabledInput && (
                <select
                  aria-label="TradingView reference pair"
                  value={tvSymbolInput}
                  onChange={(e) => void handleChangeTradingViewSymbol(e.target.value)}
                  className="h-9 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 font-mono-tabular text-xs text-[#F4BE2C] focus:border-sky-400 focus:outline-none"
                >
                  {WORKSPACE_TRADINGVIEW_INSTRUMENTS.map((inst) => (
                    <option key={inst.id} value={inst.tvSymbol}>
                      {inst.label} ({inst.tvSymbol})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {isViewingLivePackage && liveSession && (
              <button
                type="button"
                onClick={() =>
                  void adminUpdateLiveClassSession({
                    sessionId: liveSession.id,
                    title: titleInput,
                    description: descriptionInput,
                    tradingviewEnabled: tvEnabledInput,
                    tradingviewSymbol: tvSymbolInput,
                  }).then(() => {
                    onNotify('success', 'Live session details updated.');
                    return loadSnapshot();
                  })
                }
                className="rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                Save Details
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Live Stage + Chat/Participants Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 8 Columns: Embedded Daily Video + Screen Share Guide + Optional TradingView */}
        <div className="space-y-4 xl:col-span-8">
          {activeJoinCreds ? (
            <LiveClassroomCallEmbed
              roomUrl={activeJoinCreds.roomUrl}
              token={activeJoinCreds.token}
              role="instructor"
              sessionTitle={activeJoinCreds.session.title}
              onConnectionChange={setCallState}
              onParticipantsChange={setSdkParticipants}
              onLeftCall={() => setActiveJoinCreds(null)}
              onCallError={(msg) => setActionError(msg)}
            />
          ) : (
            <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#061124] p-8 text-center">
              <Monitor className="h-10 w-10 text-sky-400" aria-hidden="true" />
              <h3 className="mt-3 text-base font-bold text-white">
                {liveSession
                  ? 'Live Classroom Ready to Connect'
                  : 'Instructor Broadcast Stage'}
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#94A3B8]">
                {liveSession
                  ? 'Your session is active. Connect the instructor stage to enable your camera, microphone, and TradingView screen sharing.'
                  : 'Start a classroom above to initialize your private Daily video stage, screen sharing, and live Q&A.'}
              </p>
              {liveSession && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleReconnectInstructorVideo()}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                  <span>Join Instructor Stage</span>
                </button>
              )}
            </div>
          )}

          {/* Screen Sharing & TradingView Workflow Note */}
          <div className="rounded-xl border border-sky-400/20 bg-[#061124] p-4 text-xs text-[#CBD5E1]">
            <p className="font-semibold text-sky-300">
              TradingView Screen-Sharing Workflow
            </p>
            <p className="mt-1 leading-relaxed text-[#94A3B8]">
              1. Click <strong>Open TradingView Tab</strong> above to open your live chart workspace in another tab or window.{' '}
              2. Click <strong>Share Screen / TradingView</strong> on the classroom bar and select that tab or your desktop when your browser requests permission.{' '}
              3. Switch between TradingView and this control room freely—your screen share remains live for learners.
            </p>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Cloud recording is disabled in v1 to avoid unapproved storage costs; session metadata and attendance are archived automatically.
            </p>
          </div>

          {tvEnabledInput && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <CandlestickChart className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                  Optional Reference Chart (Separate from Instructor Screen Share)
                </span>
                <span className="font-mono-tabular text-[#F4BE2C]">{tvSymbolInput}</span>
              </div>
              <TradingViewChartPanel
                key={selectedTvInstrumentId}
                initialInstrumentId={selectedTvInstrumentId}
                title="Classroom Reference Chart"
              />
            </div>
          )}
        </div>

        {/* Right 4 Columns: Participants & Package-Isolated Q&A Chat */}
        <div className="space-y-4 xl:col-span-4">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#061124] p-1">
            <button
              type="button"
              onClick={() => setRightTab('chat')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                rightTab === 'chat'
                  ? 'bg-[#0B1B36] text-[#F4BE2C]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Classroom Chat
            </button>
            <button
              type="button"
              onClick={() => setRightTab('participants')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                rightTab === 'participants'
                  ? 'bg-[#0B1B36] text-[#F4BE2C]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Participants ({activeParticipantCount})
            </button>
          </div>

          {rightTab === 'chat' ? (
            <LiveClassroomChatPanel
              session={liveSession}
              currentUserId={currentAdminId}
              currentUserName={currentAdminName}
              isAdmin={true}
              onNotify={onNotify}
            />
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#061124] p-4 space-y-3 min-h-[420px]">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Users className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>Live Classroom Roster</span>
                </div>
                <span className="font-mono-tabular text-xs text-[#94A3B8]">
                  {callState === 'joined' ? 'Live Sync' : 'DB Roster'}
                </span>
              </div>

              {!liveSession ? (
                <p className="py-12 text-center text-xs text-[#64748B]">
                  Start a session to track live learners in real time.
                </p>
              ) : sdkParticipants.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {sdkParticipants.map((p) => (
                    <div
                      key={p.sessionId}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {p.userName} {p.isLocal ? '(You)' : ''}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {p.isOwner ? 'Instructor' : 'Verified Learner'}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-sky-300">
                        {p.screenOn ? 'Sharing' : p.audioOn ? 'Mic On' : 'Listening'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : liveAttendance.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {liveAttendance.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {row.participant_name}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {row.role_in_session === 'instructor'
                            ? 'Instructor'
                            : 'Learner'}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          row.is_currently_present
                            ? 'text-emerald-300'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {row.is_currently_present ? 'In Class' : 'Left'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-12 text-center text-xs text-[#64748B]">
                  Waiting for package learners to join...
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Daily Webhook Registration & Verification (Admin-Only, Idempotent) */}
      <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
              <Webhook className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Daily Webhook Sync</span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Idempotently registers or verifies the Daily.co event webhook via REST API using your Supabase server secrets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadWebhookStatus()}
              disabled={isLoadingWebhook || isRegisteringWebhook}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-sky-400 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingWebhook ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Check Status</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRegisterWebhook()}
              disabled={isRegisteringWebhook}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-50"
            >
              {isRegisteringWebhook ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isRegisteringWebhook
                  ? 'Registering...'
                  : webhookStatus?.webhook
                    ? 'Verify / Sync Webhook'
                    : 'Register Daily Webhook'}
              </span>
            </button>
          </div>
        </div>

        {webhookError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-950/40 p-3 text-xs text-amber-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>{webhookError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 text-xs">
          <div className="rounded-lg border border-white/10 bg-[#030B1C] p-3">
            <p className="text-[11px] text-[#94A3B8]">Server Secrets</p>
            <p className="mt-1 font-semibold text-white">
              DAILY_API_KEY: {webhookStatus?.dailyApiKeyConfigured ? 'Set' : 'Unknown / Missing'}
            </p>
            <p className="mt-0.5 font-semibold text-[#CBD5E1]">
              DAILY_WEBHOOK_SECRET:{' '}
              <span
                className={
                  webhookStatus?.webhookSecretConfigured
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                {webhookStatus?.webhookSecretConfigured ? 'Configured' : 'Not Set'}
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#030B1C] p-3">
            <p className="text-[11px] text-[#94A3B8]">Webhook State</p>
            <p
              className={`mt-1 font-mono-tabular font-bold ${
                webhookStatus?.webhook?.state === 'ACTIVE'
                  ? 'text-emerald-300'
                  : webhookStatus?.webhook
                    ? 'text-amber-300'
                    : 'text-[#64748B]'
              }`}
            >
              {webhookStatus?.webhook?.state ?? 'Not Registered'}
            </p>
            {webhookStatus?.webhook && (
              <p className="mt-0.5 font-mono-tabular text-[11px] text-[#94A3B8]">
                Failures: {webhookStatus.webhook.failedCount}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-[#030B1C] p-3 sm:col-span-2">
            <p className="text-[11px] text-[#94A3B8]">Registered Endpoint &amp; UUID</p>
            <p className="mt-1 truncate font-mono-tabular text-[11px] text-sky-300">
              {webhookStatus?.webhookUrl ??
                'https://dmqkxvxybclbrlpjsrwh.supabase.co/functions/v1/live-classroom-webhook'}
            </p>
            <p className="mt-0.5 truncate font-mono-tabular text-[11px] text-[#CBD5E1]">
              UUID: {webhookStatus?.webhook?.uuid || '—'}
            </p>
          </div>
        </div>

        {webhookStatus && !webhookStatus.webhookSecretConfigured && (
          <div className="rounded-lg border border-white/10 bg-[#030B1C] p-3.5 text-xs text-[#CBD5E1] space-y-1.5">
            <p className="font-semibold text-[#F4BE2C]">
              Manual Secret Prerequisite (Required Once)
            </p>
            <p className="leading-relaxed text-[#94A3B8]">
              Supabase Edge Functions cannot write their own project secrets at runtime. Generate a
              Base64 HMAC secret on your machine and save it in Supabase Edge Function Secrets as{' '}
              <code className="font-mono-tabular text-white">DAILY_WEBHOOK_SECRET</code> before clicking{' '}
              <strong className="text-white">Register Daily Webhook</strong>:
            </p>
            <pre className="overflow-x-auto rounded bg-[#061124] px-3 py-2 font-mono-tabular text-[11px] text-sky-200">
              supabase secrets set DAILY_WEBHOOK_SECRET=&quot;$(openssl rand -base64 32)&quot; --project-ref dmqkxvxybclbrlpjsrwh
            </pre>
          </div>
        )}
      </div>

      {/* Session History Table */}
      <div className="rounded-xl border border-white/10 bg-[#07152B] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
            <History className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
            <span>Classroom Session History</span>
          </div>
          <span className="font-mono-tabular text-xs text-[#94A3B8]">
            {sessions.length} recorded
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#94A3B8]">
            No live classroom sessions have been recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-[#061124] text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3">Session Title</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3 text-right">Duration</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {sessions.map((s) => {
                  const pkg = packageMap.get(s.package_id);
                  const count = attendanceBySessionCount.get(s.id) ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-semibold text-[#F4BE2C] whitespace-nowrap">
                        {pkg?.name ?? 'Package'}
                      </td>
                      <td className="px-4 py-3 text-white">{s.title}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold capitalize ${
                            s.status === 'live'
                              ? 'text-emerald-300'
                              : s.status === 'ended'
                                ? 'text-[#94A3B8]'
                                : 'text-amber-300'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                        {formatAdminDateTime(s.started_at ?? s.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                        {formatDurationSeconds(s.started_at, s.ended_at)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-white whitespace-nowrap">
                        {count}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Package Switch Confirmation Modal */}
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
            className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#07152B] p-6 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-950/50 text-amber-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="switch-classroom-title"
                  className="text-base font-bold text-white"
                >
                  End Current Classroom &amp; Switch?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                  Only one live session can run globally. Switching to{' '}
                  <strong className="text-[#F4BE2C]">
                    {switchConfirmTarget.name}
                  </strong>{' '}
                  will:
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 rounded-xl border border-white/10 bg-[#030B1C] p-3.5 text-xs text-[#CBD5E1]">
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  End the active{' '}
                  <strong>{livePackage?.name ?? 'current'}</strong> session (
                  {liveSession.title}).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
                <span>
                  Close the previous Daily room and revoke active learner join access immediately.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>
                  Open a separate classroom exclusively for{' '}
                  <strong>{switchConfirmTarget.name}</strong> learners.
                </span>
              </li>
            </ul>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setSwitchConfirmTarget(null)}
                className="min-h-[40px] rounded-xl border border-white/15 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void executeStartSession(switchConfirmTarget, true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#eab308] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>End Previous &amp; Start {switchConfirmTarget.name}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
