import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowRight, Check, MessageCircle } from 'lucide-react';
import { ASSETS, BRAND, COURSE_TIERS, COURSES } from '../data/academyData';
import { CourseItem, CourseLevel, PageId } from '../types';
import { CourseCard } from '../components/CourseCard';

interface CoursesPageProps {
  onSelectCourse: (course: CourseItem) => void;
  onNavigate?: (page: PageId) => void;
}

const FILTER_OPTIONS: ('All' | CourseLevel)[] = [
  'All',
  'Foundation',
  'Technical Analysis',
  'Execution & Mindset',
];

export const CoursesPage: React.FC<CoursesPageProps> = ({
  onSelectCourse,
  onNavigate,
}) => {
  const [activeFilter, setActiveFilter] = useState<'All' | CourseLevel>('All');
  const [imgError, setImgError] = useState(false);
  const modulesSectionRef = useRef<HTMLElement | null>(null);

  const filteredCourses =
    activeFilter === 'All'
      ? COURSES
      : COURSES.filter((course) => course.level === activeFilter);

  const handleExploreTierModules = (level?: CourseLevel | 'All') => {
    if (level) {
      setActiveFilter(level);
    }
    modulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Hero Header */}
      <section className="border-b border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Public Course Previews
              </p>
              <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
                Structured Forex Curriculum
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
                Review our public syllabus outlines below. Actual lessons, downloadable materials,
                and progress tracking open exclusively to approved Learners inside the LMS portal.
              </p>
              <p className="mt-4 text-xs text-[#B8C2D2]">
                Tuition displayed in Ugandan Shillings (UGX) · Select any module card below for a
                public syllabus preview.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#F4BE2C]/25 bg-[#07152B]">
                {!imgError ? (
                  <img
                    src={ASSETS.coursesVisual}
                    alt="Minimalist brass dividers and geometric grid illustrating technical Forex education"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="aspect-[16/10] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[16/10] w-full bg-[#07152B]" />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UGX Course Tiers */}
      <section className="border-b border-[#07152B]/10 bg-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Study Tracks & Tuition
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#030B1C] sm:text-3xl">
                Choose Your Learning Path (UGX)
              </h2>
            </div>
            <a
              href={BRAND.whatsappCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#030B1C]/20 px-4 py-2 text-sm font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:text-[#D99B13]"
            >
              <MessageCircle className="h-4 w-4 text-[#D99B13]" />
              <span>Join WhatsApp Community</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {COURSE_TIERS.map((tier) => {
              const isHighlighted = Boolean(tier.recommended);
              return (
                <motion.article
                  key={tier.id}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 ${
                    isHighlighted
                      ? 'border-[#F4BE2C] bg-[#030B1C] text-white'
                      : 'border-[#07152B]/12 bg-[#F8FAFC] text-[#030B1C]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-xs font-semibold tracking-[0.16em] uppercase ${
                          isHighlighted ? 'text-[#F4BE2C]' : 'text-[#D99B13]'
                        }`}
                      >
                        {tier.categoryLabel}
                      </span>
                      {isHighlighted && (
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#F4BE2C] uppercase">
                          Complete Track
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 font-display text-2xl font-bold">
                      {tier.name}
                    </h3>

                    <div className="mt-4 flex items-baseline gap-2.5 border-b border-current/10 pb-4">
                      <span className="font-mono-tabular text-3xl font-bold tracking-tight">
                        {tier.priceLabel}
                      </span>
                      <span
                        className={`text-xs ${
                          isHighlighted ? 'text-[#B8C2D2]' : 'text-[#475569]'
                        }`}
                      >
                        {tier.currencyNote}
                      </span>
                    </div>

                    <p
                      className={`mt-4 text-sm leading-relaxed ${
                        isHighlighted ? 'text-[#B8C2D2]' : 'text-[#334155]'
                      }`}
                    >
                      {tier.summary}
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {tier.includes.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-sm">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isHighlighted ? 'text-[#F4BE2C]' : 'text-[#D99B13]'
                            }`}
                          />
                          <span className={isHighlighted ? 'text-white/90' : 'text-[#334155]'}>
                            {item}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-7 pt-2 flex flex-col gap-2.5">
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('signup')}
                        className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
                          isHighlighted
                            ? 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#D99B13]'
                            : 'bg-[#030B1C] text-white hover:bg-[#07152B]'
                        }`}
                      >
                        <span>Get Started (Learner Sign Up)</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExploreTierModules(tier.filterLevel)}
                      className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'border-white/20 text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C]'
                          : 'border-[#07152B]/20 text-[#030B1C] hover:border-[#D99B13]'
                      }`}
                    >
                      <span>Preview Included Syllabus</span>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filter Bar & Course Grid */}
      <section
        ref={modulesSectionRef}
        className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#07152B]/15 pb-6 sm:flex-row sm:items-center">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter courses by level"
          >
            {FILTER_OPTIONS.map((option) => {
              const isSelected = activeFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFilter(option)}
                  className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#030B1C] text-[#F4BE2C]'
                      : 'border border-[#07152B]/15 bg-white text-[#334155] hover:border-[#D99B13] hover:text-[#030B1C]'
                  }`}
                >
                  {option === 'All' ? 'All Modules' : option}
                </button>
              );
            })}
          </div>

          <p className="font-mono-tabular text-xs font-medium text-[#475569]">
            Showing {filteredCourses.length} of {COURSES.length} modules
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onViewCourse={onSelectCourse}
              variant="light"
            />
          ))}
        </div>
      </section>
    </div>
  );
};
