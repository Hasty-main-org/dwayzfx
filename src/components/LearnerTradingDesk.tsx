import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calculator,
  CandlestickChart,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { RiskExpectancyLab } from './RiskExpectancyLab';
import { TradingViewChartPanel } from './TradingViewChartPanel';

type DeskTab = 'terminal' | 'journal' | 'expectancy';
type TradeDirection = 'Long' | 'Short';
type TradeOutcome = 'Win' | 'Loss' | 'Breakeven';
type JournalFilter = 'All' | TradeOutcome;

interface StudyTradeEntry {
  id: string;
  pair: string;
  direction: TradeDirection;
  session: 'London' | 'New York' | 'Tokyo' | 'Overlap';
  riskPct: number;
  stopPips: number;
  outcome: TradeOutcome;
  resultR: number;
  notes: string;
  createdAt: string;
}

interface PairSpec {
  pair: string;
  pipValuePerStandardLotUsd: number;
  defaultStopPips: number;
}

const CALCULATOR_PAIRS: PairSpec[] = [
  { pair: 'EUR/USD', pipValuePerStandardLotUsd: 10, defaultStopPips: 20 },
  { pair: 'GBP/USD', pipValuePerStandardLotUsd: 10, defaultStopPips: 25 },
  { pair: 'AUD/USD', pipValuePerStandardLotUsd: 10, defaultStopPips: 18 },
  { pair: 'USD/JPY', pipValuePerStandardLotUsd: 6.7, defaultStopPips: 22 },
  { pair: 'GBP/JPY', pipValuePerStandardLotUsd: 6.7, defaultStopPips: 35 },
  { pair: 'XAU/USD', pipValuePerStandardLotUsd: 10, defaultStopPips: 40 },
];

const OUTCOME_BADGE_MAP: Record<TradeOutcome, string> = {
  Win: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  Loss: 'border-red-300 bg-red-50 text-red-800',
  Breakeven: 'border-slate-300 bg-slate-100 text-slate-700',
};

function getJournalStorageKey(userId: string): string {
  return `dwayz_study_journal_${userId || 'guest'}`;
}

function loadJournalEntries(userId: string): StudyTradeEntry[] {
  try {
    const raw = window.localStorage.getItem(getJournalStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudyTradeEntry[]) : [];
  } catch {
    return [];
  }
}

interface LearnerTradingDeskProps {
  userId: string;
  activePackageName?: string | null;
}

