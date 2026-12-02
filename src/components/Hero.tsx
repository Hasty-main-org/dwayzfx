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
      aria-label="DWAYZ Forex Academy Introduction"
      className="relative overflow-hidden bg-[#030B1C] text-white"
    >
      {/* Subtle architectural navy lighting behind hero composition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 72% 45%, rgba(18, 49, 102, 0.42), transparent 72%)',
        }}
      />

      <div className="relative mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 py-8 sm:py-12 lg:grid-cols-12 lg:gap-10 lg:py-10">
          {/* Left Text Hierarchy with crisp staggered Motion reveal */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
            className="relative z-10 lg:col-span-6 xl:col-span-5"
          >
            <div className="max-w-lg">
              <p className="text-xs font-semibold tracking-[0.22em] text-[#B8C2D2] uppercase">
                Institutional Forex Education
              </p>

              <h1 className="mt-2 font-display text-[clamp(2.85rem,10vw,5rem)] font-bold tracking-tight text-white leading-[0.96] text-balance">
                Dwayz
              </h1>
              <p className="mt-1.5 text-[clamp(1.375rem,4.8vw,2.15rem)] font-bold tracking-tight text-[#F4BE2C] leading-tight">
                Forex Academy
              </p>

              <div className="mt-4 inline-block max-w-full border-b border-[#F4BE2C]/80 pb-2.5 pr-4">
                <p className="text-base font-semibold tracking-wide text-white sm:text-lg whitespace-nowrap">
                  Learn <span className="mx-2 text-[#F4BE2C]">·</span> Grow{' '}
                  <span className="mx-2 text-[#F4BE2C]">·</span> Excel
                </p>
              </div>

              <p className="mt-5 text-[clamp(1.125rem,3.4vw,1.45rem)] font-medium leading-snug text-[#E2E8F0] text-balance">
                Your Success in Education Builds a{' '}
                <span className="font-semibold text-[#F4BE2C]">Brighter Future.</span>
              </p>

              <div className="mt-7">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-lg bg-[#F4BE2C] px-7 py-3.5 text-sm sm:text-base font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] cursor-pointer"
                >
                  <span>Start Learning Today</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                </motion.button>
              </div>
            </div>
          </motion.div>

          {/* Right Artwork: herogb.jpg with soft fading edges into #030B1C */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
            className="relative lg:col-span-6 xl:col-span-7 flex justify-center lg:justify-end"
          >
            <div className="relative aspect-[3/4] w-full max-w-[330px] sm:max-w-[380px] lg:max-w-[400px] xl:max-w-[430px] overflow-hidden bg-[#030B1C]">
              {!imgError ? (
                <img
                  src={ASSETS.heroBg}
                  alt="Trader reading The Disciplined Trader in front of Dwayz Forex Academy sign and candlestick chart"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="hero-fade-mask h-full w-full object-cover object-center"
                />
              ) : (
                <div className="h-full w-full bg-[#07152B]" />
              )}

              {/* Extra radial vignette & subtle edge scrim to blend edges seamlessly into #030B1C */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 85% 85% at 50% 48%, transparent 56%, rgba(3, 11, 28, 0.72) 86%, #030B1C 100%)',
                }}
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

