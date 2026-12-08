import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LIFESTYLE_ZONES, LifestyleZoneId } from '../../data/lifestyleData';
import { ASSETS } from '../../data/academyData';

interface DigitalWorldNavigationProps {
  activeZone: LifestyleZoneId | 'portal';
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectZone: (zone: LifestyleZoneId | 'portal') => void;
  onBackToTop: () => void;
  onExitToAcademy: () => void;
}

export const DigitalWorldNavigation: React.FC<DigitalWorldNavigationProps> = ({
  activeZone,
  soundEnabled,
  onToggleSound,
  onSelectZone,
  onBackToTop,
  onExitToAcademy,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const activeZoneLabel =
    activeZone === 'portal'
      ? 'Gateway Overview'
      : LIFESTYLE_ZONES.find((z) => z.id === activeZone)?.name ?? 'Digital World';

  return (
    <>
      {/* Minimal Top Navigation Strip (solid translucent dark backing, no backdrop-filter over WebGL) */}
      <header className="fixed top-0 right-0 left-0 z-30 border-b border-white/10 bg-[#020611]/88 px-3 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitToAcademy}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#071126] px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">DWAYZ Academy</span>
              <span className="sm:hidden">Academy</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <img
                src={ASSETS.logo}
                alt="DWAYZ"
                className="h-7 w-7 shrink-0 rounded-md border border-[#F4BE2C]/35 object-cover"
              />
              <span className="truncate font-display text-xs font-bold tracking-[0.16em] text-[#F4BE2C] uppercase sm:text-sm">
                DWAYZ Lifestyle
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline font-mono-tabular text-xs text-[#94A3B8]">
              {activeZoneLabel}
            </span>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
              aria-pressed={soundEnabled}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                soundEnabled
                  ? 'border-[#F4BE2C] bg-[#F4BE2C]/15 text-[#F4BE2C]'
                  : 'border-white/15 bg-[#071126] text-[#CBD5E1] hover:border-[#F4BE2C]/60'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? 'Audio On' : 'Audio Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBackToTop}
              aria-label="Return to portal top"
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#071126] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Portal</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Collapsible Bottom Zone Dock (Zero Center Viewport Occlusion) */}
      <div className="pointer-events-none fixed right-0 bottom-4 left-0 z-30 hidden justify-center px-4 lg:flex">
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="mb-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 border-[#F4BE2C]/25 bg-[#030B1C]/95 px-3 py-1 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#F4BE2C]"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show Zones</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <nav
              aria-label="Digital World Zones"
              className="flex max-w-[94vw] items-center gap-1.5 rounded-2xl border border-[#F4BE2C]/25 bg-[#030B1C]/95 p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.72)]"
            >
              <button
                type="button"
                onClick={() => onSelectZone('portal')}
                className={`min-h-[38px] cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeZone === 'portal'
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
                }`}
              >
                Gateway
              </button>

              {LIFESTYLE_ZONES.map((zone) => {
                const isSelected = activeZone === zone.id;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => onSelectZone(zone.id)}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-[#F4BE2C] text-[#030B1C]'
                        : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {zone.code} · {zone.name}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>
    </>
  );
};
