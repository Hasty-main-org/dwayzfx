import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { ASSETS } from '../data/academyData';
import { PageId } from '../types';

interface HeroProps {
  onNavigate: (page: PageId) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const HERO_STANDARDS = [
  {
    value: '09',
    label: 'Curriculum Modules',
    detail: 'Foundations through Trading Psychology',
  },
  {
    value: '10',
    label: 'Guided Study Stages',
    detail: 'Sequential structure & execution drills',
  },
  {
    value: 'UGX 0',
    label: 'Starter Entry Track',
    detail: 'Free foundation lessons upon approval',
  },
  {
    value: '< 24h',
    label: 'Tracked Support Desk',
    detail: 'Audited ticket & billing resolution',
  },
] as const;

export const Hero: React.FC<HeroProps> = ({ onNavigate }) => {
  const [imgError, setImgError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  return (
    <section
      aria-label="DWAYZ Forex Academy"
      className="relative overflow-hidden border-b border-white/10 bg-[#030B1C] text-white"
    >
      {/* Subtle radial atmospheric depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 75% 42%, rgba(18, 52, 110, 0.34), transparent 74%)',
        }}
      />

      {/* Sparse background chart contour */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-[0.12]"
        style={{
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%)',
          maskImage:
            'linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%)',
        }}
      >
        <svg
          viewBox="0 0 1200 520"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          <path
            d="M0 390 Q260 330 520 295 T960 185 T1200 120"
            stroke="#F4BE2C"
            strokeWidth="2"
            strokeOpacity="0.45"
            fill="none"
          />
          {[
            { x: 90, wickTop: 315, wickBottom: 430, bodyTop: 345, bodyHeight: 55, bullish: true },
            { x: 195, wickTop: 280, wickBottom: 395, bodyTop: 305, bodyHeight: 60, bullish: true },
            { x: 300, wickTop: 300, wickBottom: 410, bodyTop: 320, bodyHeight: 48, bullish: false },
            { x: 405, wickTop: 255, wickBottom: 375, bodyTop: 278, bodyHeight: 66, bullish: true },
            { x: 510, wickTop: 225, wickBottom: 345, bodyTop: 250, bodyHeight: 58, bullish: true },
            { x: 615, wickTop: 245, wickBottom: 360, bodyTop: 268, bodyHeight: 54, bullish: false },
            { x: 720, wickTop: 195, wickBottom: 325, bodyTop: 220, bodyHeight: 72, bullish: true },
            { x: 825, wickTop: 160, wickBottom: 285, bodyTop: 185, bodyHeight: 68, bullish: true },
            { x: 930, wickTop: 180, wickBottom: 290, bodyTop: 202, bodyHeight: 46, bullish: false },
            { x: 1035, wickTop: 125, wickBottom: 255, bodyTop: 150, bodyHeight: 74, bullish: true },
            { x: 1140, wickTop: 95, wickBottom: 215, bodyTop: 118, bodyHeight: 62, bullish: true },
          ].map((c) => {
            const color = c.bullish ? '#00A884' : '#EF4444';
            return (
              <g key={c.x}>
                <line
                  x1={c.x}
                  y1={c.wickTop}
                  x2={c.x}
                  y2={c.wickBottom}
                  stroke={color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <rect
                  x={c.x - 10}
                  y={c.bodyTop}
                  width="20"
                  height={c.bodyHeight}
                  rx="3"
                  fill={color}
                  fillOpacity={c.bullish ? '0.62' : '0.55'}
                  stroke={color}
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        {/* Main Hero Split */}
        <div className="grid grid-cols-1 items-stretch gap-10 py-12 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-16">
          {/* Left Column: Focal Proposition & Primary CTA */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="flex flex-col justify-center lg:col-span-7"
          >
            <div className="flex items-center gap-5 sm:gap-6">
              {!logoError ? (
                <img
                  src={ASSETS.logo}
                  alt="DWAYZ Forex Academy logo"
                  width={128}
                  height={128}
                  decoding="async"
                  fetchPriority="high"
                  onError={() => setLogoError(true)}
                  className="h-24 w-24 sm:h-28 sm:w-28 lg:h-32 lg:w-32 rounded-2xl border-2 border-[#F4BE2C]/65 bg-black object-cover shrink-0 shadow-[0_26px_58px_-10px_rgba(244,190,44,0.42),0_18px_36px_-6px_rgba(0,0,0,0.92)]"
                />
              ) : (
                <div className="flex h-24 w-24 sm:h-28 sm:w-28 lg:h-32 lg:w-32 shrink-0 items-center justify-center rounded-2xl border-2 border-[#F4BE2C]/70 bg-[#07152B] font-display text-4xl font-bold text-[#F4BE2C] shadow-[0_26px_58px_-10px_rgba(244,190,44,0.42),0_18px_36px_-6px_rgba(0,0,0,0.92)]">
                  D
                </div>
              )}
              <div className="min-w-0">
                <p className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl lg:text-[26px]">
                  DWAYZ <span className="text-[#F4BE2C]">Forex Academy</span>
                </p>
                <p className="mt-1 text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  Uganda &amp; Online Cohort LMS · Education Only
                </p>
              </div>
            </div>

            <h1 className="mt-6 max-w-2xl font-display text-[clamp(2.25rem,4.5vw,3.9rem)] font-bold tracking-tight text-white leading-[1.06] text-balance">
              Disciplined Forex Education Built on{' '}
              <span className="text-[#F4BE2C]">Risk &amp; Structure</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
              Master currency market mechanics, institutional price action, and emotional control
              through our nine-module curriculum. Start free on the foundation track and upgrade
              transparently in UGX when ready.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-7 py-3 text-sm sm:text-base font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Start Free Track</span>
                <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-white/25 bg-[#07152B] px-6 py-3 text-sm sm:text-base font-semibold text-white transition-colors duration-150 hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Curriculum
              </button>

              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex min-h-[44px] items-center justify-center px-2 py-2 text-sm font-semibold text-[#B8C2D2] transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Member Login
              </button>
            </div>

            <p className="mt-6 text-xs leading-relaxed text-[#94A3B8]">
              Learn. Grow. Excel. Structured training and demo execution—never trade signals or
              investment advice.
            </p>
          </motion.div>

          {/* Right Column: Clean Editorial Media Frame */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.05, ease: EASE_OUT_EXPO }}
            className="flex justify-center lg:col-span-5 lg:justify-end"
          >
            <div className="relative aspect-[4/5] w-full max-w-[400px] overflow-hidden rounded-2xl border border-white/15 bg-[#07152B] lg:aspect-auto lg:h-full lg:min-h-[430px] lg:max-w-none">
              {!imgError ? (
                <img
                  src={ASSETS.heroBg}
                  alt="Student reading The Disciplined Trader in front of DWAYZ Forex Academy price charts"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="async"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#07152B] p-8 text-center">
                  <p className="font-display text-2xl font-bold text-white">
                    DWAYZ <span className="text-[#F4BE2C]">Forex Academy</span>
                  </p>
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030B1C]/85 via-transparent to-[#030B1C]/20"
              />
            </div>
          </motion.div>
        </div>

        {/* Full-Width 4-Column Curriculum Standards Strip */}
        <div className="grid grid-cols-2 gap-6 border-t border-white/10 py-7 lg:grid-cols-4 lg:gap-8">
          {HERO_STANDARDS.map((item) => (
            <div key={item.label} className="min-w-0">
              <p className="font-mono-tabular text-2xl font-bold text-[#F4BE2C] sm:text-3xl">
                {item.value}
              </p>
              <p className="mt-1 text-sm font-semibold text-white">{item.label}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
