import React, { useState } from 'react';
import {
  ArrowRight,
  Ban,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

export type RequiredGateLevel = 'pending_or_active' | 'approved_learner' | 'admin';

interface ProtectedRouteGateProps {
  requiredLevel: RequiredGateLevel;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

export const ProtectedRouteGate: React.FC<ProtectedRouteGateProps> = ({
  requiredLevel,
  onNavigate,
  children,
}) => {
  const {
    accessState,
    isLoading,
    isSupabaseConfigured,
    profile,
    profileError,
    refreshProfile,
    signOut,
  } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const handleRetryProfile = async () => {
    setRetrying(true);
    await refreshProfile();
    setRetrying(false);
  };

  if (isLoading) {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-20 text-center sm:px-6">
          <div className="rounded-2xl border border-[#F4BE2C]/30 bg-[#07152B] p-8 sm:p-10">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Session Check
            </p>
            <h1 className="mt-3 font-display text-2xl font-bold text-white">
              Verifying Access...
            </h1>
            <p className="mt-2 text-sm text-[#B8C2D2]">
              Checking your session and approval status.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 1. Anonymous visitor blocked from all protected routes
  if (accessState === 'anonymous') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[780px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>

            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Protected Route
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
              Member Login Required
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
              Lessons, private resources, member chat, and admin tools require an active DWAYZ
              account.
            </p>

            {!isSupabaseConfigured && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#030B1C] p-4 text-xs leading-relaxed text-[#B8C2D2]">
                <span className="font-semibold text-[#F4BE2C]">
                  Backend Configuration Required:{' '}
                </span>
                Configure <span className="font-mono-tabular text-white">VITE_SUPABASE_URL</span>{' '}
                and{' '}
                <span className="font-mono-tabular text-white">
                  VITE_SUPABASE_PUBLISHABLE_KEY
                </span>{' '}
                to authenticate against Supabase.
              </div>
            )}

            <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-2.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
              >
                <span>Login</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
                <span>Create Account</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="inline-flex min-h-[46px] items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium text-[#B8C2D2] hover:text-white cursor-pointer"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 2. Authenticated session whose DB profile row is missing or failed to load (fail-closed)
  if (accessState === 'profile_unavailable' && requiredLevel !== 'pending_or_active') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Profile Check
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Profile Unavailable
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              {profileError ??
                'Protected features stay locked until your member profile is verified.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetryProfile()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{retrying ? 'Checking Profile...' : 'Retry Profile Check'}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOut().then(() => onNavigate('home'))}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 3. Pending, rejected, or suspended learner blocked from Learner & Admin Dashboards
  if (
    (accessState === 'pending_learner' ||
      accessState === 'rejected' ||
      accessState === 'suspended') &&
    requiredLevel !== 'pending_or_active'
  ) {
    const isRejected = accessState === 'rejected';
    const isSuspended = accessState === 'suspended';

    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div
            className={`rounded-2xl border bg-[#07152B] p-6 sm:p-10 ${
              isRejected || isSuspended ? 'border-red-400/35' : 'border-[#F4BE2C]/35'
            }`}
          >
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-[#030B1C] ${
                isRejected || isSuspended
                  ? 'border-red-400/40 text-red-300'
                  : 'border-[#F4BE2C]/40 text-[#F4BE2C]'
              }`}
            >
              {isSuspended ? (
                <Ban className="h-6 w-6" aria-hidden="true" />
              ) : isRejected ? (
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              ) : (
                <Clock className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Access Restricted
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              {isSuspended
                ? 'Account Suspended'
                : isRejected
                  ? 'Registration Declined'
                  : 'Pending Admin Approval'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              {isSuspended
                ? 'Your account is suspended. Lessons, resources, and member chat are disabled.'
                : isRejected
                  ? 'Your registration was not approved. Contact DWAYZ administration for assistance.'
                  : 'Your account must be approved before lessons, resources, and member chat unlock.'}
            </p>
            {profile?.statusReason && (isRejected || isSuspended) && (
              <p className="mt-3 rounded-xl border border-red-400/25 bg-[#030B1C] p-3.5 text-xs text-[#E2E8F0]">
                <span className="font-semibold text-red-200">Administrator Note: </span>
                {profile.statusReason}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('pending-approval')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <span>
                  {isRejected || isSuspended ? 'View Account Status' : 'View Approval Status'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void signOut().then(() => onNavigate('home'))}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 4. Separate Admin Console from Learner Portal (/dashboard)
  if (requiredLevel === 'approved_learner' && accessState === 'admin') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Admin Account
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Admin Session Active
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              The Learner Portal is reserved for learners. Use the Admin Console to manage
              payments, learners, courses, resources, and community chat.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <span>Open Admin Console</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                <span>Home</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 5. Non-admin attempting to access Administrator Console
  if (requiredLevel === 'admin' && accessState !== 'admin') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-red-400/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/35 bg-[#030B1C] text-red-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Restricted Area
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Admin Access Only
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              Your account does not have administrator privileges.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onNavigate(accessState === 'approved_learner' ? 'dashboard' : 'home')
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <span>
                  {accessState === 'approved_learner' ? 'Open Learner Portal' : 'Return Home'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
};
