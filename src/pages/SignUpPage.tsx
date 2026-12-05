import React, { useRef, useState } from 'react';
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
  User,
  UserCheck,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface SignUpPageProps {
  onNavigate: (page: PageId) => void;
}

interface SignUpErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export const SignUpPage: React.FC<SignUpPageProps> = ({ onNavigate }) => {
  const {
    isLoading,
    accessState,
    profile,
    isSupabaseConfigured,
    signUpLearner,
    resendVerificationEmail,
    signOut,
  } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [submitState, setSubmitState] = useState<{
    ok: boolean;
    message: string;
    requiresApproval?: boolean;
    requiresEmailVerification?: boolean;
  } | null>(null);
  const [resendMessage, setResendMessage] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const hasMinLength = password.length >= 8;
  const passwordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  const validate = (): SignUpErrors => {
    const next: SignUpErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name (at least 2 characters).';
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailPattern.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!password || password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittingRef.current) {
      return;
    }
    setSubmitState(null);
    setResendMessage(null);

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const submittedAddress = email.trim();
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await signUpLearner({ fullName, email: submittedAddress, password });
      setSubmitState(result);
      if (result.ok) {
        setRegisteredEmail(submittedAddress);
        setPassword('');
        setConfirmPassword('');
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!registeredEmail) return;
    setIsResending(true);
    const result = await resendVerificationEmail(registeredEmail);
    setIsResending(false);
    setResendMessage(result);
  };

  const activePortalPage: PageId =
    accessState === 'admin'
      ? 'admin'
      : accessState === 'approved_learner'
        ? 'dashboard'
        : 'pending-approval';

  return (
    <AuthLayout mode="signup" onNavigate={onNavigate}>
      {isLoading ? (
        <div className="rounded-2xl border border-white/10 bg-[#030B1C]/60 p-6 sm:p-8 space-y-3">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
            Session Check
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white">
            Checking Session Status...
          </h2>
          <p className="text-sm leading-relaxed text-[#B8C2D2]">
            Confirming whether you already have an active DWAYZ member session.
          </p>
        </div>
      ) : submitState?.ok ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#030B1C]/65 p-6 sm:p-7 space-y-5">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#07152B] text-[#F4BE2C]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  {submitState.requiresEmailVerification
                    ? 'Step 1: Verify Email · Step 2: Admin Approval'
                    : 'Status: Pending Administrator Approval'}
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  {submitState.requiresEmailVerification
                    ? 'Confirm Your Email Address'
                    : 'Learner Registration Submitted'}
                </h2>
                <p className="text-sm leading-relaxed text-[#B8C2D2]">
                  {submitState.message}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#07152B]/80 p-4 text-xs leading-relaxed text-[#E2E8F0]">
              <p className="font-semibold text-[#F4BE2C]">Approval Gate Policy</p>
              <p className="mt-1 text-[#B8C2D2]">
                All new public registrations are created with the{' '}
                <span className="font-mono-tabular text-white">learner</span> role and{' '}
                <span className="font-mono-tabular text-white">pending</span> approval status.
                Lessons, private resources, and community chat stay locked until an academy
                administrator approves your profile.
              </p>
            </div>
          </div>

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

          <div className="flex flex-col flex-wrap gap-3 pt-2 sm:flex-row">
            {submitState.requiresEmailVerification ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.5)] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
                >
                  <span>Go to Member Login</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={isResending}
                  onClick={() => void handleResend()}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isResending ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isResending ? 'Sending...' : 'Resend Verification Email'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('pending-approval')}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.5)] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
              >
                <span>View Approval Status</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Return to Home
            </button>
          </div>
        </div>
      ) : accessState !== 'anonymous' ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#030B1C]/65 p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#07152B] text-[#F4BE2C]">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  Already Signed In
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  {profile ? `Signed in as ${profile.fullName}` : 'Active Session Detected'}
                </h2>
                <p className="text-sm leading-relaxed text-[#B8C2D2]">
                  You are currently signed in. Continue to your authorized portal or sign out
                  before registering a new learner account.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate(activePortalPage)}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.5)] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>Open My Portal</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-7">
          {/* Editorial Registration Header */}
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>Learner Admission</span>
            </div>
            <h2 className="font-display text-[26px] font-bold tracking-tight text-white sm:text-[32px] leading-tight">
              Create Learner Account
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-[#B8C2D2]">
              Submit your registration below. Approved learners start in the Free Course lobby with
              structured curriculum and community access.
            </p>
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
                  Configure <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span>{' '}
                  and{' '}
                  <span className="font-mono-tabular text-white">
                    VITE_SUPABASE_PUBLISHABLE_KEY
                  </span>{' '}
                  to submit live learner registrations.
                </p>
              </div>
            </div>
          )}

          {submitState && !submitState.ok && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-400/35 bg-red-950/60 p-4 text-xs leading-relaxed text-red-100"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitState.message}</span>
            </div>
          )}

          {/* Card 1: Learner Identity */}
          <div className="space-y-6 rounded-2xl border border-white/10 bg-[#030B1C]/55 p-5 sm:p-7">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#94A3B8] uppercase">
              01 · Learner Identity
            </p>

            <div>
              <label
                htmlFor="signup-fullname"
                className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
              >
                Full Name
              </label>
              <div className="relative mt-2.5">
                <User
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  id="signup-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                  placeholder="Enter your full name"
                  className={`h-13 w-full rounded-xl border bg-[#030B1C] pl-11 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                    errors.fullName
                      ? 'border-red-400 focus:border-red-400'
                      : 'border-white/15 focus:border-[#F4BE2C]'
                  }`}
                />
              </div>
              {errors.fullName && (
                <p className="mt-2 text-xs font-medium text-red-300">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
              >
                Email Address
              </label>
              <div className="relative mt-2.5">
                <Mail
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={Boolean(errors.email)}
                  placeholder="you@example.com"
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
          </div>

          {/* Card 2: Account Security */}
          <div className="space-y-5 rounded-2xl border border-white/10 bg-[#030B1C]/55 p-5 sm:p-7">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#94A3B8] uppercase">
              02 · Account Security
            </p>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
                >
                  Password
                </label>
                <div className="relative mt-2.5">
                  <Lock
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={Boolean(errors.password)}
                    placeholder="Minimum 8 characters"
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
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-2 text-xs font-medium text-red-300">{errors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-[13px] font-semibold tracking-wide text-[#E2E8F0]"
                >
                  Confirm Password
                </label>
                <div className="relative mt-2.5">
                  <Lock
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="signup-confirm-password"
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
                    placeholder="Re-enter password"
                    className={`h-13 w-full rounded-xl border bg-[#030B1C] pl-11 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                      errors.confirmPassword
                        ? 'border-red-400 focus:border-red-400'
                        : 'border-white/15 focus:border-[#F4BE2C]'
                    }`}
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="mt-2 text-xs font-medium text-red-300">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-white/10 bg-[#07152B]/75 px-4 py-3 text-xs text-[#94A3B8]">
              <span className={hasMinLength ? 'font-semibold text-[#F4BE2C]' : ''}>
                {hasMinLength ? '✓' : '·'} Minimum 8 characters
              </span>
              <span className={passwordsMatch ? 'font-semibold text-[#F4BE2C]' : ''}>
                {passwordsMatch ? '✓' : '·'} Passwords match
              </span>
            </div>
          </div>

          <div className="flex flex-col items-stretch justify-between gap-4 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-8 py-3 text-sm font-bold text-[#030B1C] shadow-[0_12px_30px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>
                {isSubmitting ? 'Submitting Registration...' : 'Create Learner Account'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-[#E2E8F0] transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Already registered? Sign In
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};
