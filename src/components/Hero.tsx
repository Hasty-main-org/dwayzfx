import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ASSETS } from '../data/academyData';
import { PageId } from '../types';

interface HeroProps {
  onNavigate: (page: PageId) => void;
}

export const Hero: React.FC<HeroProps> = ({ onNavigate }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <section
      aria-label="DWAYZ Forex Academy Introduction"
      className="relative overflow-hidden bg-[#030B1C] text-white"
    >
      {/* Desktop: Background right-aligned study & candlestick composition with left scrim */}
      <div className="relative mx-auto max-w-[1320px]">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:min-h-[540px] xl:min-h-[580px] items-center">
          {/* Desktop Full-bleed right visual layer */}
          <div className="hidden lg:block lg:absolute lg:inset-y-0 lg:right-0 lg:w-[74%] pointer-events-none">
            {!imgError ? (
              <img
                src={ASSETS.heroStudent}
                alt="Student studying Forex candlestick charts on a laptop at a desk with finance books"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover object-right"
              />
            ) : (
              <div className="h-full w-full bg-[#07152B]" />
            )}
            {/* Smooth left-to-right scrim preserving student, desk, books, laptop & chart */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, #030B1C 0%, rgba(3, 11, 28, 0.92) 22%, rgba(3, 11, 28, 0.45) 48%, rgba(3, 11, 28, 0.08) 100%)',
              }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-20"
              style={{
                background: 'linear-gradient(to top, #030B1C 0%, transparent 100%)',
              }}
            />
          </div>

          {/* Left Text Hierarchy (Preserves reference structure verbatim) */}
          <div className="relative z-10 px-4 pt-10 pb-8 sm:px-6 lg:col-span-6 lg:px-8 lg:py-16">
            <div className="max-w-xl">
              <h1 className="font-display text-5xl font-bold tracking-tight text-white sm:text-6xl xl:text-[64px] leading-[1.05]">
                Dwayz
              </h1>
              <p className="mt-1.5 font-display text-2xl font-semibold tracking-wide text-[#F4BE2C] sm:text-3xl xl:text-[34px]">
                Forex Academy
              </p>

              <p className="mt-4 text-base font-semibold tracking-[0.14em] text-[#E6ECF5] sm:text-lg">
                Learn <span className="text-[#F4BE2C] mx-1">•</span> Grow{' '}
                <span className="text-[#F4BE2C] mx-1">•</span> Excel
              </p>

              <div className="mt-6 h-px w-24 bg-[#F4BE2C]/60" aria-hidden="true" />

              <p className="mt-6 text-xl font-medium leading-snug text-[#E6ECF5] sm:text-2xl text-balance">
                Your Success in Education
                <br />
                <span className="text-white font-semibold">Builds a Brighter Future.</span>
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-sm bg-[#F4BE2C] px-7 py-3.5 text-base font-semibold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] cursor-pointer"
                >
                  <span>Start Learning Today</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Mobile / Tablet Responsive Visual Frame (Retains original hero image cleanly without clipping) */}
          <div className="relative lg:hidden px-4 pb-8 sm:px-6">
            <div className="relative overflow-hidden border border-[#F4BE2C]/35 bg-[#07152B]">
              {!imgError ? (
                <img
                  src={ASSETS.heroStudent}
                  alt="Student studying Forex candlestick charts on a laptop at a desk with finance books"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="aspect-[16/10] w-full object-cover object-right"
                />
              ) : (
                <div className="aspect-[16/10] w-full bg-[#07152B]" />
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(3,11,28,0.45) 0%, transparent 35%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
