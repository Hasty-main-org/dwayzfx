import React from 'react';
import { Award, BookOpen, Compass, Users } from 'lucide-react';
import { BRAND, HERO_FEATURES } from '../data/academyData';

const FEATURE_ICONS = [Award, BookOpen, Users, Compass];

export const FeatureStrip: React.FC = () => {
  return (
    <section aria-label="Academy Highlights" className="bg-[#030B1C]">
      {/* Four Feature Blocks directly beneath the hero */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#F4BE2C]/55 bg-[#07152B]">
          {HERO_FEATURES.map((feature, index) => {
            const Icon = FEATURE_ICONS[index];
            // Clean gold borders creating 2x2 on mobile/tablet and 4-column horizontal dividers on desktop
            const borderClasses = [
              'border-b border-r lg:border-b-0 border-[#F4BE2C]/40',
              'border-b lg:border-b-0 lg:border-r border-[#F4BE2C]/40',
              'border-r lg:border-r border-[#F4BE2C]/40',
              '',
            ][index];

            return (
              <div
                key={feature.id}
                className={`flex flex-col items-start justify-center gap-3 px-4 py-5 sm:px-6 sm:py-6 lg:flex-row lg:items-center lg:justify-start lg:gap-4 ${borderClasses}`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-[#F4BE2C]/35 bg-[#030B1C]">
                  <Icon className="h-5 w-5 text-white" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white sm:text-base leading-snug">
                    {feature.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#B8C2D2] leading-relaxed hidden sm:block">
                    {feature.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Brand Strip */}
      <div className="mt-6 border-y border-[#F4BE2C]/35 bg-[#07152B]">
        <div className="mx-auto flex max-w-[1320px] items-center justify-center px-4 py-3.5 sm:px-6 lg:px-8">
          <p className="text-center text-sm font-medium tracking-wide text-white sm:text-base">
            <span className="font-semibold text-[#F4BE2C]">Dwayz Forex Academy</span>
            <span className="mx-2.5 text-[#F4BE2C]" aria-hidden="true">
              –
            </span>
            <span>{BRAND.slogan}</span>
          </p>
        </div>
      </div>
    </section>
  );
};