export const LearnerTradingDesk: React.FC<LearnerTradingDeskProps> = ({
  userId,
  activePackageName,
}) => {
  const [activeTab, setActiveTab] = useState<DeskTab>('terminal');

  // Interactive Position Size Calculator state
  const [equityUsd, setEquityUsd] = useState<number>(1000);
  const [riskPct, setRiskPct] = useState<number>(1.0);
  const [selectedPair, setSelectedPair] = useState<string>('EUR/USD');
  const [stopPips, setStopPips] = useState<number>(20);
  const [targetRr, setTargetRr] = useState<number>(2.0);

  // Local Demo Study Journal state (per learner in localStorage)
  const [journalEntries, setJournalEntries] = useState<StudyTradeEntry[]>(() =>
    loadJournalEntries(userId)
  );
  const [journalFilter, setJournalFilter] = useState<JournalFilter>('All');
  const [journalSearch, setJournalSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Trade Form state
  const [formPair, setFormPair] = useState('EUR/USD');
  const [formDirection, setFormDirection] = useState<TradeDirection>('Long');
  const [formSession, setFormSession] =
    useState<StudyTradeEntry['session']>('London');
  const [formRiskPct, setFormRiskPct] = useState<string>('1.0');
  const [formStopPips, setFormStopPips] = useState<string>('20');
  const [formOutcome, setFormOutcome] = useState<TradeOutcome>('Win');
  const [formResultR, setFormResultR] = useState<string>('2.0');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setJournalEntries(loadJournalEntries(userId));
  }, [userId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getJournalStorageKey(userId),
        JSON.stringify(journalEntries)
      );
    } catch {
      // Ignore storage quota failures
    }
  }, [journalEntries, userId]);

  const pairSpec = useMemo(
    () =>
      CALCULATOR_PAIRS.find((item) => item.pair === selectedPair) ??
      CALCULATOR_PAIRS[0],
    [selectedPair]
  );

  const sizingMetrics = useMemo(() => {
    const safeEquity = Math.max(10, equityUsd);
    const safeRiskPct = Math.min(10, Math.max(0.1, riskPct));
    const safeStopPips = Math.max(1, stopPips);
    const safeRr = Math.max(0.5, targetRr);

    const riskAmountUsd = safeEquity * (safeRiskPct / 100);
    const standardLots =
      riskAmountUsd / (safeStopPips * pairSpec.pipValuePerStandardLotUsd);
    const miniLots = standardLots * 10;
    const microLots = standardLots * 100;
    const targetProfitUsd = riskAmountUsd * safeRr;

    return {
      riskAmountUsd,
      standardLots,
      miniLots,
      microLots,
      targetProfitUsd,
      targetTwoRUsd: riskAmountUsd * 2,
    };
  }, [equityUsd, riskPct, stopPips, targetRr, pairSpec]);

  const journalStats = useMemo(() => {
    const total = journalEntries.length;
    if (total === 0) {
      return { total: 0, winRatePct: 0, netR: 0, avgRiskPct: 0 };
    }
    const wins = journalEntries.filter((e) => e.outcome === 'Win').length;
    const netR = journalEntries.reduce((sum, e) => sum + e.resultR, 0);
    const avgRiskPct =
      journalEntries.reduce((sum, e) => sum + e.riskPct, 0) / total;

    return {
      total,
      winRatePct: Math.round((wins / total) * 100),
      netR,
      avgRiskPct,
    };
  }, [journalEntries]);

  const filteredJournal = useMemo(() => {
    const query = journalSearch.trim().toLowerCase();
    return journalEntries.filter((entry) => {
      const matchesFilter =
        journalFilter === 'All' || entry.outcome === journalFilter;
      const matchesQuery =
        !query ||
        entry.pair.toLowerCase().includes(query) ||
        entry.notes.toLowerCase().includes(query) ||
        entry.session.toLowerCase().includes(query);
      return matchesFilter && matchesQuery;
    });
  }, [journalEntries, journalFilter, journalSearch]);

  const handleCopySetupToJournal = () => {
    setFormPair(selectedPair);
    setFormRiskPct(riskPct.toFixed(2));
    setFormStopPips(String(stopPips));
    setFormResultR(targetRr.toFixed(1));
    setFormOutcome('Win');
    setFormError(null);
    setShowAddForm(true);
    setActiveTab('journal');
  };

  const handleOutcomeChange = (nextOutcome: TradeOutcome) => {
    setFormOutcome(nextOutcome);
    if (nextOutcome === 'Breakeven') {
      setFormResultR('0');
    } else if (nextOutcome === 'Loss') {
      const parsedRisk = Math.abs(Number(formResultR) || 1);
      setFormResultR(`-${Math.min(1, parsedRisk).toFixed(1)}`);
    } else {
      const parsed = Math.abs(Number(formResultR) || 2);
      setFormResultR((parsed > 0 ? parsed : 2).toFixed(1));
    }
  };

  const handleAddJournalEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRisk = Number(formRiskPct);
    const parsedStop = Number(formStopPips);
    const parsedR = Number(formResultR);

    if (!Number.isFinite(parsedRisk) || parsedRisk <= 0 || parsedRisk > 25) {
      setFormError('Enter a realistic risk percentage between 0.1% and 25%.');
      return;
    }
    if (!Number.isFinite(parsedStop) || parsedStop <= 0) {
      setFormError('Stop loss distance in pips must be greater than zero.');
      return;
    }
    if (!Number.isFinite(parsedR) || parsedR < -10 || parsedR > 30) {
      setFormError('Enter a valid R-multiple outcome between -10R and +30R.');
      return;
    }

    const normalizedR =
      formOutcome === 'Loss'
        ? -Math.abs(parsedR)
        : formOutcome === 'Breakeven'
          ? 0
          : Math.abs(parsedR);

    const newEntry: StudyTradeEntry = {
      id: `study-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      pair: formPair,
      direction: formDirection,
      session: formSession,
      riskPct: Number(parsedRisk.toFixed(2)),
      stopPips: Math.round(parsedStop),
      outcome: formOutcome,
      resultR: Number(normalizedR.toFixed(2)),
      notes: formNotes.trim() || 'Structured setup drill logged for review.',
      createdAt: new Date().toISOString(),
    };

    setJournalEntries((prev) => [newEntry, ...prev]);
    setFormNotes('');
    setFormError(null);
    setShowAddForm(false);
  };

  const handleDeleteEntry = (id: string) => {
    setJournalEntries((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Header & Workspace Mode Switcher */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#07152B]/12 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#D99B13] uppercase">
            {activePackageName
              ? `${activePackageName} · Study Terminal`
              : 'Practice & Discipline Terminal'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
            Trading Desk
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Live charts, UTC session timing, position sizing, and demo trade journaling.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Trading desk tools"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[#07152B]/12 bg-[#F6F8FB] p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'terminal'}
            onClick={() => setActiveTab('terminal')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'terminal'
                ? 'bg-[#030B1C] text-[#F4BE2C]'
                : 'text-[#475569] hover:text-[#030B1C]'
            }`}
          >
            <CandlestickChart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chart &amp; Sizing</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'journal'}
            onClick={() => setActiveTab('journal')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'journal'
                ? 'bg-[#030B1C] text-[#F4BE2C]'
                : 'text-[#475569] hover:text-[#030B1C]'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Study Journal ({journalStats.total})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'expectancy'}
            onClick={() => setActiveTab('expectancy')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'expectancy'
                ? 'bg-[#030B1C] text-[#F4BE2C]'
                : 'text-[#475569] hover:text-[#030B1C]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Risk Simulator</span>
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE CHART + POSITION SIZING CALCULATOR */}
      {activeTab === 'terminal' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8 h-[580px] xl:h-[640px]">
            <TradingViewChartPanel title="Live Chart & Sessions" showSessionStrip={true} />
          </div>

          <aside
            aria-label="Position Size Calculator"
            className="xl:col-span-4 flex flex-col justify-between rounded-2xl border border-[#07152B]/12 bg-white p-5 sm:p-6"
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-[#D99B13] uppercase">
                    <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Position Sizer</span>
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#030B1C]">
                    Lot &amp; Risk Calculator
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEquityUsd(1000);
                    setRiskPct(1.0);
                    setSelectedPair('EUR/USD');
                    setStopPips(20);
                    setTargetRr(2.0);
                  }}
                  aria-label="Reset position calculator"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#07152B]/12 text-[#475569] hover:border-[#D99B13] hover:text-[#030B1C] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="calc-pair"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Instrument
                    </label>
                    <select
                      id="calc-pair"
                      value={selectedPair}
                      onChange={(e) => {
                        const nextPair = e.target.value;
                        setSelectedPair(nextPair);
                        const match = CALCULATOR_PAIRS.find((p) => p.pair === nextPair);
                        if (match) setStopPips(match.defaultStopPips);
                      }}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 font-mono-tabular text-xs font-semibold text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                    >
                      {CALCULATOR_PAIRS.map((p) => (
                        <option key={p.pair} value={p.pair}>
                          {p.pair}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="calc-equity"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Practice Balance ($)
                    </label>
                    <input
                      id="calc-equity"
                      type="number"
                      min={10}
                      max={1_000_000}
                      step={50}
                      value={equityUsd}
                      onChange={(e) => setEquityUsd(Number(e.target.value) || 0)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 font-mono-tabular text-xs font-semibold text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="calc-risk" className="font-semibold text-[#334155]">
                      Account Risk per Trade
                    </label>
                    <span className="font-mono-tabular font-bold text-[#D99B13]">
                      {riskPct.toFixed(2)}% (${sizingMetrics.riskAmountUsd.toFixed(2)})
                    </span>
                  </div>
                  <input
                    id="calc-risk"
                    type="range"
                    min={0.25}
                    max={3.0}
                    step={0.25}
                    value={riskPct}
                    onChange={(e) => setRiskPct(Number(e.target.value))}
                    className="mt-2 h-2 w-full cursor-pointer accent-[#030B1C]"
                  />
                  <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-[#64748B]">
                    <span>0.25%</span>
                    <span>1.00% rule</span>
                    <span>3.00%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="calc-stop"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Stop Loss (Pips)
                    </label>
                    <input
                      id="calc-stop"
                      type="number"
                      min={1}
                      max={500}
                      value={stopPips}
                      onChange={(e) => setStopPips(Number(e.target.value) || 1)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 font-mono-tabular text-xs font-semibold text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="calc-rr"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Target R:R
                    </label>
                    <select
                      id="calc-rr"
                      value={targetRr}
                      onChange={(e) => setTargetRr(Number(e.target.value))}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 font-mono-tabular text-xs font-semibold text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                    >
                      <option value={1.5}>1 : 1.5</option>
                      <option value={2.0}>1 : 2.0</option>
                      <option value={2.5}>1 : 2.5</option>
                      <option value={3.0}>1 : 3.0</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Calculated Output Panel */}
              <div className="rounded-xl bg-[#030B1C] p-4 text-white space-y-3">
                <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
                  <span className="text-xs text-[#94A3B8]">Recommended Lot Size</span>
                  <span className="font-mono-tabular text-2xl font-bold text-[#F4BE2C]">
                    {sizingMetrics.standardLots.toFixed(2)} lots
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-white/10 bg-[#07152B] px-2 py-2">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Risk $</p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-white">
                      ${sizingMetrics.riskAmountUsd.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#07152B] px-2 py-2">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Micro (0.01)</p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-white">
                      {sizingMetrics.microLots.toFixed(1)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#07152B] px-2 py-2">
                    <p className="text-[10px] text-[#94A3B8] uppercase">
                      Target ({targetRr}R)
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-emerald-300">
                      +${sizingMetrics.targetProfitUsd.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-3 border-t border-[#07152B]/10 pt-4">
              <button
                type="button"
                onClick={handleCopySetupToJournal}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] transition-colors hover:bg-[#0B1B36] cursor-pointer"
              >
                <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log Setup in Study Journal</span>
              </button>
              <p className="text-[11px] leading-relaxed text-[#64748B]">
                Educational sizing guide for demo practice only. Confirm contract specifications with
                your regulated broker before placing orders.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: DEMO STUDY JOURNAL */}
      {activeTab === 'journal' && (
        <div className="space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#07152B]/12 bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Demo Trades Logged</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#030B1C]">
                {journalStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#07152B]/12 bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Win Rate</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#030B1C]">
                {journalStats.winRatePct}%
              </p>
            </div>
            <div className="rounded-xl border border-[#07152B]/12 bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Net Study R-Multiple</p>
              <p
                className={`mt-1.5 font-mono-tabular text-2xl font-bold ${
                  journalStats.netR >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {journalStats.netR >= 0 ? '+' : ''}
                {journalStats.netR.toFixed(2)}R
              </p>
            </div>
            <div className="rounded-xl border border-[#07152B]/12 bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Average Risk / Setup</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#D99B13]">
                {journalStats.avgRiskPct.toFixed(2)}%
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#07152B]/12 bg-white p-5 sm:p-6 space-y-5">
            {/* Journal Toolbar */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {(['All', 'Win', 'Loss', 'Breakeven'] as JournalFilter[]).map((filter) => {
                  const active = journalFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setJournalFilter(filter)}
                      className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#030B1C] text-[#F4BE2C]'
                          : 'border border-[#07152B]/12 bg-[#F8FAFC] text-[#475569] hover:text-[#030B1C]'
                      }`}
                    >
                      {filter}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={journalSearch}
                    onChange={(e) => setJournalSearch(e.target.value)}
                    placeholder="Search pair or notes..."
                    aria-label="Search study journal"
                    className="h-10 w-full rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] pr-3 pl-8 text-xs text-[#030B1C] placeholder:text-[#64748B] focus:border-[#D99B13] focus:outline-none sm:w-56"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showAddForm ? 'Close Form' : 'Log Study Trade'}</span>
                </button>
              </div>
            </div>

            {/* Add Study Trade Form */}
            {showAddForm && (
              <form
                onSubmit={handleAddJournalEntry}
                className="rounded-xl border border-[#07152B]/15 bg-[#F8FAFC] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#030B1C]">
                    Record Demo Practice Trade
                  </h2>
                  <span className="text-[11px] text-[#64748B]">
                    Saved locally on this device for self-review
                  </span>
                </div>

                {formError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                    {formError}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div>
                    <label
                      htmlFor="journal-pair"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Pair
                    </label>
                    <select
                      id="journal-pair"
                      value={formPair}
                      onChange={(e) => setFormPair(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 font-mono-tabular text-xs font-semibold text-[#030B1C]"
                    >
                      {CALCULATOR_PAIRS.map((p) => (
                        <option key={p.pair} value={p.pair}>
                          {p.pair}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="journal-direction"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Direction
                    </label>
                    <select
                      id="journal-direction"
                      value={formDirection}
                      onChange={(e) => setFormDirection(e.target.value as TradeDirection)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 text-xs font-semibold text-[#030B1C]"
                    >
                      <option value="Long">Long</option>
                      <option value="Short">Short</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="journal-session"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Session
                    </label>
                    <select
                      id="journal-session"
                      value={formSession}
                      onChange={(e) =>
                        setFormSession(e.target.value as StudyTradeEntry['session'])
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 text-xs font-semibold text-[#030B1C]"
                    >
                      <option value="London">London</option>
                      <option value="New York">New York</option>
                      <option value="Overlap">London/NY Overlap</option>
                      <option value="Tokyo">Tokyo</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="journal-risk"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Risk (%)
                    </label>
                    <input
                      id="journal-risk"
                      type="number"
                      step="0.25"
                      value={formRiskPct}
                      onChange={(e) => setFormRiskPct(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 font-mono-tabular text-xs font-semibold text-[#030B1C]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="journal-outcome"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Outcome
                    </label>
                    <select
                      id="journal-outcome"
                      value={formOutcome}
                      onChange={(e) =>
                        handleOutcomeChange(e.target.value as TradeOutcome)
                      }
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 text-xs font-semibold text-[#030B1C]"
                    >
                      <option value="Win">Win</option>
                      <option value="Loss">Loss</option>
                      <option value="Breakeven">Breakeven</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="journal-r"
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Result (R)
                    </label>
                    <input
                      id="journal-r"
                      type="number"
                      step="0.1"
                      value={formResultR}
                      onChange={(e) => setFormResultR(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#07152B]/15 bg-white px-2.5 font-mono-tabular text-xs font-semibold text-[#030B1C]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="journal-notes"
                    className="block text-[11px] font-semibold text-[#475569]"
                  >
                    Setup Thesis &amp; Psychology Check
                  </label>
                  <input
                    id="journal-notes"
                    type="text"
                    maxLength={240}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="e.g. 1H market structure break + retest of supply zone; followed stop rule"
                    className="mt-1 h-10 w-full rounded-lg border border-[#07152B]/15 bg-white px-3 text-xs text-[#030B1C]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="min-h-[38px] rounded-lg border border-[#07152B]/15 bg-white px-4 py-1.5 text-xs font-semibold text-[#475569] hover:text-[#030B1C] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-lg bg-[#030B1C] px-4 py-1.5 text-xs font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    Save Entry
                  </button>
                </div>
              </form>
            )}

            {/* Journal Table / Empty State */}
            {filteredJournal.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#07152B]/20 bg-[#F8FAFC] p-8 text-center">
                <BookMarked
                  className="mx-auto h-7 w-7 text-[#64748B]"
                  aria-hidden="true"
                />
                <p className="mt-3 font-display text-lg font-bold text-[#030B1C]">
                  {journalEntries.length === 0
                    ? 'No Demo Trades Logged Yet'
                    : 'No Matching Study Entries'}
                </p>
                <p className="mt-1 mx-auto max-w-md text-xs leading-relaxed text-[#475569]">
                  {journalEntries.length === 0
                    ? 'Log structured demo trades to track risk consistency, session discipline, and average R-multiples.'
                    : 'Adjust your outcome filter or search query to view logged setups.'}
                </p>
                {journalEntries.length === 0 && !showAddForm && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Log First Study Trade</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#07152B]/12">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#07152B]/10 bg-[#F8FAFC] text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                      <th className="px-4 py-3">Pair</th>
                      <th className="px-4 py-3">Setup</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Risk</th>
                      <th className="px-4 py-3 text-right">Stop</th>
                      <th className="px-4 py-3 text-right">Result</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#07152B]/10">
                    {filteredJournal.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-4 py-3 font-mono-tabular font-bold text-[#030B1C] whitespace-nowrap">
                          {entry.pair}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#334155]">
                          {entry.direction} · {entry.session}
                        </td>
                        <td className="max-w-[280px] px-4 py-3 text-[#475569]">
                          <p className="truncate">{entry.notes}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-[#030B1C] whitespace-nowrap">
                          {entry.riskPct.toFixed(2)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-[#475569] whitespace-nowrap">
                          {entry.stopPips}p
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold ${
                              OUTCOME_BADGE_MAP[entry.outcome]
                            }`}
                          >
                            <span>{entry.outcome}</span>
                            <span>
                              ({entry.resultR >= 0 ? '+' : ''}
                              {entry.resultR.toFixed(1)}R)
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            aria-label={`Delete ${entry.pair} journal entry`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MONTE CARLO EXPECTANCY LAB */}
      {activeTab === 'expectancy' && <RiskExpectancyLab />}
    </div>
  );
};
