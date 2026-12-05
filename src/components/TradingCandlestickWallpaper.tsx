import React from 'react';

interface TradingCandlestickWallpaperProps {
  patternId: string;
}

interface CandleSpec {
  x: number;
  wickTop: number;
  wickBottom: number;
  bodyTop: number;
  bodyHeight: number;
  bullish: boolean;
}

const CANDLES: CandleSpec[] = [
  { x: 14, wickTop: 86, wickBottom: 128, bodyTop: 96, bodyHeight: 22, bullish: true },
  { x: 34, wickTop: 74, wickBottom: 112, bodyTop: 82, bodyHeight: 20, bullish: true },
  { x: 54, wickTop: 78, wickBottom: 116, bodyTop: 84, bodyHeight: 16, bullish: false },
  { x: 74, wickTop: 62, wickBottom: 104, bodyTop: 70, bodyHeight: 24, bullish: true },
  { x: 94, wickTop: 52, wickBottom: 92, bodyTop: 60, bodyHeight: 18, bullish: true },
  { x: 114, wickTop: 58, wickBottom: 98, bodyTop: 64, bodyHeight: 22, bullish: false },
  { x: 134, wickTop: 70, wickBottom: 114, bodyTop: 80, bodyHeight: 20, bullish: false },
  { x: 154, wickTop: 54, wickBottom: 102, bodyTop: 66, bodyHeight: 24, bullish: true },
  { x: 174, wickTop: 38, wickBottom: 84, bodyTop: 48, bodyHeight: 26, bullish: true },
  { x: 194, wickTop: 42, wickBottom: 78, bodyTop: 48, bodyHeight: 14, bullish: false },
  { x: 214, wickTop: 28, wickBottom: 74, bodyTop: 38, bodyHeight: 24, bullish: true },
  { x: 234, wickTop: 36, wickBottom: 82, bodyTop: 46, bodyHeight: 18, bullish: false },
];

export const TradingCandlestickWallpaper: React.FC<
  TradingCandlestickWallpaperProps
> = ({ patternId }) => {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22]"
    >
      <defs>
        <pattern
          id={patternId}
          width="240"
          height="160"
          patternUnits="userSpaceOnUse"
        >
          {/* Subtle trading chart grid */}
          <path
            d="M0 40 H240 M0 80 H240 M0 120 H240 M60 0 V160 M120 0 V160 M180 0 V160"
            stroke="#94A3B8"
            strokeWidth="0.6"
            strokeOpacity="0.14"
            fill="none"
          />

          {/* Subtle EMA trendline */}
          <path
            d="M0 112 Q45 96 85 82 T165 68 T240 52"
            stroke="#F4BE2C"
            strokeWidth="1.2"
            strokeOpacity="0.32"
            fill="none"
          />

          {/* Trading candlesticks */}
          {CANDLES.map((c) => {
            const color = c.bullish ? '#00A884' : '#EF4444';
            return (
              <g key={c.x} opacity="0.72">
                <line
                  x1={c.x}
                  y1={c.wickTop}
                  x2={c.x}
                  y2={c.wickBottom}
                  stroke={color}
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <rect
                  x={c.x - 4.5}
                  y={c.bodyTop}
                  width="9"
                  height={c.bodyHeight}
                  rx="1.2"
                  fill={color}
                  fillOpacity={c.bullish ? '0.68' : '0.58'}
                  stroke={color}
                  strokeWidth="0.8"
                />
              </g>
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
};
