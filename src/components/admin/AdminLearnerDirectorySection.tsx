import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminEnrollmentRow,
  AdminLessonProgressRow,
  AdminProfileRow,
  EnrollmentStatus,
  grantCourseEnrollment,
  reviewLearnerProfile,
  updateEnrollmentStatus,
} from '../../services/adminService';
import {
  AdminMembershipSnapshot,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  formatPaymentProviderLabel,
  isMembershipCurrentlyActive,
  MemberMembershipRow,
  MembershipPackageRow,
  OFFICIAL_COURSE_CATALOG,
  PAYMENT_METHOD_OPTIONS,
  PaymentMethodDb,
  PaymentRecordRow,
  recordPendingPayment,
  rejectPaymentRecord,
  rejectUpgradeRequest,
  setIndividualMembershipStatus,
  switchLearnerPackageDirectly,
  UpgradeRequestRow,
  verifyAndActivatePaidMembership,
  verifyExistingPaymentAndActivate,
} from '../../services/membershipService';
import { ApprovalStatus } from '../../types';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  ApprovalStatusIndicator,
  formatAdminDate,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminLearnerDirectorySectionProps {
  currentAdminId: string;
  learners: AdminProfileRow[];
  adminProfiles: AdminProfileRow[];
  courses: AdminCourseRow[];
  enrollments: AdminEnrollmentRow[];
  lessonProgress: AdminLessonProgressRow[];
  membershipSnapshot: AdminMembershipSnapshot | null;
  supportsMultiMembership: boolean;
  membershipSchemaWarning: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

interface PaymentModalState {
  learner: AdminProfileRow;
  pkg: MembershipPackageRow;
  upgradeRequest: UpgradeRequestRow | null;
}

function formatMembershipStatusLabel(
  membership: MemberMembershipRow | null
): { label: string; toneClass: string } {
  if (!membership) {
    return {
      label: 'Not Assigned',
      toneClass: 'border-white/15 bg-white/5 text-[#94A3B8]',
    };
  }
  if (membership.status === 'active' && !isMembershipCurrentlyActive(membership)) {
    return {
      label: 'Expired',
      toneClass: 'border-amber-400/35 bg-amber-950/50 text-amber-200',
    };
  }
  switch (membership.status) {
    case 'active':
      return {
        label: 'Active',
        toneClass: 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200',
      };
    case 'suspended':
      return {
        label: 'Suspended',
        toneClass: 'border-orange-400/40 bg-orange-950/60 text-orange-200',
      };
    case 'revoked':
      return {
        label: 'Revoked',
        toneClass: 'border-red-400/40 bg-red-950/60 text-red-200',
      };
    case 'superseded':
      return {
        label: 'Superseded',
        toneClass: 'border-white/15 bg-white/5 text-[#94A3B8]',
      };
    case 'expired':
      return {
        label: 'Expired',
        toneClass: 'border-amber-400/35 bg-amber-950/50 text-amber-200',
      };
    default:
      return {
        label: membership.status,
        toneClass: 'border-white/15 bg-white/5 text-[#CBD5E1]',
      };
  }
}

function formatVerificationStatusBadge(status: PaymentRecordRow['verification_status']): string {
  switch (status) {
    case 'verified':
      return 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200';
    case 'pending':
      return 'border-[#F4BE2C]/45 bg-[#F4BE2C]/15 text-[#F4BE2C]';
    case 'cancelled':
      return 'border-white/15 bg-white/5 text-[#94A3B8]';
    case 'failed':
    case 'rejected':
      return 'border-red-400/40 bg-red-950/60 text-red-200';
    case 'reversed':
      return 'border-orange-400/40 bg-orange-950/60 text-orange-200';
  }
}

export const AdminLearnerDirectorySection: React.FC<
  AdminLearnerDirectorySectionProps
> = ({
  currentAdminId,
  learners,
  adminProfiles,
  courses,
  enrollments,
  lessonProgress,
  membershipSnapshot,
  supportsMultiMembership,
  membershipSchemaWarning,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState('');
  const [enrollStatus, setEnrollStatus] = useState<EnrollmentStatus>('active');
  const [isSavingEnrollment, setIsSavingEnrollment] = useState(false);
  const [busyPackageId, setBusyPackageId] = useState<string | null>(null);
  const [switchNote, setSwitchNote] = useState('');
  const [switchPaymentTimestamp, setSwitchPaymentTimestamp] = useState('');
  const [switchExpiresAt, setSwitchExpiresAt] = useState('');

  // Optional Manual Payment Recording Modal State
  const [paymentModal, setPaymentModal] = useState<PaymentModalState | null>(null);
  const [paymentMode, setPaymentMode] = useState<'verify_activate' | 'record_pending'>(
    'verify_activate'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodDb>('mtn_momo');
  const [paymentAmountUgx, setPaymentAmountUgx] = useState<string>('0');
  const [paymentReference, setPaymentReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [paidAtInput, setPaidAtInput] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  const adminNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of adminProfiles) {
      map.set(a.id, a.full_name || a.email);
    }
    return map;
  }, [adminProfiles]);

  const packages = membershipSnapshot?.packages ?? [];
  const packageById = useMemo(
    () => new Map(packages.map((p) => [p.id, p])),
    [packages]
  );
  const packageByCode = useMemo(
    () => new Map(packages.map((p) => [p.code, p])),
    [packages]
  );

  // Build ordered catalog of independent courses (official 3 + any custom active packages)
  const displayPackageCatalog = useMemo(() => {
    const officialCodes = new Set<string>(OFFICIAL_COURSE_CATALOG.map((c) => c.code));
    const officialRows = OFFICIAL_COURSE_CATALOG.map((meta) => ({
      meta,
      dbPackage: packageByCode.get(meta.code) ?? null,
    }));
    const customRows = packages
      .filter((p) => !officialCodes.has(p.code) && p.is_active)
      .map((p) => ({
        meta: {
          code: p.code as (typeof OFFICIAL_COURSE_CATALOG)[number]['code'],
          name: p.name,
          priceUgx: p.price_ugx,
          badgeLabel: p.badge_label || p.code.toUpperCase(),
          roomSlug: p.slug,
          roomName: `${p.name} Chat`,
          shortDescription: p.description || p.tagline,
        },
        dbPackage: p,
      }));
    return [...officialRows, ...customRows];
  }, [packages, packageByCode]);

  const filteredLearners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learners.filter((l) => {
      const matchesStatus =
        statusFilter === 'all' || l.approval_status === statusFilter;
      const matchesQuery =
        !q ||
        l.full_name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.enrolled_track ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [learners, searchQuery, statusFilter]);

  const selectedLearner = useMemo(
    () => learners.find((l) => l.id === selectedId) ?? filteredLearners[0] ?? null,
    [learners, selectedId, filteredLearners]
  );

  const selectedEnrollments = useMemo(
    () =>
      selectedLearner
        ? enrollments.filter((e) => e.user_id === selectedLearner.id)
        : [],
    [enrollments, selectedLearner]
  );

  const selectedProgress = useMemo(
    () =>
      selectedLearner
        ? lessonProgress.filter((p) => p.user_id === selectedLearner.id)
        : [],
    [lessonProgress, selectedLearner]
  );

  const selectedMemberships = useMemo(
    () =>
      selectedLearner && membershipSnapshot
        ? membershipSnapshot.memberships.filter((m) => m.user_id === selectedLearner.id)
        : [],
    [membershipSnapshot, selectedLearner]
  );

  const selectedActiveMembership = useMemo(
    () => selectedMemberships.find((m) => isMembershipCurrentlyActive(m)) ?? null,
    [selectedMemberships]
  );

  const selectedActivePackage = useMemo(
    () =>
      selectedActiveMembership
        ? packageById.get(selectedActiveMembership.package_id) ?? null
        : null,
    [selectedActiveMembership, packageById]
  );

  const selectedLatestMembership = selectedActiveMembership ?? selectedMemberships[0] ?? null;
  const selectedLatestPackage = selectedLatestMembership
    ? packageById.get(selectedLatestMembership.package_id) ?? null
    : null;

  const selectedActiveMemberships = useMemo(
    () => (selectedActiveMembership ? [selectedActiveMembership] : []),
    [selectedActiveMembership]
  );

  const selectedPayments = useMemo(
    () =>
      selectedLearner && membershipSnapshot
        ? membershipSnapshot.paymentRecords.filter(
            (p) => p.user_id === selectedLearner.id
          )
        : [],
    [membershipSnapshot, selectedLearner]
  );

  const selectedRequests = useMemo(
    () =>
      selectedLearner && membershipSnapshot
        ? membershipSnapshot.upgradeRequests.filter(
            (r) => r.user_id === selectedLearner.id
          )
        : [],
    [membershipSnapshot, selectedLearner]
  );

  const selectedOpenRequests = useMemo(
    () =>
      selectedRequests.filter(
        (r) => r.status === 'pending' || r.status === 'payment_submitted'
      ),
    [selectedRequests]
  );

  const selectedHistory = useMemo(
    () =>
      selectedLearner && membershipSnapshot
        ? membershipSnapshot.history.filter((h) => h.user_id === selectedLearner.id)
        : [],
    [membershipSnapshot, selectedLearner]
  );

  const paymentById = useMemo(
    () => new Map(selectedPayments.map((p) => [p.id, p])),
    [selectedPayments]
  );

  const activePackageForUser = (userId: string): MembershipPackageRow | null => {
    if (!membershipSnapshot) return null;
    const activeRow = membershipSnapshot.memberships.find(
      (m) => m.user_id === userId && isMembershipCurrentlyActive(m)
    );
    return activeRow ? packageById.get(activeRow.package_id) ?? null : null;
  };

  const getLatestMembershipForPackage = (packageId: string): MemberMembershipRow | null => {
    const matches = selectedMemberships.filter((m) => m.package_id === packageId);
    if (matches.length === 0) return null;
    const active = matches.find((m) => isMembershipCurrentlyActive(m));
    return active ?? matches[0];
  };

  const getLatestPaymentForPackage = (packageId: string): PaymentRecordRow | null => {
    const matches = selectedPayments.filter((p) => p.package_id === packageId);
    return matches[0] ?? null;
  };

  const handleStatusChange = (
    learner: AdminProfileRow,
    nextStatus: ApprovalStatus
  ) => {
    const labelMap: Record<ApprovalStatus, string> = {
      approved:
        learner.approval_status === 'suspended'
          ? 'Reinstate Account'
          : 'Approve Learner',
      rejected: 'Reject Application',
      suspended: 'Suspend Account',
      pending: 'Move to Pending',
    };

    onRequestConfirm({
      title: `${labelMap[nextStatus]}: ${learner.full_name}`,
      description:
        nextStatus === 'suspended'
          ? `Suspending ${learner.email} blocks portal access while keeping all records and progress.`
          : nextStatus === 'rejected'
            ? `Rejecting ${learner.email} marks their registration rejected while keeping their profile.`
            : `Updating ${learner.email} to "${nextStatus}" updates portal access.`,
      confirmLabel: labelMap[nextStatus],
      tone: nextStatus === 'approved' ? 'gold' : 'danger',
      showReasonField: true,
      requireReason: nextStatus === 'rejected' || nextStatus === 'suspended',
      initialReason: learner.status_reason ?? '',
      onConfirm: async ({ reason }) => {
        const updated = await reviewLearnerProfile({
          profileId: learner.id,
          approvalStatus: nextStatus,
          statusReason: reason || null,
        });
        await onRefresh();
        onNotify(
          'success',
          `${updated.full_name} status changed to "${updated.approval_status}".`
        );
      },
    });
  };

  const handleGrantEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLearner || !enrollCourseId || isSavingEnrollment) return;

    setIsSavingEnrollment(true);
    try {
      await grantCourseEnrollment({
        userId: selectedLearner.id,
        courseId: enrollCourseId,
        status: enrollStatus,
        grantedBy: currentAdminId,
      });
      await onRefresh();
      setEnrollCourseId('');
      onNotify(
        'success',
        `Saved course enrollment for ${selectedLearner.full_name}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save course enrollment.'
      );
    } finally {
      setIsSavingEnrollment(false);
    }
  };

  const handleEnrollmentToggle = async (
    enrollment: AdminEnrollmentRow,
    status: EnrollmentStatus
  ) => {
    try {
      await updateEnrollmentStatus(enrollment.id, status);
      await onRefresh();
      onNotify('success', `Updated enrollment status to "${status}".`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update enrollment status.'
      );
    }
  };

  const openPaymentVerificationModal = (
    learner: AdminProfileRow,
    pkg: MembershipPackageRow,
    upgradeRequest: UpgradeRequestRow | null = null,
    adminNoteOverride?: string
  ) => {
    setPaymentModal({ learner, pkg, upgradeRequest });
    setPaymentMode('verify_activate');
    setPaymentMethod(
      (upgradeRequest?.payment_channel as PaymentMethodDb) &&
        PAYMENT_METHOD_OPTIONS.some((m) => m.value === upgradeRequest?.payment_channel)
        ? (upgradeRequest?.payment_channel as PaymentMethodDb)
        : 'mtn_momo'
    );
    setPaymentAmountUgx(String(pkg.price_ugx));
    setPaymentReference(upgradeRequest?.payment_reference ?? '');
    setPayerName(learner.full_name);
    setPayerPhone(upgradeRequest?.preferred_contact ?? '');
    setPaidAtInput(switchPaymentTimestamp);
    setExpiresAtInput(switchExpiresAt);
    const noteText =
      adminNoteOverride?.trim() ||
      (upgradeRequest
        ? `Verified from learner request (${upgradeRequest.id.slice(0, 8)}).`
        : '');
    setVerificationNotes(noteText);
    setPaymentFormError(null);
  };

  const handleDirectPackageSwitch = async (
    learner: AdminProfileRow,
    pkg: MembershipPackageRow,
    options?: {
      verificationNotes?: string;
      paymentTimestamp?: string;
      expiresAt?: string;
      upgradeRequestId?: string | null;
    }
  ) => {
    setBusyPackageId(pkg.id);
    try {
      await switchLearnerPackageDirectly({
        userId: learner.id,
        packageId: pkg.id,
        packageName: pkg.name,
        verificationNotes: options?.verificationNotes ?? switchNote,
        paymentTimestamp: options?.paymentTimestamp ?? switchPaymentTimestamp,
        expiresAt: options?.expiresAt ?? (switchExpiresAt || null),
        upgradeRequestId: options?.upgradeRequestId ?? null,
      });
      await onRefresh();
      setSwitchNote('');
      setSwitchPaymentTimestamp('');
      setSwitchExpiresAt('');
      onNotify(
        'success',
        `Switched ${learner.full_name} to "${pkg.name}". Previous active membership superseded.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : `Unable to switch to ${pkg.name}.`
      );
    } finally {
      setBusyPackageId(null);
    }
  };

  const handleIndividualMembershipTransition = (
    learner: AdminProfileRow,
    pkg: MembershipPackageRow,
    nextStatus: 'active' | 'suspended' | 'revoked'
  ) => {
    const actionLabel =
      nextStatus === 'suspended'
        ? 'Suspend Package Membership'
        : nextStatus === 'revoked'
          ? 'Revoke Package Membership'
          : 'Restore Package Membership';

    onRequestConfirm({
      title: `${actionLabel}: ${pkg.name}`,
      description:
        nextStatus === 'active'
          ? `Restoring "${pkg.name}" activates it as ${learner.full_name}'s active tier.`
          : `${nextStatus === 'suspended' ? 'Suspending' : 'Revoking'} "${pkg.name}" removes ${learner.full_name}'s access to lessons, resources, and "${pkg.name}" chat.`,
      confirmLabel: actionLabel,
      tone: nextStatus === 'active' ? 'gold' : 'danger',
      showReasonField: true,
      requireReason: nextStatus !== 'active',
      initialReason:
        nextStatus === 'active' ? `Restored ${pkg.name} by administrator.` : '',
      onConfirm: async ({ reason }) => {
        await setIndividualMembershipStatus({
          userId: learner.id,
          packageId: pkg.id,
          nextStatus,
          reason:
            reason.trim() ||
            (nextStatus === 'active'
              ? `Restored ${pkg.name} by administrator.`
              : ''),
        });
        await onRefresh();
        onNotify(
          'success',
          `"${pkg.name}" status set to "${nextStatus}" for ${learner.full_name}.`
        );
      },
    });
  };

  const handleVerifyPendingPaymentRow = (
    learner: AdminProfileRow,
    payment: PaymentRecordRow,
    pkgName: string
  ) => {
    onRequestConfirm({
      title: `Verify Payment & Switch to ${pkgName}`,
      description: `Verify payment reference "${payment.external_reference}" (${formatPackagePriceUgx(
        payment.amount_ugx
      )}) and activate "${pkgName}" for ${learner.full_name}? Any previously active package will be superseded immediately.`,
      confirmLabel: 'Verify & Activate',
      tone: 'gold',
      showReasonField: true,
      requireReason: false,
      initialReason: `Payment reference ${payment.external_reference} verified.`,
      onConfirm: async ({ reason }) => {
        await verifyExistingPaymentAndActivate({
          paymentRecordId: payment.id,
          verificationNotes: reason,
        });
        await onRefresh();
        onNotify(
          'success',
          `Verified payment ${payment.external_reference} and switched ${learner.full_name} to ${pkgName}.`
        );
      },
    });
  };

  const handleRejectPendingPaymentRow = (
    payment: PaymentRecordRow,
    pkgName: string
  ) => {
    onRequestConfirm({
      title: `Reject Payment Record (${pkgName})`,
      description: `Mark payment reference "${payment.external_reference}" as rejected. No course access will be granted.`,
      confirmLabel: 'Reject Payment',
      tone: 'danger',
      showReasonField: true,
      requireReason: true,
      onConfirm: async ({ reason }) => {
        await rejectPaymentRecord({
          paymentRecordId: payment.id,
          reason,
        });
        await onRefresh();
        onNotify('success', `Marked payment ${payment.external_reference} as rejected.`);
      },
    });
  };

  const handleRejectRequest = (req: UpgradeRequestRow, pkgName: string) => {
    onRequestConfirm({
      title: `Reject Access Request (${pkgName})`,
      description: `Reject this learner's request for "${pkgName}" (${formatPackagePriceUgx(
        req.quoted_price_ugx
      )}). No course membership will be modified.`,
      confirmLabel: 'Reject Request',
      tone: 'danger',
      showReasonField: true,
      requireReason: true,
      onConfirm: async ({ reason }) => {
        await rejectUpgradeRequest({
          requestId: req.id,
          reason,
        });
        await onRefresh();
        onNotify('success', `Rejected access request for ${pkgName}.`);
      },
    });
  };

  const handleSubmitPaymentModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModal || isSubmittingPayment) return;
    setPaymentFormError(null);

    const { learner, pkg, upgradeRequest } = paymentModal;
    const cleanRef = paymentReference.trim();
    const numericAmount = Number(paymentAmountUgx);

    if (cleanRef.length < 2) {
      setPaymentFormError(
        'Enter the mobile money, bank, or receipt payment reference (at least 2 characters).'
      );
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setPaymentFormError('Enter a valid non-negative UGX amount.');
      return;
    }

    if (
      paymentMode === 'verify_activate' &&
      paymentMethod !== 'waiver' &&
      numericAmount < pkg.price_ugx
    ) {
      setPaymentFormError(
        `Verified payment must be at least ${formatPackagePriceUgx(
          pkg.price_ugx
        )} unless Authorized Waiver is selected.`
      );
      return;
    }

    setIsSubmittingPayment(true);
    try {
      const hasOtherActive = selectedActiveMemberships.some(
        (m) => m.package_id !== pkg.id
      );

      if (paymentMode === 'verify_activate') {
        await verifyAndActivatePaidMembership({
          userId: learner.id,
          packageId: pkg.id,
          packagePriceUgx: pkg.price_ugx,
          amountUgx: numericAmount,
          paymentMethod,
          externalReference: cleanRef,
          payerName,
          payerPhone,
          paidAt: paidAtInput ? new Date(paidAtInput).toISOString() : undefined,
          upgradeRequestId: upgradeRequest?.id ?? null,
          verificationNotes,
          expiresAt: expiresAtInput ? new Date(expiresAtInput).toISOString() : null,
          hasOtherActiveMemberships: hasOtherActive,
          supportsMultiMembership,
        });
        await onRefresh();
        setPaymentModal(null);
        setSwitchNote('');
        onNotify(
          'success',
          `Verified payment (${cleanRef}) and switched ${learner.full_name} to "${pkg.name}".`
        );
      } else {
        await recordPendingPayment({
          userId: learner.id,
          packageId: pkg.id,
          amountUgx: numericAmount,
          paymentMethod,
          externalReference: cleanRef,
          payerName,
          payerPhone,
          paidAt: paidAtInput ? new Date(paidAtInput).toISOString() : undefined,
          upgradeRequestId: upgradeRequest?.id ?? null,
          verificationNotes,
        });
        await onRefresh();
        setPaymentModal(null);
        onNotify(
          'success',
          `Recorded pending payment (${cleanRef}) for "${pkg.name}". Access remains locked until verified.`
        );
      }
    } catch (err) {
      setPaymentFormError(
        err instanceof Error ? err.message : 'Unable to process manual payment.'
      );
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const completedLessonsCount = selectedProgress.filter((p) => p.completed).length;
  const activeEnrollmentCount = (userId: string) =>
    enrollments.filter((e) => e.user_id === userId && e.status !== 'revoked').length;

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Member Governance"
        title="Learners & Memberships"
        description="Manage learner profiles, active packages, manual payments, and audit history."
        actions={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh Learners</span>
          </button>
        }
      />

      {membershipSchemaWarning && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/35 bg-amber-950/35 p-4 text-xs leading-relaxed text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
          <span>{membershipSchemaWarning}</span>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'approved', 'pending', 'rejected', 'suspended'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-white/30'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search learners..."
            aria-label="Search learners"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#07152B] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
          />
        </div>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && learners.length === 0 ? (
        <AdminLoadingRows rows={5} message="Loading learner directory..." />
      ) : filteredLearners.length === 0 ? (
        <AdminEmptyState
          title="No Learner Profiles Found"
          description="No learner records match the selected filter or search query."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Learner List */}
          <div className="xl:col-span-5 overflow-x-auto rounded-xl border border-white/10 bg-[#07152B] self-start">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-[#061124] text-xs font-semibold tracking-wider text-[#94A3B8] uppercase">
                <tr>
                  <th className="px-4 py-3.5">Learner</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Active Package</th>
                  <th className="px-4 py-3.5 text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredLearners.map((learner) => {
                  const isSelected = selectedLearner?.id === learner.id;
                  const activePkg = activePackageForUser(learner.id);
                  const enrCount = activeEnrollmentCount(learner.id);
                  return (
                    <tr
                      key={learner.id}
                      onClick={() => setSelectedId(learner.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#0E2142]/85'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-white">{learner.full_name}</p>
                        <p className="mt-0.5 font-mono-tabular text-xs text-[#94A3B8]">
                          {learner.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <ApprovalStatusIndicator status={learner.approval_status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {membershipSnapshot ? (
                          activePkg ? (
                            <span className="inline-flex items-center rounded border border-[#F4BE2C]/35 bg-[#F4BE2C]/10 px-2 py-0.5 font-semibold text-[#F4BE2C] whitespace-nowrap">
                              {activePkg.name}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">None</span>
                          )
                        ) : (
                          <span className="font-mono-tabular text-[#CBD5E1]">{enrCount}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-tabular text-xs text-[#94A3B8] whitespace-nowrap">
                        {formatAdminDate(learner.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Learner Inspector, Membership Management & Enrollments */}
          <div className="xl:col-span-7 space-y-5">
            {selectedLearner && (
              <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-6">
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                      <User className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-white">
                        {selectedLearner.full_name}
                      </h2>
                      <p className="truncate font-mono-tabular text-xs text-[#94A3B8]">
                        {selectedLearner.email}
                      </p>
                    </div>
                  </div>
                  <ApprovalStatusIndicator status={selectedLearner.approval_status} />
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[#94A3B8]">Active Package</p>
                    <p className="mt-1 truncate text-sm font-bold text-[#F4BE2C]">
                      {selectedActivePackage?.name ?? 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Enrollments</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold text-white">
                      {selectedEnrollments.filter((e) => e.status !== 'revoked').length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Completed Lessons</p>
                    <p className="mt-1 font-mono-tabular text-lg font-bold text-white">
                      {completedLessonsCount} / {selectedProgress.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#94A3B8]">Last Reviewed</p>
                    <p className="mt-1 font-mono-tabular text-[#CBD5E1]">
                      {formatAdminDate(selectedLearner.reviewed_at)}
                    </p>
                  </div>
                </div>

                {selectedLearner.status_reason && (
                  <div className="border-t border-white/10 pt-3 text-xs text-[#CBD5E1]">
                    <span className="font-semibold text-[#F4BE2C]">Review Note: </span>
                    {selectedLearner.status_reason}
                  </div>
                )}

                {/* Account Governance Actions */}
                <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
                  {selectedLearner.approval_status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'approved')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {selectedLearner.approval_status === 'suspended'
                          ? 'Reinstate Learner'
                          : 'Approve Learner'}
                      </span>
                    </button>
                  )}

                  {selectedLearner.approval_status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'rejected')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  )}

                  {selectedLearner.approval_status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(selectedLearner, 'suspended')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-orange-400/40 bg-orange-950/40 px-3.5 py-1.5 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Suspend Account</span>
                    </button>
                  )}
                </div>

                {/* ========================================================= */}
                {/* MEMBERSHIP MANAGEMENT (STRICTLY ONE ACTIVE PACKAGE)       */}
                {/* ========================================================= */}
                <section
                  aria-label="Membership Management"
                  className="space-y-4 border-t border-white/10 pt-5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#F4BE2C] uppercase">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                        <span>Membership Management</span>
                      </div>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Approved learners hold one active package at a time. Select any tier below
                        to switch access immediately.
                      </p>
                    </div>
                  </div>

                  {/* Current Active Package Card */}
                  <div className="rounded-xl border border-white/10 bg-[#030B1C] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                        Current Active Package
                      </p>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          formatMembershipStatusLabel(selectedLatestMembership).toneClass
                        }`}
                      >
                        {formatMembershipStatusLabel(selectedLatestMembership).label}
                      </span>
                    </div>

                    {selectedLatestMembership && selectedLatestPackage ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-white">
                              {selectedLatestPackage.name}
                            </span>
                            <span className="rounded border border-[#F4BE2C]/35 bg-[#F4BE2C]/10 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#F4BE2C]">
                              {formatPackagePriceUgx(selectedLatestPackage.price_ugx)}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[#64748B]">
                              ({selectedLatestPackage.code})
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 border-t border-white/10 pt-2.5 text-[11px] text-[#94A3B8] sm:grid-cols-3">
                          <div>
                            <span className="text-[#64748B]">Started: </span>
                            <span className="font-mono-tabular text-[#CBD5E1]">
                              {formatAdminDate(selectedLatestMembership.started_at)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#64748B]">Expires: </span>
                            <span className="font-mono-tabular text-[#CBD5E1]">
                              {selectedLatestMembership.expires_at
                                ? formatAdminDate(selectedLatestMembership.expires_at)
                                : 'Ongoing'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#64748B]">Payment Ref: </span>
                            <span className="font-mono-tabular text-[#CBD5E1]">
                              {selectedLatestMembership.payment_record_id
                                ? paymentById.get(selectedLatestMembership.payment_record_id)
                                    ?.external_reference ?? 'Verified'
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-[#CBD5E1]">
                        No active membership package found. Activate Free Course or switch this
                        learner to a package below.
                      </p>
                    )}
                  </div>

                  {selectedLearner.approval_status !== 'approved' && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-100">
                      Reinstate or activate this restricted learner account before switching or
                      activating membership packages.
                    </div>
                  )}

                  {!membershipSnapshot ? (
                    <div className="rounded-xl border border-white/10 bg-[#030B1C] p-4 text-xs text-[#94A3B8]">
                      Membership tables are unavailable until Supabase migrations 0003 and 0005 are
                      applied.
                    </div>
                  ) : (
                    <>
                      {/* Direct One-Tap 3-Tier Package Switch Console */}
                      <div className="rounded-xl border border-white/10 bg-[#030B1C] p-4 space-y-4">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-[11px] font-bold tracking-wider text-[#F4BE2C] uppercase">
                            Switch Learner Package
                          </p>
                          <p className="text-[11px] text-[#94A3B8]">
                            Tap any tier to switch immediately (optional fields below).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="admin-switch-paid-at"
                              className="block text-[11px] font-semibold text-[#CBD5E1]"
                            >
                              Payment Timestamp (Optional)
                            </label>
                            <input
                              id="admin-switch-paid-at"
                              type="datetime-local"
                              value={switchPaymentTimestamp}
                              onChange={(e) => setSwitchPaymentTimestamp(e.target.value)}
                              className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-[#07152B] px-3 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="admin-switch-expires-at"
                              className="block text-[11px] font-semibold text-[#CBD5E1]"
                            >
                              Expiry Date (Optional)
                            </label>
                            <input
                              id="admin-switch-expires-at"
                              type="datetime-local"
                              value={switchExpiresAt}
                              onChange={(e) => setSwitchExpiresAt(e.target.value)}
                              className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-[#07152B] px-3 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="admin-switch-note"
                            className="block text-[11px] font-semibold text-[#CBD5E1]"
                          >
                            Verification Notes (Optional)
                          </label>
                          <input
                            id="admin-switch-note"
                            type="text"
                            value={switchNote}
                            onChange={(e) => setSwitchNote(e.target.value)}
                            placeholder="Optional verification or audit note..."
                            className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-[#07152B] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {OFFICIAL_COURSE_CATALOG.map((meta) => {
                            const dbPkg = packageByCode.get(meta.code) ?? null;
                            const isCurrentlyActive = Boolean(
                              dbPkg && selectedActivePackage?.id === dbPkg.id
                            );
                            const isApprovedLearner =
                              selectedLearner.approval_status === 'approved';
                            const isBusy = Boolean(dbPkg && busyPackageId === dbPkg.id);
                            const openReq = dbPkg
                              ? selectedOpenRequests.find(
                                  (r) => r.requested_package_id === dbPkg.id
                                ) ?? null
                              : null;

                            return (
                              <button
                                key={meta.code}
                                type="button"
                                disabled={!dbPkg || !isApprovedLearner || isCurrentlyActive || isBusy}
                                onClick={() => {
                                  if (!dbPkg) return;
                                  void handleDirectPackageSwitch(selectedLearner, dbPkg, {
                                    upgradeRequestId: openReq?.id ?? null,
                                  });
                                }}
                                className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                                  isCurrentlyActive
                                    ? 'border-emerald-400/45 bg-emerald-950/40 text-emerald-100 cursor-default'
                                    : !dbPkg || !isApprovedLearner || isBusy
                                      ? 'border-white/10 bg-[#07152B]/60 text-[#64748B] opacity-60 cursor-not-allowed'
                                      : 'border-white/15 bg-[#0A1D3D] text-white hover:border-[#F4BE2C] cursor-pointer'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between gap-2">
                                  <span className="text-xs font-bold">
                                    {isCurrentlyActive
                                      ? `Active: ${meta.name}`
                                      : isBusy
                                        ? 'Switching...'
                                        : `Switch to ${meta.name}`}
                                  </span>
                                </div>
                                <span className="mt-1 font-mono-tabular text-[11px] text-[#F4BE2C]">
                                  {formatPackagePriceUgx(dbPkg?.price_ugx ?? meta.priceUgx)} · One-Tap Switch
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Package Status & Governance Controls */}
                      <div className="space-y-3">
                        {displayPackageCatalog.map(({ meta, dbPackage }) => {
                          const membership = dbPackage
                            ? getLatestMembershipForPackage(dbPackage.id)
                            : null;
                          const isActive = Boolean(
                            membership && isMembershipCurrentlyActive(membership)
                          );
                          const isPaid = (dbPackage?.price_ugx ?? meta.priceUgx) > 0;
                          const latestPayment = dbPackage
                            ? getLatestPaymentForPackage(dbPackage.id)
                            : null;
                          const linkedPayment =
                            membership?.payment_record_id &&
                            paymentById.get(membership.payment_record_id)
                              ? paymentById.get(membership.payment_record_id)!
                              : latestPayment;
                          const openReq = dbPackage
                            ? selectedOpenRequests.find(
                                (r) => r.requested_package_id === dbPackage.id
                              ) ?? null
                            : null;

                          const statusBadge = formatMembershipStatusLabel(membership);
                          const isApprovedLearner =
                            selectedLearner.approval_status === 'approved';
                          const isBusy = Boolean(dbPackage && busyPackageId === dbPackage.id);

                          return (
                            <div
                              key={meta.code}
                              className={`rounded-xl border p-4 transition-colors ${
                                isActive
                                  ? 'border-emerald-400/35 bg-[#041427]'
                                  : 'border-white/10 bg-[#030B1C]'
                              }`}
                            >
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-sm font-bold text-white">
                                      {dbPackage?.name ?? meta.name}
                                    </h3>
                                    <span className="rounded border border-white/15 bg-[#07152B] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#F4BE2C]">
                                      {formatPackagePriceUgx(
                                        dbPackage?.price_ugx ?? meta.priceUgx
                                      )}
                                    </span>
                                    <span
                                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadge.toneClass}`}
                                    >
                                      {statusBadge.label}
                                    </span>
                                  </div>
                                  <p className="font-mono-tabular text-[11px] text-[#64748B]">
                                    code: {meta.code} · chat: {meta.roomName}
                                  </p>
                                </div>

                                {/* Payment Status Indicator */}
                                <div className="shrink-0 text-left sm:text-right">
                                  {!isPaid ? (
                                    <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#07152B] px-2 py-0.5 text-[11px] text-[#CBD5E1]">
                                      <ShieldCheck className="h-3 w-3 text-[#F4BE2C]" />
                                      <span>Free Access</span>
                                    </span>
                                  ) : linkedPayment ? (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${formatVerificationStatusBadge(
                                        linkedPayment.verification_status
                                      )}`}
                                    >
                                      <span>Payment: {linkedPayment.verification_status}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#07152B] px-2 py-0.5 text-[11px] text-[#94A3B8]">
                                      <CreditCard className="h-3 w-3" />
                                      <span>No Payment Recorded</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Membership Metadata Row */}
                              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/10 pt-3 text-[11px] text-[#94A3B8] sm:grid-cols-3">
                                <div>
                                  <span className="text-[#64748B]">Started: </span>
                                  <span className="font-mono-tabular text-[#CBD5E1]">
                                    {membership
                                      ? formatAdminDate(membership.started_at)
                                      : '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#64748B]">Expires: </span>
                                  <span className="font-mono-tabular text-[#CBD5E1]">
                                    {membership?.expires_at
                                      ? formatAdminDate(membership.expires_at)
                                      : membership
                                        ? 'No expiry'
                                        : '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#64748B]">Payment Ref: </span>
                                  <span className="font-mono-tabular text-[#CBD5E1]">
                                    {linkedPayment?.external_reference ?? '—'}
                                  </span>
                                </div>
                              </div>

                              {openReq && (
                                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F4BE2C]/35 bg-[#F4BE2C]/10 px-3 py-2 text-xs text-[#FDE68A]">
                                  <span>
                                    Open Request ({openReq.status})
                                    {openReq.payment_reference
                                      ? ` · Ref: ${openReq.payment_reference}`
                                      : ''}
                                  </span>
                                  {dbPackage && isApprovedLearner && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openPaymentVerificationModal(
                                          selectedLearner,
                                          dbPackage,
                                          openReq
                                        )
                                      }
                                      className="font-semibold text-[#F4BE2C] underline hover:text-white cursor-pointer"
                                    >
                                      Review & Verify
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Course Actions */}
                              {dbPackage && (
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  {!isActive && (
                                    <button
                                      type="button"
                                      disabled={!isApprovedLearner || isBusy}
                                      onClick={() =>
                                        membership &&
                                        (membership.status === 'suspended' ||
                                          membership.status === 'revoked')
                                          ? handleIndividualMembershipTransition(
                                              selectedLearner,
                                              dbPackage,
                                              'active'
                                            )
                                          : void handleDirectPackageSwitch(
                                              selectedLearner,
                                              dbPackage,
                                              { upgradeRequestId: openReq?.id ?? null }
                                            )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                                    >
                                      {membership &&
                                      (membership.status === 'suspended' ||
                                        membership.status === 'revoked') ? (
                                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                      ) : (
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                      )}
                                      <span>
                                        {isBusy
                                          ? 'Switching...'
                                          : membership &&
                                              (membership.status === 'suspended' ||
                                                membership.status === 'revoked')
                                            ? `Restore ${dbPackage.name}`
                                            : `Switch to ${dbPackage.name}`}
                                      </span>
                                    </button>
                                  )}

                                  {isPaid && (
                                    <button
                                      type="button"
                                      disabled={!isApprovedLearner || isBusy}
                                      onClick={() =>
                                        openPaymentVerificationModal(
                                          selectedLearner,
                                          dbPackage,
                                          openReq,
                                          switchNote
                                        )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#07152B] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white disabled:opacity-45 cursor-pointer"
                                    >
                                      <CreditCard
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isActive ? 'Record Renewal Payment' : 'Record Payment'}
                                      </span>
                                    </button>
                                  )}

                                  {isActive && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={!isApprovedLearner || isBusy}
                                        onClick={() =>
                                          handleIndividualMembershipTransition(
                                            selectedLearner,
                                            dbPackage,
                                            'suspended'
                                          )
                                        }
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-orange-400/40 bg-orange-950/40 px-3 py-1.5 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white disabled:opacity-45 cursor-pointer"
                                      >
                                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Suspend</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!isApprovedLearner || isBusy}
                                        onClick={() =>
                                          handleIndividualMembershipTransition(
                                            selectedLearner,
                                            dbPackage,
                                            'revoked'
                                          )
                                        }
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white disabled:opacity-45 cursor-pointer"
                                      >
                                        <ShieldAlert
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                        <span>Revoke</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Open Access / Upgrade Requests for Learner */}
                      {selectedOpenRequests.length > 0 && (
                        <div className="space-y-2.5 rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C] p-4">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#F4BE2C] uppercase">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Open Course Access Requests ({selectedOpenRequests.length})
                            </span>
                          </div>
                          <div className="divide-y divide-white/10">
                            {selectedOpenRequests.map((req) => {
                              const reqPkg = packageById.get(req.requested_package_id);
                              const reqPkgName = reqPkg?.name ?? 'Requested Course';
                              return (
                                <div
                                  key={req.id}
                                  className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="font-semibold text-white">
                                      {reqPkgName} ·{' '}
                                      <span className="font-mono-tabular text-[#F4BE2C]">
                                        {formatPackagePriceUgx(req.quoted_price_ugx)}
                                      </span>
                                    </p>
                                    <p className="text-[#94A3B8]">
                                      Status: {req.status}
                                      {req.payment_reference
                                        ? ` · Ref: ${req.payment_reference}`
                                        : ''}
                                      {req.payment_channel
                                        ? ` · ${formatPaymentMethodLabel(req.payment_channel)}`
                                        : ''}
                                    </p>
                                    {req.learner_note && (
                                      <p className="text-[#CBD5E1]">Note: {req.learner_note}</p>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {reqPkg && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={
                                            selectedLearner.approval_status !== 'approved' ||
                                            busyPackageId === reqPkg.id
                                          }
                                          onClick={() =>
                                            void handleDirectPackageSwitch(
                                              selectedLearner,
                                              reqPkg,
                                              { upgradeRequestId: req.id }
                                            )
                                          }
                                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#F4BE2C] px-2.5 py-1 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                                        >
                                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>Approve & Switch</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={selectedLearner.approval_status !== 'approved'}
                                          onClick={() =>
                                            openPaymentVerificationModal(
                                              selectedLearner,
                                              reqPkg,
                                              req
                                            )
                                          }
                                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-[#07152B] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white disabled:opacity-45 cursor-pointer"
                                        >
                                          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>Log Payment</span>
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRejectRequest(req, reqPkgName)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-400/40 bg-red-950/40 px-2.5 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Reject</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Payment History */}
                      <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#030B1C] p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-white uppercase">
                          <CreditCard className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                          <span>Payment History ({selectedPayments.length})</span>
                        </div>
                        {selectedPayments.length === 0 ? (
                          <p className="text-xs text-[#94A3B8]">
                            No payment records recorded for this learner.
                          </p>
                        ) : (
                          <div className="divide-y divide-white/10">
                            {selectedPayments.map((pay) => {
                              const payPkg = packageById.get(pay.package_id);
                              const pkgName = payPkg?.name ?? 'Course Package';
                              const verifierName = pay.verified_by
                                ? adminNameMap.get(pay.verified_by) ?? 'Administrator'
                                : null;
                              const isAutomatedGateway =
                                pay.provider === 'lworxpay' || pay.provider === 'kawrie';
                              return (
                                <div
                                  key={pay.id}
                                  className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold text-white">
                                        {pkgName}
                                      </span>
                                      <span className="font-mono-tabular font-semibold text-[#F4BE2C]">
                                        {formatPackagePriceUgx(pay.amount_ugx)}
                                      </span>
                                      <span className="rounded border border-white/15 bg-[#07152B] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                                        {formatPaymentProviderLabel(pay.provider)}
                                      </span>
                                      <span
                                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${formatVerificationStatusBadge(
                                          pay.verification_status
                                        )}`}
                                      >
                                        {pay.verification_status}
                                      </span>
                                      {pay.fallback_triggered && (
                                        <span className="rounded border border-amber-400/40 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                                          Fallback Triggered
                                        </span>
                                      )}
                                      {pay.fallback_source_payment_id && (
                                        <span className="rounded border border-amber-400/40 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                                          From LworxPay Fallback
                                        </span>
                                      )}
                                    </div>
                                    <p className="font-mono-tabular text-[#94A3B8]">
                                      {pay.provider === 'lworxpay'
                                        ? `Ref: ${pay.lworxpay_reference || pay.external_reference}`
                                        : `TX ID: ${pay.external_reference}`}
                                      {pay.merchant_reference
                                        ? ` · Merchant Ref: ${pay.merchant_reference}`
                                        : ''}{' '}
                                      · {formatPaymentMethodLabel(pay.payment_method)}
                                      {pay.provider_status ? ` (${pay.provider_status})` : ''} · Paid{' '}
                                      {formatAdminDateTime(pay.paid_at)}
                                    </p>
                                    {verifierName && (
                                      <p className="text-[#94A3B8]">
                                        Reviewed by {verifierName} on{' '}
                                        {formatAdminDateTime(pay.verified_at)}
                                      </p>
                                    )}
                                    {pay.review_flagged && pay.flagged_reason && (
                                      <p className="text-orange-300">
                                        Flagged: {pay.flagged_reason}
                                      </p>
                                    )}
                                    {(pay.rejection_reason || pay.failure_reason) && (
                                      <p className="text-red-300">
                                        Reason: {pay.rejection_reason || pay.failure_reason}
                                      </p>
                                    )}
                                    {pay.verification_notes && (
                                      <p className="text-[#CBD5E1]">
                                        Note: {pay.verification_notes}
                                      </p>
                                    )}
                                  </div>

                                  {pay.verification_status === 'pending' && !isAutomatedGateway && (
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        disabled={selectedLearner.approval_status !== 'approved'}
                                        onClick={() =>
                                          handleVerifyPendingPaymentRow(
                                            selectedLearner,
                                            pay,
                                            pkgName
                                          )
                                        }
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#F4BE2C] px-2.5 py-1 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                                      >
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Verify & Activate</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRejectPendingPaymentRow(pay, pkgName)
                                        }
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-400/40 bg-red-950/40 px-2.5 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                                      >
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Reject</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Membership History Audit Timeline */}
                      <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#030B1C] p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-white uppercase">
                          <History className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                          <span>Membership History ({selectedHistory.length})</span>
                        </div>
                        {selectedHistory.length === 0 ? (
                          <p className="text-xs text-[#94A3B8]">
                            No membership audit events recorded yet.
                          </p>
                        ) : (
                          <div className="max-h-60 divide-y divide-white/10 overflow-y-auto pr-1">
                            {selectedHistory.map((item) => {
                              const toPkg = item.to_package_id
                                ? packageById.get(item.to_package_id)
                                : null;
                              const fromPkg = item.from_package_id
                                ? packageById.get(item.from_package_id)
                                : null;
                              const actorName = item.actor_id
                                ? adminNameMap.get(item.actor_id) ?? 'Administrator'
                                : 'System';
                              const linkedPay = item.payment_record_id
                                ? paymentById.get(item.payment_record_id)
                                : null;
                              return (
                                <div key={item.id} className="py-2.5 text-xs space-y-0.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold text-white capitalize">
                                      {item.action.replace(/_/g, ' ')}:{' '}
                                      <span className="text-[#F4BE2C]">
                                        {fromPkg && toPkg && fromPkg.id !== toPkg.id
                                          ? `${fromPkg.name} → ${toPkg.name}`
                                          : toPkg?.name ?? fromPkg?.name ?? 'Course Membership'}
                                      </span>
                                    </span>
                                    <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                                      {formatAdminDateTime(item.created_at)}
                                    </span>
                                  </div>
                                  <p className="text-[#CBD5E1]">{item.reason}</p>
                                  <p className="font-mono-tabular text-[11px] text-[#64748B]">
                                    Actor: {actorName}
                                    {linkedPay
                                      ? ` · Payment Ref: ${linkedPay.external_reference}`
                                      : ''}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>

                {/* Legacy Direct Course Enrollments (Preserved) */}
                <form
                  onSubmit={(e) => void handleGrantEnrollment(e)}
                  className="space-y-3 border-t border-white/10 pt-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <BookOpen className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                    <span>Direct Course Enrollments ({selectedEnrollments.length})</span>
                  </div>

                  {selectedEnrollments.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      No direct course enrollments recorded for this learner yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/10 border-t border-b border-white/10">
                      {selectedEnrollments.map((enr) => {
                        const c = courseMap.get(enr.course_id);
                        return (
                          <div
                            key={enr.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-white">
                                {c?.title ?? 'Course Record'}
                              </p>
                              <p className="font-mono-tabular text-[#94A3B8]">
                                {enr.status} · {formatAdminDate(enr.enrolled_at)}
                              </p>
                            </div>
                            <select
                              aria-label={`Change enrollment status for ${c?.title ?? 'course'}`}
                              value={enr.status}
                              onChange={(e) =>
                                void handleEnrollmentToggle(
                                  enr,
                                  e.target.value as EnrollmentStatus
                                )
                              }
                              className="h-8 rounded-lg border border-white/15 bg-[#030B1C] px-2 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                            >
                              <option value="active">active</option>
                              <option value="completed">completed</option>
                              <option value="revoked">revoked</option>
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {courses.filter((c) => !c.is_archived).length > 0 && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={enrollCourseId}
                        onChange={(e) => setEnrollCourseId(e.target.value)}
                        aria-label="Select course to enroll learner"
                        className="h-10 flex-1 rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                      >
                        <option value="">Select course to grant access...</option>
                        {courses
                          .filter((c) => !c.is_archived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                      </select>
                      <select
                        value={enrollStatus}
                        onChange={(e) =>
                          setEnrollStatus(e.target.value as EnrollmentStatus)
                        }
                        aria-label="Enrollment status"
                        className="h-10 rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                      >
                        <option value="active">active</option>
                        <option value="completed">completed</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!enrollCourseId || isSavingEnrollment}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isSavingEnrollment ? 'Saving...' : 'Grant'}</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Payment Verification Modal */}
      {paymentModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-verify-modal-title"
          onClick={() => !isSubmittingPayment && setPaymentModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                  Manual Payment Verification
                </p>
                <h2
                  id="payment-verify-modal-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {paymentModal.pkg.name} ({formatPackagePriceUgx(paymentModal.pkg.price_ugx)})
                </h2>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Learner: {paymentModal.learner.full_name} ({paymentModal.learner.email})
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingPayment}
                onClick={() => setPaymentModal(null)}
                aria-label="Close payment verification modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitPaymentModal(e)} className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C] p-3 text-xs leading-relaxed text-[#CBD5E1]">
                Verifying <strong className="text-white">{paymentModal.pkg.name}</strong> replaces
                any prior active tier. Recording as{' '}
                <strong className="text-white">Pending</strong> logs the reference without granting
                access.
              </div>

              {/* Action Mode */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('verify_activate')}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer ${
                    paymentMode === 'verify_activate'
                      ? 'border-[#F4BE2C] bg-[#F4BE2C]/15 text-white'
                      : 'border-white/15 bg-[#030B1C] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <p className="font-bold text-[#F4BE2C]">Verify & Activate Now</p>
                  <p className="mt-0.5">Marks payment verified & grants access.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('record_pending')}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer ${
                    paymentMode === 'record_pending'
                      ? 'border-[#F4BE2C] bg-[#F4BE2C]/15 text-white'
                      : 'border-white/15 bg-[#030B1C] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <p className="font-bold text-white">Record as Pending</p>
                  <p className="mt-0.5">Logs reference only (no access granted).</p>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pay-method"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Payment Method
                  </label>
                  <select
                    id="pay-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethodDb)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pay-amount"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Amount Paid (UGX)
                  </label>
                  <input
                    id="pay-amount"
                    type="number"
                    min={0}
                    required
                    value={paymentAmountUgx}
                    onChange={(e) => setPaymentAmountUgx(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pay-reference"
                  className="block text-xs font-semibold text-[#CBD5E1]"
                >
                  Payment Reference (DWAYZ-PAY or Receipt Ref) *
                </label>
                <input
                  id="pay-reference"
                  type="text"
                  required
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. MOMO-2026-88412"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 font-mono-tabular text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="payer-name"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Payer Name
                  </label>
                  <input
                    id="payer-name"
                    type="text"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="payer-phone"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Payer Phone / Account
                  </label>
                  <input
                    id="payer-phone"
                    type="text"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="+256 7XX XXX XXX"
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="paid-at"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Payment Timestamp (Optional)
                  </label>
                  <input
                    id="paid-at"
                    type="datetime-local"
                    value={paidAtInput}
                    onChange={(e) => setPaidAtInput(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>

                {paymentMode === 'verify_activate' && (
                  <div>
                    <label
                      htmlFor="expires-at"
                      className="block text-xs font-semibold text-[#CBD5E1]"
                    >
                      Expiry Date (Optional)
                    </label>
                    <input
                      id="expires-at"
                      type="datetime-local"
                      value={expiresAtInput}
                      onChange={(e) => setExpiresAtInput(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="verification-notes"
                  className="block text-xs font-semibold text-[#CBD5E1]"
                >
                  Verification Notes (Optional)
                </label>
                <textarea
                  id="verification-notes"
                  rows={2}
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  placeholder="Optional receipt notes or verification audit detail..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 py-2 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              {paymentFormError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-400/35 bg-red-950/50 px-3 py-2.5 text-xs text-red-200"
                >
                  {paymentFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  disabled={isSubmittingPayment}
                  onClick={() => setPaymentModal(null)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/15 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#F4BE2C] px-5 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isSubmittingPayment
                      ? 'Saving...'
                      : paymentMode === 'verify_activate'
                        ? 'Verify & Activate Membership'
                        : 'Save Pending Payment'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
