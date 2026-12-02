import React from 'react';

interface BrandLogoProps {
  onClick?: () => void;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ onClick, compact = false }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-3 text-left focus-visible:outline-[#F4BE2C] shrink-0 cursor-pointer"
      aria-label="DWAYZ Forex Academy Home"
    >
      {/* Gold geometric shield & candlestick emblem */}
      <span className="relative flex h-10 w-10 items-center justify-center rounded-sm border border-[#F4BE2C]/60 bg-[#07152B] transition-colors duration-150 group-hover:border-[#F4BE2C]">
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M18 3L31 8.5V17.5C31 25.1 25.4 30.8 18 33C10.6 30.8 5 25.1 5 17.5V8.5L18 3Z"
            stroke="#F4BE2C"
            strokeWidth="1.6"
            fill="#030B1C"
          />
          {/* Rising three-candle motif inside shield */}
          <line x1="12" y1="15" x2="12" y2="25" stroke="#D99B13" strokeWidth="1.4" />
          <rect x="10.5" y="18" width="3" height="5" fill="#D99B13" />
          <line x1="18" y1="12" x2="18" y2="24" stroke="#F4BE2C" strokeWidth="1.4" />
          <rect x="16.5" y="14.5" width="3" height="6.5" fill="#F4BE2C" />
          <line x1="24" y1="9.5" x2="24" y2="21.5" stroke="#FFFFFF" strokeWidth="1.4" />
          <rect x="22.5" y="11.5" width="3" height="6.5" fill="#F4BE2C" />
        </svg>
      </span>

      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-[0.08em] text-white ${
            compact ? 'text-base' : 'text-lg sm:text-xl'
          }`}
        >
          DWAYZ
        </span>
        <span className="mt-1 text-[10px] font-semibold tracking-[0.24em] text-[#F4BE2C]">
          FOREX ACADEMY
        </span>
      </span>
    </button>
  );
};
