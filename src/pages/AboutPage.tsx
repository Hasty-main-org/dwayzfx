import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  ABOUT_APPROACH_STEPS,
  ABOUT_PHILOSOPHY,
  ASSETS,
  BRAND,
} from '../data/academyData';
import { PageId } from '../types';

interface AboutPageProps {
  onNavigate: (page: PageId) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="bg-white text-[#030B1C]">
      {/* Page Header */}
      <section className="border-b border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            About Us
          </p>
          <h1 className="mt-3 max-w-3xl font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
            Focused on Clarity, Discipline, and Long-Term Skill
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            {BRAND.name} exists to replace market confusion with structured, patient, and
            responsible foreign exchange education.
          </p>
        </div>
      </section>

      {/* Introduction to DWAYZ Forex Academy */}
      <section className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
          className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14"
        >
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
              Who We Are
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance">
              An Academy Built Around Process Over Hype
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#334155]">
              Learning to navigate the foreign exchange market requires more than memorising
              chart shapes or following unverified signals. At {BRAND.name}, every concept is
              taught from first principles—starting with how currency markets function, moving
              through clean price-action structure, and anchoring every decision in strict risk
              management.
            </p>
            <p className="mt-4 text-base leading-relaxed text-[#334155]">
              Our focus is straightforward: equip learners with clear analytical frameworks,
              honest expectations about risk, and the patience needed to develop genuine
              consistency over time.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC]">
              {!imgError ? (
                <img
                  src={ASSETS.aboutDesk}
                  alt="Study books, risk management notebook, and clean price chart display"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : (
                <div className="aspect-[4/3] w-full bg-[#07152B]" />
              )}
            </div>
          </div>
        </motion.div>
      </section>

      {/* Our Vision */}
      <section className="border-y border-[#F4BE2C]/25 bg-[#07152B] text-white">
        <div className="mx-auto max-w-[1100px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="rounded-2xl border border-[#F4BE2C]/35 bg-[#030B1C] px-6 py-10 sm:px-12 sm:py-14 text-center">
            <p className="text-xs font-semibold tracking-[0.22em] text-[#F4BE2C] uppercase">
              Our Vision
            </p>
            <blockquote className="mt-5 font-display text-xl font-medium leading-relaxed text-white sm:text-2xl lg:text-3xl text-balance">
              “{BRAND.vision}”
            </blockquote>
          </div>
        </div>
      </section>

      {/* Our Philosophy */}
      <section className="bg-[#F6F8FB] text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-16 sm:px-10 sm:py-20 lg:px-12"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
              Core Principles
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl">
              Our Philosophy
            </h2>
            <p className="mt-3 text-base text-[#475569]">
              Five foundational commitments guide how every lesson at DWAYZ is structured and
              studied.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {ABOUT_PHILOSOPHY.map((item, idx) => (
              <motion.div
                key={item.title}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                className="rounded-2xl border border-[#07152B]/12 bg-white p-6 flex flex-col justify-between shadow-[0_16px_44px_4px_rgba(3,11,28,0.20),0_6px_24px_2px_rgba(217,155,19,0.22)] hover:shadow-[0_22px_54px_6px_rgba(3,11,28,0.28),0_10px_30px_4px_rgba(217,155,19,0.28)] transition-shadow duration-150"
              >
                <div>
                  <span className="font-mono-tabular text-xs font-semibold text-[#D99B13]">
                    0{idx + 1}
                  </span>
                  <h3 className="mt-3 font-display text-xl font-semibold text-[#030B1C]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#334155]">
                    {item.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Our Approach: Learn -> Understand -> Practice -> Evaluate -> Improve */}
      <section className="bg-white py-6 sm:py-8 text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-16 sm:px-10 sm:py-20 lg:px-12"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Methodology
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl">
                Our Learning Approach
              </h2>
            </div>
            <p className="text-sm font-semibold text-[#030B1C]">
              Learn <span className="text-[#D99B13]">→</span> Understand{' '}
              <span className="text-[#D99B13]">→</span> Practice{' '}
              <span className="text-[#D99B13]">→</span> Evaluate{' '}
              <span className="text-[#D99B13]">→</span> Improve
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ABOUT_APPROACH_STEPS.map((stage) => (
              <motion.div
                key={stage.step}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                className="rounded-2xl border border-[#07152B]/15 bg-[#030B1C] p-6 text-white shadow-[0_18px_46px_4px_rgba(3,11,28,0.42),0_6px_26px_2px_rgba(244,190,44,0.22)] hover:shadow-[0_24px_56px_6px_rgba(3,11,28,0.55),0_10px_32px_4px_rgba(244,190,44,0.30)] transition-shadow duration-150"
              >
                <span className="font-mono-tabular text-xs font-semibold text-[#F4BE2C]">
                  Step {stage.step}
                </span>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">
                  {stage.label}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#B8C2D2]">
                  {stage.description}
                </p>
              </motion.div>
            ))}
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#07152B]/12 bg-white p-8 shadow-[0_16px_44px_4px_rgba(3,11,28,0.18),0_6px_24px_2px_rgba(217,155,19,0.20)] sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-2xl font-bold text-[#030B1C]">
                Ready to explore the curriculum?
              </h3>
              <p className="mt-1 text-sm text-[#475569]">
                Review our nine structured modules from Forex Foundations through Trading
                Psychology.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex min-h-[48px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
            >
              <span>Browse Courses</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      </section>
    </div>
  );
};
