import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Loader2,
  MessagesSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  cancelOwnPendingPayment,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  inspectUgandaPhoneInput,
  ManualMobileMoneyNetwork,
  MembershipPackageRow,
  normalizeManualTransactionId,
  PaymentMerchantSettingRow,
  PaymentRecordRow,
  submitManualMobileMoneyPayment,
  SubmitManualPaymentResult,
} from '../services/membershipService';

type ModalView = 'submit' | 'submitting' | 'receipt';

interface ManualPaymentModalProps {
  targetPackage: MembershipPackageRow | null;
  activePackageName: string | null;
  merchantSettings: PaymentMerchantSettingRow[];
  existingPayment?: PaymentRecordRow | null;
  onClose: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onOpenPackageChat: () => void;
}

const NETWORK_ORDER: ManualMobileMoneyNetwork[] = ['mtn_momo', 'airtel_money'];

export const ManualPaymentModal: React.FC<ManualPaymentModalProps> = ({
  targetPackage,
  activePackageName,
  merchantSettings,
  existingPayment,
  onClose,
  onRefreshWorkspace,
  onOpenPackageChat,
}) => {
  const [view, setView] = useState<ModalView>('submit');
  const [selectedNetwork, setSelectedNetwork] = useState<ManualMobileMoneyNetwork>('mtn_momo');
  const [transactionId, setTransactionId] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [learnerNote, setLearnerNote] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmitManualPaymentResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const activeMerchantMap = useMemo(() => {
    const map = new Map<ManualMobileMoneyNetwork, PaymentMerchantSettingRow>();
    for (const row of merchantSettings) {
      if (row.is_active && row.merchant_code.trim().length >= 3) {
        map.set(row.network, row);
      }
    }
    return map;
  }, [merchantSettings]);

  const activeMerchants = useMemo(
    () =>
      NETWORK_ORDER.map((net) => activeMerchantMap.get(net)).filter(
        (m): m is PaymentMerchantSettingRow => Boolean(m)
      ),
    [activeMerchantMap]
  );

  useEffect(() => {
    if (!targetPackage) {
      setView('submit');
      setTransactionId('');
      setPayerPhone('');
      setLearnerNote('');
      setErrorMessage(null);
      setReceipt(null);
      setCopiedCode(false);
      return;
    }

    const firstEnabled = activeMerchants[0]?.network ?? 'mtn_momo';
    if (
      existingPayment &&
      existingPayment.package_id === targetPackage.id &&
      (existingPayment.verification_status === 'pending' ||
        existingPayment.verification_status === 'verified' ||
        existingPayment.verification_status === 'rejected')
    ) {
      if (
        existingPayment.payment_method === 'mtn_momo' ||
        existingPayment.payment_method === 'airtel_money'
      ) {
        setSelectedNetwork(existingPayment.payment_method);
      } else {
        setSelectedNetwork(firstEnabled);
      }
      setPayerPhone(existingPayment.payer_phone || '');
      setTransactionId('');
      setLearnerNote('');
      setErrorMessage(null);
      setReceipt(null);
      setView('receipt');
      return;
    }

    setSelectedNetwork(firstEnabled);
    setTransactionId('');
    setPayerPhone('');
    setLearnerNote('');
    setErrorMessage(null);
    setReceipt(null);
    setView('submit');
  }, [targetPackage, existingPayment, activeMerchants]);

  const selectedMerchant = activeMerchantMap.get(selectedNetwork) ?? null;
  const txValidation = useMemo(
    () => normalizeManualTransactionId(transactionId),
    [transactionId]
  );
  const phoneInspection = useMemo(
    () => inspectUgandaPhoneInput(payerPhone),
    [payerPhone]
  );

  if (!targetPackage) return null;

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMerchant) {
      setErrorMessage(
        'Mobile money merchant payment is not currently active for this network.'
      );
      return;
    }
    if (!txValidation.valid) {
      setErrorMessage(txValidation.error || 'Enter a valid Transaction ID.');
      return;
    }
    if (!phoneInspection.valid) {
      setErrorMessage(phoneInspection.error || 'Enter a valid Ugandan mobile number.');
      return;
    }

    setErrorMessage(null);
    setView('submitting');

    try {
      const submitted = await submitManualMobileMoneyPayment({
        packageId: targetPackage.id,
        paymentMethod: selectedNetwork,
        transactionId: txValidation.normalized,
        payerPhone: phoneInspection.normalized,
        learnerNote,
      });
      setReceipt(submitted);
      setView('receipt');
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to submit payment details. Please check your entries and try again.'
      );
      setView('submit');
    }
  };

  const handleCancelPending = async (paymentRecordId: string) => {
    if (isCancelling) return;
    setIsCancelling(true);
    setErrorMessage(null);
    try {
      await cancelOwnPendingPayment(paymentRecordId);
      await onRefreshWorkspace();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to cancel pending payment.'
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const inspectRecord =
    !receipt && existingPayment && existingPayment.package_id === targetPackage.id
      ? existingPayment
      : null;

  const preventBackdropClose = view === 'submitting' || isCancelling;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-payment-modal-title"
      onClick={() => !preventBackdropClose && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#07152B]/20 bg-white p-6 text-[#030B1C] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#D99B13] uppercase">
              Direct Merchant Payment · MTN &amp; Airtel
            </p>
            <h2 id="manual-payment-modal-title" className="mt-1 font-display text-lg font-bold">
              {targetPackage.name} ·{' '}
              <span className="font-mono-tabular">
                {formatPackagePriceUgx(targetPackage.price_ugx)}
              </span>
            </h2>
          </div>
          <button
            type="button"
            disabled={preventBackdropClose}
            onClick={onClose}
            aria-label="Close payment modal"
            className="rounded-lg p-1.5 text-[#64748B] hover:text-[#030B1C] disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* SUBMIT / PAYMENT INSTRUCTIONS FORM */}
        {view === 'submit' && (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Target Package</span>
                <span className="font-bold text-[#030B1C]">{targetPackage.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Exact Amount Due</span>
                <span className="font-mono-tabular font-bold text-[#030B1C]">
                  {formatPackagePriceUgx(targetPackage.price_ugx)}
                </span>
              </div>
              {activePackageName && (
                <p className="border-t border-[#07152B]/10 pt-2 text-[11px] text-[#475569]">
                  Once verified by an administrator, your active tier will switch from{' '}
                  <strong className="text-[#030B1C]">{activePackageName}</strong> to{' '}
                  <strong className="text-[#030B1C]">{targetPackage.name}</strong> and unlock its
                  curriculum &amp; exclusive chat room.
                </p>
              )}
            </div>

            {/* Network Selector */}
            <div>
              <p className="font-semibold text-[#334155]">
                1. Choose Mobile Money Merchant Network
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {NETWORK_ORDER.map((net) => {
                  const setting = activeMerchantMap.get(net);
                  const isSelected = selectedNetwork === net;
                  const label = net === 'mtn_momo' ? 'MTN Mobile Money' : 'Airtel Money';

                  return (
                    <button
                      key={net}
                      type="button"
                      disabled={!setting}
                      onClick={() => {
                        setSelectedNetwork(net);
                        setCopiedCode(false);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                        !setting
                          ? 'border-[#07152B]/10 bg-[#F8FAFC] text-[#94A3B8] opacity-65 cursor-not-allowed'
                          : isSelected
                            ? 'border-[#D99B13] bg-[#030B1C] text-white cursor-pointer'
                            : 'border-[#07152B]/15 bg-[#F8FAFC] text-[#030B1C] hover:border-[#D99B13] cursor-pointer'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <Smartphone className="h-3.5 w-3.5 text-[#F4BE2C]" />
                          <span>{setting?.display_name ?? label}</span>
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            setting
                              ? isSelected
                                ? 'bg-[#F4BE2C] text-[#030B1C]'
                                : 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {setting ? 'Active' : 'Unavailable'}
                        </span>
                      </div>
                      <span
                        className={`mt-1 text-[11px] ${
                          isSelected ? 'text-[#CBD5E1]' : 'text-[#64748B]'
                        }`}
                      >
                        {setting
                          ? `Code: ${setting.merchant_code}`
                          : 'Merchant code not yet configured'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Merchant Pay Instructions */}
            {activeMerchants.length === 0 ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  MTN and Airtel merchant codes have not yet been published by the administrator.
                  Please contact DWAYZ support or check back shortly.
                </span>
              </div>
            ) : selectedMerchant ? (
              <div className="rounded-xl border border-[#D99B13]/45 bg-[#030B1C] p-4 text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                      2. Send Payment to DWAYZ {selectedMerchant.display_name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#CBD5E1]">
                      Account Name:{' '}
                      <strong className="text-white">
                        {selectedMerchant.merchant_account_name}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(selectedMerchant.merchant_code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4BE2C]/45 bg-[#07152B] px-2.5 py-1.5 text-[11px] font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-[#07152B] p-3">
                  <div>
                    <p className="text-[10px] text-[#94A3B8] uppercase">Merchant Code</p>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-[#F4BE2C]">
                      {selectedMerchant.merchant_code}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#94A3B8] uppercase">Amount to Pay</p>
                    <p className="mt-0.5 font-mono-tabular text-base font-bold text-white">
                      {formatPackagePriceUgx(targetPackage.price_ugx)}
                    </p>
                  </div>
                </div>

                {selectedMerchant.instructions && (
                  <p className="text-[11px] leading-relaxed text-[#CBD5E1]">
                    {selectedMerchant.instructions}
                  </p>
                )}
              </div>
            ) : null}

            {/* Submission Fields */}
            {selectedMerchant && (
              <div className="space-y-3 border-t border-[#07152B]/10 pt-3">
                <p className="font-semibold text-[#334155]">
                  3. Enter Your Mobile Money SMS Confirmation Details
                </p>

                <div>
                  <label htmlFor="manual-tx-id" className="block font-semibold text-[#334155]">
                    Mobile Money Transaction ID *
                  </label>
                  <input
                    id="manual-tx-id"
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => {
                      setTransactionId(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="e.g. 28491038472 or MP261205.1422.A81920"
                    className="mt-1 h-11 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] px-3 font-mono-tabular text-sm uppercase text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Copy the Transaction ID from your {selectedMerchant.display_name} confirmation
                    SMS. No screenshot upload is required.
                  </p>
                </div>

                <div>
                  <label htmlFor="manual-payer-phone" className="block font-semibold text-[#334155]">
                    Phone Number Used to Pay *
                  </label>
                  <div className="relative mt-1">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      id="manual-payer-phone"
                      type="tel"
                      required
                      value={payerPhone}
                      onChange={(e) => {
                        setPayerPhone(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="+256 77X XXX XXX or 07XX XXX XXX"
                      className="h-11 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] pr-3 pl-9 font-mono-tabular text-sm text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                    />
                  </div>
                  <div className="mt-1 text-[11px]">
                    {phoneInspection.valid ? (
                      <span className="font-semibold text-emerald-700">
                        Verified format: {phoneInspection.normalized}
                        {phoneInspection.inferredNetwork &&
                        phoneInspection.inferredNetwork !== selectedNetwork
                          ? ` (${phoneInspection.carrierLabel} number used on ${selectedMerchant.display_name} merchant)`
                          : ` (${phoneInspection.carrierLabel})`}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">
                        Accepted formats: +2567XXXXXXXX or 07XXXXXXXX
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="manual-learner-note" className="block font-semibold text-[#334155]">
                    Optional Note for Finance Team
                  </label>
                  <textarea
                    id="manual-learner-note"
                    rows={2}
                    value={learnerNote}
                    onChange={(e) => setLearnerNote(e.target.value)}
                    placeholder="Optional note (e.g. paid using spouse or business line)..."
                    className="mt-1 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] px-3 py-2 text-xs text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-[#07152B]/10 bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#D99B13]" />
              <span>
                An administrator verifies your incoming merchant payment before activating your
                package. You will receive an instant in-portal notification once verified.
              </span>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#07152B]/20 px-4 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedMerchant || !txValidation.valid || !phoneInspection.valid}
                className="inline-flex items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-45 cursor-pointer"
              >
                <span>Submit Payment Details</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {/* SUBMITTING */}
        {view === 'submitting' && (
          <div className="py-12 text-center space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#D99B13]" />
            <h3 className="font-display text-base font-bold text-[#030B1C]">
              Recording Your Payment Submission...
            </h3>
            <p className="text-xs text-[#475569]">
              Validating Transaction ID{' '}
              <span className="font-mono-tabular font-semibold text-[#030B1C]">
                {txValidation.normalized}
              </span>{' '}
              with the DWAYZ database.
            </p>
          </div>
        )}

        {/* RECEIPT / EXISTING SUBMISSION TRACKER */}
        {view === 'receipt' && (
          <div className="mt-4 space-y-4 text-xs">
            {receipt ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
                <div className="flex items-center gap-2 font-bold">
                  <Clock className="h-4 w-4 text-amber-700" />
                  <span>Payment Submitted — Pending Administrator Verification</span>
                </div>
                <p className="leading-relaxed">
                  We recorded your{' '}
                  <strong>{formatPaymentMethodLabel(receipt.payment_method)}</strong> submission
                  for <strong>{receipt.package_name}</strong>. Your package remains locked until an
                  administrator confirms the incoming merchant transfer.
                </p>
              </div>
            ) : inspectRecord?.verification_status === 'verified' ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2 text-emerald-950">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Payment Verified &amp; Package Active</span>
                </div>
                <p className="leading-relaxed">
                  Your <strong>{targetPackage.name}</strong> payment has been verified and your
                  curriculum &amp; exclusive chat room are unlocked.
                </p>
              </div>
            ) : inspectRecord?.verification_status === 'rejected' ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2 text-red-950"
              >
                <div className="flex items-center gap-2 font-bold text-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Payment Submission Rejected</span>
                </div>
                <p className="leading-relaxed">
                  {inspectRecord.rejection_reason ||
                    inspectRecord.verification_notes ||
                    'This transaction ID could not be matched to an incoming merchant transfer.'}
                </p>
              </div>
            ) : inspectRecord?.review_flagged ? (
              <div className="rounded-xl border border-orange-300 bg-orange-50 p-4 space-y-2 text-orange-950">
                <div className="flex items-center gap-2 font-bold text-orange-800">
                  <Flag className="h-4 w-4 shrink-0" />
                  <span>Flagged for Additional Finance Review</span>
                </div>
                <p className="leading-relaxed">
                  {inspectRecord.flagged_reason ||
                    inspectRecord.verification_notes ||
                    'An administrator is verifying additional details on your mobile money transaction.'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
                <div className="flex items-center gap-2 font-bold">
                  <Clock className="h-4 w-4 text-amber-700" />
                  <span>Pending Administrator Verification</span>
                </div>
                <p className="leading-relaxed">
                  Your submission is queued for DWAYZ Finance verification against the incoming
                  merchant statement.
                </p>
              </div>
            )}

            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-3.5 space-y-1.5 font-mono-tabular text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">DWAYZ Payment Ref</span>
                <span className="font-bold text-[#030B1C]">
                  {receipt?.payment_reference ?? inspectRecord?.merchant_reference ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Transaction ID</span>
                <span className="font-bold text-[#030B1C]">
                  {receipt?.transaction_id ?? inspectRecord?.external_reference ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Network</span>
                <span className="font-semibold text-[#030B1C]">
                  {formatPaymentMethodLabel(
                    receipt?.payment_method ?? inspectRecord?.payment_method ?? selectedNetwork
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Amount</span>
                <span className="font-bold text-[#030B1C]">
                  {formatPackagePriceUgx(
                    receipt?.amount_ugx ?? inspectRecord?.amount_ugx ?? targetPackage.price_ugx
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Status</span>
                <span className="font-bold uppercase text-[#D99B13]">
                  {receipt?.verification_status ?? inspectRecord?.verification_status ?? 'pending'}
                </span>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              {(receipt?.payment_record_id ||
                inspectRecord?.verification_status === 'pending') && (
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() =>
                    void handleCancelPending(
                      receipt?.payment_record_id ?? inspectRecord!.id
                    )
                  }
                  className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                >
                  {isCancelling ? 'Cancelling...' : 'Cancel Pending Payment'}
                </button>
              )}

              <div className="ml-auto flex flex-wrap items-center gap-2">
                {inspectRecord?.verification_status === 'rejected' && (
                  <button
                    type="button"
                    onClick={() => {
                      setReceipt(null);
                      setErrorMessage(null);
                      setView('submit');
                    }}
                    className="rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    Resubmit Payment
                  </button>
                )}

                {inspectRecord?.verification_status === 'verified' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPackageChat();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    <MessagesSquare className="h-3.5 w-3.5" />
                    <span>Open Package Chat</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
