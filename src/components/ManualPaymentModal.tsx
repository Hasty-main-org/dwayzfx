import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Flag,
  Loader2,
  MessagesSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  cancelOwnPendingPayment,
  extractMobileMoneySmsDetails,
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

type ModalView =
  | 'choose_network'
  | 'pay_merchant'
  | 'confirm_details'
  | 'submitting'
  | 'receipt';

interface ManualPaymentModalProps {
  targetPackage: MembershipPackageRow | null;
  activePackageName: string | null;
  merchantSettings: PaymentMerchantSettingRow[];
  existingPayment?: PaymentRecordRow | null;
  defaultPayerPhone?: string | null;
  onClose: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onOpenPackageChat: () => void;
}

const NETWORK_ORDER: ManualMobileMoneyNetwork[] = ['mtn_momo', 'airtel_money'];

const STEP_LABELS: { view: 'choose_network' | 'pay_merchant' | 'confirm_details'; label: string }[] = [
  { view: 'choose_network', label: '1. Network' },
  { view: 'pay_merchant', label: '2. Pay Code' },
  { view: 'confirm_details', label: '3. Confirm' },
];

export const ManualPaymentModal: React.FC<ManualPaymentModalProps> = ({
  targetPackage,
  activePackageName,
  merchantSettings,
  existingPayment,
  defaultPayerPhone,
  onClose,
  onRefreshWorkspace,
  onOpenPackageChat,
}) => {
  const [view, setView] = useState<ModalView>('choose_network');
  const [selectedNetwork, setSelectedNetwork] = useState<ManualMobileMoneyNetwork>('mtn_momo');
  const [transactionId, setTransactionId] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [learnerNote, setLearnerNote] = useState('');
  const [smsPasteText, setSmsPasteText] = useState('');
  const [showSmsPasteBox, setShowSmsPasteBox] = useState(false);
  const [autoDetectStatus, setAutoDetectStatus] = useState<{
    type: 'success' | 'info';
    message: string;
  } | null>(null);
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
      setTransactionId('');
      setPayerPhone('');
      setLearnerNote('');
      setSmsPasteText('');
      setShowSmsPasteBox(false);
      setAutoDetectStatus(null);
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
      setTransactionId('');
      setLearnerNote('');
      setSmsPasteText('');
      setShowSmsPasteBox(false);
      setAutoDetectStatus(null);
      setErrorMessage(null);
      setReceipt(null);
      setCopiedCode(false);
      setView('receipt');
      return;
    }

    setSelectedNetwork(firstEnabled);
    setTransactionId('');
    setPayerPhone(defaultPayerPhone || '');
    setLearnerNote('');
    setSmsPasteText('');
    setShowSmsPasteBox(false);
    setAutoDetectStatus(null);
    setErrorMessage(null);
    setReceipt(null);
    setCopiedCode(false);
    setView('choose_network');
  }, [targetPackage, existingPayment, activeMerchants, defaultPayerPhone]);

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
      window.setTimeout(() => setCopiedCode(false), 3000);
    } catch {
      setCopiedCode(false);
    }
  };

  const applyExtractedSmsText = (rawText: string): boolean => {
    const trimmed = rawText.trim();
    if (!trimmed) return false;

    const extracted = extractMobileMoneySmsDetails(
      trimmed,
      selectedMerchant?.merchant_code
    );

    const detectedParts: string[] = [];
    if (extracted.transactionId) {
      setTransactionId(extracted.transactionId);
      detectedParts.push(`Transaction ID (${extracted.transactionId})`);
    }
    if (extracted.payerPhone) {
      setPayerPhone(extracted.payerPhone);
      detectedParts.push(`Phone (${extracted.payerPhone})`);
    }

    if (detectedParts.length > 0) {
      setErrorMessage(null);
      setAutoDetectStatus({
        type: 'success',
        message: `Auto-filled ${detectedParts.join(' & ')} from your confirmation SMS.`,
      });
      return true;
    }

    setAutoDetectStatus({
      type: 'info',
      message:
        'Could not spot a Transaction ID or UG phone number in that text. Enter them directly below.',
    });
    return false;
  };

  const handlePasteFromClipboard = async () => {
    setErrorMessage(null);
    if (!navigator.clipboard?.readText) {
      setShowSmsPasteBox(true);
      setAutoDetectStatus({
        type: 'info',
        message:
          'Clipboard access is restricted here. Paste your MTN/Airtel SMS into the box below to auto-fill.',
      });
      return;
    }

    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setShowSmsPasteBox(true);
        setAutoDetectStatus({
          type: 'info',
          message:
            'Your clipboard is empty. Copy your confirmation SMS first, or paste it into the box below.',
        });
        return;
      }

      if (
        selectedMerchant &&
        clipText.trim() === selectedMerchant.merchant_code.trim()
      ) {
        setShowSmsPasteBox(true);
        setAutoDetectStatus({
          type: 'info',
          message:
            'Your clipboard still holds the merchant code. Copy the confirmation SMS from MTN/Airtel, then paste it here.',
        });
        return;
      }

      setSmsPasteText(clipText);
      const found = applyExtractedSmsText(clipText);
      if (!found) {
        setShowSmsPasteBox(true);
      }
    } catch {
      setShowSmsPasteBox(true);
      setAutoDetectStatus({
        type: 'info',
        message:
          'Browser blocked clipboard read. Paste your confirmation SMS into the box below to auto-fill.',
      });
    }
  };

  const handleTransactionInputChange = (val: string) => {
    if (errorMessage) setErrorMessage(null);
    // If learner pastes an entire confirmation SMS directly into the TX ID field, auto-extract both fields
    if (/\s/.test(val.trim()) && val.trim().length > 20) {
      const extracted = extractMobileMoneySmsDetails(
        val,
        selectedMerchant?.merchant_code
      );
      if (extracted.transactionId) {
        setTransactionId(extracted.transactionId);
        if (extracted.payerPhone) {
          setPayerPhone(extracted.payerPhone);
        }
        setAutoDetectStatus({
          type: 'success',
          message: extracted.payerPhone
            ? `Extracted Transaction ID (${extracted.transactionId}) & Phone (${extracted.payerPhone}).`
            : `Extracted Transaction ID (${extracted.transactionId}) from pasted text.`,
        });
        return;
      }
    }
    setTransactionId(val);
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

  const txPlaceholder =
    selectedNetwork === 'airtel_money'
      ? 'e.g. MP261205.1422.A81920'
      : 'e.g. 28491038472';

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
              Mobile Money Payment · UGX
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
                Choose your mobile money network
              </p>
              <p className="text-[#475569]">
                Select MTN Mobile Money or Airtel Money to view DWAYZ&apos;s merchant pay code.
              </p>
            </div>

            {activePackageName && (
              <div className="rounded-xl border border-[#07152B]/10 bg-[#F8FAFC] p-3 text-[11px] text-[#475569]">
                Once verified by an administrator, your active package will switch from{' '}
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
                  MTN and Airtel merchant codes have not yet been published by the administrator.
                  Please contact DWAYZ support or check back shortly.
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
                        setAutoDetectStatus(null);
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
                              ? 'Pay directly via merchant code'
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
                Send {formatPackagePriceUgx(targetPackage.price_ugx)} on {selectedMerchant.display_name}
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
                  Merchant code copied. Pay on your phone, then continue to confirm your SMS
                  details.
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

        {/* STEP 3: AUTO-DETECT / CONFIRM SMS TRANSACTION ID & PHONE */}
        {view === 'confirm_details' && selectedMerchant && (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4 text-xs">
            {/* Smart SMS Auto-Fill Bar */}
            <div className="rounded-xl border border-[#D99B13]/35 bg-[#FFFBEB]/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[#030B1C]">
                  <Sparkles className="h-3.5 w-3.5 text-[#D99B13]" />
                  <span>Auto-Fill From Confirmation SMS</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-3 py-1.5 text-[11px] font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste &amp; Detect SMS</span>
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-[#475569]">
                For phone privacy, browsers cannot read your SMS inbox silently. Copy your{' '}
                {selectedMerchant.display_name} SMS and tap{' '}
                <strong className="text-[#030B1C]">Paste &amp; Detect SMS</strong> (or paste it
                directly into the Transaction ID field) to auto-fill your Transaction ID and phone
                number.
              </p>

              {!showSmsPasteBox ? (
                <button
                  type="button"
                  onClick={() => setShowSmsPasteBox(true)}
                  className="text-[11px] font-semibold text-[#9A6700] underline decoration-[#D99B13]/50 underline-offset-2 hover:text-[#030B1C] cursor-pointer"
                >
                  Or paste full SMS text manually
                </button>
              ) : (
                <textarea
                  rows={2}
                  value={smsPasteText}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSmsPasteText(nextVal);
                    if (nextVal.trim().length >= 6) {
                      applyExtractedSmsText(nextVal);
                    }
                  }}
                  placeholder={`Paste your ${selectedMerchant.display_name} confirmation SMS here...`}
                  className="w-full rounded-lg border border-[#07152B]/20 bg-white px-3 py-2 text-[11px] text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                />
              )}

              {autoDetectStatus && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                    autoDetectStatus.type === 'success'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-amber-300 bg-white text-amber-950'
                  }`}
                >
                  {autoDetectStatus.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  )}
                  <span>{autoDetectStatus.message}</span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="manual-tx-id" className="block font-semibold text-[#334155]">
                Mobile Money Transaction ID *
              </label>
              <input
                id="manual-tx-id"
                type="text"
                required
                value={transactionId}
                onChange={(e) => handleTransactionInputChange(e.target.value)}
                placeholder={txPlaceholder}
                className="mt-1 h-11 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] px-3 font-mono-tabular text-sm uppercase text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
              />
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
                    Verified format: {phoneInspection.normalized} ({phoneInspection.carrierLabel})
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
                An administrator verifies your incoming {selectedMerchant.display_name} payment
                before unlocking your package.
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={() => setView('pay_merchant')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#07152B]/20 px-3.5 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Code</span>
              </button>
              <button
                type="submit"
                disabled={!selectedMerchant || !txValidation.valid || !phoneInspection.valid}
                className="inline-flex items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2.5 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-45 cursor-pointer"
              >
                <span>Submit Payment</span>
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

