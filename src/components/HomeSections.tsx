import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BookMarked, CheckSquare, Layers, MessageCircle, ShieldCheck } from 'lucide-react';
import {
  ASSETS,
  BRAND,
  COURSES,
  LEARNING_PATH_STAGES,
  WHY_DWAYZ_PILLARS,
} from '../data/academyData';
import { CourseItem, PageId } from '../types';
import { CourseCard } from './CourseCard';
import { HomeMarketCommunitySection } from './HomeMarketCommunitySection';

interface HomeSectionsProps {
  onNavigate: (page: PageId) => void;
  onSelectCourse: (course: CourseItem) => void;
}

const PILLAR_ICONS = [Layers, BookMarked, ShieldCheck, CheckSquare];
const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const HomeSections: React.FC<HomeSectionsProps> = ({
  onNavigate,
  onSelectCourse,
}) => {
  const [selectedStageIndex, setSelectedStageIndex] = useState(0);
  const [welcomeImgError, setWelcomeImgError] = useState(false);

  const featuredCourses = COURSES.filter((c) => c.featured);
  const activeStage = LEARNING_PATH_STAGES[selectedStageIndex];

  return (
    <>
      {/* 1. Welcome Section */}
      <section className="bg-white text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Welcome to DWAYZ Forex Academy
              </p>
              <h2 className="mt-3 font-display text-[clamp(1.65rem,4.4vw,2.625rem)] font-bold tracking-tight text-[#030B1C] leading-[1.15] text-balance">
                Build Knowledge. Develop Discipline. Understand the Market.
              </h2>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#334155] sm:text-lg">
                DWAYZ Forex Academy is dedicated to structured Forex education built on clear
                market understanding, strict risk awareness, and responsible trading habits.
                Instead of shortcuts or speculation, we guide learners through foundational
                principles, objective chart reading, and patient decision-making.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#07152B] cursor-pointer"
                >
                  <span>Explore Courses</span>
                  <ArrowRight className="h-4 w-4 text-[#F4BE2C]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#030B1C]/20 px-6 py-3 text-sm font-semibold text-[#030B1C] transition-colors duration-150 hover:border-[#D99B13] hover:text-[#D99B13] cursor-pointer"
                >
                  <span>Our Philosophy</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC]">
                {!welcomeImgError ? (
                  <img
                    src={ASSETS.aboutDesk}
                    alt="Structured Forex education study materials, notebooks, and price action chart monitor"
                    referrerPolicy="no-referrer"
                    onError={() => setWelcomeImgError(true)}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#07152B] p-6 text-center text-sm text-[#B8C2D2]">
                    Structured Forex Education Workspace
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 2. Our Vision (Official Statement) */}
      <section className="border-y border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1100px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="rounded-2xl border border-[#F4BE2C]/30 bg-[#07152B] px-6 py-10 sm:px-12 sm:py-14 text-center">
            <div className="mx-auto flex items-center justify-center gap-3">
              <span className="h-px w-8 bg-[#F4BE2C]" aria-hidden="true" />
              <h2 className="text-xs font-semibold tracking-[0.22em] text-[#F4BE2C] uppercase">
                Our Vision
              </h2>
              <span className="h-px w-8 bg-[#F4BE2C]" aria-hidden="true" />
            </div>

            <blockquote className="mt-6 font-display text-xl font-medium leading-relaxed text-white sm:text-2xl lg:text-[32px] text-balance">
              “{BRAND.vision}”
            </blockquote>

            <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-[#B8C2D2] uppercase">
              {BRAND.name} <span className="mx-2 text-[#F4BE2C]">·</span> {BRAND.tagline}
            </p>
          </div>
        </motion.div>
      </section>

      {/* 3. Learning Path (10-stage progression) */}
      <section className="bg-[#F6F8FB] text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Curriculum Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance">
                The 10-Stage Learning Path
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#475569]">
              Select any stage below to preview how DWAYZ sequences foundational theory,
              price-action structure, risk control, and trading mindset.
            </p>
          </div>

          {/* 10-Stage Grid */}
          <div className="mt-10 grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {LEARNING_PATH_STAGES.map((stage, idx) => {
              const isSelected = idx === selectedStageIndex;
              return (
                <button
                  key={stage.step}
                  type="button"
                  onClick={() => setSelectedStageIndex(idx)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-[#F4BE2C] bg-[#030B1C] text-white'
                      : 'border-[#07152B]/12 bg-white text-[#030B1C] hover:border-[#D99B13]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`font-mono-tabular text-xs font-semibold ${
                        isSelected ? 'text-[#F4BE2C]' : 'text-[#D99B13]'
                      }`}
                    >
                      Stage {stage.step}
                    </span>
                    {idx < LEARNING_PATH_STAGES.length - 1 && (
                      <ArrowRight
                        className={`h-3.5 w-3.5 ${
                          isSelected ? 'text-[#F4BE2C]' : 'text-[#94A3B8]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <span className="mt-2.5 text-sm font-semibold leading-snug">
                    {stage.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Stage Inspector with AnimatePresence */}
          <div className="mt-6 overflow-hidden rounded-2xl border border-[#07152B]/12 bg-white p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStage.step}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
                    <span className="font-mono-tabular font-semibold text-[#D99B13]">
                      Stage {activeStage.step} of 10
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Learning Progression</span>
                  </div>
                  <h3 className="mt-1 font-display text-xl font-bold text-[#030B1C]">
                    {activeStage.title}
                  </h3>
                  <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#334155]">
                    {activeStage.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg border border-[#030B1C] px-5 py-2.5 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#030B1C] hover:text-white cursor-pointer"
                >
                  <span>Explore Curriculum</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* 4. Featured Courses */}
      <section className="bg-white text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Core Curriculum
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance">
                Featured Academy Modules
              </h2>
              <p className="mt-2 text-sm text-[#475569]">
                Key modules spanning Forex foundations, price action, market structure, and risk control.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 text-sm font-semibold text-[#030B1C] hover:text-[#D99B13] transition-colors cursor-pointer"
            >
              <span>View Full Course Catalogue</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            {featuredCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                onViewCourse={onSelectCourse}
                variant="light"
              />
            ))}
          </div>
        </motion.div>
      </section>

      {/* 5. Why DWAYZ? */}
      <section className="border-t border-[#F4BE2C]/25 bg-[#07152B] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Educational Standards
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Why DWAYZ?
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#B8C2D2]">
              Every pillar of our teaching framework prioritises clarity, patience, and
              sustainable trading discipline.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_DWAYZ_PILLARS.map((pillar, idx) => {
              const Icon = PILLAR_ICONS[idx];
              return (
                <motion.div
                  key={pillar.number}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex flex-col justify-between rounded-2xl border border-[#F4BE2C]/25 bg-[#030B1C] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-xs font-semibold text-[#F4BE2C]">
                        {pillar.number}
                      </span>
                      <Icon className="h-5 w-5 text-[#F4BE2C]" strokeWidth={1.75} />
                    </div>
                    <h3 className="mt-5 font-display text-xl font-semibold text-white">
                      {pillar.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#B8C2D2]">
                      {pillar.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </section>

      {/* 5B. Live Market Chart & Community Workspace (Above Final Get Started Banner) */}
      <HomeMarketCommunitySection
        onNavigate={onNavigate}
        onSelectCourse={onSelectCourse}
      />

      {/* 6. Final Call to Action */}
      <section className="bg-[#030B1C] text-white border-t border-white/10">
        <div className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] px-6 py-10 sm:px-10 sm:py-12 lg:flex-row lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                Your Learning Journey Starts Here.
              </h2>
              <p className="mt-2.5 text-base text-[#B8C2D2] sm:text-lg">
                Build your understanding of Forex one lesson at a time.
              </p>
            </div>
            <div className="flex w-full sm:w-auto flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <a
                href={BRAND.whatsappCommunityUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#F4BE2C]/50 px-5 py-3.5 text-sm font-semibold text-[#F4BE2C] transition-colors hover:border-[#F4BE2C] hover:bg-[#F4BE2C]/10"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Join WhatsApp Community</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-lg bg-[#F4BE2C] px-7 py-3.5 text-base font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

