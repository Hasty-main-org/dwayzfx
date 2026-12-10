import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ShieldCheck,
} from 'lucide-react';
import {
  COURSE_TIERS,
  HOMEPAGE_INSTRUMENTS,
  LEARNING_PATH_STAGES,
} from '../data/academyData';
import { PageId } from '../types';

interface HomeSectionsProps {
  onNavigate?: (page: PageId, anchorId?: string) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const HomeSections: React.FC<HomeSectionsProps> = ({ onNavigate }) => {
  const navigate = (page: PageId, anchorId?: string) => {
    onNavigate?.(page, anchorId);
  };

  return (
    <>
      {/* 1. Asymmetric Academy Pillars (Bento Layout) */}
      <section
        aria-labelledby="what-you-get-heading"
        className="bg-white py-16 text-[#030B1C] sm:py-20"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.2em] text-[#9A6700] uppercase">
                Academy Architecture
              </p>
              <h2
                id="what-you-get-heading"
                className="mt-2.5 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance"
              >
                Serious Forex Education Without Signal Hype
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#475569] sm:text-base">
              Built for Uganda and online learners seeking repeatable chart analysis, strict risk
              rules, and calm live execution.
            </p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12"
          >
            {/* Card 01 (Wide 7 cols) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC] p-7 lg:col-span-7 sm:p-8">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                  01 · Market Mechanics &amp; Structure
                </p>
                <h3 className="mt-3 font-display text-2xl font-bold text-[#030B1C]">
                  Read Currency Structure From First Principles
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#334155] sm:text-base">
                  Progress cleanly through higher-timeframe bias, candlestick anatomy, supply and
                  demand zones, and fair value gaps—eliminating conflicting indicators from your
                  charts.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#07152B]/10">
                <button
                  type="button"
                  onClick={() => navigate('courses')}
                  className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#030B1C] transition-colors hover:text-[#9A6700] cursor-pointer"
                >
                  <span>Inspect All 9 Modules</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Card 02 (Narrow 5 cols - Dark Highlight) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#07152B]/15 bg-[#030B1C] p-7 text-white lg:col-span-5 sm:p-8">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#F4BE2C]">
                  02 · Capital Preservation
                </p>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">
                  Exact Position Sizing &amp; Drawdown Limits
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
                  Every setup starts with invalidation distance, fixed 0.5%–1% risk models, and
                  real expectancy calculations—not guesswork lot sizes.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => navigate('resources', 'risk-management')}
                  className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#F4BE2C] transition-colors hover:text-white cursor-pointer"
                >
                  <span>Open Risk &amp; Expectancy Lab</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Card 03 (Narrow 5 cols) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#07152B]/12 bg-white p-7 lg:col-span-5 sm:p-8">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                  03 · Execution Mindset
                </p>
                <h3 className="mt-3 font-display text-2xl font-bold text-[#030B1C]">
                  Control FOMO &amp; Impulsive Entries
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#334155]">
                  Build repeatable pre-session checklists, structured trade journals, and simulated
                  demo discipline before risking live brokerage capital.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#07152B]/10">
                <button
                  type="button"
                  onClick={() => navigate('resources', 'trading-checklists')}
                  className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#030B1C] transition-colors hover:text-[#9A6700] cursor-pointer"
                >
                  <span>View Pre-Trade Checklist</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Card 04 (Wide 7 cols) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC] p-7 lg:col-span-7 sm:p-8">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#9A6700]">
                  04 · Moderated Classrooms &amp; Governance
                </p>
                <h3 className="mt-3 font-display text-2xl font-bold text-[#030B1C]">
                  Live Sessions, Verified Access &amp; Peer Accountability
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#334155] sm:text-base">
                  Attend instructor-hosted live video classrooms inside the member portal and join
                  package-scoped study rooms free of signal spam or third-party solicitation.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#07152B]/10">
                <button
                  type="button"
                  onClick={() => navigate('about')}
                  className="inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-[#030B1C] transition-colors hover:text-[#9A6700] cursor-pointer"
                >
                  <span>Review Academy Standards</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. 10-Stage Curriculum Roadmap & Market Study Desk */}
      <section
        aria-labelledby="study-roadmap-heading"
        className="border-t border-[#07152B]/10 bg-[#F6F8FB] py-16 text-[#030B1C] sm:py-20"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left: Sequential Learning Stages */}
            <div className="lg:col-span-6">
              <p className="text-xs font-bold tracking-[0.2em] text-[#9A6700] uppercase">
                Guided Progression
              </p>
              <h2
                id="study-roadmap-heading"
                className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance"
              >
                Ten Stages From Basics to Consistent Review
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#475569] sm:text-base">
                Every stage unlocks systematically—ensuring terminology and risk math sit firmly
                in place before chart execution.
              </p>

              <div className="mt-7 divide-y divide-[#07152B]/10 rounded-2xl border border-[#07152B]/12 bg-white">
                {LEARNING_PATH_STAGES.slice(0, 5).map((stage) => (
                  <button
                    key={stage.step}
                    type="button"
                    onClick={() => navigate('courses')}
                    className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <span className="font-mono-tabular pt-0.5 text-xs font-bold text-[#9A6700]">
                        {stage.step}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#030B1C] sm:text-base">
                          {stage.title}
                        </h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
                          {stage.summary}
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="mt-1 h-4 w-4 shrink-0 text-[#94A3B8]"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono-tabular text-xs font-medium text-[#475569]">
                  Showing stages 01–05 of {LEARNING_PATH_STAGES.length}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('courses')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#030B1C] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#07152B] cursor-pointer"
                >
                  <span>View Full 10-Stage Curriculum</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Right: Core Instruments Study Desk */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[#07152B]/12 bg-[#030B1C] p-6 text-white sm:p-8">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
                  Market Study Desk
                </p>
                <h3 className="mt-2 font-display text-2xl font-bold text-white">
                  Core Currency Pairs &amp; Gold Studied
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                  Lessons focus on deep liquidity instruments across London, New York, and Tokyo
                  sessions. Launch live charts directly for historical markup practice.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {HOMEPAGE_INSTRUMENTS.map((instrument) => (
                    <a
                      key={instrument.id}
                      href={instrument.chartUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#07152B] p-4 transition-colors hover:border-[#F4BE2C]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-sm font-bold text-white">
                            {instrument.symbol}
                          </span>
                          <ArrowUpRight
                            className="h-4 w-4 text-[#94A3B8] transition-colors group-hover:text-[#F4BE2C]"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-[#F4BE2C]">
                          {instrument.category}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-[#B8C2D2]">
                          {instrument.studyNote}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-[#94A3B8]">
                  <span>Charts open externally on TradingView for practice markup.</span>
                  <button
                    type="button"
                    onClick={() => navigate('resources')}
                    className="font-semibold text-[#F4BE2C] hover:text-white cursor-pointer"
                  >
                    Open Study Tools →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Transparent UGX Package Tiers */}
      <section
        aria-labelledby="tuition-tiers-heading"
        className="border-t border-[#07152B]/10 bg-white py-16 text-[#030B1C] sm:py-20"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-[0.2em] text-[#9A6700] uppercase">
                Transparent Tuition
              </p>
              <h2
                id="tuition-tiers-heading"
                className="mt-2 font-display text-3xl font-bold tracking-tight text-[#030B1C] sm:text-4xl text-balance"
              >
                One-Time UGX Packages — Zero Recurring Fees
              </h2>
            </div>
            <p className="text-sm text-[#475569]">
              Pay via verified MTN Mobile Money, Airtel Money, or LworxPay inside your portal.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {COURSE_TIERS.map((tier) => {
              const isHighlighted = Boolean(tier.recommended);
              return (
                <div
                  key={tier.id}
                  className={`flex flex-col justify-between rounded-2xl border p-7 sm:p-8 ${
                    isHighlighted
                      ? 'border-[#F4BE2C]/50 bg-[#030B1C] text-white'
                      : 'border-[#07152B]/12 bg-[#F8FAFC] text-[#030B1C]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
                      <span className={isHighlighted ? 'text-[#F4BE2C]' : 'text-[#9A6700]'}>
                        {tier.categoryLabel}
                      </span>
                      {isHighlighted && (
                        <span className="text-[11px] font-bold text-white">Recommended</span>
                      )}
                    </div>

                    <h3
                      className={`mt-3 font-display text-2xl font-bold ${
                        isHighlighted ? 'text-white' : 'text-[#030B1C]'
                      }`}
                    >
                      {tier.name}
                    </h3>

                    <div className="mt-4 flex items-baseline gap-2">
                      <span
                        className={`font-mono-tabular text-3xl font-bold ${
                          isHighlighted ? 'text-[#F4BE2C]' : 'text-[#030B1C]'
                        }`}
                      >
                        {tier.priceLabel}
                      </span>
                      <span
                        className={`text-xs ${
                          isHighlighted ? 'text-[#94A3B8]' : 'text-[#64748B]'
                        }`}
                      >
                        · {tier.currencyNote}
                      </span>
                    </div>

                    <p
                      className={`mt-4 text-sm leading-relaxed ${
                        isHighlighted ? 'text-[#CBD5E1]' : 'text-[#334155]'
                      }`}
                    >
                      {tier.summary}
                    </p>

                    <ul className="mt-6 space-y-2.5 border-t border-current/10 pt-5 text-xs sm:text-sm">
                      {tier.includes.map((line) => (
                        <li key={line} className="flex items-start gap-2.5">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isHighlighted ? 'text-[#F4BE2C]' : 'text-[#9A6700]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className={isHighlighted ? 'text-[#E2E8F0]' : 'text-[#1E293B]'}>
                            {line}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => navigate('signup')}
                      className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#D99B13]'
                          : 'bg-[#030B1C] text-white hover:bg-[#07152B]'
                      }`}
                    >
                      <span>{tier.priceLabel === 'UGX 0' ? 'Start Free' : 'Enroll Now'}</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('courses')}
                      className={`inline-flex min-h-[44px] items-center justify-center rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        isHighlighted
                          ? 'border-white/20 text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C]'
                          : 'border-[#07152B]/20 text-[#030B1C] hover:border-[#D99B13]'
                      }`}
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Risk-First Conversion Band */}
      <section
        aria-label="Account Registration and Compliance"
        className="border-t border-[#F4BE2C]/25 bg-[#030B1C] py-14 text-white sm:py-16"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-8 rounded-2xl border border-white/10 bg-[#07152B] p-7 sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Verified Learner Admissions</span>
              </div>
              <h2 className="mt-2.5 font-display text-2xl font-bold text-white sm:text-3xl text-balance">
                Begin on the Free Foundation Track Today
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#B8C2D2]">
                Register in under two minutes. Review our educational risk boundary and refund
                terms openly before upgrading.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center shrink-0">
              <button
                type="button"
                onClick={() => navigate('signup')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
              >
                <span>Create Learner Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('risk-disclosure')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
              >
                Risk Disclosure
              </button>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="inline-flex min-h-[44px] items-center justify-center px-3 py-2 text-sm font-semibold text-[#B8C2D2] transition-colors hover:text-white whitespace-nowrap cursor-pointer"
              >
                Ask Support
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
