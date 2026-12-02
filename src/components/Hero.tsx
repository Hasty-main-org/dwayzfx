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
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-6 py-8 lg:grid-cols-12 lg:gap-0 lg:py-4">
          {/* Left Text Hierarchy matching main.jpg */}
          <div className="relative z-10 lg:col-span-5 lg:py-10">
            <div className="max-w-md">
              <h1 className="text-6xl font-extrabold tracking-tight text-white sm:text-7xl xl:text-[82px] leading-[0.95]">
                Dwayz
              </h1>
              <p className="mt-1 text-2xl font-bold tracking-tight text-[#F4BE2C] sm:text-3xl xl:text-[36px] leading-tight">
                Forex Academy
              </p>

              <div className="mt-4 inline-block border-b-2 border-[#F4BE2C] pb-2.5 pr-4">
                <p className="text-lg font-bold tracking-wide text-white sm:text-xl">
                  Learn <span className="mx-2 text-white">•</span> Grow{' '}
                  <span className="mx-2 text-white">•</span> Excel
                </p>
              </div>

              <p className="mt-5 text-xl font-semibold leading-snug text-white sm:text-2xl">
                Your Success in Education
                <br />
                Builds a <span className="text-[#F4BE2C]">Brighter Future.</span>
              </p>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[#F4BE2C] px-7 py-3.5 text-base font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] cursor-pointer"
                >
                  <span>Start Learning Today</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>

          {/* Right Artwork: Exact main_35a5c85b.jpg hero visual (student, books, laptop, candlestick chart) */}
          <div className="relative lg:col-span-7">
            <div className="relative aspect-[682/432] w-full overflow-hidden rounded-2xl lg:rounded-none bg-[#030B1C]">
              {!imgError ? (
                <img
                  src={ASSETS.heroMain}
                  alt="Dwayz Forex Academy student writing notes at a desk with books on discipline, knowledge, and success, a laptop, and a Forex candlestick chart background"
                  onError={() => setImgError(true)}
                  className="pointer-events-none absolute max-w-none select-none"
                  style={{
                    width: '158.35%',
                    height: '166.67%',
                    left: '-58.35%',
                    top: '-18.98%',
                  }}
                />
              ) : (
                <div className="h-full w-full bg-[#07152B]" />
              )}

              {/* Seamless navy edge blend so left edge & bottom edge integrate cleanly into #030B1C */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, #030B1C 0%, rgba(3, 11, 28, 0.55) 7%, transparent 18%), linear-gradient(to top, #030B1C 0%, transparent 10%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
