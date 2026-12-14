import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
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
  PaymentMerchantSettingRow,
  PaymentRecordRow,
  submitManualMobileMoneyPayment,
  SubmitManualPaymentResult,
} from '../services/membershipService';

type ModalView =
  | 'choose_network'
  | 'pay_merchant'
  | 'confirm_details'
  | 'submitting'
  | 'receipt';

export interface ManualFallbackNotice {
  title?: string;
  message: string;
  initialNetwork?: ManualMobileMoneyNetwork;
  sourcePaymentRecordId?: string | null;
}

interface ManualPaymentModalProps {
  targetPackage: MembershipPackageRow | null;
  activePackageName: string | null;
  merchantSettings: PaymentMerchantSettingRow[];
  existingPayment?: PaymentRecordRow | null;
  defaultPayerPhone?: string | null;
  fallbackNotice?: ManualFallbackNotice | null;
  onClose: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onOpenPackageChat: () => void;
}

const NETWORK_ORDER: ManualMobileMoneyNetwork[] = ['mtn_momo', 'airtel_money'];

const STEP_LABELS: {
  view: 'choose_network' | 'pay_merchant' | 'confirm_details';
  label: string;
}[] = [
  { view: 'choose_network', label: '1. Network' },
  { view: 'pay_merchant', label: '2. Pay Code' },
  { view: 'confirm_details', label: '3. Phone' },
];

