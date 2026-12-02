import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, RotateCcw, SlidersHorizontal } from 'lucide-react';

interface SimulationResult {
  tradesCount: number;
  medianPath: number[];
  upperPath: number[];
  lowerPath: number[];
  expectancyR: number;
  medianEndingUgx: number;
  estimatedMaxDrawdownPct: number;
  recoveryGainPct: number;
}

const DEFAULT_PARAMS = {
  riskPct: 1.0,
  winRatePct: 45,
  rewardRatio: 2.2,
  startingUgx: 2_000_000,
};

const TRADES_HORIZON = 50;
const MONTE_CARLO_PATHS = 120;

async function runTfExpectancySimulation(
  riskPct: number,
  winRatePct: number,
  rewardRatio: number,
  startingUgx: number
): Promise<SimulationResult> {
  const tf = await import('@tensorflow/tfjs');

  const riskFraction = riskPct / 100;
  const winProb = winRatePct / 100;
  const winMultiplier = 1 + riskFraction * rewardRatio;
  const lossMultiplier = Math.max(0.05, 1 - riskFraction);

  const { medianNorm, upperNorm, lowerNorm, medianDdPct } = tf.tidy(() => {
    const uniforms = tf.randomUniform([MONTE_CARLO_PATHS, TRADES_HORIZON], 0, 1, 'float32');
    const isWin = tf.less(uniforms, tf.scalar(winProb));
    const stepMultipliers = tf.where(
      isWin,
      tf.fill([MONTE_CARLO_PATHS, TRADES_HORIZON], winMultiplier),
      tf.fill([MONTE_CARLO_PATHS, TRADES_HORIZON], lossMultiplier)
    );

    const logReturns = tf.log(stepMultipliers);
    const cumLogReturns = tf.cumsum(logReturns, 1);
    const equityCurves = tf.exp(cumLogReturns);

    const sortedCurves = tf.topk(tf.transpose(equityCurves), MONTE_CARLO_PATHS, true).values;
    const transposed = tf.transpose(sortedCurves);

    const upperRow = transposed.slice([Math.floor(MONTE_CARLO_PATHS * 0.25), 0], [1, TRADES_HORIZON]).squeeze([0]);
    const medianRow = transposed.slice([Math.floor(MONTE_CARLO_PATHS * 0.5), 0], [1, TRADES_HORIZON]).squeeze([0]);
    const lowerRow = transposed.slice([Math.floor(MONTE_CARLO_PATHS * 0.75), 0], [1, TRADES_HORIZON]).squeeze([0]);

    const minPerPath = tf.min(equityCurves, 1);
    const ddPerPath = tf.maximum(tf.sub(tf.scalar(1), minPerPath), tf.scalar(0));
    const sortedDd = tf.topk(ddPerPath, MONTE_CARLO_PATHS, true).values;
    const medianDrawdown = sortedDd.slice([Math.floor(MONTE_CARLO_PATHS * 0.5)], [1]).dataSync()[0] ?? 0;

    return {
      upperNorm: [1, ...Array.from(upperRow.dataSync())],
      medianNorm: [1, ...Array.from(medianRow.dataSync())],
      lowerNorm: [1, ...Array.from(lowerRow.dataSync())],
      medianDdPct: Number(medianDrawdown * 100),
    };
  });

  const expectancyR = winProb * rewardRatio - (1 - winProb) * 1;
  const medianFactor = medianNorm[medianNorm.length - 1] ?? 1;
  const boundedDd = Math.min(95, Math.max(0.5, medianDdPct));
  const recoveryGainPct = (boundedDd / (100 - boundedDd)) * 100;

  return {
    tradesCount: TRADES_HORIZON,
    medianPath: medianNorm,
    upperPath: upperNorm,
    lowerPath: lowerNorm,
    expectancyR,
    medianEndingUgx: Math.round(startingUgx * medianFactor),
    estimatedMaxDrawdownPct: boundedDd,
    recoveryGainPct,
  };
}

