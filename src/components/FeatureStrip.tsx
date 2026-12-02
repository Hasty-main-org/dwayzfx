import React from 'react';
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
        <div className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-[#F4BE2C]/80 bg-[#051026]">
          {FEATURE_BLOCKS.map((feature, index) => {
            const { Icon } = feature;
            const dividerClasses = [
              'border-b border-r lg:border-b-0 border-[#F4BE2C]/60',
              'border-b lg:border-b-0 lg:border-r border-[#F4BE2C]/60',
              'border-r lg:border-r border-[#F4BE2C]/60',
              '',
            ][index];

            return (
              <div
                key={feature.id}
                className={`flex flex-col items-center justify-center px-3 py-4 text-center sm:px-6 sm:py-6 ${dividerClasses}`}
              >
                <Icon
                  className="h-7 w-7 sm:h-9 sm:w-9 text-white mb-2 sm:mb-2.5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <h2 className="text-xs font-bold leading-snug text-white sm:text-sm md:text-base">
                  {feature.line1}
                  <br />
                  {feature.line2}
                </h2>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gold Trapezoidal Brand Strip */}
      <div className="mt-6 w-full bg-[#030B1C] pb-2">
        <div className="mx-auto flex max-w-[1360px] items-center px-4 sm:px-6 lg:px-8">
          <div className="hidden sm:block h-[2px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
          <div className="brand-trapezoid mx-auto w-full sm:w-auto sm:min-w-[480px] md:min-w-[580px] lg:min-w-[680px] bg-[#F4BE2C] px-6 sm:px-10 py-3 text-center">
            <p className="text-xs font-bold tracking-wide text-[#030B1C] sm:text-sm md:text-base leading-snug">
              Dwayz Forex Academy – {BRAND.slogan}
            </p>
          </div>
          <div className="hidden sm:block h-[2px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};
