import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AdminSectionId, PageId } from '../../types';
import { AdminSectionHeader, formatAdminDateTime } from './AdminUiPrimitives';

interface AdminSettingsSectionProps {
  onNavigate: (page: PageId) => void;
  onNavigateSection?: (section: AdminSectionId) => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  onNavigate,
  onNavigateSection,
}) => {
  const { profile, user, requestPasswordReset, signOut } = useAuth();
  const [resetFeedback, setResetFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isSendingReset, setIsSendingReset] = useState(false);

  const handleSendResetEmail = async () => {
    const email = profile?.email || user?.email;
    if (!email || isSendingReset) return;
    setIsSendingReset(true);
    setResetFeedback(null);
    const result = await requestPasswordReset(email);
    setIsSendingReset(false);
    setResetFeedback({ ok: result.ok, message: result.message });
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Security & Governance"
        title="Platform Settings"
        description="Inspect your active administrator session and manage password recovery."
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Administrator Account Card */}
        <section className="xl:col-span-8 rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3 border-b border-white/10 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Administrator Profile</h2>
              <p className="text-xs text-[#94A3B8]">
                Authenticated via Supabase Auth and verified in public.profiles.
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div>
              <dt className="text-[#94A3B8]">Full Name</dt>
              <dd className="mt-1 text-sm font-semibold text-white">
                {profile?.fullName ?? 'Administrator'}
              </dd>
            </div>
            <div>
              <dt className="text-[#94A3B8]">Email Address</dt>
              <dd className="mt-1 font-mono-tabular text-sm text-white">
                {profile?.email ?? user?.email ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[#94A3B8]">Database Role</dt>
              <dd className="mt-1 font-semibold text-[#F4BE2C] uppercase">
                {profile?.role ?? 'admin'}
              </dd>
            </div>
            <div>
              <dt className="text-[#94A3B8]">Approval Status</dt>
              <dd className="mt-1 font-semibold text-emerald-300 uppercase">
                {profile?.approvalStatus ?? 'approved'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[#94A3B8]">Account Created</dt>
              <dd className="mt-1 font-mono-tabular text-white">
                {formatAdminDateTime(profile?.createdAt)}
              </dd>
            </div>
          </dl>

          {resetFeedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
                resetFeedback.ok
                  ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-400/35 bg-red-950/60 text-red-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{resetFeedback.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              disabled={isSendingReset}
              onClick={() => void handleSendResetEmail()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isSendingReset ? 'Sending Reset Link...' : 'Send Password Reset Email'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('reset-password')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <span>Update Password Now</span>
            </button>

            <button
              type="button"
              onClick={() => void signOut().then(() => onNavigate('login'))}
              className="ml-auto inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-red-400/35 bg-red-950/35 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>

        {/* Merchant Payment Configuration Shortcut */}
        {onNavigateSection && (
          <section className="xl:col-span-4 rounded-xl border border-white/10 bg-[#07152B] p-5 sm:p-6 space-y-4 self-start">
            <div className="flex items-start gap-3 border-b border-white/10 pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/40 bg-[#030B1C] text-[#F4BE2C]">
                <CreditCard className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Merchant Payment Codes</h2>
                <p className="text-xs text-[#94A3B8]">
                  Manage MTN Mobile Money &amp; Airtel Money merchant numbers.
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#CBD5E1]">
              Configure DWAYZ&apos;s official merchant codes, account names, and payment
              instructions shown to learners on their package upgrade flow.
            </p>
            <button
              type="button"
              onClick={() => onNavigateSection('payment-verification')}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Payments &amp; Merchant</span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
};
