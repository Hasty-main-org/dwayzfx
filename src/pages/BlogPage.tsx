import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Search, X } from 'lucide-react';
import { ASSETS, BLOG_ARTICLES } from '../data/academyData';
import { BlogArticle, BlogCategory } from '../types';

const CATEGORIES: BlogCategory[] = [
  'All',
  'Market Foundations',
  'Price Action',
  'Risk & Psychology',
];

export const BlogPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);
  const [featuredImgError, setFeaturedImgError] = useState(false);

  useEffect(() => {
    if (!activeArticle) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [activeArticle]);

  const featuredArticle = BLOG_ARTICLES.find((a) => a.featured) ?? BLOG_ARTICLES[0];

  const filteredArticles = BLOG_ARTICLES.filter((article) => {
    const matchesCategory =
      selectedCategory === 'All' || article.category === selectedCategory;
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      article.title.toLowerCase().includes(query) ||
      article.excerpt.toLowerCase().includes(query) ||
      article.category.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Header */}
      <section className="border-b border-[#F4BE2C]/30 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            Academy Journal
          </p>
          <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
            Forex Study Articles
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            Concise guides on market structure, trading sessions, risk discipline, and study
            habits.
          </p>
        </div>
      </section>

      {/* Featured Sample Article */}
      <section className="mx-auto max-w-[1320px] px-4 pt-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#07152B]/15 bg-white lg:grid-cols-12">
          <div className="lg:col-span-6 bg-[#07152B]">
            {!featuredImgError ? (
              <img
                src={ASSETS.blogFeatured}
                alt="Market analyst reviewing printed candlestick structure notes at a study desk"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFeaturedImgError(true)}
                className="h-full min-h-[260px] w-full object-cover"
              />
            ) : (
              <div className="h-full min-h-[260px] w-full bg-[#07152B]" />
            )}
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6 lg:p-10">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B]">
                <span className="font-semibold text-[#D99B13]">
                  Featured {featuredArticle.sampleLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{featuredArticle.category}</span>
                <span aria-hidden="true">·</span>
                <span>{featuredArticle.readTime}</span>
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold leading-snug text-[#030B1C] sm:text-3xl text-balance">
                {featuredArticle.title}
              </h2>

              <p className="mt-4 text-base leading-relaxed text-[#334155]">
                {featuredArticle.excerpt}
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-[#07152B]/10">
              <button
                type="button"
                onClick={() => setActiveArticle(featuredArticle)}
                className="inline-flex min-h-[42px] items-center gap-2 text-sm font-semibold text-[#030B1C] transition-colors hover:text-[#D99B13] cursor-pointer"
              >
                <span>Read Article</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar + Article Grid */}
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#07152B]/15 pb-6 lg:flex-row lg:items-center">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter articles by category"
          >
            {CATEGORIES.map((category) => {
              const isSelected = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(category)}
                  className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#030B1C] text-[#F4BE2C]'
                      : 'border border-[#07152B]/15 bg-white text-[#334155] hover:border-[#D99B13] hover:text-[#030B1C]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles..."
              aria-label="Search articles"
              className="h-10 w-full rounded-lg border border-[#07152B]/20 bg-white pl-10 pr-4 text-sm text-[#030B1C] placeholder:text-[#64748B] focus:border-[#D99B13] focus:outline-none"
            />
          </div>
        </div>

        {filteredArticles.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredArticles.map((article) => (
              <article
                key={article.id}
                className="flex flex-col justify-between rounded-2xl border border-[#07152B]/15 bg-white p-6 transition-colors hover:border-[#D99B13]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B]">
                    <span className="font-semibold text-[#D99B13]">{article.sampleLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{article.readTime}</span>
                  </div>

                  <h3 className="mt-3 font-display text-xl font-bold leading-snug text-[#030B1C]">
                    {article.title}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-[#334155]">
                    {article.excerpt}
                  </p>
                </div>

                <div className="mt-6 border-t border-[#07152B]/10 pt-4">
                  <button
                    type="button"
                    onClick={() => setActiveArticle(article)}
                    className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#030B1C] transition-colors hover:text-[#D99B13] cursor-pointer"
                  >
                    <span>Read Article</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-[#07152B]/15 bg-white p-10 text-center">
            <p className="text-base font-medium text-[#030B1C]">No matching articles</p>
            <p className="mt-1 text-sm text-[#475569]">
              Try clearing your search or selecting another category.
            </p>
          </div>
        )}
      </section>

      {/* Sample Article Reader Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="blog-reader-title"
            onClick={() => setActiveArticle(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#F4BE2C]/40 bg-white text-[#030B1C] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 flex items-center justify-between border-b border-[#07152B]/15 bg-[#030B1C] px-6 py-4 text-white">
                <div className="flex items-center gap-2 text-xs font-medium text-[#B8C2D2]">
                  <span className="font-semibold text-[#F4BE2C]">{activeArticle.sampleLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeArticle.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeArticle.readTime}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#B8C2D2] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                  aria-label="Close article reader"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-6 sm:p-8">
                <h2
                  id="blog-reader-title"
                  className="font-display text-2xl font-bold leading-snug text-[#030B1C] sm:text-3xl"
                >
                  {activeArticle.title}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#475569]">
                  {activeArticle.excerpt}
                </p>

                <div className="mt-6 space-y-6 border-t border-[#07152B]/10 pt-6">
                  {activeArticle.sections.map((section) => (
                    <div key={section.heading}>
                      <h3 className="font-display text-lg font-semibold text-[#030B1C]">
                        {section.heading}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#334155] sm:text-base">
                        {section.body}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-8 border-t border-[#07152B]/10 pt-5 text-xs text-[#64748B]">
                  Educational material · DWAYZ Forex Academy.
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
