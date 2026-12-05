import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Flag,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import { AdminProfileRow } from '../../services/adminService';
import {
  adminApproveManualPayment,
  adminFlagManualPayment,
  AdminMembershipSnapshot,
  adminRejectManualPayment,
  adminUpsertMerchantSetting,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  formatPaymentProviderLabel,
  ManualMobileMoneyNetwork,
  PaymentMerchantSettingRow,
  PaymentRecordRow,
} from '../../services/membershipService';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  ApprovalStatusIndicator,
  formatAdminDateTime,
} from './AdminUiPrimitives';

interface AdminPaymentsSectionProps {
  currentAdminId: string;
  learners: AdminProfileRow[];
  adminProfiles: AdminProfileRow[];
  membershipSnapshot: AdminMembershipSnapshot | null;
  membershipSchemaWarning: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

type PaymentQueueFilter =
  | 'pending'
  | 'flagged'
  | 'verified'
  | 'failed'
  | 'reversed'
  | 'rejected'
  | 'cancelled'
  | 'all';

type NetworkFilter = 'all' | 'mtn_momo' | 'airtel_money';
type ProviderFilter = 'all' | 'lworxpay' | 'manual' | 'kawrie';

interface MerchantDraftState {
  displayName: string;
  merchantCode: string;
  merchantAccountName: string;
  instructions: string;
  isActive: boolean;
}

const DEFAULT_MERCHANT_INSTRUCTIONS: Record<ManualMobileMoneyNetwork, string> = {
  mtn_momo:
    'Dial *165*3# (MTN MoMo Pay), enter the DWAYZ MTN Merchant Code, confirm account name and exact UGX package amount, enter your PIN, then submit the Transaction ID from your MTN SMS confirmation.',
  airtel_money:
    'Dial *185*9# (Airtel Money Merchant Pay), enter the DWAYZ Airtel Merchant Code, confirm account name and exact UGX package amount, enter your PIN, then submit the Transaction ID from your Airtel SMS confirmation.',
};

function makeDraftFromRow(
  network: ManualMobileMoneyNetwork,
  row?: PaymentMerchantSettingRow
): MerchantDraftState {
  return {
    displayName:
      row?.display_name ??
      (network === 'mtn_momo' ? 'MTN Mobile Money' : 'Airtel Money'),
    merchantCode: row?.merchant_code ?? '',
    merchantAccountName: row?.merchant_account_name ?? 'DWAYZ Forex Academy',
    instructions: row?.instructions ?? DEFAULT_MERCHANT_INSTRUCTIONS[network],
    isActive: row?.is_active ?? false,
  };
}

function formatPaymentStatusBadge(row: PaymentRecordRow): {
  label: string;
  className: string;
} {
  if (row.verification_status === 'pending' && row.review_flagged) {
    return {
      label: 'Flagged for Review',
      className: 'border-orange-400/45 bg-orange-950/60 text-orange-200',
    };
  }
  switch (row.verification_status) {
    case 'verified':
      return {
        label: 'Verified',
        className: 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200',
      };
    case 'pending':
      return {
        label: 'Pending Verification',
        className: 'border-[#F4BE2C]/45 bg-[#F4BE2C]/15 text-[#F4BE2C]',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        className: 'border-red-400/40 bg-red-950/60 text-red-200',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        className: 'border-white/15 bg-white/5 text-[#94A3B8]',
      };
    case 'reversed':
    case 'failed':
      return {
        label: row.verification_status,
        className: 'border-red-400/40 bg-red-950/60 text-red-200',
      };
  }
}

export const AdminPaymentsSection: React.FC<AdminPaymentsSectionProps> = ({
  currentAdminId,
  learners,
  adminProfiles,
  membershipSnapshot,
  membershipSchemaWarning,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [activeTab, setActiveTab] = useState<'queue' | 'merchants'>('queue');
  const [statusFilter, setStatusFilter] = useState<PaymentQueueFilter>('pending');
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('all');
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  const [mtnDraft, setMtnDraft] = useState<MerchantDraftState>(() =>
    makeDraftFromRow('mtn_momo')
  );
  const [airtelDraft, setAirtelDraft] = useState<MerchantDraftState>(() =>
    makeDraftFromRow('airtel_money')
  );
  const [savingNetwork, setSavingNetwork] = useState<ManualMobileMoneyNetwork | null>(
    null
  );

  const merchantSettings = membershipSnapshot?.merchantSettings ?? [];

  useEffect(() => {
    const mtnRow = merchantSettings.find((m) => m.network === 'mtn_momo');
    const airtelRow = merchantSettings.find((m) => m.network === 'airtel_money');
    setMtnDraft(makeDraftFromRow('mtn_momo', mtnRow));
    setAirtelDraft(makeDraftFromRow('airtel_money', airtelRow));
  }, [merchantSettings]);

  const learnerMap = useMemo(
    () => new Map(learners.map((l) => [l.id, l])),
    [learners]
  );
  const adminMap = useMemo(
    () => new Map(adminProfiles.map((a) => [a.id, a.full_name || a.email])),
    [adminProfiles]
  );
  const packageMap = useMemo(
    () => new Map((membershipSnapshot?.packages ?? []).map((p) => [p.id, p])),
    [membershipSnapshot?.packages]
  );

  const payments = membershipSnapshot?.paymentRecords ?? [];

  const counts = useMemo(() => {
    let pending = 0;
    let flagged = 0;
    let verified = 0;
    let verifiedRevenueUgx = 0;
    let rejectedOrCancelled = 0;

    for (const p of payments) {
      if (p.verification_status === 'pending') {
        pending += 1;
        if (p.review_flagged) flagged += 1;
      } else if (p.verification_status === 'verified') {
        verified += 1;
        verifiedRevenueUgx += p.amount_ugx || 0;
      } else {
        rejectedOrCancelled += 1;
      }
    }
    return { pending, flagged, verified, verifiedRevenueUgx, rejectedOrCancelled };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter === 'pending' && p.verification_status !== 'pending') {
        return false;
      }
      if (
        statusFilter === 'flagged' &&
        !(p.verification_status === 'pending' && p.review_flagged)
      ) {
        return false;
      }
      if (statusFilter === 'verified' && p.verification_status !== 'verified') {
        return false;
      }
      if (statusFilter === 'failed' && p.verification_status !== 'failed') {
        return false;
      }
      if (statusFilter === 'reversed' && p.verification_status !== 'reversed') {
        return false;
      }
      if (statusFilter === 'rejected' && p.verification_status !== 'rejected') {
        return false;
      }
      if (statusFilter === 'cancelled' && p.verification_status !== 'cancelled') {
        return false;
      }

      if (networkFilter !== 'all' && p.payment_method !== networkFilter) {
        return false;
      }

      const normalizedProvider = p.provider || 'manual';
      if (providerFilter !== 'all' && normalizedProvider !== providerFilter) {
        return false;
      }

      if (!q) return true;

      const learner = learnerMap.get(p.user_id);
      const pkg = packageMap.get(p.package_id);
      const haystack = [
        learner?.full_name ?? '',
        learner?.email ?? '',
        pkg?.name ?? '',
        p.external_reference,
        p.merchant_reference ?? '',
        p.lworxpay_reference ?? '',
        p.provider ?? '',
        p.payer_phone,
        p.payer_name,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [payments, statusFilter, networkFilter, providerFilter, searchQuery, learnerMap, packageMap]);

  const selectedPayment = useMemo(
    () =>
      filteredPayments.find((p) => p.id === selectedPaymentId) ??
      filteredPayments[0] ??
      null,
    [filteredPayments, selectedPaymentId]
  );

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTxId(text);
      window.setTimeout(() => setCopiedTxId(null), 2000);
    } catch {
      setCopiedTxId(null);
    }
  };

  const handleApprovePayment = (payment: PaymentRecordRow) => {
    const learner = learnerMap.get(payment.user_id);
    const pkg = packageMap.get(payment.package_id);
    const learnerLabel = learner?.full_name ?? payment.payer_name ?? 'Learner';
    const pkgLabel = pkg?.name ?? 'Selected Package';

    onRequestConfirm({
      title: `Approve Payment & Activate ${pkgLabel}`,
      description: `Confirm you verified the incoming ${formatPaymentMethodLabel(
        payment.payment_method
      )} transfer of ${formatPackagePriceUgx(payment.amount_ugx)} (Transaction ID: ${
        payment.external_reference
      })? Approving immediately activates ${pkgLabel} for ${learnerLabel} and supersedes any prior active package.`,
      confirmLabel: 'Confirm & Activate Package',
      tone: 'gold',
      showReasonField: true,
      requireReason: false,
      reasonLabel: 'Finance Verification Notes',
      initialReason: `Verified incoming ${formatPaymentMethodLabel(
        payment.payment_method
      )} TX ID ${payment.external_reference}.`,
      onConfirm: async ({ reason }) => {
        await adminApproveManualPayment({
          paymentRecordId: payment.id,
          verificationNotes: reason,
        });
        await onRefresh();
        onNotify(
          'success',
          `Verified TX ID ${payment.external_reference} and activated ${pkgLabel} for ${learnerLabel}.`
        );
      },
    });
  };

  const handleFlagPayment = (payment: PaymentRecordRow) => {
    onRequestConfirm({
      title: `Flag Payment for Additional Review`,
      description: `Flag Transaction ID "${payment.external_reference}" (${formatPackagePriceUgx(
        payment.amount_ugx
      )}) so the learner is notified while you double-check the merchant statement. Membership remains unchanged.`,
      confirmLabel: 'Flag for Review',
      tone: 'gold',
      showReasonField: true,
      requireReason: true,
      reasonLabel: 'Review Flag Note',
      reasonPlaceholder:
        'e.g. Transaction ID not yet visible on merchant statement — please verify SMS code.',
      initialReason: payment.flagged_reason || '',
      onConfirm: async ({ reason }) => {
        await adminFlagManualPayment({
          paymentRecordId: payment.id,
          reason,
        });
        await onRefresh();
        onNotify('success', `Flagged TX ID ${payment.external_reference} for review.`);
      },
    });
  };

  const handleRejectPayment = (payment: PaymentRecordRow) => {
    const pkg = packageMap.get(payment.package_id);
    onRequestConfirm({
      title: `Reject Payment (${pkg?.name ?? 'Course Package'})`,
      description: `Reject Transaction ID "${payment.external_reference}". The learner will be notified with your reason and no membership changes will be made.`,
      confirmLabel: 'Reject Payment',
      tone: 'danger',
      showReasonField: true,
      requireReason: true,
      reasonLabel: 'Rejection Reason (Shown to Learner)',
      reasonPlaceholder:
        'e.g. No matching incoming deposit found for this Transaction ID or incorrect amount.',
      onConfirm: async ({ reason }) => {
        await adminRejectManualPayment({
          paymentRecordId: payment.id,
          reason,
        });
        await onRefresh();
        onNotify('success', `Rejected TX ID ${payment.external_reference}.`);
      },
    });
  };

  const handleSaveMerchant = async (
    network: ManualMobileMoneyNetwork,
    draft: MerchantDraftState
  ) => {
    if (savingNetwork) return;
    setSavingNetwork(network);
    try {
      await adminUpsertMerchantSetting({
        network,
        displayName: draft.displayName,
        merchantCode: draft.merchantCode,
        merchantAccountName: draft.merchantAccountName,
        instructions: draft.instructions,
        isActive: draft.isActive,
      });
      await onRefresh();
      onNotify(
        'success',
        `Saved ${draft.displayName} merchant settings (${
          draft.isActive ? 'Active for learners' : 'Inactive'
        }).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to save merchant settings.'
      );
    } finally {
      setSavingNetwork(null);
    }
  };

  const mtnActiveReady = merchantSettings.some(
    (m) => m.network === 'mtn_momo' && m.is_active && m.merchant_code.trim().length >= 3
  );
  const airtelActiveReady = merchantSettings.some(
    (m) =>
      m.network === 'airtel_money' && m.is_active && m.merchant_code.trim().length >= 3
  );

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Finance & Merchant Operations"
        title="Mobile Money & LworxPay Payments"
        description="Monitor automated LworxPay mobile money checkouts, verify manual MTN/Airtel merchant transfers, flag discrepancies, and configure DWAYZ's official merchant codes."
        actions={
          <>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Queue</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === 'queue' ? 'merchants' : 'queue'))
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeTab === 'queue'
                  ? 'Configure Merchant Codes'
                  : 'Back to Verification Queue'}
              </span>
            </button>
          </>
        }
      />

      {membershipSchemaWarning && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/35 bg-amber-950/35 p-4 text-xs leading-relaxed text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" />
          <span>{membershipSchemaWarning}</span>
        </div>
      )}

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#07152B] p-5">
          <p className="text-xs font-medium text-[#94A3B8]">Pending Verification</p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#F4BE2C]">
            {counts.pending}
          </p>
          <p className="mt-1 font-mono-tabular text-xs text-[#94A3B8]">
            {counts.flagged} flagged for review
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#07152B] p-5">
          <p className="text-xs font-medium text-[#94A3B8]">Verified Payments</p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {counts.verified}
          </p>
          <p className="mt-1 font-mono-tabular text-xs text-emerald-300">
            {formatPackagePriceUgx(counts.verifiedRevenueUgx)} verified
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#07152B] p-5">
          <p className="text-xs font-medium text-[#94A3B8]">Failed, Rejected &amp; Reversed</p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {counts.rejectedOrCancelled}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">Audit trail preserved</p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('merchants')}
          className="rounded-xl border border-white/10 bg-[#07152B] p-5 text-left transition-colors hover:border-[#F4BE2C]/50 cursor-pointer"
        >
          <p className="text-xs font-medium text-[#94A3B8]">Merchant Channels</p>
          <p className="mt-2 text-base font-bold text-white">
            MTN: {mtnActiveReady ? 'Active' : 'Not Configured'}
          </p>
          <p className="mt-1 text-xs text-[#CBD5E1]">
            Airtel: {airtelActiveReady ? 'Active' : 'Not Configured'}
          </p>
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
            activeTab === 'queue'
              ? 'bg-[#F4BE2C] text-[#030B1C]'
              : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:text-white'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>Payment Verification Queue ({counts.pending})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('merchants')}
          className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold cursor-pointer ${
            activeTab === 'merchants'
              ? 'bg-[#F4BE2C] text-[#030B1C]'
              : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:text-white'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Merchant Payment Codes</span>
        </button>
      </div>

      {/* TAB 1: PAYMENT VERIFICATION QUEUE */}
      {activeTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'pending', label: `Pending (${counts.pending})` },
                  { id: 'flagged', label: `Flagged (${counts.flagged})` },
                  { id: 'verified', label: `Verified (${counts.verified})` },
                  { id: 'failed', label: 'Failed' },
                  { id: 'reversed', label: 'Reversed' },
                  { id: 'rejected', label: 'Rejected' },
                  { id: 'cancelled', label: 'Cancelled' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#F4BE2C] text-[#030B1C]'
                      : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-white/30'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value as ProviderFilter)}
                aria-label="Filter by payment provider"
                className="h-10 rounded-xl border border-white/15 bg-[#07152B] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
              >
                <option value="all">All Providers</option>
                <option value="lworxpay">Automated (LworxPay)</option>
                <option value="manual">Manual Merchant</option>
                <option value="kawrie">Kawrie (Historical)</option>
              </select>

              <select
                value={networkFilter}
                onChange={(e) => setNetworkFilter(e.target.value as NetworkFilter)}
                aria-label="Filter by mobile money network"
                className="h-10 rounded-xl border border-white/15 bg-[#07152B] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
              >
                <option value="all">All Networks</option>
                <option value="mtn_momo">MTN Mobile Money</option>
                <option value="airtel_money">Airtel Money</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search learner, TX ID, ref, phone..."
                  aria-label="Search payments"
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#07152B] pr-4 pl-10 text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {isLoading && payments.length === 0 ? (
            <AdminLoadingRows rows={5} message="Loading payment submissions..." />
          ) : filteredPayments.length === 0 ? (
            <AdminEmptyState
              title="No Payments in This Queue"
              description="No payment records match the selected status, network filter, or search query."
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Queue Table */}
              <div className="xl:col-span-5 overflow-x-auto rounded-xl border border-white/10 bg-[#07152B] self-start">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#061124] text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                    <tr>
                      <th className="px-4 py-3">Learner &amp; TX ID</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredPayments.map((pay) => {
                      const learner = learnerMap.get(pay.user_id);
                      const pkg = packageMap.get(pay.package_id);
                      const badge = formatPaymentStatusBadge(pay);
                      const isSel = selectedPayment?.id === pay.id;

                      return (
                        <tr
                          key={pay.id}
                          onClick={() => setSelectedPaymentId(pay.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#0E2142]/85' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-white">
                              {learner?.full_name ?? pay.payer_name ?? 'Learner'}
                            </p>
                            <p className="mt-0.5 font-mono-tabular text-[11px] text-[#F4BE2C]">
                              {pay.merchant_reference || pay.external_reference}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                              {pkg?.name ?? 'Course'} ·{' '}
                              {formatPaymentMethodLabel(pay.payment_method)} ·{' '}
                              {formatPaymentProviderLabel(pay.provider)}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular font-semibold text-white whitespace-nowrap">
                            {formatPackagePriceUgx(pay.amount_ugx)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Detail & Verification Inspector */}
              <div className="xl:col-span-7">
                {selectedPayment && (() => {
                  const learner = learnerMap.get(selectedPayment.user_id);
                  const pkg = packageMap.get(selectedPayment.package_id);
                  const badge = formatPaymentStatusBadge(selectedPayment);
                  const isSelfPayment = selectedPayment.user_id === currentAdminId;
                  const learnerNotApproved =
                    learner && learner.approval_status !== 'approved';
                  const verifierName = selectedPayment.verified_by
                    ? adminMap.get(selectedPayment.verified_by) ?? 'Administrator'
                    : null;
                  const flaggerName = selectedPayment.flagged_by
                    ? adminMap.get(selectedPayment.flagged_by) ?? 'Administrator'
                    : null;
                  const rejectorName = selectedPayment.rejected_by
                    ? adminMap.get(selectedPayment.rejected_by) ?? 'Administrator'
                    : null;

                  return (
                    <div className="rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono-tabular text-[11px] font-semibold text-[#F4BE2C] uppercase">
                              {selectedPayment.merchant_reference ||
                                `Payment #${selectedPayment.id.slice(0, 8)}`}
                            </p>
                            <span className="rounded border border-white/15 bg-[#030B1C] px-2 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                              {formatPaymentProviderLabel(selectedPayment.provider)}
                            </span>
                          </div>
                          <h2 className="mt-1 text-lg font-bold text-white">
                            {learner?.full_name ?? selectedPayment.payer_name ?? 'Learner'}
                          </h2>
                          <p className="font-mono-tabular text-xs text-[#94A3B8]">
                            {learner?.email ?? '—'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {learner && (
                            <ApprovalStatusIndicator status={learner.approval_status} />
                          )}
                          <span
                            className={`rounded border px-2.5 py-1 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      </div>

                      {learnerNotApproved && (
                        <div className="rounded-xl border border-amber-400/35 bg-amber-950/35 p-3.5 text-xs text-amber-100">
                          This learner account is currently{' '}
                          <strong>{learner.approval_status}</strong>. Account approval is
                          separate from payments—approve the learner account before approving
                          their paid package.
                        </div>
                      )}

                      {isSelfPayment && (
                        <div className="rounded-xl border border-red-400/35 bg-red-950/35 p-3.5 text-xs text-red-100">
                          Administrators cannot verify, flag, or reject their own payment
                          submissions. Another administrator must review this record.
                        </div>
                      )}

                      {/* Payment Inspection Grid */}
                      <dl className="grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[#030B1C] p-4 text-xs sm:grid-cols-2">
                        <div>
                          <dt className="text-[#94A3B8]">Package &amp; Expected Price</dt>
                          <dd className="mt-1 font-semibold text-white">
                            {pkg?.name ?? 'Course Package'}{' '}
                            <span className="font-mono-tabular text-[#F4BE2C]">
                              ({formatPackagePriceUgx(pkg?.price_ugx ?? selectedPayment.amount_ugx)})
                            </span>
                          </dd>
                        </div>

                        <div>
                          <dt className="text-[#94A3B8]">Payment Amount</dt>
                          <dd className="mt-1 font-mono-tabular text-base font-bold text-[#F4BE2C]">
                            {formatPackagePriceUgx(selectedPayment.amount_ugx)}
                          </dd>
                        </div>

                        <div>
                          <dt className="text-[#94A3B8]">Channel &amp; Provider</dt>
                          <dd className="mt-1 font-semibold text-white">
                            {formatPaymentMethodLabel(selectedPayment.payment_method)} ·{' '}
                            <span className="text-[#F4BE2C]">
                              {formatPaymentProviderLabel(selectedPayment.provider)}
                            </span>
                          </dd>
                        </div>

                        <div>
                          <dt className="text-[#94A3B8]">
                            {selectedPayment.provider === 'lworxpay'
                              ? 'Gateway / External Reference'
                              : 'Transaction ID (From SMS)'}
                          </dt>
                          <dd className="mt-1 flex items-center gap-2">
                            <span className="font-mono-tabular font-bold text-white break-all">
                              {selectedPayment.lworxpay_reference ||
                                selectedPayment.external_reference}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  selectedPayment.lworxpay_reference ||
                                    selectedPayment.external_reference
                                )
                              }
                              className="inline-flex shrink-0 items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[10px] text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              <span>
                                {copiedTxId ===
                                (selectedPayment.lworxpay_reference ||
                                  selectedPayment.external_reference)
                                  ? 'Copied'
                                  : 'Copy'}
                              </span>
                            </button>
                          </dd>
                        </div>

                        <div>
                          <dt className="text-[#94A3B8]">Payer Phone Number</dt>
                          <dd className="mt-1 font-mono-tabular text-white">
                            {selectedPayment.payer_phone || '—'}
                          </dd>
                        </div>

                        <div>
                          <dt className="text-[#94A3B8]">Initiated / Submitted On</dt>
                          <dd className="mt-1 font-mono-tabular text-[#CBD5E1]">
                            {formatAdminDateTime(selectedPayment.created_at)}
                          </dd>
                        </div>

                        {selectedPayment.provider_status && (
                          <div>
                            <dt className="text-[#94A3B8]">Gateway Provider Status</dt>
                            <dd className="mt-1 font-mono-tabular font-semibold text-white uppercase">
                              {selectedPayment.provider_status}
                            </dd>
                          </div>
                        )}

                        {selectedPayment.learner_note && (
                          <div className="sm:col-span-2 border-t border-white/10 pt-3">
                            <dt className="text-[#94A3B8]">Learner Note</dt>
                            <dd className="mt-1 text-[#CBD5E1]">
                              {selectedPayment.learner_note}
                            </dd>
                          </div>
                        )}
                      </dl>

                      {/* Audit / Flag / Rejection / Failure Notes */}
                      {selectedPayment.review_flagged && selectedPayment.flagged_reason && (
                        <div className="rounded-xl border border-orange-400/35 bg-orange-950/35 p-3.5 text-xs text-orange-100 space-y-1">
                          <p className="font-bold text-orange-200">
                            Flagged for Review{flaggerName ? ` by ${flaggerName}` : ''}:
                          </p>
                          <p>{selectedPayment.flagged_reason}</p>
                        </div>
                      )}

                      {(selectedPayment.verification_status === 'rejected' ||
                        selectedPayment.verification_status === 'failed' ||
                        selectedPayment.verification_status === 'reversed') &&
                        (selectedPayment.rejection_reason ||
                          selectedPayment.failure_reason ||
                          selectedPayment.verification_notes) && (
                          <div className="rounded-xl border border-red-400/35 bg-red-950/35 p-3.5 text-xs text-red-100 space-y-1">
                            <p className="font-bold text-red-200 capitalize">
                              {selectedPayment.verification_status}
                              {rejectorName ? ` by ${rejectorName}` : ''}:
                            </p>
                            <p>
                              {selectedPayment.rejection_reason ||
                                selectedPayment.failure_reason ||
                                selectedPayment.verification_notes}
                            </p>
                          </div>
                        )}

                      {selectedPayment.verification_notes &&
                        selectedPayment.verification_status !== 'rejected' &&
                        selectedPayment.verification_status !== 'failed' &&
                        selectedPayment.verification_status !== 'reversed' && (
                          <div className="rounded-xl border border-white/10 bg-[#030B1C] p-3.5 text-xs text-[#CBD5E1] space-y-1">
                            <p className="font-semibold text-[#94A3B8]">Audit Trail</p>
                            <p>{selectedPayment.verification_notes}</p>
                            {verifierName && (
                              <p className="font-mono-tabular text-[11px] text-[#94A3B8]">
                                Verified by {verifierName} ·{' '}
                                {formatAdminDateTime(selectedPayment.verified_at)}
                              </p>
                            )}
                          </div>
                        )}

                      {/* Action Controls: Strictly restricted to Manual Merchant payments */}
                      {selectedPayment.verification_status === 'pending' &&
                        (selectedPayment.provider === 'lworxpay' ||
                        selectedPayment.provider === 'kawrie' ? (
                          <div className="rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C] p-3.5 text-xs text-[#CBD5E1]">
                            <p className="font-semibold text-[#F4BE2C]">
                              Automated Gateway Settlement ({formatPaymentProviderLabel(selectedPayment.provider)})
                            </p>
                            <p className="mt-1">
                              Automated gateway payments settle exclusively via signed webhooks or
                              provider status verification and cannot be manually approved as a
                              merchant SMS transfer.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-4">
                            <button
                              type="button"
                              disabled={isSelfPayment || Boolean(learnerNotApproved)}
                              onClick={() => handleApprovePayment(selectedPayment)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                              <span>Approve &amp; Activate Package</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSelfPayment}
                              onClick={() => handleFlagPayment(selectedPayment)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-orange-400/40 bg-orange-950/40 px-4 py-2 text-xs font-semibold text-orange-200 hover:bg-orange-500 hover:text-white disabled:opacity-45 cursor-pointer"
                            >
                              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Flag for Review</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSelfPayment}
                              onClick={() => handleRejectPayment(selectedPayment)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white disabled:opacity-45 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject Payment</span>
                            </button>
                          </div>
                        ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MERCHANT PAYMENT CODES CONFIGURATION */}
      {activeTab === 'merchants' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#F4BE2C]/35 bg-[#07152B] p-4 text-xs leading-relaxed text-[#CBD5E1]">
            Enter DWAYZ&apos;s official <strong className="text-white">MTN Mobile Money</strong>{' '}
            and <strong className="text-white">Airtel Money</strong> merchant codes below. No
            merchant codes are hardcoded in application source files; learners only see channels
            marked <strong className="text-[#F4BE2C]">Active</strong> with a valid merchant code.
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {(
              [
                {
                  network: 'mtn_momo' as ManualMobileMoneyNetwork,
                  title: 'MTN Mobile Money Merchant',
                  draft: mtnDraft,
                  setDraft: setMtnDraft,
                },
                {
                  network: 'airtel_money' as ManualMobileMoneyNetwork,
                  title: 'Airtel Money Merchant',
                  draft: airtelDraft,
                  setDraft: setAirtelDraft,
                },
              ] as const
            ).map(({ network, title, draft, setDraft }) => {
              const isSaving = savingNetwork === network;
              const codeTooShort = draft.merchantCode.trim().length < 3;
              return (
                <form
                  key={network}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveMerchant(network, draft);
                  }}
                  className="rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                    <div>
                      <p className="font-mono-tabular text-[11px] font-semibold text-[#F4BE2C] uppercase">
                        {network}
                      </p>
                      <h2 className="mt-0.5 text-base font-bold text-white">{title}</h2>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.isActive}
                        disabled={codeTooShort && !draft.isActive}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, isActive: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#F4BE2C]"
                      />
                      <span>{draft.isActive ? 'Active' : 'Inactive'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`merchant-name-${network}`}
                        className="block text-xs font-semibold text-[#CBD5E1]"
                      >
                        Display Label
                      </label>
                      <input
                        id={`merchant-name-${network}`}
                        type="text"
                        required
                        value={draft.displayName}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, displayName: e.target.value }))
                        }
                        className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`merchant-code-${network}`}
                        className="block text-xs font-semibold text-[#CBD5E1]"
                      >
                        Official Merchant Code *
                      </label>
                      <input
                        id={`merchant-code-${network}`}
                        type="text"
                        value={draft.merchantCode}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, merchantCode: e.target.value }))
                        }
                        placeholder="Enter official merchant code"
                        className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 font-mono-tabular text-xs text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`merchant-acct-${network}`}
                      className="block text-xs font-semibold text-[#CBD5E1]"
                    >
                      Registered Merchant Account Name
                    </label>
                    <input
                      id={`merchant-acct-${network}`}
                      type="text"
                      value={draft.merchantAccountName}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          merchantAccountName: e.target.value,
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`merchant-instr-${network}`}
                      className="block text-xs font-semibold text-[#CBD5E1]"
                    >
                      Learner Payment Instructions
                    </label>
                    <textarea
                      id={`merchant-instr-${network}`}
                      rows={3}
                      value={draft.instructions}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, instructions: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 py-2 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                    />
                  </div>

                  {codeTooShort && (
                    <p className="flex items-center gap-1.5 text-[11px] text-amber-200">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]" />
                      <span>
                        Enter an official merchant code (at least 3 characters) before enabling
                        this payment option for learners.
                      </span>
                    </p>
                  )}

                  <div className="flex justify-end border-t border-white/10 pt-3">
                    <button
                      type="submit"
                      disabled={isSaving || (draft.isActive && codeTooShort)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
                    >
                      {isSaving ? (
                        <CheckCircle2 className="h-3.5 w-3.5 animate-pulse" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>{isSaving ? 'Saving...' : `Save ${draft.displayName}`}</span>
                    </button>
                  </div>
                </form>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
