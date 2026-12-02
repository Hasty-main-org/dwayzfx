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
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 py-8 sm:py-10 lg:grid-cols-12 lg:gap-8 lg:py-8">
          {/* Left Text Hierarchy with fluid typography across 320px–1920px */}
          <div className="relative z-10 lg:col-span-6 xl:col-span-5">
            <div className="max-w-lg">
              <h1 className="text-[clamp(2.85rem,11vw,5.125rem)] font-extrabold tracking-tight text-white leading-[0.95]">
                Dwayz
              </h1>
              <p className="mt-1.5 text-[clamp(1.375rem,5.2vw,2.25rem)] font-bold tracking-tight text-[#F4BE2C] leading-tight">
                Forex Academy
              </p>

              <div className="mt-4 inline-block max-w-full border-b-2 border-[#F4BE2C] pb-2.5 pr-3 sm:pr-5">
                <p className="text-base font-bold tracking-wide text-white sm:text-lg lg:text-xl whitespace-nowrap">
                  Learn <span className="mx-1.5 sm:mx-2 text-white">•</span> Grow{' '}
                  <span className="mx-1.5 sm:mx-2 text-white">•</span> Excel
                </p>
              </div>

              <p className="mt-5 text-[clamp(1.125rem,3.6vw,1.5rem)] font-semibold leading-snug text-white">
                Your Success in Education
                <br />
                Builds a <span className="text-[#F4BE2C]">Brighter Future.</span>
              </p>

              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-full bg-[#F4BE2C] px-7 py-3.5 text-sm sm:text-base font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] cursor-pointer"
                >
                  <span>Start Learning Today</span>
                  <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>

          {/* Right Artwork: herogb.jpg with soft fading edges on all sides into #030B1C */}
          <div className="relative lg:col-span-6 xl:col-span-7 flex justify-center lg:justify-end">
            <div className="relative aspect-[3/4] w-full max-w-[330px] sm:max-w-[380px] lg:max-w-[400px] xl:max-w-[430px] overflow-hidden bg-[#030B1C]">
              {!imgError ? (
                <img
                  src={ASSETS.heroBg}
                  alt="Trader reading The Disciplined Trader in front of Dwayz Forex Academy sign and candlestick chart"
                  onError={() => setImgError(true)}
                  className="hero-fade-mask h-full w-full object-cover object-center"
                />
              ) : (
                <div className="h-full w-full bg-[#07152B]" />
              )}

              {/* Extra radial vignette & subtle edge scrim to blend edges seamlessly into #030B1C */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 85% 85% at 50% 48%, transparent 56%, rgba(3, 11, 28, 0.72) 86%, #030B1C 100%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
