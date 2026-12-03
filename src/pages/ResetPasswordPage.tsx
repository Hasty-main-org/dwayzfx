import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface ResetPasswordPageProps {
  onNavigate: (page: PageId) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  onNavigate,
}) => {
  const {
    isLoading,
    session,
    accessState,
    isPasswordRecovery,
    authNotice,
    clearAuthNotice,
    updatePassword,
  } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const hasMinLength = newPassword.length >= 8;
  const passwordsMatch =
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword;

  const hasValidRecoverySession = Boolean(session);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitState(null);
    clearAuthNotice();

    const nextErrors: { newPassword?: string; confirmPassword?: string } = {};
    if (!newPassword || newPassword.length < 8) {
      nextErrors.newPassword = 'New password must be at least 8 characters.';
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    const result = await updatePassword(newPassword);
    setIsSubmitting(false);
    setSubmitState(result);

    if (result.ok) {
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const nextAuthorizedPage: PageId =
    accessState === 'admin'
      ? 'admin'
      : accessState === 'approved_learner'
        ? 'dashboard'
        : accessState === 'anonymous'
          ? 'login'
          : 'pending-approval';

  const nextAuthorizedLabel =
    accessState === 'admin'
      ? 'Open Administrator Console'
      : accessState === 'approved_learner'
        ? 'Open Learner Dashboard'
        : accessState === 'anonymous'
          ? 'Go to Member Login'
          : 'View Account Status';

  return (
    <AuthLayout mode="reset-password" onNavigate={onNavigate}>
      {isLoading ? (
        <div className="space-y-3 py-6">
          <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
            Verifying Recovery Link
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            Validating Password Reset Session...
          </h2>
          <p className="text-sm text-[#B8C2D2]">
            Checking your recovery token with Supabase Authentication.
          </p>
        </div>
      ) : submitState?.ok ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Password Updated
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Your New Password Is Saved
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                {submitState.message}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate(nextAuthorizedPage)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>{nextAuthorizedLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : !hasValidRecoverySession ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-400/35 bg-[#030B1C] text-red-300">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Recovery Link Required
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Reset Link Invalid or Expired
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                {authNotice?.type === 'error'
                  ? authNotice.message
                  : 'To set a new password, open the recovery link sent to your email address or request a fresh reset link.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                clearAuthNotice();
                onNavigate('forgot-password');
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>Request New Reset Link</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthNotice();
                onNavigate('login');
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Return to Login
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              {isPasswordRecovery ? 'Recovery Session Active' : 'Authenticated Password Update'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-[28px]">
              Choose a New Password
            </h2>
            <p className="mt-1.5 text-sm text-[#B8C2D2]">
              Enter and confirm your new DWAYZ Forex Academy password below.
            </p>
          </div>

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
              htmlFor="reset-new-password"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              New Password
            </label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errors.newPassword) {
                    setErrors((p) => ({ ...p, newPassword: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.newPassword)}
                placeholder="Minimum 8 characters"
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-12 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  errors.newPassword
                    ? 'border-red-400 focus:border-red-400'
                    : 'border-white/15 focus:border-[#F4BE2C]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.newPassword && (
              <p className="mt-1.5 text-xs font-medium text-red-300">{errors.newPassword}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              Confirm New Password
            </label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                id="reset-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) {
                    setErrors((p) => ({ ...p, confirmPassword: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.confirmPassword)}
                placeholder="Re-enter new password"
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  errors.confirmPassword
                    ? 'border-red-400 focus:border-red-400'
                    : 'border-white/15 focus:border-[#F4BE2C]'
                }`}
              />
            </div>
            {errors.confirmPassword && (
              <p className="mt-1.5 text-xs font-medium text-red-300">
                {errors.confirmPassword}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#94A3B8]">
            <span className={hasMinLength ? 'font-medium text-[#F4BE2C]' : ''}>
              {hasMinLength ? '✓' : '·'} Minimum 8 characters
            </span>
            <span className={passwordsMatch ? 'font-medium text-[#F4BE2C]' : ''}>
              {passwordsMatch ? '✓' : '·'} Passwords match
            </span>
          </div>

          <div className="flex flex-col items-stretch justify-between gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>{isSubmitting ? 'Updating Password...' : 'Update Password'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
