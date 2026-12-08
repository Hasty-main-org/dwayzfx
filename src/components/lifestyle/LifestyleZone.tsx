import React from 'react';
import { ArrowLeft, ArrowRight, Compass } from 'lucide-react';
import {
  LIFESTYLE_MEDIA,
  LIFESTYLE_ZONES,
  LifestyleZoneConfig,
  LifestyleZoneId,
} from '../../data/lifestyleData';
import { LifestyleGallery } from './LifestyleGallery';

interface LifestyleZoneProps {
  activeZone: LifestyleZoneId | 'portal';
  onSelectZone: (zone: LifestyleZoneId | 'portal') => void;
  onSelectMedia: (mediaId: string) => void;
}

export const LifestyleZone: React.FC<LifestyleZoneProps> = ({
  activeZone,
  onSelectZone,
  onSelectMedia,
}) => {
  if (activeZone === 'portal') {
    const realPhotos = LIFESTYLE_MEDIA.filter((m) => !m.isPlaceholder);
    return (
      <section className="mx-auto max-w-[1280px] px-4 pt-20 pb-28 sm:px-6 lg:px-8">
        {/* Gateway Overview Hero */}
        <div className="max-w-xl rounded-2xl border border-[#F4BE2C]/25 bg-[#030B1C]/86 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.72)] sm:p-8">
          <p className="text-xs font-semibold tracking-[0.22em] text-[#F4BE2C] uppercase">
            Digital World Index
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl text-balance">
            Six Realms Beyond The Charts
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#CBD5E1]">
            Navigate any realm below or click a floating frame inside the 3D space.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {LIFESTYLE_ZONES.map((zone) => (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelectZone(zone.id)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#07132A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
              >
                <span className="font-mono-tabular text-[#F4BE2C]">{zone.code}</span>
                <span>{zone.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* All Verified Uploaded Moments Preview */}
        <div className="mt-12">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <div>
              <p className="font-mono-tabular text-xs font-semibold text-[#F4BE2C]">
                Verified Personal Archive · {realPhotos.length} Photos
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-white">
                Captured Moments
              </h3>
            </div>
          </div>

          <LifestyleGallery
            items={realPhotos}
            accentHex="#F4BE2C"
            onSelectMedia={onSelectMedia}
          />
        </div>
      </section>
    );
  }

  const zoneIndex = LIFESTYLE_ZONES.findIndex((z) => z.id === activeZone);
  const zone: LifestyleZoneConfig = LIFESTYLE_ZONES[zoneIndex] ?? LIFESTYLE_ZONES[0];
  const prevZone =
    LIFESTYLE_ZONES[(zoneIndex - 1 + LIFESTYLE_ZONES.length) % LIFESTYLE_ZONES.length];
  const nextZone = LIFESTYLE_ZONES[(zoneIndex + 1) % LIFESTYLE_ZONES.length];
  const zoneItems = LIFESTYLE_MEDIA.filter((m) => m.zoneId === zone.id);

  return (
    <section
      aria-labelledby={`zone-heading-${zone.id}`}
      className="mx-auto max-w-[1280px] px-4 pt-20 pb-28 sm:px-6 lg:px-8"
    >
      {/* Zone Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#030B1C]/86 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.72)] sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="font-mono-tabular text-xs font-semibold tracking-[0.2em] uppercase" style={{ color: zone.accentHex }}>
            Zone {zone.code} · DWAYZ Universe
          </p>
          <h2
            id={`zone-heading-${zone.id}`}
            className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl"
          >
            {zone.name}
          </h2>
          <p className="mt-1.5 text-sm text-[#CBD5E1]">{zone.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectZone(prevZone.id)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#07132A] px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{prevZone.name}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectZone(nextZone.id)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13]"
          >
            <span>{nextZone.name}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Zone Frames */}
      <div className="mt-8">
        <LifestyleGallery
          items={zoneItems}
          accentHex={zone.accentHex}
          onSelectMedia={onSelectMedia}
        />
      </div>

      {/* Subtle Photo Upload Guide Note */}
      <div className="mt-8 flex items-center gap-2 text-xs text-[#94A3B8]">
        <Compass className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
        <span>{zone.placeholderHint}</span>
      </div>
    </section>
  );
};
