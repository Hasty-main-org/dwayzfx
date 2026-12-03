import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ASSETS, BRAND } from '../data/academyData';
import { PageId } from '../types';

type AuthLayoutMode = 'login' | 'signup' | 'forgot-password' | 'reset-password';

interface AuthLayoutProps {
  mode: AuthLayoutMode;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const EDITORIAL_STEPS: Record<
  AuthLayoutMode,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    steps: { index: string; heading: string; detail: string }[];
    footnote: string;
  }
> = {
  login: {
    eyebrow: 'Member Portal',
    title: 'Enter the Dwayz Academy Desk',
    subtitle:
      'Sign in to access approved Forex curriculum modules, personal learning progress, and the private member room.',
    steps: [
      {
        index: '01.',
        heading: 'Verified Member Session',
        detail:
          'Session credentials and approval status are verified against your database profile upon sign-in.',
      },
      {
        index: '02.',
        heading: 'Structured Curriculum Access',
        detail:
          'Approved learners continue lessons, market study notes, and milestone tracking cleanly.',
      },
      {
        index: '03.',
        heading: 'Moderated Private Community',
        detail:
          'Engage with approved peers inside an educational, administrator-moderated academy space.',
      },
    ],
    footnote:
      'Both Learners and Administrators sign in through this portal. Access routing follows database approval state.',
  },
  signup: {
    eyebrow: 'Learner Admission',
    title: 'Apply for Dwayz Academy Access',
    subtitle:
      'Create a learner account to enter administrator review. Approved members gain structured market education without signal-group noise.',
    steps: [
      {
        index: '01.',
        heading: 'Submit Learner Application',
        detail:
          'Register with your full name and email address to initialize your academy profile.',
      },
      {
        index: '02.',
        heading: 'Administrator Review Queue',
        detail:
          'Every new registration enters pending approval status so academy standards remain protected.',
      },
      {
        index: '03.',
        heading: 'Unlock Full LMS Workspace',
        detail:
          'Once approved, your account activates lessons, study resources, and private academy discussions.',
      },
    ],
    footnote:
      'Public sign-up creates Learner accounts only. Administrator roles are provisioned strictly on the backend.',
  },
  'forgot-password': {
    eyebrow: 'Account Recovery',
    title: 'Restore Access to Your Account',
    subtitle:
      'Request a secure, time-limited password reset link sent directly to your registered email address.',
    steps: [
      {
        index: '01.',
        heading: 'Submit Registered Email',
        detail:
          'Enter the email address associated with your DWAYZ Forex Academy profile.',
      },
      {
        index: '02.',
        heading: 'Open Recovery Email',
        detail:
          'Use the time-limited reset link delivered by Supabase Authentication.',
      },
      {
        index: '03.',
        heading: 'Choose a Strong Password',
        detail:
          'Set a new password of at least 8 characters and return to your authorized portal.',
      },
    ],
    footnote:
      'Password recovery never alters your approval status or account privileges.',
  },
  'reset-password': {
    eyebrow: 'Password Update',
    title: 'Set a New Account Password',
    subtitle:
      'Complete your password recovery by choosing a new, strong password for your DWAYZ member account.',
    steps: [
      {
        index: '01.',
        heading: 'Verified Recovery Link',
        detail:
          'Your recovery token is validated directly by Supabase Authentication.',
      },
      {
        index: '02.',
        heading: 'Update Credentials',
        detail:
          'Enter and confirm your new password (minimum 8 characters).',
      },
      {
        index: '03.',
        heading: 'Authorized Portal Routing',
        detail:
          'After updating, access continues to follow your verified database approval status.',
      },
    ],
    footnote:
      'If your recovery link has expired, request a fresh link from the Forgot Password page.',
  },
};

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  mode,
  onNavigate,
  children,
}) => {
  const [logoError, setLogoError] = useState(false);
  const copy = EDITORIAL_STEPS[mode];

  return (
    <div className="relative overflow-hidden bg-[#030B1C] text-white">
      {/* Subtle architectural midnight lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 20% 25%, rgba(20, 52, 108, 0.38), transparent 72%), radial-gradient(ellipse 50% 45% at 85% 75%, rgba(244, 190, 44, 0.08), transparent 70%)',
        }}
      />

      <section className="relative mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8"
        >
          {/* Left Institutional Editorial Showcase */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#07152B]/85 p-6 sm:p-8 lg:col-span-5 lg:p-10">
            {/* Subtle precision candlestick & grid architectural vector */}
            <svg
              aria-hidden="true"
              viewBox="0 0 360 220"
              className="pointer-events-none absolute -right-6 top-0 h-56 w-80 opacity-[0.13]"
              fill="none"
            >
              <path
                d="M0 44H360M0 98H360M0 152H360M60 0V220M140 0V220M220 0V220M300 0V220"
                stroke="#B8C2D2"
                strokeWidth="0.6"
                strokeDasharray="3 4"
              />
              <path
                d="M36 164L96 132L148 144L214 88L276 102L332 46"
                stroke="#F4BE2C"
                strokeWidth="1.5"
              />
              {/* Minimal candlesticks */}
              <line x1="88" y1="112" x2="88" y2="156" stroke="#F4BE2C" strokeWidth="1.2" />
              <rect x="83" y="122" width="10" height="22" fill="#F4BE2C" />
              <line x1="148" y1="120" x2="148" y2="168" stroke="#E2E8F0" strokeWidth="1.2" />
              <rect x="143" y="132" width="10" height="18" stroke="#E2E8F0" strokeWidth="1.2" />
              <line x1="214" y1="68" x2="214" y2="118" stroke="#F4BE2C" strokeWidth="1.2" />
              <rect x="209" y="78" width="10" height="24" fill="#F4BE2C" />
              <line x1="276" y1="80" x2="276" y2="128" stroke="#E2E8F0" strokeWidth="1.2" />
              <rect x="271" y="92" width="10" height="20" stroke="#E2E8F0" strokeWidth="1.2" />
              <line x1="332" y1="28" x2="332" y2="76" stroke="#F4BE2C" strokeWidth="1.2" />
              <rect x="327" y="38" width="10" height="22" fill="#F4BE2C" />
            </svg>

            <div className="relative space-y-6">
              {/* Brand Emblem Lockup */}
              <div className="flex items-center gap-3">
                {!logoError ? (
                  <img
                    src={ASSETS.logo}
                    alt="DWAYZ Forex Academy Emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-10 w-10 rounded-lg border border-[#F4BE2C]/40 bg-black object-cover shrink-0"
                  />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F4BE2C]/50 bg-[#030B1C] font-display text-lg font-bold text-[#F4BE2C]">
                    D
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                    {copy.eyebrow}
                  </p>
                  <p className="text-sm font-semibold text-white truncate">
                    {BRAND.name}
                  </p>
                </div>
              </div>

              {/* Display Title & Slogan Rule */}
              <div>
                <h1 className="font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold tracking-tight text-white leading-[1.12] text-balance">
                  {copy.title}
                </h1>
                <div className="mt-4 inline-block border-b border-[#F4BE2C]/70 pb-2 pr-4">
                  <p className="text-xs font-semibold tracking-wider text-[#E2E8F0] uppercase">
                    Learn <span className="mx-1.5 text-[#F4BE2C]">·</span> Grow{' '}
                    <span className="mx-1.5 text-[#F4BE2C]">·</span> Excel
                  </p>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#B8C2D2] sm:text-[15px]">
                  {copy.subtitle}
                </p>
              </div>

              {/* Clean Hairline Editorial Steps */}
              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                {copy.steps.map((step) => (
                  <div key={step.index} className="flex items-start gap-3.5 py-3.5">
                    <span className="font-mono-tabular pt-0.5 text-xs font-semibold text-[#F4BE2C] shrink-0">
                      {step.index}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-white">{step.heading}</h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#B8C2D2]">
                        {step.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="relative mt-6 text-xs leading-relaxed text-[#94A3B8]">
              {copy.footnote}
            </p>
          </div>

          {/* Right Interactive Vault Form Card */}
          <div className="lg:col-span-7">
            <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#F4BE2C]/25 bg-[#07152B] p-6 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.7)] sm:p-8 lg:p-10">
              {/* Crisp top gold hairline highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F4BE2C] to-transparent"
              />

              {/* Segmented Portal Mode Switcher */}
              <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-6">
                <div
                  role="tablist"
                  aria-label="Account Access Mode"
                  className="inline-grid grid-cols-2 rounded-xl border border-white/10 bg-[#030B1C] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => onNavigate('login')}
                    className={`min-h-[40px] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'login'
                        ? 'bg-[#F4BE2C] text-[#030B1C] font-bold'
                        : 'text-[#B8C2D2] hover:text-white'
                    }`}
                  >
                    Member Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => onNavigate('signup')}
                    className={`min-h-[40px] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-[#F4BE2C] text-[#030B1C] font-bold'
                        : 'text-[#B8C2D2] hover:text-white'
                    }`}
                  >
                    Learner Sign Up
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="self-start sm:self-auto text-xs font-semibold text-[#B8C2D2] hover:text-[#F4BE2C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Browse Public Previews
                </button>
              </div>

              <div className="flex-1">{children}</div>
            </div>
          </div>
        </motion.div>
      </section>
    </div>
  );
};
