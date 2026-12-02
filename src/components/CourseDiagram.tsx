import React from 'react';
import { CourseDiagramType } from '../types';

interface CourseDiagramProps {
  type: CourseDiagramType;
  className?: string;
}

export const CourseDiagram: React.FC<CourseDiagramProps> = ({ type, className = '' }) => {
  return (
    <div
      className={`relative overflow-hidden bg-[#030B1C] border-b border-[#F4BE2C]/20 ${className}`}
      aria-hidden="true"
    >
      {/* Subtle coordinate grid backdrop */}
      <svg
        viewBox="0 0 360 180"
        className="h-full w-full block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Background Grid */}
        <g stroke="#B8C2D2" strokeOpacity="0.08" strokeWidth="1">
          <line x1="0" y1="36" x2="360" y2="36" />
          <line x1="0" y1="72" x2="360" y2="72" />
          <line x1="0" y1="108" x2="360" y2="108" />
          <line x1="0" y1="144" x2="360" y2="144" />
          <line x1="60" y1="0" x2="60" y2="180" />
          <line x1="120" y1="0" x2="120" y2="180" />
          <line x1="180" y1="0" x2="180" y2="180" />
          <line x1="240" y1="0" x2="240" y2="180" />
          <line x1="300" y1="0" x2="300" y2="180" />
        </g>

        {type === 'foundations' && (
          <g>
            {/* Currency pair equilibrium & session blocks */}
            <rect x="34" y="48" width="90" height="44" rx="2" fill="#07152B" stroke="#F4BE2C" strokeWidth="1.2" />
            <text x="79" y="68" textAnchor="middle" fill="#F4BE2C" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">BASE</text>
            <text x="79" y="83" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontFamily="IBM Plex Mono, monospace">EUR · GBP</text>

            <path d="M136 70H224" stroke="#F4BE2C" strokeWidth="1.4" strokeDasharray="4 4" />
            <circle cx="180" cy="70" r="14" fill="#07152B" stroke="#F4BE2C" strokeWidth="1.4" />
            <text x="180" y="74" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontFamily="IBM Plex Mono, monospace">/</text>

            <rect x="236" y="48" width="90" height="44" rx="2" fill="#07152B" stroke="#B8C2D2" strokeOpacity="0.5" strokeWidth="1.2" />
            <text x="281" y="68" textAnchor="middle" fill="#B8C2D2" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">QUOTE</text>
            <text x="281" y="83" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontFamily="IBM Plex Mono, monospace">USD · JPY</text>

            {/* Session timeline */}
            <line x1="34" y1="130" x2="326" y2="130" stroke="#B8C2D2" strokeOpacity="0.3" strokeWidth="1" />
            <rect x="44" y="122" width="76" height="16" rx="2" fill="#0E2142" stroke="#B8C2D2" strokeOpacity="0.4" />
            <text x="82" y="133" textAnchor="middle" fill="#B8C2D2" fontSize="8" fontFamily="IBM Plex Mono, monospace">TOKYO</text>
            <rect x="132" y="122" width="96" height="16" rx="2" fill="#F4BE2C" fillOpacity="0.2" stroke="#F4BE2C" />
            <text x="180" y="133" textAnchor="middle" fill="#F4BE2C" fontSize="8" fontFamily="IBM Plex Mono, monospace">LONDON</text>
            <rect x="210" y="122" width="104" height="16" rx="2" fill="#FFFFFF" fillOpacity="0.1" stroke="#FFFFFF" strokeOpacity="0.5" />
            <text x="262" y="133" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontFamily="IBM Plex Mono, monospace">NEW YORK</text>
          </g>
        )}

        {type === 'charts' && (
          <g>
            {/* Axis lines */}
            <line x1="36" y1="24" x2="36" y2="148" stroke="#B8C2D2" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="36" y1="148" x2="332" y2="148" stroke="#B8C2D2" strokeOpacity="0.45" strokeWidth="1.2" />
            {/* Smooth trend line + OHLC comparison */}
            <polyline
              points="46,124 88,108 124,116 168,82 212,92 256,56 310,44"
              stroke="#F4BE2C"
              strokeWidth="2"
              fill="none"
            />
            {[
              [88, 108],
              [168, 82],
              [212, 92],
              [256, 56],
              [310, 44],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#030B1C" stroke="#F4BE2C" strokeWidth="1.6" />
            ))}
            <text x="264" y="138" fill="#B8C2D2" fontSize="9" fontFamily="IBM Plex Mono, monospace">D1 / H4 / H1</text>
          </g>
        )}

        {type === 'candlesticks' && (
          <g>
            {/* Bullish & Bearish OHLC anatomy */}
            {/* Candle 1 */}
            <line x1="78" y1="42" x2="78" y2="144" stroke="#B8C2D2" strokeWidth="1.5" />
            <rect x="68" y="68" width="20" height="48" fill="#07152B" stroke="#B8C2D2" strokeWidth="1.5" />
            {/* Candle 2 */}
            <line x1="126" y1="54" x2="126" y2="152" stroke="#D99B13" strokeWidth="1.5" />
            <rect x="116" y="78" width="20" height="42" fill="#D99B13" fillOpacity="0.35" stroke="#D99B13" strokeWidth="1.5" />
            {/* Candle 3: Bullish Engulfing */}
            <line x1="176" y1="32" x2="176" y2="146" stroke="#F4BE2C" strokeWidth="1.6" />
            <rect x="165" y="48" width="22" height="76" fill="#F4BE2C" />
            {/* Wick rejection pin bar */}
            <line x1="234" y1="28" x2="234" y2="132" stroke="#FFFFFF" strokeWidth="1.6" />
            <rect x="224" y="42" width="20" height="22" fill="#FFFFFF" />
            {/* Labels */}
            <line x1="194" y1="48" x2="296" y2="48" stroke="#F4BE2C" strokeOpacity="0.4" strokeDasharray="3 3" />
            <text x="268" y="43" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">CLOSE</text>
            <line x1="194" y1="124" x2="296" y2="124" stroke="#B8C2D2" strokeOpacity="0.4" strokeDasharray="3 3" />
            <text x="268" y="135" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">WICK</text>
          </g>
        )}

        {type === 'structure' && (
          <g>
            {/* Market Structure Wave: HL -> HH -> BOS */}
            <polyline
              points="32,140 88,88 124,114 196,52 232,82 316,28"
              stroke="#FFFFFF"
              strokeWidth="2"
              fill="none"
            />
            {/* BOS Dashed Horizontal */}
            <line x1="88" y1="88" x2="196" y2="88" stroke="#F4BE2C" strokeWidth="1.3" strokeDasharray="4 3" />
            <text x="142" y="82" textAnchor="middle" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">BOS</text>
            <line x1="196" y1="52" x2="316" y2="52" stroke="#F4BE2C" strokeWidth="1.3" strokeDasharray="4 3" />
            <text x="256" y="46" textAnchor="middle" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">BOS</text>
            {/* Swing Nodes */}
            <circle cx="88" cy="88" r="3.5" fill="#F4BE2C" />
            <text x="88" y="77" textAnchor="middle" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">HH</text>
            <circle cx="124" cy="114" r="3.5" fill="#FFFFFF" />
            <text x="124" y="128" textAnchor="middle" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">HL</text>
            <circle cx="196" cy="52" r="3.5" fill="#F4BE2C" />
            <text x="196" y="41" textAnchor="middle" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">HH</text>
            <circle cx="232" cy="82" r="3.5" fill="#FFFFFF" />
            <text x="232" y="96" textAnchor="middle" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">HL</text>
          </g>
        )}

        {type === 'support-resistance' && (
          <g>
            {/* Resistance Zone */}
            <rect x="28" y="38" width="304" height="16" fill="#F4BE2C" fillOpacity="0.16" stroke="#F4BE2C" strokeOpacity="0.55" strokeWidth="1" />
            <text x="38" y="49" fill="#F4BE2C" fontSize="8" fontFamily="IBM Plex Mono, monospace">RESISTANCE ZONE</text>
            {/* Support Zone */}
            <rect x="28" y="126" width="304" height="16" fill="#B8C2D2" fillOpacity="0.12" stroke="#B8C2D2" strokeOpacity="0.45" strokeWidth="1" />
            <text x="38" y="137" fill="#B8C2D2" fontSize="8" fontFamily="IBM Plex Mono, monospace">SUPPORT ZONE</text>
            {/* Price bounce & polarity flip */}
            <polyline
              points="44,126 94,54 146,126 196,54 242,26 276,38 320,20"
              stroke="#FFFFFF"
              strokeWidth="1.9"
              fill="none"
            />
            <circle cx="276" cy="38" r="4" fill="#F4BE2C" />
          </g>
        )}

        {type === 'supply-demand' && (
          <g>
            {/* Demand Base Zone */}
            <rect x="44" y="106" width="272" height="32" fill="#F4BE2C" fillOpacity="0.16" stroke="#F4BE2C" strokeWidth="1.2" />
            <text x="54" y="125" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">DEMAND ORIGIN (R-B-R)</text>
            {/* Price Rally -> Base -> Rally */}
            <polyline
              points="32,148 56,126 84,122 104,126 144,44 196,74 226,108 264,52 316,32"
              stroke="#FFFFFF"
              strokeWidth="2"
              fill="none"
            />
            <circle cx="226" cy="108" r="4" fill="#F4BE2C" />
          </g>
        )}

        {type === 'fvg' && (
          <g>
            {/* Three-candle Fair Value Gap */}
            {/* Candle 1 */}
            <line x1="104" y1="84" x2="104" y2="148" stroke="#B8C2D2" strokeWidth="1.5" />
            <rect x="94" y="104" width="20" height="30" fill="#B8C2D2" fillOpacity="0.3" stroke="#B8C2D2" strokeWidth="1.4" />
            {/* Candle 2 (Displacement) */}
            <line x1="154" y1="36" x2="154" y2="124" stroke="#F4BE2C" strokeWidth="1.6" />
            <rect x="143" y="44" width="22" height="72" fill="#F4BE2C" />
            {/* Candle 3 */}
            <line x1="204" y1="22" x2="204" y2="70" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="194" y="30" width="20" height="28" fill="#FFFFFF" fillOpacity="0.9" />
            {/* Highlighted FVG Band between C1 high (84) and C3 low (70) */}
            <rect x="104" y="70" width="212" height="18" fill="#F4BE2C" fillOpacity="0.18" stroke="#F4BE2C" strokeDasharray="3 3" />
            <text x="242" y="82" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">FVG IMBALANCE</text>
          </g>
        )}

        {type === 'risk' && (
          <g>
            {/* 1:3 Risk to Reward Position Box */}
            {/* Reward Box */}
            <rect x="78" y="30" width="204" height="78" fill="#F4BE2C" fillOpacity="0.16" stroke="#F4BE2C" strokeWidth="1.2" />
            <text x="180" y="72" textAnchor="middle" fill="#F4BE2C" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">REWARD (+3R)</text>
            {/* Entry Line */}
            <line x1="60" y1="108" x2="300" y2="108" stroke="#FFFFFF" strokeWidth="1.6" />
            {/* Risk Box */}
            <rect x="78" y="108" width="204" height="28" fill="#B8C2D2" fillOpacity="0.14" stroke="#B8C2D2" strokeOpacity="0.6" strokeWidth="1.2" />
            <text x="180" y="126" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">STOP LOSS (-1R)</text>
            <text x="78" y="154" fill="#B8C2D2" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">FIXED RISK: 1.0% ACCOUNT</text>
          </g>
        )}

        {type === 'psychology' && (
          <g>
            {/* Disciplined Equity Curve vs Emotional Volatility */}
            <line x1="36" y1="146" x2="326" y2="146" stroke="#B8C2D2" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="36" y1="26" x2="36" y2="146" stroke="#B8C2D2" strokeOpacity="0.35" strokeWidth="1" />
            {/* Emotional erratic line */}
            <polyline
              points="42,126 78,86 112,134 152,72 184,138 228,96 266,130 314,118"
              stroke="#B8C2D2"
              strokeOpacity="0.45"
              strokeWidth="1.3"
              strokeDasharray="4 4"
              fill="none"
            />
            {/* Disciplined steady curve */}
            <polyline
              points="42,126 92,114 140,104 192,86 244,68 314,42"
              stroke="#F4BE2C"
              strokeWidth="2.2"
              fill="none"
            />
            <text x="206" y="42" fill="#F4BE2C" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">DISCIPLINED PROCESS</text>
            <text x="190" y="138" fill="#B8C2D2" fontSize="8" fontFamily="IBM Plex Mono, monospace">IMPULSE REACTIONS</text>
          </g>
        )}
      </svg>
    </div>
  );
};
