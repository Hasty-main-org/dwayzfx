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
      {/* Four Feature Blocks directly beneath the hero matching main.jpg */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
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
                className={`flex flex-col items-center justify-center px-4 py-5 text-center sm:px-6 sm:py-6 ${dividerClasses}`}
              >
                <Icon
                  className="h-9 w-9 text-white mb-2.5"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold leading-snug text-white sm:text-base">
                  {feature.line1}
                  <br />
                  {feature.line2}
                </h2>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gold Trapezoidal Brand Strip matching main.jpg */}
      <div className="mt-6 w-full bg-[#030B1C] pb-2">
        <div className="mx-auto flex max-w-[1320px] items-center px-4 sm:px-6 lg:px-8">
          <div className="hidden sm:block h-[2px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
          <div
            className="mx-auto w-full sm:w-auto sm:min-w-[540px] lg:min-w-[680px] bg-[#F4BE2C] px-8 py-3 text-center"
            style={{
              clipPath: 'polygon(22px 0%, calc(100% - 22px) 0%, 100% 100%, 0% 100%)',
            }}
          >
            <p className="text-sm font-bold tracking-wide text-[#030B1C] sm:text-base">
              Dwayz Forex Academy – {BRAND.slogan}
            </p>
          </div>
          <div className="hidden sm:block h-[2px] flex-1 bg-[#F4BE2C]/80" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
};
