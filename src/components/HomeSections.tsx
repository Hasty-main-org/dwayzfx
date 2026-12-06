import React from 'react';
import { motion } from 'motion/react';
import { Layers, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import { PageId } from '../types';

interface HomeSectionsProps {
  onNavigate?: (page: PageId) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const BENEFITS = [
  {
    index: '01.',
    title: 'Structured Learning',
    description:
      'Step-by-step modules from market basics to disciplined execution.',
    Icon: Layers,
  },
  {
    index: '02.',
    title: 'Market Knowledge',
    description:
      'Clear analysis of currency structure, key levels, and liquidity.',
    Icon: TrendingUp,
  },
  {
    index: '03.',
    title: 'Learning Community',
    description:
      'A moderated trader network focused on accountability and growth.',
    Icon: Users,
  },
  {
    index: '04.',
    title: 'Risk Awareness',
    description:
      'Capital protection through position sizing and drawdown limits.',
    Icon: ShieldCheck,
  },
] as const;

export const HomeSections: React.FC<HomeSectionsProps> = () => {
  return (
    <section
      aria-labelledby="what-you-get-heading"
      className="border-t border-[#F4BE2C]/35 bg-white text-[#030B1C]"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
        className="mx-auto my-6 sm:my-10 max-w-[1280px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-14 sm:px-10 sm:py-18 lg:px-12 lg:py-20"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.2em] text-[#9A6700] uppercase">
            What You Get
          </p>
          <h2
            id="what-you-get-heading"
            className="mt-2.5 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance"
          >
            Serious Forex Education
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#334155]">
            DWAYZ Forex Academy delivers Forex education in Uganda and online—uniting price
            action, Forex trading psychology, and trading discipline and risk management without
            hype.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-7">
          {BENEFITS.map((benefit) => {
            const { Icon } = benefit;
            return (
              <div
                key={benefit.index}
                className="space-y-3.5 rounded-3xl border border-[#07152B]/10 bg-white p-7 shadow-[0_14px_34px_-10px_rgba(3,11,28,0.14),0_4px_14px_-4px_rgba(217,155,19,0.16)] transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                    {benefit.index}
                  </span>
                  <Icon
                    className="h-5 w-5 text-[#030B1C]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <h3 className="font-display text-xl font-bold text-[#030B1C]">
                  {benefit.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  {benefit.description}
                </p>
              </div>
            );
          })}
        </div>
      </motion.div>
    </section>
  );
};
