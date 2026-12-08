import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { LifestyleMediaItem } from '../../data/lifestyleData';

interface PhotoViewerProps {
  item: LifestyleMediaItem | null;
  currentIndex: number;
  totalCount: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export const PhotoViewer: React.FC<PhotoViewerProps> = ({
  item,
  currentIndex,
  totalCount,
  onClose,
  onPrev,
  onNext,
}) => {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose, onPrev, onNext]);

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-viewer-title"
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050D]/92 p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#F4BE2C]/30 bg-[#050C1B] text-white shadow-[0_28px_90px_rgba(0,0,0,0.85)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-medium text-[#F4BE2C]">
                  {currentIndex + 1} / {totalCount} ·{' '}
                  {item.isPlaceholder ? 'Placeholder Slot' : 'Real Photo'}
                </p>
                <h3
                  id="photo-viewer-title"
                  className="truncate font-display text-base font-bold text-white sm:text-lg"
                >
                  {item.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close photograph viewer"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#0A152C] text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Image Stage */}
            <div className="flex flex-1 items-center justify-center overflow-y-auto bg-[#020611] p-4 sm:p-6">
              {item.isPlaceholder || !item.src ? (
                <div className="flex h-72 w-full max-w-lg flex-col items-center justify-center rounded-xl border border-dashed border-[#F4BE2C]/35 bg-[#060F22] p-6 text-center">
                  <ImageOff
                    className="h-8 w-8 text-[#F4BE2C]/75"
                    aria-hidden="true"
                  />
                  <p className="mt-3 font-display text-base font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">{item.caption}</p>
                </div>
              ) : (
                <img
                  src={item.src}
                  alt={item.alt}
                  referrerPolicy="no-referrer"
                  className="max-h-[65vh] w-auto max-w-full rounded-xl object-contain shadow-[0_18px_50px_rgba(0,0,0,0.75)]"
                />
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-col gap-3 border-t border-white/10 bg-[#050C1B] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-xs text-[#CBD5E1] sm:text-sm">{item.caption}</p>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onPrev}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0A152C] px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13]"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
