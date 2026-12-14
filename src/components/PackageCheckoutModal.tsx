import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MessagesSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  cancelOwnPendingPayment,
  checkLworxPayPaymentStatus,
  formatPackagePriceUgx,
  formatPaymentMethodLabel,
  initiateLworxPayPayment,
  inspectUgandaPhoneInput,
  ManualMobileMoneyNetwork,
  MembershipPackageRow,
  PaymentMerchantSettingRow,
  PaymentRecordRow,
  PaymentVerificationStatus,
  SAFE_LWORXPAY_FALLBACK_MESSAGE,
  SAFE_LWORXPAY_FALLBACK_TITLE,
} from '../services/membershipService';
import { ManualFallbackNotice, ManualPaymentModal } from './ManualPaymentModal';

type CheckoutMode = 'automated' | 'manual';

type AutomatedStage =
  | 'form'
  | 'initiating'
  | 'pending_prompt'
  | 'cancelled_offer_fallback'
  | 'verified'
  | 'terminal_error';

interface ActiveAutomatedState {
  paymentRecordId: string;
  paymentMethod: ManualMobileMoneyNetwork;
  payerPhone: string;
  amountUgx: number;
  verificationStatus: PaymentVerificationStatus;
  providerStatus: string;
}

interface PackageCheckoutModalProps {
  targetPackage: MembershipPackageRow | null;
  activePackageName: string | null;
  merchantSettings: PaymentMerchantSettingRow[];
  existingPayment?: PaymentRecordRow | null;
  defaultPayerPhone?: string | null;
  onClose: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onOpenPackageChat: () => void;
}

const POLL_INTERVAL_MS = 3500;
const MAX_AUTO_POLLS = 60;

