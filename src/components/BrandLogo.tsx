import React, { useState } from 'react';
import { ASSETS } from '../data/academyData';

interface BrandLogoProps {
  onClick?: () => void;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ onClick, compact = false }) => {
  const [logoError, setLogoError] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-3 text-left focus-visible:outline-[#F4BE2C] shrink-0 cursor-pointer"
      aria-label="DWAYZ Forex Academy Home"
    >
      {!logoError ? (
        <img
          src={ASSETS.logo}
          alt="D-WAYZ FX Logo"
          onError={() => setLogoError(true)}
          className="h-11 w-11 rounded-lg border border-white/15 bg-black object-cover shrink-0 transition-transform duration-150 group-hover:scale-[1.02]"
        />
      ) : (
        <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4BE2C]/60 bg-[#07152B] font-bold text-[#F4BE2C]">
          D
        </span>
      )}

      <span className="flex flex-col leading-none">
        <span
          className={`font-bold tracking-tight text-white ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          }`}
        >
          Dwayz
        </span>
        <span className="mt-0.5 text-[11px] font-semibold tracking-wide text-[#F4BE2C]">
          Forex Academy
        </span>
      </span>
    </button>
  );
};
