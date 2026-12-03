import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface LoginPageProps {
  onNavigate: (page: PageId) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate }) => {
  const { accessState, isSupabaseConfigured, signInWithEmail, signOut, profile } =
    useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [submitStatus, setSubmitStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justSignedIn, setJustSignedIn] = useState(false);

  useEffect(() => {
    if (!justSignedIn || accessState === 'anonymous') return;
    if (accessState === 'admin') {
      onNavigate('admin');
    } else if (accessState === 'approved_learner') {
      onNavigate('dashboard');
    } else {
      onNavigate('pending-approval');
    }
  }, [justSignedIn, accessState, onNavigate]);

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
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await signInWithEmail(email, password);
    setIsSubmitting(false);

    if (!result.ok) {
      setSubmitStatus({ ok: false, message: result.message });
      return;
    }

    setSubmitStatus({ ok: true, message: result.message });
    setJustSignedIn(true);
  };

  const destinationLabel =
    accessState === 'admin'
      ? 'Open Administrator Dashboard'
      : accessState === 'approved_learner'
        ? 'Open Learner Dashboard'
        : 'View Pending Approval Status';

  const destinationPage: PageId =
    accessState === 'admin'
      ? 'admin'
      : accessState === 'approved_learner'
        ? 'dashboard'
        : 'pending-approval';

  return (
    <AuthLayout mode="login" onNavigate={onNavigate}>
      {accessState !== 'anonymous' && profile ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                Active Member Session
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Signed in as {profile.fullName}
              </h2>
              <p className="mt-1.5 text-sm text-[#B8C2D2]">
                {profile.email} <span className="mx-1.5 text-[#F4BE2C]">·</span> Role:{' '}
                <span className="text-white font-medium">{profile.role}</span>{' '}
                <span className="mx-1.5 text-[#F4BE2C]">·</span> Status:{' '}
                <span className="text-[#F4BE2C] font-medium">
                  {profile.approvalStatus}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => onNavigate(destinationPage)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <span>{destinationLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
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
                <p className="font-semibold text-white">Supabase Backend Not Connected Yet</p>
                <p className="mt-1 text-[#B8C2D2]">
                  Client validation and Supabase Auth hooks are configured. Live sign-in activates
                  once <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span> and{' '}
                  <span className="font-mono-tabular text-white">VITE_SUPABASE_ANON_KEY</span> are
                  set—no mock sessions are fabricated here.
                </p>
              </div>
            </div>
          )}

          {submitStatus && (
            <div
              role="alert"
              className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs leading-relaxed ${
                submitStatus.ok
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitStatus.message}</span>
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
            {errors.password && (
              <p className="mt-1.5 text-xs font-medium text-red-300">{errors.password}</p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-white/10 pt-5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)] transition-colors hover:bg-[#D99B13] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Sign In to Portal'}</span>
              <ArrowRight className="h-4 w-4" />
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
