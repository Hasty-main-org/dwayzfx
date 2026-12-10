import React, { useState } from 'react';
import { ASSETS } from '../data/academyData';

interface BrandLogoProps {
  onClick?: () => void;
  compact?: boolean;
  variant?: 'header' | 'default';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  onClick,
  compact = false,
  variant = 'default',
}) => {
  const [logoError, setLogoError] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-2.5 text-left focus-visible:outline-[#F4BE2C] shrink-0 whitespace-nowrap cursor-pointer"
      aria-label="DWAYZ Forex Academy Home"
    >
      {!logoError ? (
        <img
          src={ASSETS.logo}
          alt="DWAYZ Forex Academy"
          onError={() => setLogoError(true)}
          className="h-9 w-9 rounded-lg border border-white/15 bg-black object-cover shrink-0 transition-transform duration-150 group-hover:scale-[1.02]"
        />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4BE2C]/60 bg-[#07152B] font-bold text-[#F4BE2C]">
          D
        </span>
      )}

      {variant === 'header' ? (
        <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap">
          DWAYZ <span className="text-[#F4BE2C]">Academy</span>
        </span>
      ) : (
        <span className="flex flex-col leading-none">
          <span
            className={`font-bold tracking-tight text-white ${
              compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
            }`}
          >
            DWAYZ
          </span>
          <span className="mt-1 text-[10px] font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase whitespace-nowrap">
            FOREX ACADEMY
          </span>
        </span>
      )}
    </button>
  );
};
