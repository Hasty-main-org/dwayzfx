import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, FileCheck2, ShieldCheck } from 'lucide-react';
import {
  ABOUT_APPROACH_STEPS,
  ABOUT_PHILOSOPHY,
  ASSETS,
  BRAND,
} from '../data/academyData';
import {
  ACADEMY_CREDENTIALS,
  GOVERNANCE_COMMITMENTS,
  LEGAL_DOCUMENT_NAV,
} from '../data/legalComplianceData';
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
            Clarity, Discipline & Skill
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            {BRAND.name} replaces market guesswork with structured, disciplined foreign exchange
            education.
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
              Process Over Hype
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#334155]">
              Successful trading goes beyond memorising shapes or chasing signals. At{' '}
              {BRAND.name}, we teach currency mechanics, clean price action, and strict risk rules
              from first principles.
            </p>
            <p className="mt-4 text-base leading-relaxed text-[#334155]">
              Our goal is straightforward: equip traders with clear analytical frameworks, honest
              risk awareness, and lasting patience.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC]">
              {!imgError ? (
                <img
                  src={ASSETS.aboutDesk}
                  alt="Study books, risk management notebook, and clean price chart display"
                  loading="lazy"
                  decoding="async"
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
              Five core commitments guide every lesson at DWAYZ.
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
                Explore the Curriculum
              </h3>
              <p className="mt-1 text-sm text-[#475569]">
                Review all nine modules from Foundations to Trading Psychology.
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

      {/* Governance, Compliance & Transparency */}
      <section className="border-t border-[#07152B]/10 bg-[#F6F8FB] py-16 sm:py-20 text-[#030B1C]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left Column: Operating Credentials */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[#9A6700] uppercase">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Governance & Transparency</span>
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance">
                  Accountable Academy Operations
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#334155] sm:text-base">
                  Trust in financial education starts with clear scope boundaries, verifiable UGX
                  billing, and responsive learner support.
                </p>
              </div>

              <div className="rounded-2xl border border-[#07152B]/12 bg-[#030B1C] p-6 text-white">
                <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                  Operating Profile
                </p>
                <dl className="mt-4 divide-y divide-white/10 text-xs leading-relaxed">
                  <div className="py-3 first:pt-0">
                    <dt className="font-semibold text-[#94A3B8] uppercase tracking-wider text-[11px]">
                      Academy Name
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-white">
                      {ACADEMY_CREDENTIALS.legalName}
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="font-semibold text-[#94A3B8] uppercase tracking-wider text-[11px]">
                      Operating Jurisdiction
                    </dt>
                    <dd className="mt-1 text-sm text-[#E2E8F0]">
                      {ACADEMY_CREDENTIALS.jurisdiction}
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="font-semibold text-[#94A3B8] uppercase tracking-wider text-[11px]">
                      Delivery Model
                    </dt>
                    <dd className="mt-1 text-sm text-[#E2E8F0]">
                      {ACADEMY_CREDENTIALS.operatingModel}
                    </dd>
                  </div>
                  <div className="py-3">
                    <dt className="font-semibold text-[#94A3B8] uppercase tracking-wider text-[11px]">
                      Support Hours & Target SLA
                    </dt>
                    <dd className="mt-1 text-sm text-[#E2E8F0]">
                      {ACADEMY_CREDENTIALS.supportHours}
                    </dd>
                    <dd className="mt-0.5 text-xs text-[#F4BE2C]">
                      {ACADEMY_CREDENTIALS.responseSla}
                    </dd>
                  </div>
                  <div className="py-3 last:pb-0">
                    <dt className="font-semibold text-[#94A3B8] uppercase tracking-wider text-[11px]">
                      Payment & Portal Safeguards
                    </dt>
                    <dd className="mt-1 text-sm text-[#E2E8F0]">
                      {ACADEMY_CREDENTIALS.paymentAuditStandard}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Right Column: Commitments & Legal Policy Center */}
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {GOVERNANCE_COMMITMENTS.map((item) => (
                  <div
                    key={item.code}
                    className="rounded-2xl border border-[#07152B]/12 bg-white p-6"
                  >
                    <span className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                      Standard {item.code}
                    </span>
                    <h3 className="mt-2 font-display text-lg font-bold text-[#030B1C]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#9A6700] uppercase">
                      <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Published Compliance Documents</span>
                    </p>
                    <p className="mt-1 text-sm text-[#475569]">
                      Inspect our educational disclaimer, privacy controls, and UGX billing terms.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#07152B] whitespace-nowrap cursor-pointer"
                  >
                    <span>Open Support Ticket</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {LEGAL_DOCUMENT_NAV.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onNavigate(doc.id)}
                      className="flex min-h-[42px] items-center justify-between gap-2 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3.5 py-2 text-left text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:bg-white cursor-pointer"
                    >
                      <span>{doc.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#9A6700]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>
    </div>
  );
};
