import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MessagesSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  checkKawriePaymentStatus,
  formatPackagePriceUgx,
  initiateKawriePackagePayment,
  inspectUgandaPhoneInput,
  MembershipPackageRow,
  PaymentRecordRow,
} from '../services/membershipService';

type CheckoutStep =
  | 'enter-phone'
  | 'initiating'
  | 'pending'
  | 'timeout'
  | 'failed'
  | 'verified';

interface KawrieCheckoutModalProps {
  targetPackage: MembershipPackageRow | null;
  activePackageName: string | null;
  resumePendingPayment?: PaymentRecordRow | null;
  onClose: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onOpenPackageChat: () => void;
}

const POLL_INTERVAL_MS = 4000;
const POLL_TIMEOUT_SECONDS = 90;

export const KawrieCheckoutModal: React.FC<KawrieCheckoutModalProps> = ({
  targetPackage,
  activePackageName,
  resumePendingPayment,
  onClose,
  onRefreshWorkspace,
  onOpenPackageChat,
}) => {
  const [step, setStep] = useState<CheckoutStep>('enter-phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentRecordId, setPaymentRecordId] = useState<string | null>(null);
  const [kawrieReference, setKawrieReference] = useState<string | null>(null);
  const [merchantReference, setMerchantReference] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<string>('pending');
  const [secondsRemaining, setSecondsRemaining] = useState<number>(POLL_TIMEOUT_SECONDS);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Initialize or reset modal when package or resumed payment changes
  useEffect(() => {
    if (!targetPackage) {
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
      setStep('enter-phone');
      setErrorMessage(null);
      setPaymentRecordId(null);
      setKawrieReference(null);
      setMerchantReference(null);
      setProviderStatus('pending');
      setSecondsRemaining(POLL_TIMEOUT_SECONDS);
      return;
    }

    if (resumePendingPayment && resumePendingPayment.package_id === targetPackage.id) {
      setPaymentRecordId(resumePendingPayment.id);
      setKawrieReference(
        resumePendingPayment.kawrie_reference || resumePendingPayment.external_reference
      );
      setMerchantReference(resumePendingPayment.merchant_reference || null);
      setPhoneInput(resumePendingPayment.payer_phone || '');
      setProviderStatus(resumePendingPayment.provider_status || 'pending');
      setErrorMessage(null);
      setSecondsRemaining(POLL_TIMEOUT_SECONDS);
      setStep('pending');
    } else {
      setStep('enter-phone');
      setErrorMessage(null);
      setPaymentRecordId(null);
      setKawrieReference(null);
      setMerchantReference(null);
      setProviderStatus('pending');
      setSecondsRemaining(POLL_TIMEOUT_SECONDS);
    }
  }, [targetPackage, resumePendingPayment]);

  const phoneInspection = useMemo(() => inspectUgandaPhoneInput(phoneInput), [phoneInput]);

  const runStatusCheck = useCallback(
    async (recordId: string) => {
      if (!recordId || isCheckingStatus) return;
      setIsCheckingStatus(true);
      try {
        const res = await checkKawriePaymentStatus({ paymentRecordId: recordId });
        if (!isMountedRef.current) return;

        setProviderStatus(res.providerStatus || res.verificationStatus);

        if (res.verificationStatus === 'verified' && res.membershipActivated) {
          await onRefreshWorkspace();
          if (!isMountedRef.current) return;
          setErrorMessage(null);
          setStep('verified');
          return;
        }

        if (res.verificationStatus === 'failed' || res.verificationStatus === 'rejected') {
          await onRefreshWorkspace();
          if (!isMountedRef.current) return;
          setErrorMessage(
            res.failureReason ||
              'Mobile Money collection failed or was cancelled. Your existing membership remains unchanged.'
          );
          setStep('failed');
          return;
        }

        if (res.verificationStatus === 'reversed') {
          await onRefreshWorkspace();
          if (!isMountedRef.current) return;
          setErrorMessage(
            res.failureReason ||
              'This collection was reversed. Paid package access cannot remain active.'
          );
          setStep('failed');
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to check payment status right now.'
        );
      } finally {
        if (isMountedRef.current) {
          setIsCheckingStatus(false);
        }
      }
    },
    [isCheckingStatus, onRefreshWorkspace]
  );

  // Automatic polling + countdown while on 'pending' screen
  useEffect(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }

    if (step !== 'pending' || !paymentRecordId) return;

    void runStatusCheck(paymentRecordId);

    pollTimerRef.current = window.setInterval(() => {
      void runStatusCheck(paymentRecordId);
    }, POLL_INTERVAL_MS);

    countdownTimerRef.current = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
          if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
          setStep('timeout');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
    };
  }, [step, paymentRecordId, runStatusCheck]);

  if (!targetPackage) return null;

  const handleConfirmInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInspection.valid) {
      setErrorMessage(
        phoneInspection.error ||
          'Enter a valid Ugandan MTN or Airtel mobile number (+2567XXXXXXXX).'
      );
      return;
    }

    setErrorMessage(null);
    setStep('initiating');

    try {
      const initiated = await initiateKawriePackagePayment({
        packageId: targetPackage.id,
        phone: phoneInspection.normalized,
      });
      if (!isMountedRef.current) return;

      setPaymentRecordId(initiated.paymentRecordId);
      setKawrieReference(initiated.kawrieReference);
      setMerchantReference(initiated.merchantReference);
      setProviderStatus(initiated.providerStatus || 'pending');
      setSecondsRemaining(POLL_TIMEOUT_SECONDS);
      setStep('pending');
      await onRefreshWorkspace();
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to initiate Mobile Money payment. Please try again.'
      );
      setStep('failed');
    }
  };

  const handleResumePolling = () => {
    if (!paymentRecordId) {
      setStep('enter-phone');
      return;
    }
    setErrorMessage(null);
    setSecondsRemaining(POLL_TIMEOUT_SECONDS);
    setStep('pending');
  };

  const handleRetryFromStart = () => {
    setErrorMessage(null);
    setPaymentRecordId(null);
    setKawrieReference(null);
    setMerchantReference(null);
    setProviderStatus('pending');
    setSecondsRemaining(POLL_TIMEOUT_SECONDS);
    setStep('enter-phone');
  };

  const preventBackdropClose = step === 'initiating';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kawrie-checkout-title"
      onClick={() => !preventBackdropClose && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#07152B]/20 bg-white p-6 text-[#030B1C] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#D99B13] uppercase">
              Kawrie Pay · Mobile Money Checkout
            </p>
            <h2 id="kawrie-checkout-title" className="mt-1 font-display text-lg font-bold">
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
            aria-label="Close payment checkout modal"
            className="rounded-lg p-1.5 text-[#64748B] hover:text-[#030B1C] disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* STEP 1: ENTER PHONE & CONFIRM */}
        {step === 'enter-phone' && (
          <form onSubmit={(e) => void handleConfirmInitiate(e)} className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Selected Package</span>
                <span className="font-bold text-[#030B1C]">{targetPackage.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Official Price (DB Verified)</span>
                <span className="font-mono-tabular font-bold text-[#030B1C]">
                  {formatPackagePriceUgx(targetPackage.price_ugx)}
                </span>
              </div>
              {activePackageName && (
                <p className="border-t border-[#07152B]/10 pt-2 text-[11px] text-[#475569]">
                  Once payment is verified, your active membership will switch from{' '}
                  <strong className="text-[#030B1C]">{activePackageName}</strong> to{' '}
                  <strong className="text-[#030B1C]">{targetPackage.name}</strong> and unlock its
                  private chat room immediately.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="kawrie-phone" className="block font-semibold text-[#334155]">
                MTN or Airtel Mobile Money Number (Uganda)
              </label>
              <div className="relative mt-1.5">
                <Phone
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  id="kawrie-phone"
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="+256 77X XXX XXX or 07XX XXX XXX"
                  className="h-11 w-full rounded-xl border border-[#07152B]/20 bg-[#F8FAFC] pr-3 pl-9 font-mono-tabular text-sm text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                {phoneInspection.valid ? (
                  <span className="font-semibold text-emerald-700">
                    Detected: {phoneInspection.carrierLabel} ({phoneInspection.normalized})
                  </span>
                ) : (
                  <span className="text-[#64748B]">
                    Accepted formats: +25677XXXXXXX or 07XXXXXXXX
                  </span>
                )}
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

            <div className="flex items-center gap-2 rounded-lg border border-[#07152B]/10 bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#D99B13]" />
              <span>
                You will receive an encrypted Mobile Money PIN prompt on your handset. Access is
                activated only after server verification.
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
                disabled={!phoneInspection.valid}
                className="inline-flex items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-45 cursor-pointer"
              >
                <span>Confirm &amp; Pay {formatPackagePriceUgx(targetPackage.price_ugx)}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: INITIATING PROMPT */}
        {step === 'initiating' && (
          <div className="py-10 text-center space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#D99B13]" />
            <h3 className="font-display text-base font-bold text-[#030B1C]">
              Contacting Kawrie Pay...
            </h3>
            <p className="text-xs text-[#475569]">
              Sending Mobile Money collection prompt to{' '}
              <span className="font-mono-tabular font-semibold text-[#030B1C]">
                {phoneInspection.normalized}
              </span>
              .
            </p>
          </div>
        )}

        {/* STEP 3: PENDING APPROVAL & LIVE VERIFICATION */}
        {step === 'pending' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-bold">
                  <Clock className="h-4 w-4 text-amber-700" />
                  <span>Awaiting Mobile Money PIN Approval</span>
                </span>
                <span className="font-mono-tabular rounded bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  {secondsRemaining}s
                </span>
              </div>
              <p className="leading-relaxed">
                Check your phone (
                <strong className="font-mono-tabular">
                  {phoneInspection.normalized || phoneInput}
                </strong>
                ) and enter your Mobile Money PIN to approve{' '}
                <strong>{formatPackagePriceUgx(targetPackage.price_ugx)}</strong>.
              </p>
            </div>

            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-3.5 space-y-1.5 font-mono-tabular text-[11px]">
              {kawrieReference && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Kawrie Ref</span>
                  <span className="font-semibold text-[#030B1C] break-all">
                    {kawrieReference}
                  </span>
                </div>
              )}
              {merchantReference && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Merchant Ref</span>
                  <span className="font-semibold text-[#030B1C] break-all">
                    {merchantReference}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B]">Backend Status</span>
                <span className="font-semibold uppercase text-[#D99B13]">
                  {providerStatus}
                </span>
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                {errorMessage}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#07152B]/20 px-3.5 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={isCheckingStatus || !paymentRecordId}
                onClick={() => paymentRecordId && void runStatusCheck(paymentRecordId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`}
                />
                <span>{isCheckingStatus ? 'Verifying...' : 'Check Status Now'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: TIMEOUT STATE */}
        {step === 'timeout' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-amber-950">
              <div className="flex items-center gap-2 font-bold">
                <Clock className="h-4 w-4 text-amber-700" />
                <span>Confirmation Timed Out</span>
              </div>
              <p className="leading-relaxed">
                We have not received final confirmation from Mobile Money yet. If you approved the
                prompt on your handset, tap <strong>Check Status Again</strong> below—never pay
                twice before re-checking.
              </p>
              {kawrieReference && (
                <p className="font-mono-tabular text-[11px]">
                  Reference: <strong>{kawrieReference}</strong>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={handleRetryFromStart}
                className="rounded-lg border border-[#07152B]/20 px-3.5 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Try Different Number
              </button>
              <button
                type="button"
                onClick={handleResumePolling}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Check Status Again</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: FAILURE / REVERSAL STATE */}
        {step === 'failed' && (
          <div className="mt-4 space-y-4 text-xs">
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2 text-red-950"
            >
              <div className="flex items-center gap-2 font-bold text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Payment Not Completed</span>
              </div>
              <p className="leading-relaxed">
                {errorMessage ||
                  'Your Mobile Money collection did not succeed. Your existing membership was not modified.'}
              </p>
              {kawrieReference && (
                <p className="font-mono-tabular text-[11px] text-red-800">
                  Reference: {kawrieReference}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#07152B]/20 px-4 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleRetryFromStart}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry Payment</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: VERIFIED & MEMBERSHIP ACTIVATED */}
        {step === 'verified' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2 text-emerald-950">
              <div className="flex items-center gap-2 font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>Payment Verified &amp; Package Activated!</span>
              </div>
              <p className="leading-relaxed">
                Your <strong>{targetPackage.name}</strong> membership is now active. Your
                authorized lessons, resources, and dedicated package chat room have been unlocked.
              </p>
              {kawrieReference && (
                <p className="font-mono-tabular text-[11px] text-emerald-900">
                  Verified Ref: <strong>{kawrieReference}</strong>
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#07152B]/10 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#07152B]/20 px-4 py-2 font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPackageChat();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
              >
                <MessagesSquare className="h-3.5 w-3.5" />
                <span>Open Package Chat Room</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