export const ManualPaymentModal: React.FC<ManualPaymentModalProps> = ({
  targetPackage,
  activePackageName,
  merchantSettings,
  existingPayment,
  defaultPayerPhone,
  fallbackNotice,
  onClose,
  onRefreshWorkspace,
  onOpenPackageChat,
}) => {
  const [view, setView] = useState<ModalView>('choose_network');
  const [selectedNetwork, setSelectedNetwork] =
    useState<ManualMobileMoneyNetwork>('mtn_momo');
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
      setView('choose_network');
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
      setPayerPhone(existingPayment.payer_phone || defaultPayerPhone || '');
      setLearnerNote('');
      setErrorMessage(null);
      setReceipt(null);
      setCopiedCode(false);
      setView('receipt');
      return;
    }

    const preferredFallbackNetwork =
      fallbackNotice?.initialNetwork &&
      activeMerchantMap.has(fallbackNotice.initialNetwork)
        ? fallbackNotice.initialNetwork
        : null;
    const initialNet = preferredFallbackNetwork ?? firstEnabled;

    setSelectedNetwork(initialNet);
    setPayerPhone(defaultPayerPhone || '');
    setLearnerNote('');
    setErrorMessage(null);
    setReceipt(null);
    setCopiedCode(false);
    setView(
      fallbackNotice && activeMerchantMap.has(initialNet)
        ? 'pay_merchant'
        : 'choose_network'
    );
  }, [
    targetPackage,
    existingPayment,
    activeMerchants,
    activeMerchantMap,
    defaultPayerPhone,
    fallbackNotice,
  ]);

  const selectedMerchant = activeMerchantMap.get(selectedNetwork) ?? null;
  const phoneInspection = useMemo(
    () => inspectUgandaPhoneInput(payerPhone),
    [payerPhone]
  );

  const networkMismatchHint = useMemo(() => {
    if (!phoneInspection.valid || !phoneInspection.inferredNetwork) return null;
    if (phoneInspection.inferredNetwork !== selectedNetwork) {
      const detectedLabel =
        phoneInspection.inferredNetwork === 'mtn_momo'
          ? 'MTN Uganda (077/078/076)'
          : 'Airtel Uganda (070/075/074)';
      return `Note: This number normally belongs to ${detectedLabel}. Confirm you selected the matching merchant network unless this SIM was ported.`;
    }
    return null;
  }, [phoneInspection, selectedNetwork]);

  if (!targetPackage) return null;

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 3000);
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
    if (!phoneInspection.valid) {
      setErrorMessage(
        phoneInspection.error ||
          'Enter the Ugandan phone number used to make payment (e.g. 077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX).'
      );
      return;
    }

    setErrorMessage(null);
    setView('submitting');

    try {
      const submitted = await submitManualMobileMoneyPayment({
        packageId: targetPackage.id,
        paymentMethod: selectedNetwork,
        payerPhone: phoneInspection.normalized,
        learnerNote,
        fallbackSourcePaymentId: fallbackNotice?.sourcePaymentRecordId ?? null,
      });
      setReceipt(submitted);
      setView('receipt');
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to submit payment confirmation. Please verify your phone number and try again.'
      );
      setView('confirm_details');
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
  const isSteppedFlow =
    view === 'choose_network' ||
    view === 'pay_merchant' ||
    view === 'confirm_details';
  const currentStepIndex = STEP_LABELS.findIndex((s) => s.view === view);

  const displayedRef =
    receipt?.payment_reference ??
    inspectRecord?.merchant_reference ??
    inspectRecord?.external_reference ??
    '—';
  const displayedPhone =
    receipt?.payer_phone ?? inspectRecord?.payer_phone ?? '—';
  const displayedCarrierRef =
    inspectRecord?.external_reference &&
    inspectRecord.merchant_reference &&
    inspectRecord.external_reference !== inspectRecord.merchant_reference
      ? inspectRecord.external_reference
      : null;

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
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#07152B]/20 bg-white p-6 text-[#030B1C] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#D99B13] uppercase">
              Manual Merchant Payment · UGX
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

        {/* Clean fallback transition notice (zero technical errors/codes) */}
        {fallbackNotice && isSteppedFlow && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-[#D99B13]/45 bg-[#FEF9EC] p-3.5 text-xs text-[#030B1C] space-y-1"
          >
            <p className="font-bold text-[#030B1C]">
              {fallbackNotice.title || 'Complete Your Payment'}
            </p>
            <p className="leading-relaxed text-[#475569]">
              {fallbackNotice.message}
            </p>
          </div>
        )}

        {/* Concise 3-step indicator */}
        {isSteppedFlow && (
          <div className="mt-4 grid grid-cols-3 gap-2 text-[11px] font-semibold">
            {STEP_LABELS.map((step, idx) => {
              const isCurrent = step.view === view;
              const isCompleted = currentStepIndex > idx;
              return (
                <div
                  key={step.view}
                  className={`rounded-lg border px-2.5 py-1.5 text-center transition-colors ${
                    isCurrent
                      ? 'border-[#D99B13] bg-[#030B1C] text-[#F4BE2C]'
                      : isCompleted
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-[#07152B]/10 bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  {step.label}
                </div>
              );
            })}
          </div>
        )}

        {/* STEP 1: CHOOSE PAYMENT OPTION (MTN OR AIRTEL) */}
        {view === 'choose_network' && (
          <div className="mt-5 space-y-4 text-xs">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#030B1C]">
                Choose Mobile Money Network
              </p>
              <p className="text-[#475569]">
                Select MTN MoMo or Airtel Money to view the official DWAYZ merchant code.
              </p>
            </div>

            {activePackageName && (
              <div className="rounded-xl border border-[#07152B]/10 bg-[#F8FAFC] p-3 text-[11px] text-[#475569]">
                Once verified, your active package upgrades from{' '}
                <strong className="text-[#030B1C]">{activePackageName}</strong> to{' '}
                <strong className="text-[#030B1C]">{targetPackage.name}</strong>.
              </div>
            )}

            {activeMerchants.length === 0 ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Merchant codes are not published yet. Contact DWAYZ support or check back soon.
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {NETWORK_ORDER.map((net) => {
                  const setting = activeMerchantMap.get(net);
                  const label = net === 'mtn_momo' ? 'MTN Mobile Money' : 'Airtel Money';

                  return (
                    <button
                      key={net}
                      type="button"
                      disabled={!setting}
                      onClick={() => {
                        if (!setting) return;
                        setSelectedNetwork(net);
                        setCopiedCode(false);
                        setErrorMessage(null);
                        setView('pay_merchant');
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition-all ${
                        !setting
                          ? 'border-[#07152B]/10 bg-[#F8FAFC] text-[#94A3B8] opacity-65 cursor-not-allowed'
                          : 'border-[#07152B]/15 bg-[#F8FAFC] text-[#030B1C] hover:border-[#D99B13] hover:bg-[#030B1C] hover:text-white group cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#030B1C] text-[#F4BE2C] group-hover:bg-[#F4BE2C] group-hover:text-[#030B1C]">
                          <Smartphone className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-bold">{setting?.display_name ?? label}</p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] group-hover:text-[#CBD5E1]">
                            {setting
                              ? 'Pay via merchant code, then confirm phone number'
                              : 'Currently unavailable'}
                          </p>
                        </div>
                      </div>
                      {setting ? (
                        <ArrowRight className="h-4 w-4 text-[#D99B13] group-hover:text-[#F4BE2C]" />
                      ) : (
                        <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          Unavailable
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#07152B]/20 px-4 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: MERCHANT CODE & PAYMENT INSTRUCTIONS */}
        {view === 'pay_merchant' && selectedMerchant && (
          <div className="mt-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#030B1C]">
                Pay {formatPackagePriceUgx(targetPackage.price_ugx)} on{' '}
                {selectedMerchant.display_name}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCopiedCode(false);
                  setView('choose_network');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D99B13] hover:text-[#030B1C] cursor-pointer"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Switch</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#D99B13]/45 bg-[#030B1C] p-4 text-white space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                    Official Merchant Account
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white">
                    {selectedMerchant.merchant_account_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(selectedMerchant.merchant_code)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4BE2C]/50 bg-[#07152B] px-3 py-1.5 text-[11px] font-semibold text-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C] cursor-pointer"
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
                  <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#F4BE2C]">
                    {selectedMerchant.merchant_code}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#94A3B8] uppercase">Exact Amount</p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-bold text-white">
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

            {copiedCode && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Code copied. Send the payment on your phone, then enter the phone number used to
                  pay next.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={() => setView('choose_network')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#07152B]/20 px-3.5 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setView('confirm_details');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2.5 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
              >
                <span>I&apos;ve Sent the Payment</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: PHONE NUMBER USED TO MAKE PAYMENT */}
        {view === 'confirm_details' && selectedMerchant && (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4 text-xs">
            <div className="rounded-xl border border-[#07152B]/10 bg-[#F8FAFC] p-3.5 text-[11px] leading-relaxed text-[#475569]">
              <p className="font-bold text-[#030B1C]">Confirm Payment Phone Number</p>
              <p className="mt-1">
                Enter the {selectedMerchant.display_name} phone number you used to send{' '}
                <strong className="font-mono-tabular text-[#030B1C]">
                  {formatPackagePriceUgx(targetPackage.price_ugx)}
                </strong>{' '}
                to merchant code{' '}
                <strong className="font-mono-tabular text-[#030B1C]">
                  {selectedMerchant.merchant_code}
                </strong>
                . No SMS message or transaction ID entry is needed.
              </p>
            </div>

            <div>
              <label htmlFor="manual-payer-phone" className="block font-semibold text-[#334155]">
                Phone number used to make payment *
              </label>
              <div className="relative mt-1.5">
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
                  placeholder="077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX"
                  className="h-11 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] pr-3 pl-9 font-mono-tabular text-sm text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                />
              </div>
              <div className="mt-1.5 text-[11px]">
                {phoneInspection.valid ? (
                  <span className="font-semibold text-emerald-700">
                    Normalized number: {phoneInspection.normalized} ({phoneInspection.carrierLabel})
                  </span>
                ) : (
                  <span className="text-[#64748B]">
                    Accepted Ugandan formats: 077XXXXXXX, 25677XXXXXXX, or +25677XXXXXXX
                  </span>
                )}
              </div>

              {networkMismatchHint && (
                <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                  {networkMismatchHint}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="manual-learner-note" className="block font-semibold text-[#334155]">
                Optional Note for Finance Team
              </label>
              <input
                id="manual-learner-note"
                type="text"
                value={learnerNote}
                onChange={(e) => setLearnerNote(e.target.value)}
                placeholder="e.g. Paid using business or family line"
                className="mt-1 h-10 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] px-3 text-xs text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
              />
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

            <div className="flex items-center gap-2 rounded-lg border border-[#07152B]/10 bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#D99B13]" />
              <span>
                Your submission remains pending until an administrator matches this phone number
                against incoming {selectedMerchant.display_name} merchant records.
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={() => setView('pay_merchant')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#07152B]/20 px-3.5 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={!selectedMerchant || !phoneInspection.valid}
                className="inline-flex items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2.5 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-45 cursor-pointer"
              >
                <span>Submit Payment Confirmation</span>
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
              Submitting Confirmation...
            </h3>
            <p className="text-xs text-[#475569]">
              Recording confirmation for{' '}
              <span className="font-mono-tabular font-semibold text-[#030B1C]">
                {phoneInspection.normalized}
              </span>
              .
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
                  <span>Submitted — Pending Verification</span>
                </div>
                <p className="leading-relaxed">
                  Recorded your <strong>{formatPaymentMethodLabel(receipt.payment_method)}</strong>{' '}
                  payment confirmation for <strong>{receipt.package_name}</strong>. Access unlocks
                  once an administrator verifies incoming funds.
                </p>
              </div>
            ) : inspectRecord?.verification_status === 'verified' ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2 text-emerald-950">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Verified &amp; Active</span>
                </div>
                <p className="leading-relaxed">
                  Your <strong>{targetPackage.name}</strong> lessons and member chat are unlocked.
                </p>
              </div>
            ) : inspectRecord?.verification_status === 'rejected' ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2 text-red-950"
              >
                <div className="flex items-center gap-2 font-bold text-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Payment Rejected</span>
                </div>
                <p className="leading-relaxed">
                  {inspectRecord.rejection_reason ||
                    inspectRecord.verification_notes ||
                    'Incoming merchant transfer could not be matched to this payment phone number.'}
                </p>
              </div>
            ) : inspectRecord?.review_flagged ? (
              <div className="rounded-xl border border-orange-300 bg-orange-50 p-4 space-y-2 text-orange-950">
                <div className="flex items-center gap-2 font-bold text-orange-800">
                  <Flag className="h-4 w-4 shrink-0" />
                  <span>Under Finance Review</span>
                </div>
                <p className="leading-relaxed">
                  {inspectRecord.flagged_reason ||
                    inspectRecord.verification_notes ||
                    'An administrator is reviewing your payment details.'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
                <div className="flex items-center gap-2 font-bold">
                  <Clock className="h-4 w-4 text-amber-700" />
                  <span>Pending Verification</span>
                </div>
                <p className="leading-relaxed">
                  Queued for verification against the incoming merchant statement.
                </p>
              </div>
            )}

            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-3.5 space-y-1.5 font-mono-tabular text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">DWAYZ Payment Ref</span>
                <span className="font-bold text-[#030B1C]">{displayedRef}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Payment Phone Number</span>
                <span className="font-bold text-[#030B1C]">{displayedPhone}</span>
              </div>
              {displayedCarrierRef && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Merchant Receipt Ref</span>
                  <span className="font-semibold text-[#030B1C]">{displayedCarrierRef}</span>
                </div>
              )}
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
                      setView('choose_network');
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
