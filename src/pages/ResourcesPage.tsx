import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, RotateCcw, Search } from 'lucide-react';
import {
  GLOSSARY_ENTRIES,
  PRE_TRADE_CHECKLIST,
  RESOURCE_CATEGORIES,
} from '../data/academyData';
import { CourseDiagramType } from '../types';
import { CourseDiagram } from '../components/CourseDiagram';
import { RiskExpectancyLab } from '../components/RiskExpectancyLab';

const ILLUSTRATION_OPTIONS: { label: string; type: CourseDiagramType; caption: string }[] = [
  {
    label: 'Candlestick Anatomy',
    type: 'candlesticks',
    caption: 'Open, high, low, close structure and wick rejection dynamics.',
  },
  {
    label: 'Market Structure',
    type: 'structure',
    caption: 'Higher highs, higher lows, and Break of Structure (BOS) progression.',
  },
  {
    label: 'Supply & Demand',
    type: 'supply-demand',
    caption: 'Rally-Base-Rally origin zone and subsequent price reaction.',
  },
  {
    label: 'Fair Value Gaps',
    type: 'fvg',
    caption: 'Three-candle displacement imbalance between candle 1 and candle 3 wicks.',
  },
];

const RISK_RECOVERY_TABLE = [
  { drawdown: '10%', requiredGain: '11.1%', riskNote: 'Manageable under 1% fixed risk' },
  { drawdown: '20%', requiredGain: '25.0%', riskNote: 'Requires disciplined review & pause' },
  { drawdown: '35%', requiredGain: '53.8%', riskNote: 'Substantial recovery burden' },
  { drawdown: '50%', requiredGain: '100.0%', riskNote: 'Capital must double just to break even' },
];

