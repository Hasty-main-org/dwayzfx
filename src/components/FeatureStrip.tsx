import React from 'react';
import { motion } from 'motion/react';
import { GraduationCap, TrendingUp, Trophy, Users } from 'lucide-react';
import { BRAND } from '../data/academyData';

const FEATURE_BLOCKS = [
  {
    id: 'expert-led',
    line1: 'Expert-Led',
    line2: 'Education',
    Icon: GraduationCap,
  },
  {
    id: 'practical-knowledge',
    line1: 'Practical',
    line2: 'Knowledge',
    Icon: TrendingUp,
  },
  {
    id: 'supportive-community',
    line1: 'Supportive',
    line2: 'Community',
    Icon: Users,
  },
  {
    id: 'path-to-success',
    line1: 'A Path to',
    line2: 'Success',
    Icon: Trophy,
  },
] as const;

export const FeatureStrip: React.FC = () => {
  return (
    <section aria-label="Academy Highlights" className="relative z-20 bg-[#030B1C] pb-8 pt-1">
      {/* Four Feature Blocks directly beneath the hero with crisp gold frame */}
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-[#F4BE2C]/80 bg-[#040F23]/95 shadow-[0_18px_45px_-16px_rgba(0,0,0,0.75)]"
        >
          {FEATURE_BLOCKS.map((feature, index) => {
            const { Icon } = feature;
            const mobileBorder =
              index === 0
                ? 'border-b border-r lg:border-b-0 lg:border-r-0 border-[#F4BE2C]/25'
                : index === 1
                  ? 'border-b lg:border-b-0 border-[#F4BE2C]/25'
                  : index === 2
                    ? 'border-r lg:border-r-0 border-[#F4BE2C]/25'
                    : '';

            return (
              <div
                key={feature.id}
                className={`relative flex flex-col items-center justify-center px-3 py-5 text-center transition-colors duration-150 hover:bg-[#07152B] sm:px-6 sm:py-6 ${mobileBorder}`}
              >
                {/* Centered gold hairline divider between desktop columns matching reference */}
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="hidden lg:block absolute left-0 top-1/2 h-14 w-px -translate-y-1/2 bg-[#F4BE2C]/60"
                  />
                )}
                <Icon
                  className="mb-2.5 h-7 w-7 sm:h-9 sm:w-9 text-white"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h2 className="text-xs font-semibold leading-snug text-white sm:text-sm md:text-base">
                  {feature.line1}
                  <br />
                  {feature.line2}
                </h2>
              </div>
            );
          })}
        </motion.div>
      </div>

      {/* Gold Trapezoidal Brand Strip */}
      <div className="mt-5 w-full bg-[#030B1C]">
        <div className="mx-auto flex max-w-[1360px] items-center px-4 sm:px-6 lg:px-8">
          <div className="hidden sm:block h-[1.5px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
          <div className="brand-trapezoid mx-auto w-full sm:w-auto sm:min-w-[480px] md:min-w-[580px] lg:min-w-[680px] bg-[#F4BE2C] px-6 sm:px-10 py-3 text-center">
            <p className="text-xs font-bold tracking-wide text-[#030B1C] sm:text-sm md:text-base leading-snug">
              Dwayz Forex Academy – {BRAND.slogan}
            </p>
          </div>
          <div className="hidden sm:block h-[1.5px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};
