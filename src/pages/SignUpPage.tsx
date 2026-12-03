import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  ShieldAlert,
  User,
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
  const { isSupabaseConfigured, signUpLearner } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [submitState, setSubmitState] = useState<{
    ok: boolean;
    message: string;
    requiresApproval?: boolean;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    setSubmitState(null);
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await signUpLearner({ fullName, email, password });
    setIsSubmitting(false);

    setSubmitState(result);
    if (result.ok) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  return (
    <AuthLayout mode="signup" onNavigate={onNavigate}>
      {submitState?.ok ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Status: Pending Approval
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Learner Registration Submitted
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                {submitState.message}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => onNavigate('pending-approval')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>View Approval Status</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              Return to Home
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-[28px]">
              Create Learner Account
            </h2>
            <p className="mt-1.5 text-sm text-[#B8C2D2]">
              New learner registrations enter pending status for administrator review before LMS
              access is unlocked.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-xl border border-[#F4BE2C]/30 bg-[#030B1C]/85 p-4 text-xs leading-relaxed text-[#E2E8F0]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-white">Supabase Backend Not Connected Yet</p>
                <p className="mt-1 text-[#B8C2D2]">
                  Field validation and learner registration hooks are ready. Live submissions will
                  register accounts once <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span>{' '}
                  and <span className="font-mono-tabular text-white">VITE_SUPABASE_ANON_KEY</span>{' '}
                  are connected.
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
              htmlFor="signup-fullname"
              className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
            >
              Full Name
            </label>
            <div className="relative mt-2">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
                  errors.fullName
                    ? 'border-red-400 focus:border-red-400'
                    : 'border-white/15 focus:border-[#F4BE2C]'
                }`}
              />
            </div>
            {errors.fullName && (
              <p className="mt-1.5 text-xs font-medium text-red-300">{errors.fullName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-email"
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

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-password"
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
                  className={`h-12 w-full rounded-xl border bg-[#030B1C] pl-10 pr-11 text-sm text-white placeholder:text-[#64748B] transition-colors focus:outline-none ${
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
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs font-medium text-red-300">{errors.password}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="signup-confirm-password"
                className="block text-xs font-semibold tracking-wide text-[#E2E8F0]"
              >
                Confirm Password
              </label>
              <div className="relative mt-2">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
          </div>

          {/* Unboxed real-time validation readiness indicators */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#94A3B8]">
            <span className={hasMinLength ? 'text-[#F4BE2C] font-medium' : ''}>
              {hasMinLength ? '✓' : '·'} Minimum 8 characters
            </span>
            <span className={passwordsMatch ? 'text-[#F4BE2C] font-medium' : ''}>
              {passwordsMatch ? '✓' : '·'} Passwords match
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-white/10 pt-5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>
                {isSubmitting ? 'Submitting Registration...' : 'Create Learner Account'}
              </span>
              <ArrowRight className="h-4 w-4" />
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
