import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { ASSETS } from '../../data/academyData';

interface LifestyleIntroProps {
  onEnter: () => void;
  onExitToAcademy: () => void;
}

export const LifestyleIntro: React.FC<LifestyleIntroProps> = ({
  onEnter,
  onExitToAcademy,
}) => {
  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      aria-labelledby="lifestyle-intro-title"
      className="relative z-20 flex min-h-screen w-full flex-col items-center justify-between px-4 py-8 text-center sm:px-8 sm:py-12"
    >
      {/* Top Exit Bar */}
      <div className="flex w-full max-w-[1320px] items-center justify-between">
        <button
          type="button"
          onClick={onExitToAcademy}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#030B1C]/85 px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>DWAYZ Academy</span>
        </button>

        <div className="flex items-center gap-2.5">
          <img
            src={ASSETS.logo}
            alt="DWAYZ Mark"
            className="h-8 w-8 rounded-md border border-[#F4BE2C]/35 object-cover"
          />
          <span className="font-display text-xs font-bold tracking-[0.22em] text-[#F4BE2C] uppercase">
            DWAYZ
          </span>
        </div>
      </div>

      {/* Center Gateway Introduction */}
      <div className="my-auto flex max-w-2xl flex-col items-center rounded-3xl border border-[#F4BE2C]/25 bg-[#020611]/78 px-6 py-10 shadow-[0_24px_80px_rgba(0,0,0,0.75)] sm:px-12 sm:py-14">
        <p className="text-xs font-semibold tracking-[0.28em] text-[#F4BE2C] uppercase">
          DWAYZ LIFESTYLE
        </p>

        <h1
          id="lifestyle-intro-title"
          className="mt-4 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl text-balance"
        >
          BEYOND THE ORDINARY.
        </h1>

        <p className="mt-4 max-w-md text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
          A glimpse into the world of DWAYZ.
        </p>

        <button
          type="button"
          onClick={onEnter}
          className="mt-8 inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#F4BE2C] to-[#D99B13] px-7 py-3.5 text-sm font-bold tracking-wide text-[#030B1C] shadow-[0_12px_36px_-6px_rgba(244,190,44,0.5)] transition-transform duration-150 hover:-translate-y-0.5"
        >
          <span>ENTER EXPERIENCE</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="font-mono-tabular text-xs text-[#94A3B8]">
        Interactive 3D Environment · Desktop &amp; Mobile
      </p>
    </motion.section>
  );
};
