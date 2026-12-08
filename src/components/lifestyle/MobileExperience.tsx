import React from 'react';
import { LIFESTYLE_ZONES, LifestyleZoneId } from '../../data/lifestyleData';

interface MobileExperienceProps {
  activeZone: LifestyleZoneId | 'portal';
  onSelectZone: (zone: LifestyleZoneId | 'portal') => void;
}

export const MobileExperience: React.FC<MobileExperienceProps> = ({
  activeZone,
  onSelectZone,
}) => {
  return (
    <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#F4BE2C]/25 bg-[#020611]/95 px-3 py-2 lg:hidden">
      <nav
        aria-label="Mobile Digital World Zones"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        <button
          type="button"
          onClick={() => onSelectZone('portal')}
          className={`min-h-[38px] shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
            activeZone === 'portal'
              ? 'bg-[#F4BE2C] text-[#030B1C]'
              : 'border border-white/15 bg-[#07132A] text-[#CBD5E1]'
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
              className={`min-h-[38px] shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                isSelected
                  ? 'bg-[#F4BE2C] text-[#030B1C]'
                  : 'border border-white/15 bg-[#07132A] text-[#CBD5E1]'
              }`}
            >
              {zone.code} · {zone.name}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
