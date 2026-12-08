import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ImageOff, Maximize2 } from 'lucide-react';
import { LifestyleMediaItem } from '../../data/lifestyleData';

interface LifestyleGalleryProps {
  items: LifestyleMediaItem[];
  accentHex: string;
  onSelectMedia: (mediaId: string) => void;
}

interface FloatingFrameProps {
  item: LifestyleMediaItem;
  index: number;
  accentHex: string;
  onSelect: () => void;
}

const FloatingFrameCard: React.FC<FloatingFrameProps> = ({
  item,
  index,
  accentHex,
  onSelect,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [imgError, setImgError] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 7, ry: x * 8 });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const numberLabel = String(index + 1).padStart(2, '0');

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      style={{ perspective: 900 }}
      className="flex flex-col"
    >
      <button
        type="button"
        onClick={onSelect}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        aria-label={`Inspect ${item.title}`}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          borderColor: `${accentHex}40`,
        }}
        className="group relative aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl border bg-[#050C1B] text-left shadow-[0_22px_54px_-10px_rgba(0,0,0,0.82)] transition-transform duration-150 will-change-transform"
      >
        {item.isPlaceholder || imgError || !item.src ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#060E20] via-[#030814] to-[#0B1730] p-6 text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full border"
              style={{ borderColor: `${accentHex}55` }}
            >
              <ImageOff className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </div>
            <p className="mt-4 font-display text-base font-semibold text-white">
              {item.title}
            </p>
            <p className="mt-1.5 text-xs text-[#94A3B8]">
              Placeholder Frame
            </p>
          </div>
        ) : (
          <img
            src={item.src}
            alt={item.alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        )}

        {/* Measured Scrim & Brief Overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-10 pb-4">
          <p className="font-mono-tabular text-[11px] font-medium text-[#F4BE2C]">
            {numberLabel} · {item.isPlaceholder ? 'Placeholder' : 'Personal Photo'}
          </p>
          <h3 className="mt-0.5 font-display text-base font-bold text-white">
            {item.title}
          </h3>
          <p className="mt-0.5 line-clamp-1 text-xs text-[#CBD5E1]">
            {item.caption}
          </p>
        </div>

        <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#020611]/85 px-2 py-1 text-[11px] font-semibold text-[#F4BE2C] opacity-0 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
          <span>Expand</span>
        </span>
      </button>
    </motion.div>
  );
};

export const LifestyleGallery: React.FC<LifestyleGalleryProps> = ({
  items,
  accentHex,
  onSelectMedia,
}) => {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, idx) => (
        <FloatingFrameCard
          key={item.id}
          item={item}
          index={idx}
          accentHex={accentHex}
          onSelect={() => onSelectMedia(item.id)}
        />
      ))}
    </div>
  );
};