function buildPolyline(
  values: number[],
  minVal: number,
  maxVal: number,
  width: number,
  height: number,
  padX: number,
  padY: number
): string {
  const span = Math.max(0.05, maxVal - minVal);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  return values
    .map((val, idx) => {
      const x = padX + (idx / Math.max(1, values.length - 1)) * innerW;
      const y = padY + (1 - (val - minVal) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export const RiskExpectancyLab: React.FC = () => {
  const [riskPct, setRiskPct] = useState(DEFAULT_PARAMS.riskPct);
  const [winRatePct, setWinRatePct] = useState(DEFAULT_PARAMS.winRatePct);
  const [rewardRatio, setRewardRatio] = useState(DEFAULT_PARAMS.rewardRatio);
  const [startingUgx, setStartingUgx] = useState(DEFAULT_PARAMS.startingUgx);
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [isComputing, setIsComputing] = useState(false);

  const executeSimulation = useCallback(async () => {
    setIsComputing(true);
    try {
      const next = await runTfExpectancySimulation(
        riskPct,
        winRatePct,
        rewardRatio,
        startingUgx
      );
      setSimulation(next);
    } finally {
      setIsComputing(false);
    }
  }, [riskPct, winRatePct, rewardRatio, startingUgx]);

  useEffect(() => {
    void executeSimulation();
  }, [executeSimulation]);

  const handleReset = () => {
    setRiskPct(DEFAULT_PARAMS.riskPct);
    setWinRatePct(DEFAULT_PARAMS.winRatePct);
    setRewardRatio(DEFAULT_PARAMS.rewardRatio);
    setStartingUgx(DEFAULT_PARAMS.startingUgx);
  };

  const chartWidth = 560;
  const chartHeight = 250;
  const padX = 28;
  const padY = 22;

  const allValues = simulation
    ? [...simulation.upperPath, ...simulation.medianPath, ...simulation.lowerPath]
    : [0.9, 1.0, 1.1];
  const minChart = Math.min(0.85, ...allValues);
  const maxChart = Math.max(1.15, ...allValues);

  const upperPoints = simulation
    ? buildPolyline(simulation.upperPath, minChart, maxChart, chartWidth, chartHeight, padX, padY)
    : '';
  const medianPoints = simulation
    ? buildPolyline(simulation.medianPath, minChart, maxChart, chartWidth, chartHeight, padX, padY)
    : '';
  const lowerPoints = simulation
    ? buildPolyline(simulation.lowerPath, minChart, maxChart, chartWidth, chartHeight, padX, padY)
    : '';

  const baselineY =
    padY + (1 - (1 - minChart) / Math.max(0.05, maxChart - minChart)) * (chartHeight - padY * 2);

  return (
    <div className="rounded-2xl border border-[#07152B]/15 bg-white p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#07152B]/10 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
            TensorFlow.js Quantitative Study Lab
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#030B1C] sm:text-3xl">
            Risk & Expectancy Simulator
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
            Adjust position risk, win rate, and risk-to-reward ratio to observe how TensorFlow.js
            tensor simulations project 50-trade equity distribution bands in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void executeSimulation()}
            disabled={isComputing}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-semibold text-[#F4BE2C] transition-colors hover:bg-[#07152B] disabled:opacity-60 cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{isComputing ? 'Calculating...' : 'Run New Sample'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#334155] transition-colors hover:border-[#D99B13] hover:text-[#030B1C] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Two-Zone Sandbox Layout (60% Interactive Chart Stage / 40% Control Deck) */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Stage: TensorFlow.js Equity Curves & KPI Readout */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#F4BE2C]/25 bg-[#030B1C] p-5 sm:p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B8C2D2]">
            <span className="font-medium text-white">
              50-Trade Monte Carlo Distribution (120 Paths)
            </span>
            <div className="flex items-center gap-4 font-mono-tabular">
              <span className="text-[#F4BE2C]">Median Path</span>
              <span className="text-[#B8C2D2]">25th–75th Band</span>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#07152B] p-2">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="h-auto w-full block"
              role="img"
              aria-label="TensorFlow.js Monte Carlo risk and expectancy simulation chart"
            >
              {/* Grid lines */}
              {[0.25, 0.5, 0.75].map((ratio) => (
                <line
                  key={ratio}
                  x1={padX}
                  y1={chartHeight * ratio}
                  x2={chartWidth - padX}
                  y2={chartHeight * ratio}
                  stroke="#B8C2D2"
                  strokeOpacity="0.1"
                  strokeWidth="1"
                />
              ))}

              {/* Starting Capital Baseline (1.0x) */}
              <line
                x1={padX}
                y1={baselineY}
                x2={chartWidth - padX}
                y2={baselineY}
                stroke="#B8C2D2"
                strokeOpacity="0.45"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
              <text
                x={padX + 4}
                y={Math.max(14, baselineY - 6)}
                fill="#B8C2D2"
                fontSize="9"
                fontFamily="IBM Plex Mono, monospace"
              >
                START (100%)
              </text>

              {simulation && (
                <>
                  <polyline
                    points={upperPoints}
                    fill="none"
                    stroke="#60A5FA"
                    strokeOpacity="0.6"
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                  />
                  <polyline
                    points={lowerPoints}
                    fill="none"
                    stroke="#94A3B8"
                    strokeOpacity="0.7"
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                  />
                  <motion.polyline
                    key={`${riskPct}-${winRatePct}-${rewardRatio}-${simulation.medianEndingUgx}`}
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    points={medianPoints}
                    fill="none"
                    stroke="#F4BE2C"
                    strokeWidth="2.6"
                  />
                </>
              )}
            </svg>
          </div>

          {/* Numeric Readout Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-3">
              <p className="text-[11px] font-medium text-[#B8C2D2]">Expectancy / Trade</p>
              <p
                className={`mt-1 font-mono-tabular text-base font-bold ${
                  (simulation?.expectancyR ?? 0) >= 0 ? 'text-[#F4BE2C]' : 'text-red-300'
                }`}
              >
                {simulation
                  ? `${simulation.expectancyR >= 0 ? '+' : ''}${simulation.expectancyR.toFixed(2)}R`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-3">
              <p className="text-[11px] font-medium text-[#B8C2D2]">Median Balance</p>
              <p className="mt-1 font-mono-tabular text-base font-bold text-white">
                {simulation
                  ? `UGX ${simulation.medianEndingUgx.toLocaleString('en-US')}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-3">
              <p className="text-[11px] font-medium text-[#B8C2D2]">Median Drawdown</p>
              <p className="mt-1 font-mono-tabular text-base font-bold text-white">
                {simulation ? `-${simulation.estimatedMaxDrawdownPct.toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#07152B] p-3">
              <p className="text-[11px] font-medium text-[#B8C2D2]">Recovery Needed</p>
              <p className="mt-1 font-mono-tabular text-base font-bold text-[#F4BE2C]">
                {simulation ? `+${simulation.recoveryGainPct.toFixed(1)}%` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Right Zone: Parameter Control Deck */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#07152B]/12 bg-[#F8FAFC] p-5 sm:p-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#030B1C] uppercase">
              <SlidersHorizontal className="h-4 w-4 text-[#D99B13]" />
              <span>Model Parameters</span>
            </div>

            <div className="mt-6 space-y-5">
              {/* Risk per trade */}
              <div>
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="tf-risk-pct" className="font-semibold text-[#030B1C]">
                    Risk per Trade
                  </label>
                  <span className="font-mono-tabular font-bold text-[#D99B13]">
                    {riskPct.toFixed(2)}%
                  </span>
                </div>
                <input
                  id="tf-risk-pct"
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
                  <span>1.00% standard</span>
                  <span>3.00%</span>
                </div>
              </div>

              {/* Win rate */}
              <div>
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="tf-win-rate" className="font-semibold text-[#030B1C]">
                    Simulated Win Rate
                  </label>
                  <span className="font-mono-tabular font-bold text-[#030B1C]">
                    {winRatePct}%
                  </span>
                </div>
                <input
                  id="tf-win-rate"
                  type="range"
                  min={30}
                  max={65}
                  step={1}
                  value={winRatePct}
                  onChange={(e) => setWinRatePct(Number(e.target.value))}
                  className="mt-2 h-2 w-full cursor-pointer accent-[#030B1C]"
                />
                <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-[#64748B]">
                  <span>30%</span>
                  <span>45%</span>
                  <span>65%</span>
                </div>
              </div>

              {/* Reward ratio */}
              <div>
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="tf-reward-ratio" className="font-semibold text-[#030B1C]">
                    Risk-to-Reward Target
                  </label>
                  <span className="font-mono-tabular font-bold text-[#030B1C]">
                    1 : {rewardRatio.toFixed(2)}
                  </span>
                </div>
                <input
                  id="tf-reward-ratio"
                  type="range"
                  min={1.0}
                  max={4.0}
                  step={0.25}
                  value={rewardRatio}
                  onChange={(e) => setRewardRatio(Number(e.target.value))}
                  className="mt-2 h-2 w-full cursor-pointer accent-[#030B1C]"
                />
                <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-[#64748B]">
                  <span>1:1.0</span>
                  <span>1:2.0</span>
                  <span>1:4.0</span>
                </div>
              </div>

              {/* Practice Balance (UGX) */}
              <div>
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="tf-starting-ugx" className="font-semibold text-[#030B1C]">
                    Practice Balance (UGX)
                  </label>
                  <span className="font-mono-tabular font-bold text-[#030B1C]">
                    UGX {startingUgx.toLocaleString('en-US')}
                  </span>
                </div>
                <input
                  id="tf-starting-ugx"
                  type="range"
                  min={500_000}
                  max={10_000_000}
                  step={500_000}
                  value={startingUgx}
                  onChange={(e) => setStartingUgx(Number(e.target.value))}
                  className="mt-2 h-2 w-full cursor-pointer accent-[#030B1C]"
                />
                <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-[#64748B]">
                  <span>UGX 500K</span>
                  <span>UGX 5M</span>
                  <span>UGX 10M</span>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-6 border-t border-[#07152B]/10 pt-4 text-xs leading-relaxed text-[#475569]">
            Powered by client-side TensorFlow.js tensor math for probability and drawdown
            education only—never a live market prediction or profit guarantee.
          </p>
        </div>
      </div>
    </div>
  );
};
