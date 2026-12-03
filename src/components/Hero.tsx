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
        <div className="grid grid-cols-1 items-center gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:py-24">
          {/* Left Focal Copy & Conversion Actions */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="relative z-10 lg:col-span-6"
          >
            <div className="max-w-xl">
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
                Structured Forex education built around market knowledge, trading
                discipline, and strict risk awareness—designed to develop consistent,
                independent thinking rather than reliance on hype or signals.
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
      </div>
    </section>
  );
};
