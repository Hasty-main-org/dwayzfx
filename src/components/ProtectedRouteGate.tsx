import React from 'react';
import { ArrowRight, Clock, Lock, ShieldAlert, UserPlus } from 'lucide-react';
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
  const { accessState, isLoading, isSupabaseConfigured, signOut } = useAuth();

  if (isLoading) {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-20 sm:px-6 text-center">
          <div className="rounded-2xl border border-[#F4BE2C]/30 bg-[#07152B] p-8 sm:p-10">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Session Verification
            </p>
            <h1 className="mt-3 font-display text-2xl font-bold text-white">
              Verifying Member Access...
            </h1>
            <p className="mt-2 text-sm text-[#B8C2D2]">
              Checking authentication session and account approval status.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 1. Anonymous visitor blocked from all protected LMS routes
  if (accessState === 'anonymous') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[780px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>

            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Protected Academy Route
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
              Authentication Required to Enter the DWAYZ LMS
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
              Actual lessons, private resources, learner dashboards, private community chat, and
              administration tools are restricted to verified, approved DWAYZ members.
            </p>

            {!isSupabaseConfigured && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#030B1C] p-4 text-xs leading-relaxed text-[#B8C2D2]">
                <span className="font-semibold text-[#F4BE2C]">Backend Integration Pending: </span>
                Supabase Authentication, PostgreSQL, Storage, and Row Level Security will enforce
                this gate on the server once connected. Frontend preview does not bypass
                authentication.
              </div>
            )}

            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-2.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
              >
                <span>Member Login</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
                <span>Create Learner Account</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="inline-flex min-h-[46px] items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium text-[#B8C2D2] hover:text-white cursor-pointer"
              >
                Return to Home
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 2. Authenticated pending or rejected learner trying to reach Learner or Admin Dashboard
  if (
    (accessState === 'pending_learner' || accessState === 'rejected') &&
    requiredLevel !== 'pending_or_active'
  ) {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <Clock className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Access Restricted
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              {accessState === 'rejected'
                ? 'Registration Not Approved'
                : 'Account Awaiting Administrator Approval'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              Only approved learners can open lessons, private resources, or the private member
              chat.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('pending-approval')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <span>View Approval Status</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void signOut().then(() => onNavigate('home'))}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 3. Learner attempting to access Administrator Console
  if (requiredLevel === 'admin' && accessState !== 'admin') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-red-400/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/35 bg-[#030B1C] text-red-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Administrator Access Only
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Restricted Administration Console
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2]">
              Your account does not carry administrator privileges. Role verification is enforced
              both in route protection and in planned Supabase Row Level Security policies.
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
                  {accessState === 'approved_learner' ? 'Go to Learner Dashboard' : 'Return Home'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
};
