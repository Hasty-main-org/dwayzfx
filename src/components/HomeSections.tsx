import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookMarked,
  CheckSquare,
  Layers,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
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
      {/* 1. Welcome Section — Midnight Navy with crisp white mat & action spec */}
      <section className="border-t border-white/10 bg-[#061329] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Welcome to DWAYZ Forex Academy
              </p>
              <h2 className="mt-3 font-display text-[clamp(1.75rem,4.4vw,2.75rem)] font-bold tracking-tight text-white leading-[1.14] text-balance">
                Build Knowledge. Develop Discipline.{' '}
                <span className="text-[#F4BE2C]">Understand the Market.</span>
              </h2>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
                DWAYZ Forex Academy is dedicated to structured Forex education built on clear
                market understanding, strict risk awareness, and responsible trading habits.
                Instead of shortcuts or speculation, we guide learners through foundational
                principles, objective chart reading, and patient decision-making.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F4BE2C] px-7 py-3 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] cursor-pointer"
                >
                  <span>Explore Courses</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white bg-white px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <span>Our Philosophy</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#F4BE2C]/50 bg-white p-1.5 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)]">
                {!welcomeImgError ? (
                  <img
                    src={ASSETS.aboutDesk}
                    alt="Structured Forex education study materials, notebooks, and price action chart monitor"
                    referrerPolicy="no-referrer"
                    onError={() => setWelcomeImgError(true)}
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-[#030B1C] p-6 text-center text-sm text-[#B8C2D2]">
                    Structured Forex Education Workspace
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 2. Our Vision — Crisp White Statement Plate Framed in Midnight Navy */}
      <section className="border-y border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1100px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="rounded-2xl border border-[#F4BE2C]/65 bg-white px-6 py-10 text-[#030B1C] sm:px-12 sm:py-14 text-center shadow-[0_22px_55px_-18px_rgba(0,0,0,0.75)]">
            <div className="mx-auto flex items-center justify-center gap-3">
              <span className="h-px w-8 bg-[#B47B08]" aria-hidden="true" />
              <h2 className="text-xs font-bold tracking-[0.22em] text-[#9A6700] uppercase">
                Our Vision
              </h2>
              <span className="h-px w-8 bg-[#B47B08]" aria-hidden="true" />
            </div>

            <blockquote className="mt-6 font-display text-xl font-semibold leading-relaxed text-[#030B1C] sm:text-2xl lg:text-[32px] text-balance">
              “{BRAND.vision}”
            </blockquote>

            <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-[#475569] uppercase">
              {BRAND.name} <span className="mx-2 text-[#B47B08]">·</span> {BRAND.tagline}
            </p>
          </div>
        </motion.div>
      </section>

      {/* 3. Learning Path (10-stage progression with crisp white inspector card) */}
      <section className="bg-[#061329] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Curriculum Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                The 10-Stage Learning Path
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#B8C2D2]">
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
                      ? 'border-[#F4BE2C] bg-[#0B1E3F] text-white shadow-[0_8px_24px_-12px_rgba(244,190,44,0.45)]'
                      : 'border-white/10 bg-[#030B1C] text-[#E2E8F0] hover:border-[#F4BE2C]/55'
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
                          isSelected ? 'text-[#F4BE2C]' : 'text-[#64748B]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <span className="mt-2.5 text-sm font-semibold leading-snug text-white">
                    {stage.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Crisp White Stage Inspector with AnimatePresence */}
          <div className="mt-6 overflow-hidden rounded-2xl border border-[#F4BE2C]/55 bg-white p-6 text-[#030B1C] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.65)]">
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
                  <div className="flex items-center gap-2 text-xs font-medium text-[#475569]">
                    <span className="font-mono-tabular font-bold text-[#9A6700]">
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
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#07152B] hover:text-[#F4BE2C] cursor-pointer"
                >
                  <span>Explore Curriculum</span>
                  <ArrowRight className="h-4 w-4 text-[#F4BE2C]" />
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* 4. Featured Courses — Crisp White Cards Framed in Midnight Navy */}
      <section className="border-t border-white/10 bg-[#030B1C] text-white">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Core Curriculum
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                Featured Academy Modules
              </h2>
              <p className="mt-2 text-sm text-[#B8C2D2]">
                Key modules spanning Forex foundations, price action, market structure, and risk control.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 text-sm font-semibold text-[#F4BE2C] hover:text-white transition-colors cursor-pointer"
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
      <section className="border-t border-[#F4BE2C]/25 bg-[#061329] text-white">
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
                  className="flex flex-col justify-between rounded-2xl border border-[#F4BE2C]/30 bg-[#030B1C] p-6"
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
          <div className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-[#F4BE2C]/45 bg-[#07152B] px-6 py-10 sm:px-10 sm:py-12 lg:flex-row lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                Your Learning Journey Starts Here.
              </h2>
              <p className="mt-2.5 text-base text-[#B8C2D2] sm:text-lg">
                Build your understanding of Forex one lesson at a time.
              </p>
            </div>
            <div className="flex w-full sm:w-auto flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 shrink-0">
              <a
                href={BRAND.whatsappCommunityUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#F4BE2C]/60 px-5 py-3.5 text-sm font-semibold text-[#F4BE2C] transition-colors hover:border-[#F4BE2C] hover:bg-[#F4BE2C]/10"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Join WhatsApp Community</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-white bg-white px-5 py-3.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#F1F5F9] cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-[#F4BE2C] px-7 py-3.5 text-base font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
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
