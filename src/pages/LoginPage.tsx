import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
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

  const [isAdminMode, setIsAdminMode] = useState(false);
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
    if (isAdminMode && accessState !== 'admin') {
      return;
    }
    const { page } = getDestinationForState(accessState);
    onNavigate(page);
  }, [justSignedIn, isLoading, accessState, isAdminMode, onNavigate]);

  const handleToggleAdminMode = () => {
    setIsAdminMode((prev) => !prev);
    setSubmitStatus(null);
    setErrors({});
  };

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
  const adminMismatch =
    isAdminMode && accessState !== 'anonymous' && accessState !== 'admin';

  return (
    <AuthLayout mode="login" onNavigate={onNavigate}>
      {isLoading ? (
        <div className="rounded-2xl border border-white/10 bg-[#030B1C]/60 p-6 sm:p-8 space-y-3">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
            Session Check
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white">
            Restoring Member Session...
          </h2>
          <p className="text-sm leading-relaxed text-[#B8C2D2]">
            Verifying your authentication status and database profile.
          </p>
        </div>
      ) : accessState !== 'anonymous' ? (
        <div className="space-y-6">
          {authNotice && (
            <div
              role={authNotice.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed ${
                authNotice.type === 'error'
                  ? 'border-red-400/35 bg-red-950/60 text-red-100'
                  : 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authNotice.message}</span>
            </div>
          )}

          {adminMismatch && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-950/50 p-5 text-xs leading-relaxed text-amber-100"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  Administrator Console Access Required
                </p>
                <p className="text-amber-100/90">
                  This account is signed in with role{' '}
                  <span className="font-mono-tabular font-semibold text-white">
                    {profile?.role ?? 'learner'}
                  </span>{' '}
                  ({profile?.approvalStatus ?? 'pending'}) and does not hold Administrator
                  privileges. Continue to your authorized portal below or sign out to authenticate
                  with an administrator account.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#030B1C]/65 p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#07152B] text-[#F4BE2C]">
                {accessState === 'admin' ? (
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  {accessState === 'admin'
                    ? 'Administrator Session Verified'
                    : 'Active Member Session'}
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  {profile
                    ? `Signed in as ${profile.fullName}`
                    : 'Signed in — Profile Verification Needed'}
                </h2>
                {profile ? (
                  <p className="text-sm text-[#B8C2D2]">
                    {profile.email} <span className="mx-1.5 text-[#F4BE2C]">·</span> Role:{' '}
                    <span className="font-semibold text-white">{profile.role}</span>{' '}
                    <span className="mx-1.5 text-[#F4BE2C]">·</span> Status:{' '}
                    <span className="font-semibold text-[#F4BE2C]">{profile.approvalStatus}</span>
                  </p>
                ) : (
                  <p className="text-sm text-[#B8C2D2]">
                    {user?.email} <span className="mx-1.5 text-[#F4BE2C]">·</span>{' '}
                    {profileError ??
                      'Unable to confirm your database profile yet. Retry verification or sign out.'}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate(destination.page)}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.5)] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>{destination.label}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {accessState === 'profile_unavailable' && (
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Profile Check</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setJustSignedIn(false);
                void signOut();
              }}
              className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-7">
          {/* Header & Clearly Labeled 'Login as Admin' Toggle Card */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                {isAdminMode ? (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isAdminMode ? 'Administrative Credentials' : 'Learner Portal Credentials'}
                </span>
              </div>
              <h2 className="font-display text-[26px] font-bold tracking-tight text-white sm:text-[32px] leading-tight">
                {isAdminMode ? 'Administrator Console' : 'Welcome Back, Trader'}
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-[#B8C2D2]">
                {isAdminMode
                  ? 'Authenticate with verified administrator credentials to manage approvals, packages, curriculum, and room moderation.'
                  : 'Enter your registered email and password to access your DWAYZ Forex Academy workspace.'}
              </p>
            </div>

            <button
              type="button"
              aria-pressed={isAdminMode}
              onClick={handleToggleAdminMode}
              className={`inline-flex min-h-[46px] shrink-0 items-center gap-2.5 self-start rounded-xl border px-4 py-2.5 text-xs font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                isAdminMode
                  ? 'border-[#F4BE2C] bg-[#F4BE2C]/15 text-[#F4BE2C] shadow-[0_0_0_1px_rgba(244,190,44,0.3)]'
                  : 'border-white/15 bg-[#030B1C]/80 text-[#CBD5E1] hover:border-[#F4BE2C]/60 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Login as Admin</span>
              <span
                aria-hidden="true"
                className={`ml-1 flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                  isAdminMode ? 'bg-[#F4BE2C]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full transition-transform ${
                    isAdminMode
                      ? 'translate-x-4 bg-[#030B1C]'
                      : 'translate-x-0 bg-[#CBD5E1]'
                  }`}
                />
              </span>
            </button>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-[#F4BE2C]/30 bg-[#030B1C]/85 p-4 text-xs leading-relaxed text-[#E2E8F0]"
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
              className={`flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed ${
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
              className={`space-y-2.5 rounded-2xl border p-4 text-xs leading-relaxed ${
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
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/50 bg-[#030B1C] px-3.5 py-1.5 text-xs font-semibold text-[#F4BE2C] transition-colors hover:bg-[#F4BE2C] hover:text-[#030B1C] disabled:opacity-60 cursor-pointer"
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
              className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs leading-relaxed ${
                resendMessage.ok
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{resendMessage.message}</span>
            </div>
          )}

          {/* Nested Credentials Card */}
          <div
            className={`space-y-6 rounded-2xl border p-5 sm:p-7 transition-colors ${
              isAdminMode
                ? 'border-[#F4BE2C]/35 bg-[#030B1C]/75'
                : 'border-white/10 bg-[#030B1C]/55'
            }`}
          >
            <div>
              <label
                htmlFor="login-email"
                className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
              >
                {isAdminMode ? 'Administrator Email Address' : 'Email Address'}
              </label>
              <div className="relative mt-2.5">
                <Mail
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                  placeholder={isAdminMode ? 'admin@dwayzacademy.com' : 'you@example.com'}
                  className={`h-13 w-full rounded-xl border bg-[#030B1C] pl-11 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                    errors.email
                      ? 'border-red-400 focus:border-red-400'
                      : 'border-white/15 focus:border-[#F4BE2C]'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="mt-2 text-xs font-medium text-red-300">{errors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
              >
                {isAdminMode ? 'Administrator Password' : 'Password'}
              </label>
              <div className="relative mt-2.5">
                <Lock
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                  placeholder={
                    isAdminMode ? 'Enter administrator password' : 'Enter your password'
                  }
                  className={`h-13 w-full rounded-xl border bg-[#030B1C] pl-11 pr-12 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                    errors.password
                      ? 'border-red-400 focus:border-red-400'
                      : 'border-white/15 focus:border-[#F4BE2C]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-white/5 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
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

            {isAdminMode && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#F4BE2C]/25 bg-[#07152B]/80 px-4 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                <p>
                  Administrator access is enforced directly by your database profile. Only
                  approved accounts with the{' '}
                  <span className="font-mono-tabular font-semibold text-white">admin</span> role
                  open the Administrator Console.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col items-stretch justify-between gap-4 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-8 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>
                {isSubmitting
                  ? 'Signing In...'
                  : isAdminMode
                    ? 'Sign In to Admin Console'
                    : 'Sign In to Portal'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {!isAdminMode ? (
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                New Learner? Register Here
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleAdminMode}
                className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                Return to Learner Sign-In
              </button>
            )}
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
