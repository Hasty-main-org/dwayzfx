import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface ForgotPasswordPageProps {
  onNavigate: (page: PageId) => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({
  onNavigate,
}) => {
  const { isSupabaseConfigured, requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitState(null);

    const trimmed = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmed || !emailPattern.test(trimmed)) {
      setEmailError('Please enter a valid email address.');
      return;
    }

    setEmailError(undefined);
    setIsSubmitting(true);
    const result = await requestPasswordReset(trimmed);
    setIsSubmitting(false);
    setSubmitState(result);
  };

  return (
    <AuthLayout mode="forgot-password" onNavigate={onNavigate}>
      {submitState?.ok ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Recovery Link Sent
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Check Your Email Inbox
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                {submitState.message}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Member Login</span>
            </button>
            <button
              type="button"
              onClick={() => setSubmitState(null)}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Send to a Different Email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-[28px]">
              Forgot Your Password?
            </h2>
            <p className="mt-1.5 text-sm text-[#B8C2D2]">
              Enter your registered email address and we will send you a secure password reset
              link.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C]/85 p-4 text-xs leading-relaxed text-[#E2E8F0]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">Supabase Authentication Required</p>
                <p className="mt-1 text-[#B8C2D2]">
                  Configure <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span>{' '}
                  and{' '}
                  <span className="font-mono-tabular text-white">
                    VITE_SUPABASE_PUBLISHABLE_KEY
                  </span>{' '}
                  to send live password recovery emails.
                </p>
              </div>
            </div>
          )}

          {submitState && !submitState.ok && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-400/35 bg-red-950/60 p-4 text-xs leading-relaxed text-red-100"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitState.message}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="forgot-email"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              Registered Email Address
            </label>
            <div className="relative mt-2">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(undefined);
                }}
                aria-invalid={Boolean(emailError)}
                placeholder="you@example.com"
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  emailError
                    ? 'border-red-400 focus:border-red-400'
                    : 'border-white/15 focus:border-[#F4BE2C]'
                }`}
              />
            </div>
            {emailError && (
              <p className="mt-1.5 text-xs font-medium text-red-300">{emailError}</p>
            )}
          </div>

          <div className="flex flex-col items-stretch justify-between gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>{isSubmitting ? 'Sending Reset Link...' : 'Send Reset Link'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Member Login</span>
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
