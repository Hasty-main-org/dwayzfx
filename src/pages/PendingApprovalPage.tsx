import React, { useState } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  LogOut,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface PendingApprovalPageProps {
  onNavigate: (page: PageId) => void;
}

export const PendingApprovalPage: React.FC<PendingApprovalPageProps> = ({
  onNavigate,
}) => {
  const {
    profile,
    user,
    accessState,
    profileError,
    refreshProfile,
    signOut,
  } = useAuth();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    await refreshProfile();
    setChecking(false);
  };

  if (accessState === 'admin') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 text-center sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
              Administrator Account Active
            </h1>
            <p className="mt-3 text-sm text-[#B8C2D2]">
              Your verified database profile carries approved administrator privileges.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <span>Open Administrator Console</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (accessState === 'approved_learner') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 text-center sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
              Your Learner Account Is Approved
            </h1>
            <p className="mt-3 text-sm text-[#B8C2D2]">
              Your account is approved. Enter your Learner Dashboard to view authorized
              courses, progress tracking, and member discussions.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <span>Enter Learner Dashboard</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (accessState === 'profile_unavailable') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[820px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Profile Verification Pending
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
              Unable to Load Your Member Profile Yet
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
              {profileError ??
                'Your Supabase Auth account is active, but your database profile record is still initializing or could not be verified. Protected LMS routes remain locked until your profile is confirmed.'}
            </p>
            {user?.email && (
              <p className="mt-3 font-mono-tabular text-xs text-[#E2E8F0]">
                Authenticated Email: {user.email}
              </p>
            )}

            <div className="mt-7 flex flex-col flex-wrap items-stretch gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRefresh()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checking ? 'Checking Profile...' : 'Retry Profile Check'}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOut().then(() => onNavigate('home'))}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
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

  const isRejected = accessState === 'rejected';
  const isSuspended = accessState === 'suspended';
  const isBlockedAccount = isRejected || isSuspended;

  return (
    <section className="bg-[#030B1C] text-white">
      <div className="mx-auto max-w-[820px] px-4 py-16 sm:px-6 sm:py-24">
        <div
          className={`rounded-2xl border bg-[#07152B] p-6 sm:p-10 ${
            isBlockedAccount ? 'border-red-400/35' : 'border-[#F4BE2C]/35'
          }`}
        >
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-[#030B1C] ${
              isBlockedAccount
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
            {isSuspended
              ? 'Account Status: Suspended'
              : isRejected
                ? 'Registration Status: Not Approved'
                : 'Registration Status: Pending Review'}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
            {isSuspended
              ? 'Your Academy Access Has Been Suspended'
              : isRejected
                ? 'Your Registration Requires Follow-Up'
                : 'Your Learner Account Is Awaiting Approval'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
            {isSuspended
              ? 'Your account is currently suspended from accessing lessons, private study resources, and the member community chat. Please contact DWAYZ administration if you believe this was in error.'
              : isRejected
                ? 'Your account registration was not approved for LMS access. Please contact the DWAYZ administration team via our public Contact page for assistance.'
                : 'Thank you for registering with DWAYZ Forex Academy. An academy administrator must review and approve your learner profile before private lessons, progress tools, and the member community chat unlock.'}
          </p>

          {profile?.statusReason && isBlockedAccount && (
            <div className="mt-5 rounded-xl border border-red-400/25 bg-[#030B1C] p-4 text-xs leading-relaxed text-[#E2E8F0]">
              <span className="font-semibold text-red-200">Administrator Note: </span>
              <span>{profile.statusReason}</span>
            </div>
          )}

          {profile && (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#030B1C] p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="tracking-wider text-[#94A3B8] uppercase">Applicant</span>
                  <p className="mt-1 font-semibold text-white">{profile.fullName}</p>
                </div>
                <div>
                  <span className="tracking-wider text-[#94A3B8] uppercase">Email</span>
                  <p className="mt-1 break-all font-medium text-[#E2E8F0]">
                    {profile.email}
                  </p>
                </div>
                <div>
                  <span className="tracking-wider text-[#94A3B8] uppercase">
                    Account State
                  </span>
                  <p className="mt-1 font-semibold text-[#F4BE2C] capitalize">
                    {profile.role} · {profile.approvalStatus}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-7 flex flex-col flex-wrap items-stretch gap-3 sm:flex-row sm:items-center">
            {!isBlockedAccount && (
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRefresh()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{checking ? 'Checking Status...' : 'Check Approval Status'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate(isBlockedAccount ? 'contact' : 'courses')}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <span>
                {isBlockedAccount ? 'Contact Administration' : 'Browse Public Previews'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('home'))}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-[#B8C2D2] hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
