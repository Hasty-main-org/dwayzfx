import React, { useState } from 'react';
import { ArrowRight, Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';

interface PendingApprovalPageProps {
  onNavigate: (page: PageId) => void;
}

export const PendingApprovalPage: React.FC<PendingApprovalPageProps> = ({ onNavigate }) => {
  const { profile, accessState, refreshProfile, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    await refreshProfile();
    setChecking(false);
  };

  const isRejected = accessState === 'rejected';

  if (accessState === 'approved_learner') {
    return (
      <section className="bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10 text-center">
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Your Learner Account Is Approved
            </h1>
            <p className="mt-3 text-sm text-[#B8C2D2]">
              Full course lessons, learning progress, private chat, and resources are now unlocked.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <span>Enter Learner Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#030B1C] text-white">
      <div className="mx-auto max-w-[820px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] p-6 sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
            {isRejected ? <ShieldAlert className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
          </div>

          <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            {isRejected ? 'Registration Status: Declined' : 'Registration Status: Pending Review'}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
            {isRejected
              ? 'Your Registration Requires Follow-Up'
              : 'Your Learner Account Is Awaiting Approval'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
            {isRejected
              ? 'Your account registration was not approved for LMS access. Please contact the DWAYZ administration team via our public Contact page for assistance.'
              : 'Thank you for registering with DWAYZ Forex Academy. An academy administrator must review and approve your learner profile before private lessons, progress tools, and the member community chat unlock.'}
          </p>

          {profile && (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#030B1C] p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#94A3B8] uppercase tracking-wider">Applicant</span>
                  <p className="mt-1 font-semibold text-white">{profile.fullName}</p>
                </div>
                <div>
                  <span className="text-[#94A3B8] uppercase tracking-wider">Email</span>
                  <p className="mt-1 font-medium text-[#E2E8F0] break-all">{profile.email}</p>
                </div>
                <div>
                  <span className="text-[#94A3B8] uppercase tracking-wider">Account State</span>
                  <p className="mt-1 font-semibold text-[#F4BE2C] capitalize">
                    {profile.role} · {profile.approvalStatus}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
            {!isRejected && (
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRefresh()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                <span>{checking ? 'Checking Status...' : 'Check Approval Status'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate(isRejected ? 'contact' : 'courses')}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <span>{isRejected ? 'Contact Administration' : 'Browse Public Previews'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('home'))}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-[#B8C2D2] hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
