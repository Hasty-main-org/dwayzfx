import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Maximize2,
  Search,
  X,
} from 'lucide-react';
import {
  VISUAL_GUIDE_CATEGORIES,
  VISUAL_GUIDES,
  VisualGuideCategory,
  VisualGuideItem,
} from '../data/visualGuidesData';

type FilterOption = 'All' | VisualGuideCategory;

export const TradingVisualGallerySection: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<FilterOption>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VISUAL_GUIDES.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.keyTakeaway.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const activeIndex = useMemo(() => {
    if (!activeGuideId) return -1;
    return filteredGuides.findIndex((item) => item.id === activeGuideId);
  }, [activeGuideId, filteredGuides]);

  const activeGuide: VisualGuideItem | null =
    activeIndex >= 0 ? filteredGuides[activeIndex] : null;

  const handleCloseModal = useCallback(() => {
    setActiveGuideId(null);
  }, []);

  const handlePrev = useCallback(() => {
    if (filteredGuides.length === 0 || activeIndex < 0) return;
    const prevIdx =
      (activeIndex - 1 + filteredGuides.length) % filteredGuides.length;
    setActiveGuideId(filteredGuides[prevIdx].id);
  }, [activeIndex, filteredGuides]);

  const handleNext = useCallback(() => {
    if (filteredGuides.length === 0 || activeIndex < 0) return;
    const nextIdx = (activeIndex + 1) % filteredGuides.length;
    setActiveGuideId(filteredGuides[nextIdx].id);
  }, [activeIndex, filteredGuides]);

  useEffect(() => {
    if (!activeGuide) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseModal();
      } else if (event.key === 'ArrowLeft') {
        handlePrev();
      } else if (event.key === 'ArrowRight') {
        handleNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeGuide, handleCloseModal, handlePrev, handleNext]);

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<FilterOption, number> = {
      All: VISUAL_GUIDES.length,
      'Charts & Timeframes': 0,
      'Candlesticks & Structure': 0,
      'Supply & Demand': 0,
      'Fair Value Gaps & Pips': 0,
      'Trade Management': 0,
      'Trading Psychology': 0,
    };
    for (const guide of VISUAL_GUIDES) {
      counts[guide.category] += 1;
    }
    return counts;
  }, []);

  const filterTabs: FilterOption[] = ['All', ...VISUAL_GUIDE_CATEGORIES];

  return (
    <section
      id="visual-study-library"
      aria-labelledby="visual-study-heading"
      className="border-t border-[#07152B]/15 bg-gradient-to-br from-[#D5E0F0] via-[#F7FAFC] to-[#FDE68A]/90 py-14 text-[#030B1C] sm:py-20"
    >
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.2em] text-[#9A6700] uppercase">
              Visual Chart &amp; Psychology Library
            </p>
            <h2
              id="visual-study-heading"
              className="mt-2.5 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance"
            >
              Trading Charts, Price Action &amp; Mindset Guides
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#334155] sm:text-base">
              {VISUAL_GUIDES.length} visual chart, price action, and mindset guides. Click any image to inspect full details.
            </p>
          </div>

          <div className="w-full lg:w-72">
            <label htmlFor="visual-guide-search" className="sr-only">
              Search visual study guides
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <input
                id="visual-guide-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search charts, FVG, pips..."
                className="h-11 w-full rounded-xl border border-[#07152B]/15 bg-white pr-3.5 pl-10 text-sm text-[#030B1C] placeholder:text-[#64748B] shadow-sm focus:border-[#D99B13] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs (Horizontally scrollable on narrow mobile) */}
        <div
          role="tablist"
          aria-label="Filter visual study guides by topic"
          className="mt-8 flex flex-nowrap items-center gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {filterTabs.map((category) => {
            const isSelected = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCategory(category)}
                className={`min-h-[42px] shrink-0 whitespace-nowrap cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-[#030B1C] text-[#F4BE2C] shadow-sm'
                    : 'border border-[#07152B]/15 bg-white/90 text-[#1E293B] hover:border-[#D99B13] hover:text-[#030B1C]'
                }`}
              >
                {category} (<span className="font-mono-tabular">{categoryCounts[category]}</span>)
              </button>
            );
          })}
        </div>

        <p className="mt-4 font-mono-tabular text-xs font-medium text-[#475569]">
          Showing {filteredGuides.length} of {VISUAL_GUIDES.length} visuals
        </p>

        {/* Image Grid */}
        {filteredGuides.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGuides.map((guide, index) => {
              const hasFailed = Boolean(failedImages[guide.id]);
              const itemNumber = String(index + 1).padStart(2, '0');
              return (
                <article
                  key={guide.id}
                  className="flex flex-col rounded-2xl border border-[#07152B]/10 bg-white/75 p-4 backdrop-blur-xs transition-transform duration-150 hover:-translate-y-0.5 sm:p-5"
                >
                  {/* Image with dedicated Box Shadow */}
                  <button
                    type="button"
                    onClick={() => setActiveGuideId(guide.id)}
                    aria-label={`Open full view of ${guide.title}`}
                    className="group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border border-[#07152B]/10 bg-white shadow-[0_18px_38px_-8px_rgba(3,11,28,0.34),0_6px_18px_-4px_rgba(217,155,19,0.24)] transition-shadow duration-200 hover:shadow-[0_24px_48px_-6px_rgba(3,11,28,0.44),0_10px_24px_-4px_rgba(217,155,19,0.32)]"
                  >
                    {hasFailed ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#07152B] px-4 text-center text-[#B8C2D2]">
                        <ImageOff className="h-6 w-6 text-[#F4BE2C]" aria-hidden="true" />
                        <span className="text-xs font-medium">{guide.title}</span>
                      </div>
                    ) : (
                      <img
                        src={guide.src}
                        alt={guide.alt}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => markImageFailed(guide.id)}
                        className="h-full w-full bg-white object-contain p-1.5 transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    )}
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-[#030B1C]/85 px-2 py-1 text-[11px] font-semibold text-[#F4BE2C] opacity-0 transition-opacity group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                      <span>Inspect</span>
                    </span>
                  </button>

                  {/* Concise Visual Summary */}
                  <div className="mt-3.5">
                    <p className="text-xs font-semibold text-[#9A6700]">
                      <span className="font-mono-tabular">{itemNumber}</span>
                      <span className="mx-1.5 text-[#64748B]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#475569]">{guide.category}</span>
                    </p>

                    <h3 className="mt-1 font-display text-base font-bold leading-snug text-[#030B1C]">
                      {guide.title}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                      {guide.summary}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-[#07152B]/15 bg-white/90 p-10 text-center shadow-sm">
            <p className="text-sm font-medium text-[#334155]">
              No study visuals match “{searchQuery}”.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-4 cursor-pointer rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-semibold text-[#F4BE2C] hover:bg-[#07152B]"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Full-Resolution Study Diagram Lightbox */}
      {activeGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/88 p-3 backdrop-blur-xs sm:p-6"
          onClick={handleCloseModal}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#F4BE2C]/30 bg-gradient-to-br from-[#EEF3FA] via-white to-[#FEF3C7] text-[#030B1C] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between gap-3 border-b border-[#07152B]/10 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                  {activeIndex + 1} / {filteredGuides.length} · {activeGuide.category}
                </p>
                <h3
                  id="lightbox-guide-title"
                  className="truncate font-display text-base font-bold text-[#030B1C] sm:text-lg"
                >
                  {activeGuide.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close visual preview"
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#07152B]/15 bg-white text-[#030B1C] hover:border-[#D99B13]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Image Canvas */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto flex max-w-3xl items-center justify-center overflow-hidden rounded-xl border border-[#07152B]/10 bg-white p-2 shadow-[0_22px_50px_-10px_rgba(3,11,28,0.38),0_8px_20px_-4px_rgba(217,155,19,0.25)]">
                {failedImages[activeGuide.id] ? (
                  <div className="flex h-64 w-full flex-col items-center justify-center gap-2 bg-[#07152B] text-[#B8C2D2]">
                    <ImageOff className="h-7 w-7 text-[#F4BE2C]" aria-hidden="true" />
                    <span className="text-sm">{activeGuide.title}</span>
                  </div>
                ) : (
                  <img
                    src={activeGuide.src}
                    alt={activeGuide.alt}
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed(activeGuide.id)}
                    className="max-h-[60vh] w-auto max-w-full object-contain"
                  />
                )}
              </div>

              <div className="mx-auto mt-5 max-w-3xl space-y-2">
                <p className="text-sm leading-relaxed text-[#1E293B]">
                  {activeGuide.summary}
                </p>
                <p className="text-xs font-semibold text-[#9A6700]">
                  Key Takeaway: <span className="font-medium text-[#030B1C]">{activeGuide.keyTakeaway}</span>
                </p>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="flex items-center justify-between border-t border-[#07152B]/10 bg-white/80 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#07152B]/15 bg-white px-4 py-2 text-xs font-semibold text-[#030B1C] hover:border-[#D99B13] whitespace-nowrap"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-semibold text-[#F4BE2C] hover:bg-[#07152B] whitespace-nowrap"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
