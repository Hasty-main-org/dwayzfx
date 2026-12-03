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
      {/* Ambient architectural candlestick skyline & midnight lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 60% at 72% 48%, rgba(16, 48, 102, 0.45), transparent 72%)',
        }}
      />

      <svg
        aria-hidden="true"
        viewBox="0 0 1440 520"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
        fill="none"
      >
        <defs>
          <linearGradient id="heroChartFade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#030B1C" stopOpacity="1" />
            <stop offset="35%" stopColor="#030B1C" stopOpacity="0.65" />
            <stop offset="65%" stopColor="#030B1C" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#030B1C" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        {/* Subtle institutional candlestick silhouette across the background horizon */}
        <g>
          {[
            { x: 560, y1: 310, y2: 390, bodyY: 325, h: 42, bull: true },
            { x: 600, y1: 280, y2: 355, bodyY: 295, h: 38, bull: true },
            { x: 640, y1: 300, y2: 370, bodyY: 312, h: 34, bull: false },
            { x: 680, y1: 250, y2: 340, bodyY: 268, h: 48, bull: true },
            { x: 720, y1: 230, y2: 310, bodyY: 245, h: 44, bull: true },
            { x: 760, y1: 255, y2: 330, bodyY: 268, h: 36, bull: false },
            { x: 800, y1: 210, y2: 300, bodyY: 228, h: 46, bull: true },
            { x: 840, y1: 240, y2: 320, bodyY: 252, h: 42, bull: false },
            { x: 880, y1: 195, y2: 280, bodyY: 210, h: 46, bull: true },
            { x: 920, y1: 160, y2: 250, bodyY: 175, h: 52, bull: true },
            { x: 960, y1: 185, y2: 270, bodyY: 198, h: 44, bull: false },
            { x: 1000, y1: 145, y2: 240, bodyY: 162, h: 50, bull: true },
            { x: 1040, y1: 120, y2: 210, bodyY: 138, h: 48, bull: true },
            { x: 1080, y1: 155, y2: 235, bodyY: 170, h: 36, bull: false },
            { x: 1120, y1: 110, y2: 200, bodyY: 128, h: 46, bull: true },
            { x: 1160, y1: 95, y2: 185, bodyY: 110, h: 52, bull: true },
            { x: 1200, y1: 130, y2: 215, bodyY: 145, h: 40, bull: false },
            { x: 1240, y1: 85, y2: 175, bodyY: 102, h: 48, bull: true },
            { x: 1280, y1: 70, y2: 160, bodyY: 88, h: 50, bull: true },
            { x: 1320, y1: 105, y2: 190, bodyY: 118, h: 42, bull: false },
            { x: 1360, y1: 75, y2: 165, bodyY: 92, h: 46, bull: true },
          ].map((bar) => (
            <g key={bar.x}>
              <line
                x1={bar.x}
                y1={bar.y1}
                x2={bar.x}
                y2={bar.y2}
                stroke={bar.bull ? '#10B981' : '#EF4444'}
                strokeWidth="2.5"
              />
              <rect
                x={bar.x - 6}
                y={bar.bodyY}
                width="12"
                height={bar.h}
                rx="1.5"
                fill={bar.bull ? '#10B981' : '#EF4444'}
              />
            </g>
          ))}
        </g>
        <rect x="0" y="0" width="1440" height="520" fill="url(#heroChartFade)" />
      </svg>

      <div className="relative mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-6 pt-8 pb-6 sm:pt-10 sm:pb-8 lg:grid-cols-12 lg:gap-8 lg:pt-8 lg:pb-6">
          {/* Left Text Hierarchy matching iconic DWAYZ impression */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
            className="relative z-10 lg:col-span-6 xl:col-span-6"
          >
            <div className="max-w-xl">
              <h1 className="font-sans text-[clamp(3.25rem,11vw,5.4rem)] font-extrabold tracking-tight text-white leading-[0.92]">
                Dwayz
              </h1>
              <p className="mt-1 text-[clamp(1.65rem,5.2vw,2.75rem)] font-bold tracking-tight text-[#F4BE2C] leading-[1.08]">
                Forex Academy
              </p>

              <div className="mt-3.5 inline-block max-w-full border-b-2 border-[#F4BE2C] pb-2.5 pr-4">
                <p className="text-base font-semibold tracking-wide text-white sm:text-xl whitespace-nowrap">
                  Learn <span className="mx-2.5 text-[#F4BE2C]">•</span> Grow{' '}
                  <span className="mx-2.5 text-[#F4BE2C]">•</span> Excel
                </p>
              </div>

              <p className="mt-5 text-[clamp(1.125rem,3.2vw,1.5rem)] font-medium leading-snug text-white text-balance">
                Your Success in Education
                <br className="hidden sm:inline" /> Builds a{' '}
                <span className="font-bold text-[#F4BE2C]">Brighter Future.</span>
              </p>

              <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  onClick={() => onNavigate('signup')}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-full bg-[#F4BE2C] px-8 py-3.5 text-sm sm:text-base font-bold text-[#030B1C] shadow-[0_12px_28px_-10px_rgba(244,190,44,0.6)] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
                >
                  <span>Start Learning Today</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                </motion.button>

                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="inline-flex min-h-[50px] items-center justify-center rounded-full border border-white/25 bg-[#07152B]/85 px-6 py-3.5 text-sm sm:text-base font-semibold text-white transition-colors duration-150 hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
                >
                  Member Login
                </button>
              </div>
            </div>
          </motion.div>

          {/* Right Artwork: original herogb portrait seamlessly blended into #030B1C */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.06, ease: EASE_OUT_EXPO }}
            className="relative lg:col-span-6 xl:col-span-6 flex justify-center lg:justify-end"
          >
            <div className="relative aspect-[4/4.3] w-full max-w-[360px] sm:max-w-[430px] lg:max-w-[480px] overflow-hidden bg-[#030B1C]/60">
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

              {/* Smooth edge vignette to integrate portrait naturally with candlestick horizon */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 84% 84% at 52% 48%, transparent 52%, rgba(3, 11, 28, 0.72) 86%, #030B1C 100%)',
                }}
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