export const ResourcesPage: React.FC = () => {
  const [selectedIllustration, setSelectedIllustration] = useState(0);
  const [checkedItems, setCheckedItems] = useState<number[]>([]);
  const [glossaryQuery, setGlossaryQuery] = useState('');

  const toggleChecklist = (index: number) => {
    setCheckedItems((prev) =>
      prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index]
    );
  };

  const filteredGlossary = GLOSSARY_ENTRIES.filter((entry) => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.term.toLowerCase().includes(q) ||
      entry.definition.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q)
    );
  });

  const scrollToCategory = (id: string) => {
    const el = document.getElementById(`resource-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Header */}
      <section className="border-b border-[#F4BE2C]/30 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            Study Previews
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl text-balance">
            Reference & Study Guides
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            Explore sample checklists, drawdown math, and core Forex terms. Full workbooks unlock
            inside the approved Learner Portal.
          </p>

          {/* Quick Category Jump Bar */}
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => scrollToCategory('risk-simulator')}
              className="min-h-[42px] rounded-lg border border-[#F4BE2C] bg-[#F4BE2C] px-3.5 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
            >
              Risk & Expectancy Lab
            </button>
            {RESOURCE_CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className="min-h-[42px] rounded-lg border border-[#F4BE2C]/35 bg-[#07152B] px-3.5 py-2 text-xs font-medium text-[#E6ECF5] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                {category.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TensorFlow.js Quantitative Risk & Expectancy Lab */}
      <section
        id="resource-risk-simulator"
        className="scroll-mt-24 border-b border-[#07152B]/10 bg-[#F6F8FB]"
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-[1320px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-12 sm:px-10 sm:py-16 lg:px-12"
        >
          <RiskExpectancyLab />
        </motion.div>
      </section>

      {/* Six Resource Categories Overview */}
      <section className="w-full bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-4 py-12 sm:px-6 sm:py-16 lg:px-[max(2rem,calc(50%-628px))]">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {RESOURCE_CATEGORIES.map((category, idx) => (
            <div
              key={category.id}
              id={`resource-${category.id}`}
              className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-[#07152B]/15 bg-white p-6 shadow-[0_16px_44px_4px_rgba(3,11,28,0.20),0_6px_24px_2px_rgba(217,155,19,0.20)] transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-[#D99B13]/60 hover:shadow-[0_22px_54px_6px_rgba(3,11,28,0.28),0_10px_30px_4px_rgba(217,155,19,0.26)]"
            >
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
                  <span className="font-mono-tabular font-semibold text-[#D99B13]">
                    0{idx + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{category.subtitle}</span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C]">
                  {category.title}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#334155]">
                  {category.description}
                </p>

                <ul className="mt-5 space-y-2 border-t border-[#07152B]/10 pt-4 text-sm text-[#1E293B]">
                  {category.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#D99B13]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Study Previews: Chart Illustrations & Pre-Session Checklist */}
      <section className="border-t border-[#07152B]/10 bg-white">
        <div className="mx-auto max-w-[1320px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-14 sm:px-10 sm:py-16 lg:px-12">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Interactive Chart Illustrations Preview */}
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Chart Illustrations
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
                Concept Diagrams
              </h2>

              <div className="mt-5 flex flex-wrap gap-2">
                {ILLUSTRATION_OPTIONS.map((opt, idx) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setSelectedIllustration(idx)}
                    className={`min-h-[42px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedIllustration === idx
                        ? 'bg-[#030B1C] text-[#F4BE2C]'
                        : 'border border-[#07152B]/15 bg-[#F8FAFC] text-[#334155] hover:border-[#D99B13]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 overflow-hidden rounded-2xl border border-[#07152B]/15 bg-[#030B1C]">
                <CourseDiagram
                  type={ILLUSTRATION_OPTIONS[selectedIllustration].type}
                  className="aspect-[16/8] w-full"
                />
                <div className="border-t border-[#F4BE2C]/20 bg-[#07152B] px-5 py-3.5">
                  <p className="text-sm text-[#E6ECF5]">
                    {ILLUSTRATION_OPTIONS[selectedIllustration].caption}
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Pre-Trade Verification Checklist */}
            <div className="lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                    Trading Checklists
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C]">
                    Pre-Session Review
                  </h2>
                </div>
                {checkedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedItems([])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#030B1C] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="mt-5 divide-y divide-[#07152B]/10 overflow-hidden rounded-2xl border border-[#07152B]/15 bg-[#F8FAFC]">
                {PRE_TRADE_CHECKLIST.map((prompt, index) => {
                  const isChecked = checkedItems.includes(index);
                  return (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => toggleChecklist(index)}
                      className="flex w-full items-start gap-3.5 p-4 text-left transition-colors hover:bg-white cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          isChecked
                            ? 'border-[#030B1C] bg-[#030B1C] text-[#F4BE2C]'
                            : 'border-[#07152B]/30 bg-white'
                        }`}
                      >
                        {isChecked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                      </span>
                      <span
                        className={`text-sm leading-relaxed ${
                          isChecked ? 'text-[#64748B] line-through' : 'text-[#1E293B]'
                        }`}
                      >
                        {prompt}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 font-mono-tabular text-xs text-[#475569]">
                {checkedItems.length} of {PRE_TRADE_CHECKLIST.length} study checks verified
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Risk Management Table & Searchable Glossary */}
      <section className="border-t border-[#07152B]/10 bg-[#F6F8FB]">
        <div className="mx-auto max-w-[1320px] rounded-3xl border border-[#07152B]/10 bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-6 py-14 sm:px-10 sm:py-16 lg:px-12">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Risk Management Reference Table */}
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Risk Management
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C]">
                Drawdown Recovery Math
              </h2>
              <p className="mt-2 text-sm text-[#475569]">
                Why protecting capital comes before chasing returns.
              </p>

              {/* Mobile Card View (320px–639px) */}
              <div className="mt-5 space-y-3 sm:hidden">
                {RISK_RECOVERY_TABLE.map((row) => (
                  <div
                    key={row.drawdown}
                    className="rounded-xl border border-[#07152B]/15 bg-white p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                        Drawdown
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#030B1C]">
                        -{row.drawdown}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
                        Gain to Recover
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#D99B13]">
                        +{row.requiredGain}
                      </span>
                    </div>
                    <p className="mt-2 border-t border-[#07152B]/10 pt-2 text-xs text-[#475569]">
                      {row.riskNote}
                    </p>
                  </div>
                ))}
              </div>

              {/* Tablet/Desktop Table View (640px+) */}
              <div className="mt-5 hidden sm:block overflow-x-auto overflow-hidden rounded-2xl border border-[#07152B]/15 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#07152B]/15 bg-[#030B1C] text-white">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase whitespace-nowrap">
                        Drawdown
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase whitespace-nowrap">
                        Gain to Recover
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold tracking-wider uppercase">
                        Context
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#07152B]/10">
                    {RISK_RECOVERY_TABLE.map((row) => (
                      <tr key={row.drawdown}>
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-[#030B1C] whitespace-nowrap">
                          -{row.drawdown}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-[#D99B13] whitespace-nowrap">
                          +{row.requiredGain}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{row.riskNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Searchable Forex Glossary */}
            <div className="lg:col-span-7">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                    Glossary
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C]">
                    Forex Terminology
                  </h2>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="search"
                    value={glossaryQuery}
                    onChange={(e) => setGlossaryQuery(e.target.value)}
                    placeholder="Filter terms..."
                    aria-label="Filter glossary terms"
                    className="h-10 w-full rounded-lg border border-[#07152B]/20 bg-white pl-9 pr-3 text-sm text-[#030B1C] placeholder:text-[#64748B] focus:border-[#D99B13] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 divide-y divide-[#07152B]/10 overflow-hidden rounded-2xl border border-[#07152B]/15 bg-white">
                {filteredGlossary.length > 0 ? (
                  filteredGlossary.map((item) => (
                    <div key={item.term} className="p-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-[#030B1C]">
                          {item.term}
                        </h3>
                        <span className="text-xs font-medium text-[#D99B13]">
                          {item.category}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
                        {item.definition}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-sm text-[#64748B]">
                    No glossary terms match “{glossaryQuery}”.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
