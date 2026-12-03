import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { AccessState, PageId } from '../types';

interface LoginPageProps {
  onNavigate: (page: PageId) => void;
}

function getDestinationForState(state: AccessState): {
  page: PageId;
  label: string;
} {
  if (state === 'admin') {
    return { page: 'admin', label: 'Open Administrator Console' };
  }
  if (state === 'approved_learner') {
    return { page: 'dashboard', label: 'Open Learner Dashboard' };
  }
  if (state === 'rejected' || state === 'suspended') {
    return { page: 'pending-approval', label: 'View Account Status' };
  }
  if (state === 'profile_unavailable') {
    return { page: 'pending-approval', label: 'Check Profile Status' };
  }
  return { page: 'pending-approval', label: 'View Pending Approval Status' };
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate }) => {
  const {
    accessState,
    isLoading,
    isSupabaseConfigured,
    signInWithEmail,
    resendVerificationEmail,
    refreshProfile,
    signOut,
    profile,
    user,
    authNotice,
    clearAuthNotice,
    profileError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [submitStatus, setSubmitStatus] = useState<{
    ok: boolean;
    message: string;
    needsEmailConfirmation?: boolean;
  } | null>(null);
  const [resendMessage, setResendMessage] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justSignedIn, setJustSignedIn] = useState(false);

  useEffect(() => {
    if (!justSignedIn || isLoading || accessState === 'anonymous') return;
    const { page } = getDestinationForState(accessState);
    onNavigate(page);
  }, [justSignedIn, isLoading, accessState, onNavigate]);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailPattern.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password || password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);
    setResendMessage(null);
    clearAuthNotice();

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await signInWithEmail(email, password);
    setIsSubmitting(false);

    if (!result.ok) {
      setSubmitStatus({
        ok: false,
        message: result.message,
        needsEmailConfirmation: result.needsEmailConfirmation,
      });
      return;
    }

    setSubmitStatus({ ok: true, message: result.message });
    setJustSignedIn(true);
  };

  const handleResendConfirmation = async () => {
    setIsResending(true);
    const result = await resendVerificationEmail(email);
    setIsResending(false);
    setResendMessage(result);
  };

  const destination = getDestinationForState(accessState);

  return (
    <AuthLayout mode="login" onNavigate={onNavigate}>
      {isLoading ? (
        <div className="space-y-3 py-6">
          <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
            Session Check
          </p>
          <h2 className="font-display text-2xl font-bold text-white">
            Restoring Member Session...
          </h2>
          <p className="text-sm text-[#B8C2D2]">
            Verifying your authentication status and database profile.
          </p>
        </div>
      ) : accessState !== 'anonymous' ? (
        <div className="space-y-6">
          {authNotice && (
            <div
              role={authNotice.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs leading-relaxed ${
                authNotice.type === 'error'
                  ? 'border-red-400/35 bg-red-950/60 text-red-100'
                  : 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authNotice.message}</span>
            </div>
          )}

          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Active Member Session
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                {profile
                  ? `Signed in as ${profile.fullName}`
                  : 'Signed in — Profile Verification Needed'}
              </h2>
              {profile ? (
                <p className="mt-1.5 text-sm text-[#B8C2D2]">
                  {profile.email} <span className="mx-1.5 text-[#F4BE2C]">·</span> Role:{' '}
                  <span className="font-medium text-white">{profile.role}</span>{' '}
                  <span className="mx-1.5 text-[#F4BE2C]">·</span> Status:{' '}
                  <span className="font-medium text-[#F4BE2C]">{profile.approvalStatus}</span>
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-[#B8C2D2]">
                  {user?.email} <span className="mx-1.5 text-[#F4BE2C]">·</span>{' '}
                  {profileError ??
                    'Unable to confirm your database profile yet. Retry verification or sign out.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate(destination.page)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>{destination.label}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {accessState === 'profile_unavailable' && (
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Profile Check</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-[28px]">
              Welcome Back, Trader
            </h2>
            <p className="mt-1.5 text-sm text-[#B8C2D2]">
              Enter your registered email and password to authenticate your DWAYZ LMS session.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C]/85 p-4 text-xs leading-relaxed text-[#E2E8F0]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">Supabase Backend Not Configured</p>
                <p className="mt-1 text-[#B8C2D2]">
                  Live sign-in requires{' '}
                  <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span> and{' '}
                  <span className="font-mono-tabular text-white">
                    VITE_SUPABASE_PUBLISHABLE_KEY
                  </span>{' '}
                  in your environment variables.
                </p>
              </div>
            </div>
          )}

          {authNotice && (
            <div
              role={authNotice.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs leading-relaxed ${
                authNotice.type === 'error'
                  ? 'border-red-400/35 bg-red-950/60 text-red-100'
                  : authNotice.type === 'success'
                    ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                    : 'border-[#F4BE2C]/30 bg-[#030B1C] text-[#E2E8F0]'
              }`}
            >
              {authNotice.type === 'error' ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{authNotice.message}</span>
            </div>
          )}

          {submitStatus && (
            <div
              role="alert"
              className={`space-y-2 rounded-xl border p-4 text-xs leading-relaxed ${
                submitStatus.ok
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitStatus.message}</span>
              </div>

              {submitStatus.needsEmailConfirmation && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isResending}
                    onClick={() => void handleResendConfirmation()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/50 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-[#F4BE2C] transition-colors hover:bg-[#F4BE2C] hover:text-[#030B1C] disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>
                      {isResending ? 'Sending Verification Link...' : 'Resend Verification Email'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {resendMessage && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                resendMessage.ok
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{resendMessage.message}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              Email Address
            </label>
            <div className="relative mt-2">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                }}
                aria-invalid={Boolean(errors.email)}
                placeholder="you@example.com"
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  errors.email
                    ? 'border-red-400 focus:border-red-400'
                    : 'border-white/15 focus:border-[#F4BE2C]'
                }`}
              />
            </div>
            {errors.email && (
              <p className="mt-1.5 text-xs font-medium text-red-300">{errors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              Password
            </label>
            <div className="relative mt-2">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                }}
                aria-invalid={Boolean(errors.password)}
                placeholder="Enter your password"
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-12 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  errors.password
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
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                {errors.password && (
                  <p className="text-xs font-medium text-red-300">{errors.password}</p>
                )}
              </div>
              <a
                href="/forgot-password"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('forgot-password');
                }}
                className="ml-auto inline-flex min-h-[36px] items-center text-xs font-semibold text-[#F4BE2C] underline decoration-[#F4BE2C]/45 underline-offset-4 transition-colors hover:text-[#D99B13] hover:decoration-[#D99B13] whitespace-nowrap shrink-0"
              >
                Forgot password?
              </a>
            </div>
          </div>

          <div className="flex flex-col items-stretch justify-between gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Sign In to Portal'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('signup')}
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              New Learner? Register Here
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
