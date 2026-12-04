import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, LogIn, UserPlus } from 'lucide-react';
import { ASSETS, BRAND } from '../data/academyData';
import { PageId } from '../types';

type AuthLayoutMode = 'login' | 'signup' | 'forgot-password' | 'reset-password';

interface AuthLayoutProps {
  mode: AuthLayoutMode;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const MODE_LABELS: Record<AuthLayoutMode, string> = {
  login: 'Member Access Portal',
  signup: 'Learner Admission Desk',
  'forgot-password': 'Account Recovery',
  'reset-password': 'Credential Update',
};

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  mode,
  onNavigate,
  children,
}) => {
  const [logoError, setLogoError] = useState(false);

  return (
    <div className="relative overflow-hidden bg-[#030B1C] text-white">
      {/* Architectural midnight ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 50% at 50% 10%, rgba(20, 52, 108, 0.44), transparent 72%), radial-gradient(ellipse 45% 40% at 85% 90%, rgba(244, 190, 44, 0.08), transparent 70%)',
        }}
      />

      <section className="relative mx-auto flex min-h-[calc(100vh-5rem)] max-w-[1280px] items-center justify-center px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          className="w-full max-w-[700px]"
        >
          <div className="relative overflow-hidden rounded-3xl border border-[#F4BE2C]/25 bg-[#07152B]/95 p-6 shadow-[0_32px_84px_-22px_rgba(0,0,0,0.82)] sm:p-10 lg:p-12">
            {/* Crisp top gold hairline highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F4BE2C] to-transparent"
            />

            {/* Top Brand & Public Preview Strip */}
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                {!logoError ? (
                  <img
                    src={ASSETS.logo}
                    alt="DWAYZ Forex Academy Emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#F4BE2C]/40 bg-black object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/50 bg-[#030B1C] font-display text-lg font-bold text-[#F4BE2C]">
                    D
                  </span>
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                    {MODE_LABELS[mode]}
                  </p>
                  <p className="truncate text-base font-semibold tracking-tight text-white">
                    {BRAND.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#030B1C]/85 px-4 py-2 text-xs font-semibold text-[#B8C2D2] transition-colors hover:border-[#F4BE2C]/50 hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                <span>Browse Previews</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Spacious Segmented Login / Sign Up Tab Switcher */}
            <div className="mb-9 border-b border-white/10 pb-8">
              <div
                role="tablist"
                aria-label="Account Access Mode"
                className="grid grid-cols-2 gap-3 rounded-2xl border border-white/12 bg-[#030B1C]/90 p-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => onNavigate('login')}
                  className={`inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#F4BE2C] text-[#030B1C] font-bold shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)]'
                      : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Member Login</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => onNavigate('signup')}
                  className={`inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold tracking-wide transition-all whitespace-nowrap cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#F4BE2C] text-[#030B1C] font-bold shadow-[0_10px_28px_-10px_rgba(244,190,44,0.55)]'
                      : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Learner Sign Up</span>
                </button>
              </div>
            </div>

            <div>{children}</div>
          </div>
        </motion.div>
      </section>
    </div>
  );
};
