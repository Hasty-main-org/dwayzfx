import React, { useState } from 'react';
import { ASSETS, COURSES } from '../data/academyData';
import { CourseItem, CourseLevel } from '../types';
import { CourseCard } from '../components/CourseCard';

interface CoursesPageProps {
  onSelectCourse: (course: CourseItem) => void;
}

const FILTER_OPTIONS: ('All' | CourseLevel)[] = [
  'All',
  'Foundation',
  'Technical Analysis',
  'Execution & Mindset',
];

export const CoursesPage: React.FC<CoursesPageProps> = ({ onSelectCourse }) => {
  const [activeFilter, setActiveFilter] = useState<'All' | CourseLevel>('All');
  const [imgError, setImgError] = useState(false);

  const filteredCourses =
    activeFilter === 'All'
      ? COURSES
      : COURSES.filter((course) => course.level === activeFilter);

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Hero Header */}
      <section className="border-b border-[#F4BE2C]/30 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Course Catalogue
              </p>
              <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
                Structured Forex Curriculum
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
                Explore the nine core modules designed to build foundational market literacy,
                objective price-action skills, capital preservation habits, and emotional
                discipline.
              </p>
              <p className="mt-4 text-xs text-[#B8C2D2]">
                Design Preview · Select any module card to inspect its planned lesson outline.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#F4BE2C]/30 bg-[#07152B] p-1.5">
                {!imgError ? (
                  <img
                    src={ASSETS.coursesVisual}
                    alt="Minimalist brass dividers and geometric grid illustrating technical Forex education"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="aspect-[16/10] w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="aspect-[16/10] w-full rounded-xl bg-[#07152B]" />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar & Course Grid */}
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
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
