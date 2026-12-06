import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { ASSETS } from '../data/academyData';
import { PageId } from '../types';

interface HeroProps {
  onNavigate: (page: PageId) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const Hero: React.FC<HeroProps> = ({ onNavigate }) => {
  const [imgError, setImgError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  return (
    <section
      aria-label="DWAYZ Forex Academy"
      className="relative overflow-hidden bg-[#030B1C] text-white"
    >
      {/* Restrained midnight radial lighting behind the hero composition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 58% 55% at 72% 48%, rgba(16, 48, 102, 0.36), transparent 72%)',
        }}
      />

      <div className="relative mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="relative z-10 grid grid-cols-1 items-center gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:py-24">
          {/* Left Focal Copy & Conversion Actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="relative z-10 lg:col-span-6"
          >
            <div className="max-w-xl">
              {!logoError && (
                <div className="mb-6 inline-flex items-center rounded-2xl border border-[#F4BE2C]/30 bg-black p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                  <img
                    src={ASSETS.logo}
                    alt="DWAYZ Forex Academy Logo"
                    onError={() => setLogoError(true)}
                    className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl object-contain"
                  />
                </div>
              )}

              <h1 className="font-sans text-[clamp(2.35rem,5.2vw,3.9rem)] font-extrabold tracking-tight text-white leading-[1.04] text-balance">
                DWAYZ FOREX <span className="text-[#F4BE2C]">Academy</span>
              </h1>

              <h2 className="mt-3 inline-block border-b border-[#F4BE2C]/65 pb-3 font-display text-[clamp(1.65rem,3.6vw,2.5rem)] font-bold tracking-tight text-white leading-[1.12] text-balance">
                Learn. Grow. <span className="text-[#F4BE2C]">Excel.</span>
              </h2>

              <p className="mt-4 text-[clamp(1.15rem,2.4vw,1.45rem)] font-semibold tracking-tight text-[#E2E8F0] leading-snug text-balance">
                Master the art of Forex trading.
              </p>

              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
                Structured Forex trading education in Uganda built around market knowledge,
                Forex trading psychology, and trading discipline and risk management—designed
                to develop consistent, independent thinking rather than reliance on hype or
                signals.
              </p>

              <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('signup')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F4BE2C] px-8 py-3.5 text-sm sm:text-base font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/25 bg-white/[0.06] px-7 py-3.5 text-sm sm:text-base font-semibold text-white transition-colors duration-150 hover:border-white hover:bg-white hover:text-[#030B1C] whitespace-nowrap cursor-pointer"
                >
                  Login
                </button>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Original Approved Hero Portrait Elegantly Placed */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.42, delay: 0.05, ease: EASE_OUT_EXPO }}
            className="relative lg:col-span-6 flex justify-center lg:justify-end"
          >
            <div className="relative aspect-[3/4] w-full max-w-[330px] sm:max-w-[380px] lg:max-w-[420px] overflow-hidden bg-[#030B1C]">
              {!imgError ? (
                <img
                  src={ASSETS.heroBg}
                  alt="Student reading The Disciplined Trader in front of DWAYZ Forex Academy chart"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  decoding="async"
                  onError={() => setImgError(true)}
                  className="hero-fade-mask h-full w-full object-cover object-center"
                />
              ) : (
                <div className="h-full w-full bg-[#07152B]" />
              )}

              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 84% 84% at 50% 48%, transparent 55%, rgba(3, 11, 28, 0.72) 86%, #030B1C 100%)',
                }}
              />
            </div>
          </motion.div>
        </div>

        {/* Sparse, transparent trading candlestick background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-[0.16]"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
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
      </div>
    </section>
  );
};