export const PackageCheckoutModal: React.FC<PackageCheckoutModalProps> = ({
  targetPackage,
  activePackageName,
  merchantSettings,
  existingPayment,
  defaultPayerPhone,
  onClose,
  onRefreshWorkspace,
  onOpenPackageChat,
}) => {
  const [mode, setMode] = useState<CheckoutMode>('automated');
  const [stage, setStage] = useState<AutomatedStage>('form');
  const [selectedNetwork, setSelectedNetwork] =
    useState<ManualMobileMoneyNetwork>('mtn_momo');
  const [phoneInput, setPhoneInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [automatedState, setAutomatedState] = useState<ActiveAutomatedState | null>(
    null
  );
  const [fallbackNotice, setFallbackNotice] = useState<ManualFallbackNotice | null>(
    null
  );
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const pollCountRef = useRef(0);

  const hasActiveManualMerchant = useMemo(
    () =>
      merchantSettings.some(
        (m) => m.is_active && m.merchant_code.trim().length >= 3
      ),
    [merchantSettings]
  );

  const activateManualFallback = useCallback(
    (options: {
      sourcePaymentRecordId?: string | null;
      network?: ManualMobileMoneyNetwork;
      title?: string | null;
      message?: string | null;
    }) => {
      setFallbackNotice({
        title: options.title || SAFE_LWORXPAY_FALLBACK_TITLE,
        message: options.message || SAFE_LWORXPAY_FALLBACK_MESSAGE,
        initialNetwork: options.network ?? selectedNetwork,
        sourcePaymentRecordId: options.sourcePaymentRecordId ?? null,
      });
      setFormError(null);
      setMode('manual');
    },
    [selectedNetwork]
  );

  // Sync modal state whenever targetPackage or existingPayment changes
  useEffect(() => {
    if (!targetPackage) {
      setMode('automated');
      setStage('form');
      setFormError(null);
      setAutomatedState(null);
      setFallbackNotice(null);
      setIsCheckingStatus(false);
      setIsCancelling(false);
      setLastCheckedAt(null);
      setPollCount(0);
      pollCountRef.current = 0;
      return;
    }

    const prefillPhone =
      existingPayment?.payer_phone || defaultPayerPhone || '';
    setPhoneInput(prefillPhone);
    setFormError(null);
    setFallbackNotice(null);
    setPollCount(0);
    pollCountRef.current = 0;

    if (existingPayment) {
      if (existingPayment.provider === 'lworxpay') {
        const net: ManualMobileMoneyNetwork =
          existingPayment.payment_method === 'airtel_money'
            ? 'airtel_money'
            : 'mtn_momo';
        setSelectedNetwork(net);

        setAutomatedState({
          paymentRecordId: existingPayment.id,
          paymentMethod: net,
          payerPhone: existingPayment.payer_phone || prefillPhone,
          amountUgx: existingPayment.amount_ugx,
          verificationStatus: existingPayment.verification_status,
          providerStatus: existingPayment.provider_status || 'pending',
        });

        if (existingPayment.verification_status === 'verified') {
          setMode('automated');
          setStage('verified');
        } else if (existingPayment.verification_status === 'pending') {
          setMode('automated');
          setStage('pending_prompt');
        } else if (existingPayment.verification_status === 'failed') {
          // Automatically switch failed automated payment to manual merchant code
          setFallbackNotice({
            title: SAFE_LWORXPAY_FALLBACK_TITLE,
            message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
            initialNetwork: net,
            sourcePaymentRecordId: existingPayment.id,
          });
          setMode('manual');
        } else if (existingPayment.verification_status === 'cancelled') {
          setFallbackNotice({
            title: SAFE_LWORXPAY_FALLBACK_TITLE,
            message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
            initialNetwork: net,
            sourcePaymentRecordId: existingPayment.id,
          });
          setMode('automated');
          setStage('cancelled_offer_fallback');
        } else {
          setMode('automated');
          setStage('terminal_error');
        }
        return;
      }

      // Existing manual payment inspection or rejected manual resubmission
      setMode('manual');
      return;
    }

    setMode('automated');
    setStage('form');
    setAutomatedState(null);
    setSelectedNetwork('mtn_momo');
  }, [targetPackage, existingPayment, defaultPayerPhone]);

  const phoneInspection = useMemo(
    () => inspectUgandaPhoneInput(phoneInput),
    [phoneInput]
  );

  const networkMismatchWarning = useMemo(() => {
    if (!phoneInspection.valid || !phoneInspection.inferredNetwork) return null;
    if (phoneInspection.inferredNetwork !== selectedNetwork) {
      const detectedLabel =
        phoneInspection.inferredNetwork === 'mtn_momo'
          ? 'MTN Uganda (077/078/076/039)'
          : 'Airtel Uganda (070/075/074)';
      return `Note: This number typically belongs to ${detectedLabel}. Confirm you selected the right mobile money network unless this line was ported.`;
    }
    return null;
  }, [phoneInspection, selectedNetwork]);

  const handlePollStatus = useCallback(
    async (silent = false) => {
      if (!automatedState?.paymentRecordId || isCheckingStatus) return;
      if (!silent) {
        setIsCheckingStatus(true);
      }
      try {
        const res = await checkLworxPayPaymentStatus(
          automatedState.paymentRecordId
        );
        const pay = res.payment;
        setLastCheckedAt(new Date());

        setAutomatedState((prev) =>
          prev
            ? {
                ...prev,
                verificationStatus: pay.verification_status,
                providerStatus: pay.provider_status,
              }
            : null
        );

        if (pay.verification_status === 'verified') {
          await onRefreshWorkspace();
          setStage('verified');
        } else if (pay.verification_status === 'failed') {
          await onRefreshWorkspace().catch(() => undefined);
          activateManualFallback({
            sourcePaymentRecordId: pay.id,
            network: automatedState.paymentMethod,
            title: res.safe_title,
            message: res.safe_message,
          });
        } else if (pay.verification_status === 'cancelled') {
          await onRefreshWorkspace().catch(() => undefined);
          setFallbackNotice({
            title: res.safe_title || SAFE_LWORXPAY_FALLBACK_TITLE,
            message: res.safe_message || SAFE_LWORXPAY_FALLBACK_MESSAGE,
            initialNetwork: automatedState.paymentMethod,
            sourcePaymentRecordId: pay.id,
          });
          setFormError(null);
          setStage('cancelled_offer_fallback');
        } else if (
          pay.verification_status === 'rejected' ||
          pay.verification_status === 'reversed'
        ) {
          await onRefreshWorkspace();
          setStage('terminal_error');
        }
        // When verification_status is 'pending' (or uncertain), remain on pending_prompt
        // without creating any duplicate payment request or triggering premature fallback.
      } catch (err) {
        if (!silent) {
          setFormError(
            err instanceof Error
              ? err.message
              : 'Unable to confirm status right now. Your payment check will retry shortly.'
          );
        }
      } finally {
        if (!silent) {
          setIsCheckingStatus(false);
        }
      }
    },
    [
      automatedState?.paymentRecordId,
      automatedState?.paymentMethod,
      isCheckingStatus,
      onRefreshWorkspace,
      activateManualFallback,
    ]
  );

  // Auto-poll LworxPay status while waiting for learner PIN confirmation
  useEffect(() => {
    if (
      !targetPackage ||
      mode !== 'automated' ||
      stage !== 'pending_prompt' ||
      !automatedState?.paymentRecordId
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      if (pollCountRef.current >= MAX_AUTO_POLLS) {
        window.clearInterval(timer);
        return;
      }
      pollCountRef.current += 1;
      setPollCount(pollCountRef.current);
      void handlePollStatus(true);
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [targetPackage, mode, stage, automatedState?.paymentRecordId, handlePollStatus]);

  // Escape key closes when not initiating
  useEffect(() => {
    if (!targetPackage || mode !== 'automated') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stage !== 'initiating' && !isCancelling) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [targetPackage, mode, stage, isCancelling, onClose]);

  if (!targetPackage) return null;

  // Delegate cleanly to the Manual Merchant Code & Phone Confirmation flow
  if (mode === 'manual') {
    return (
      <ManualPaymentModal
        targetPackage={targetPackage}
        activePackageName={activePackageName}
        merchantSettings={merchantSettings}
        existingPayment={
          existingPayment?.provider === 'manual' ? existingPayment : null
        }
        defaultPayerPhone={phoneInput || defaultPayerPhone}
        fallbackNotice={fallbackNotice}
        onClose={onClose}
        onRefreshWorkspace={onRefreshWorkspace}
        onOpenPackageChat={onOpenPackageChat}
      />
    );
  }

  const handleStartAutomatedPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stage === 'initiating') return;

    if (!phoneInspection.valid) {
      setFormError(
        phoneInspection.error ||
          'Enter the Ugandan MTN or Airtel mobile number that will approve the payment prompt.'
      );
      return;
    }

    setFormError(null);
    setFallbackNotice(null);
    setStage('initiating');
    pollCountRef.current = 0;
    setPollCount(0);

    try {
      const idempotencyKey = `lwx-${targetPackage.id.slice(0, 8)}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const res = await initiateLworxPayPayment({
        packageId: targetPackage.id,
        paymentMethod: selectedNetwork,
        phone: phoneInspection.normalized,
        idempotencyKey,
      });

      if (!res.ok) {
        // Definitive LworxPay initiation rejection (including HTTP 400):
        // Automatically switch current checkout to manual merchant-code payment
        await onRefreshWorkspace().catch(() => undefined);
        activateManualFallback({
          sourcePaymentRecordId: res.sourcePaymentRecordId,
          network: selectedNetwork,
          title: res.safeTitle,
          message: res.safeMessage,
        });
        return;
      }

      setAutomatedState({
        paymentRecordId: res.payment_record_id,
        paymentMethod: res.payment_method,
        payerPhone: res.payer_phone,
        amountUgx: res.amount_ugx,
        verificationStatus: res.verification_status,
        providerStatus: res.provider_status,
      });
      setLastCheckedAt(new Date());

      await onRefreshWorkspace();

      if (res.verification_status === 'verified') {
        setStage('verified');
      } else {
        setStage('pending_prompt');
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : '';
      const lowerMsg = rawMessage.toLowerCase();
      if (
        lowerMsg.includes('already holds an active membership') ||
        lowerMsg.includes('ugandan mobile money number')
      ) {
        setStage('form');
        setFormError(rawMessage);
        return;
      }

      // Any unexpected gateway initiation error automatically falls back cleanly
      activateManualFallback({
        network: selectedNetwork,
        title: SAFE_LWORXPAY_FALLBACK_TITLE,
        message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
      });
    }
  };

  const handleCancelCheckout = async () => {
    if (!automatedState?.paymentRecordId || isCancelling) return;
    setIsCancelling(true);
    setFormError(null);
    try {
      await cancelOwnPendingPayment(automatedState.paymentRecordId);
      await onRefreshWorkspace();
      setAutomatedState((prev) =>
        prev
          ? {
              ...prev,
              verificationStatus: 'cancelled',
              providerStatus: 'cancelled',
            }
          : null
      );
      setFallbackNotice({
        title: SAFE_LWORXPAY_FALLBACK_TITLE,
        message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
        initialNetwork: automatedState.paymentMethod,
        sourcePaymentRecordId: automatedState.paymentRecordId,
      });
      setStage('cancelled_offer_fallback');
    } catch {
      setFormError('Unable to cancel this pending payment right now.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSwitchToManualFallback = async () => {
    if (
      stage === 'pending_prompt' &&
      automatedState?.paymentRecordId &&
      automatedState.verificationStatus === 'pending' &&
      !isCancelling
    ) {
      setIsCancelling(true);
      try {
        await cancelOwnPendingPayment(automatedState.paymentRecordId);
        await onRefreshWorkspace();
      } catch {
        // Proceed to manual modal even if already settled/closed
      } finally {
        setIsCancelling(false);
      }
    }
    setMode('manual');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lworxpay-checkout-title"
      onClick={() => {
        if (stage !== 'initiating' && !isCancelling) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#F4BE2C]/35 bg-[#030B1C] p-6 text-white shadow-[0_24px_70px_-16px_rgba(0,0,0,0.9)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Instant Mobile Money Checkout</span>
            </p>
            <h2
              id="lworxpay-checkout-title"
              className="mt-1 font-display text-xl font-bold text-white"
            >
              {targetPackage.name}
            </h2>
            <p className="mt-1 font-mono-tabular text-sm font-bold text-[#F4BE2C]">
              {formatPackagePriceUgx(
                automatedState?.amountUgx ?? targetPackage.price_ugx
              )}
              {activePackageName && (
                <span className="ml-2 font-sans text-xs font-normal text-[#94A3B8]">
                  (Replaces {activePackageName})
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={stage === 'initiating' || isCancelling}
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white disabled:opacity-45 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* STAGE 1: NETWORK & PHONE FORM */}
        {(stage === 'form' || stage === 'initiating') && (
          <form onSubmit={(e) => void handleStartAutomatedPay(e)} className="mt-5 space-y-5">
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-4 text-xs leading-relaxed text-[#CBD5E1]">
              <p className="font-semibold text-white">
                How Instant Mobile Money Works
              </p>
              <p className="mt-1">
                Choose MTN or Airtel and enter your number. Approve the PIN prompt on your phone to
                unlock your package automatically.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#CBD5E1]">
                1. Select Network
              </p>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'mtn_momo' as ManualMobileMoneyNetwork,
                      title: 'MTN Mobile Money',
                      subtitle: 'Instant MoMo PIN Prompt',
                    },
                    {
                      id: 'airtel_money' as ManualMobileMoneyNetwork,
                      title: 'Airtel Money',
                      subtitle: 'Instant Airtel PIN Prompt',
                    },
                  ] as const
                ).map((net) => {
                  const active = selectedNetwork === net.id;
                  return (
                    <button
                      key={net.id}
                      type="button"
                      disabled={stage === 'initiating'}
                      onClick={() => {
                        setSelectedNetwork(net.id);
                        setFormError(null);
                      }}
                      className={`flex flex-col rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#F4BE2C] bg-[#0B1E3D]'
                          : 'border-white/12 bg-[#07152B] hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {net.title}
                        </span>
                        <Smartphone
                          className={`h-4 w-4 ${
                            active ? 'text-[#F4BE2C]' : 'text-[#94A3B8]'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="mt-1 text-[11px] text-[#94A3B8]">
                        {net.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="lworxpay-phone"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]"
              >
                <Phone className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                <span>2. Mobile Money Number *</span>
              </label>
              <input
                id="lworxpay-phone"
                type="tel"
                required
                disabled={stage === 'initiating'}
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setFormError(null);
                }}
                placeholder="+2567XXXXXXXX or 07XXXXXXXX"
                className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#07152B] px-3.5 font-mono-tabular text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
              />
              {phoneInspection.valid ? (
                <p className="mt-1.5 font-mono-tabular text-[11px] text-emerald-300">
                  Valid: {phoneInspection.normalized}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                  Ugandan MTN or Airtel number (+2567XXXXXXXX or 07XXXXXXXX).
                </p>
              )}

              {networkMismatchWarning && (
                <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-100">
                  {networkMismatchWarning}
                </p>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-400/35 bg-red-950/55 p-3.5 text-xs text-red-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={stage === 'initiating'}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] disabled:opacity-65 cursor-pointer"
            >
              {stage === 'initiating' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Sending PIN Prompt to {phoneInspection.normalized || 'Phone'}...</span>
                </>
              ) : (
                <>
                  <span>
                    Pay {formatPackagePriceUgx(targetPackage.price_ugx)} Instantly
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>

            <div className="border-t border-white/10 pt-4 text-center space-y-2">
              <p className="text-[11px] text-[#94A3B8]">
                Prefer paying manually via merchant code?
              </p>
              <button
                type="button"
                disabled={stage === 'initiating'}
                onClick={() => void handleSwitchToManualFallback()}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C] disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {hasActiveManualMerchant
                    ? 'Use Manual Merchant Code'
                    : 'Manual MTN / Airtel Option'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* STAGE 2: PENDING PIN PROMPT + LIVE STATUS POLLING */}
        {stage === 'pending_prompt' && automatedState && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-[#F4BE2C]/40 bg-[#07152B] p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4BE2C]/15 text-[#F4BE2C]">
                  <Clock className="h-5 w-5 animate-pulse" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Approve PIN Prompt
                  </h3>
                  <p className="text-xs text-[#CBD5E1]">
                    Check{' '}
                    <span className="font-mono-tabular font-semibold text-[#F4BE2C]">
                      {automatedState.payerPhone}
                    </span>{' '}
                    and enter your Mobile Money PIN.
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-2.5 border-t border-white/10 pt-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#94A3B8]">Network</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatPaymentMethodLabel(automatedState.paymentMethod)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#94A3B8]">Amount</dt>
                  <dd className="mt-0.5 font-mono-tabular font-bold text-[#F4BE2C]">
                    {formatPackagePriceUgx(automatedState.amountUgx)}
                  </dd>
                </div>
              </dl>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#030B1C] px-3 py-2 text-[11px] text-[#94A3B8]">
                <span>
                  {pollCount >= MAX_AUTO_POLLS
                    ? 'Auto-check paused — click Check Status if approved.'
                    : 'Waiting for payment confirmation...'}
                </span>
                {lastCheckedAt && (
                  <span className="font-mono-tabular shrink-0">
                    {lastCheckedAt.toLocaleTimeString()}
                  </span>
                )}
              </div>
            </div>

            {formError && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-950/45 p-3.5 text-xs text-amber-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={isCheckingStatus || isCancelling}
                onClick={() => void handlePollStatus(false)}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-55 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isCheckingStatus ? 'Checking...' : 'Check Status'}
                </span>
              </button>

              <button
                type="button"
                disabled={isCancelling || isCheckingStatus}
                onClick={() => void handleCancelCheckout()}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-red-400/35 bg-red-950/35 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                {isCancelling ? 'Cancelling...' : 'Cancel'}
              </button>
            </div>

            <button
              type="button"
              disabled={isCancelling}
              onClick={() => void handleSwitchToManualFallback()}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
            >
              <span>Switch to Manual Merchant Code</span>
            </button>
          </div>
        )}

        {/* STAGE 2B: CANCELLED -> CLEAN MERCHANT-CODE FALLBACK OFFER */}
        {stage === 'cancelled_offer_fallback' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-[#F4BE2C]/45 bg-[#07152B] p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4BE2C]/15 text-[#F4BE2C]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-white">
                    {fallbackNotice?.title || SAFE_LWORXPAY_FALLBACK_TITLE}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    {fallbackNotice?.message || SAFE_LWORXPAY_FALLBACK_MESSAGE}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Continue with Merchant Code</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutomatedState(null);
                  setFallbackNotice(null);
                  setFormError(null);
                  setStage('form');
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Try Instant Pay Again</span>
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: VERIFIED & UNLOCKED (CONFIRMED BY DB) */}
        {stage === 'verified' && automatedState && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Payment Verified · Unlocked
                  </h3>
                  <p className="text-xs text-emerald-100">
                    Your {targetPackage.name} membership is now active.
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-2.5 border-t border-white/10 pt-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#94A3B8]">Paid Amount</dt>
                  <dd className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
                    {formatPackagePriceUgx(automatedState.amountUgx)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#94A3B8]">Payment Channel</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatPaymentMethodLabel(automatedState.paymentMethod)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPackageChat();
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <MessagesSquare className="h-4 w-4" aria-hidden="true" />
                <span>Open Portal &amp; Chat</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/20 bg-[#07152B] px-4 py-2.5 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* STAGE 4: OTHER TERMINAL STATES (REVERSED / REJECTED — SANITIZED) */}
        {stage === 'terminal_error' && automatedState && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-red-400/40 bg-red-950/35 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <XCircle
                  className="mt-0.5 h-6 w-6 shrink-0 text-red-300"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">
                    {automatedState.verificationStatus === 'reversed'
                      ? 'Payment Reversed'
                      : SAFE_LWORXPAY_FALLBACK_TITLE}
                  </h3>
                  <p className="text-xs leading-relaxed text-red-100">
                    {automatedState.verificationStatus === 'reversed'
                      ? 'This payment was reversed and course access was revoked. You can complete your payment again below.'
                      : SAFE_LWORXPAY_FALLBACK_MESSAGE}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  activateManualFallback({
                    sourcePaymentRecordId: automatedState.paymentRecordId,
                    network: automatedState.paymentMethod,
                    title: SAFE_LWORXPAY_FALLBACK_TITLE,
                    message: SAFE_LWORXPAY_FALLBACK_MESSAGE,
                  });
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Use Manual Merchant Code</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutomatedState(null);
                  setFormError(null);
                  setStage('form');
                }}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Try Instant Pay Again</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
