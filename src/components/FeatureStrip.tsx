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
    <section aria-label="Academy Highlights" className="bg-[#030B1C] pt-2">
      {/* Four Feature Blocks directly beneath the hero */}
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-[#F4BE2C]/35 bg-[#061329]"
        >
          {FEATURE_BLOCKS.map((feature, index) => {
            const { Icon } = feature;
            const dividerClasses = [
              'border-b border-r lg:border-b-0 border-white/10',
              'border-b lg:border-b-0 lg:border-r border-white/10',
              'border-r lg:border-r border-white/10',
              '',
            ][index];

            return (
              <div
                key={feature.id}
                className={`flex flex-col items-center justify-center px-3 py-5 text-center transition-colors duration-150 hover:bg-[#07152B] sm:px-6 sm:py-6 ${dividerClasses}`}
              >
                <Icon
                  className="h-6 w-6 sm:h-8 sm:w-8 text-[#F4BE2C] mb-2.5"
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
      <div className="mt-6 w-full bg-[#030B1C] pb-2">
        <div className="mx-auto flex max-w-[1360px] items-center px-4 sm:px-6 lg:px-8">
          <div className="hidden sm:block h-px flex-1 bg-[#F4BE2C]/55" aria-hidden="true" />
          <div className="brand-trapezoid mx-auto w-full sm:w-auto sm:min-w-[480px] md:min-w-[580px] lg:min-w-[680px] bg-[#F4BE2C] px-6 sm:px-10 py-3 text-center">
            <p className="text-xs font-bold tracking-wide text-[#030B1C] sm:text-sm md:text-base leading-snug">
              Dwayz Forex Academy — {BRAND.slogan}
            </p>
          </div>
          <div className="hidden sm:block h-px flex-1 bg-[#F4BE2C]/55" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};

