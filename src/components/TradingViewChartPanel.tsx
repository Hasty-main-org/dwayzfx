import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CandlestickChart,
  Clock,
  Loader2,
  RotateCcw,
} from 'lucide-react';

export type TradingAssetClass = 'Forex' | 'Metals' | 'Crypto';

export interface TradingViewInstrument {
  id: string;
  symbol: string;
  tvSymbol: string;
  label: string;
  assetClass: TradingAssetClass;
  chartUrl: string;
}

export const WORKSPACE_TRADINGVIEW_INSTRUMENTS: TradingViewInstrument[] = [
  {
    id: 'eurusd',
    symbol: 'EUR/USD',
    tvSymbol: 'FX:EURUSD',
    label: 'EUR/USD',
    assetClass: 'Forex',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AEURUSD',
  },
  {
    id: 'gbpusd',
    symbol: 'GBP/USD',
    tvSymbol: 'FX:GBPUSD',
    label: 'GBP/USD',
    assetClass: 'Forex',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AGBPUSD',
  },
  {
    id: 'usdjpy',
    symbol: 'USD/JPY',
    tvSymbol: 'FX:USDJPY',
    label: 'USD/JPY',
    assetClass: 'Forex',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AUSDJPY',
  },
  {
    id: 'gbpjpy',
    symbol: 'GBP/JPY',
    tvSymbol: 'FX:GBPJPY',
    label: 'GBP/JPY',
    assetClass: 'Forex',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AGBPJPY',
  },
  {
    id: 'xauusd',
    symbol: 'XAU/USD',
    tvSymbol: 'OANDA:XAUUSD',
    label: 'XAU/USD (Gold)',
    assetClass: 'Metals',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD',
  },
  {
    id: 'xagusd',
    symbol: 'XAG/USD',
    tvSymbol: 'OANDA:XAGUSD',
    label: 'XAG/USD (Silver)',
    assetClass: 'Metals',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=OANDA%3AXAGUSD',
  },
  {
    id: 'btcusd',
    symbol: 'BTC/USD',
    tvSymbol: 'BITSTAMP:BTCUSD',
    label: 'BTC/USD',
    assetClass: 'Crypto',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=BITSTAMP%3ABTCUSD',
  },
  {
    id: 'ethusd',
    symbol: 'ETH/USD',
    tvSymbol: 'BITSTAMP:ETHUSD',
    label: 'ETH/USD',
    assetClass: 'Crypto',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=BITSTAMP%3AETHUSD',
  },
];

const ASSET_CLASSES: TradingAssetClass[] = ['Forex', 'Metals', 'Crypto'];
const QUICK_DEFAULT_IDS = ['eurusd', 'gbpusd', 'xauusd'];

const TIMEFRAME_OPTIONS = [
  { value: '5', label: '5M' },
  { value: '15', label: '15M' },
  { value: '60', label: '1H' },
  { value: '240', label: '4H' },
  { value: 'D', label: '1D' },
] as const;

type TimeframeValue = (typeof TIMEFRAME_OPTIONS)[number]['value'];

interface FxSessionStatus {
  name: string;
  windowUtc: string;
  isOpen: boolean;
}

function computeFxSessions(now: Date): {
  utcClock: string;
  eatClock: string;
  sessions: FxSessionStatus[];
} {
  const utcDay = now.getUTCDay();
  const utcHour = now.getUTCHours();
  const utcMin = now.getUTCMinutes();
  const isWeekendMarketClosed =
    utcDay === 6 ||
    (utcDay === 5 && utcHour >= 22) ||
    (utcDay === 0 && utcHour < 22);

  const isInUtcWindow = (startHour: number, endHour: number) => {
    if (isWeekendMarketClosed) return false;
    if (startHour < endHour) {
      return utcHour >= startHour && utcHour < endHour;
    }
    return utcHour >= startHour || utcHour < endHour;
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const eatHour = (utcHour + 3) % 24;

  return {
    utcClock: `${pad2(utcHour)}:${pad2(utcMin)} UTC`,
    eatClock: `${pad2(eatHour)}:${pad2(utcMin)} EAT`,
    sessions: [
      { name: 'Sydney', windowUtc: '22–07', isOpen: isInUtcWindow(22, 7) },
      { name: 'Tokyo', windowUtc: '00–09', isOpen: isInUtcWindow(0, 9) },
      { name: 'London', windowUtc: '08–17', isOpen: isInUtcWindow(8, 17) },
      { name: 'New York', windowUtc: '13–22', isOpen: isInUtcWindow(13, 22) },
    ],
  };
}

type WidgetStatus = 'loading' | 'ready' | 'fallback';

interface TradingViewChartPanelProps {
  className?: string;
  initialInstrumentId?: string;
  title?: string;
  showSessionStrip?: boolean;
}

export const TradingViewChartPanel: React.FC<TradingViewChartPanelProps> = ({
  className = '',
  initialInstrumentId = 'eurusd',
  title = 'Live Market Chart',
  showSessionStrip = true,
}) => {
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<string>(
    initialInstrumentId
  );
  const [activeAssetClass, setActiveAssetClass] = useState<TradingAssetClass>(
    () =>
      WORKSPACE_TRADINGVIEW_INSTRUMENTS.find((i) => i.id === initialInstrumentId)
        ?.assetClass ?? 'Forex'
  );
  const [intervalValue, setIntervalValue] = useState<TimeframeValue>('60');
  const [widgetStatus, setWidgetStatus] = useState<WidgetStatus>('loading');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const widgetHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showSessionStrip) return;
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [showSessionStrip]);

  const sessionOverview = useMemo(() => computeFxSessions(now), [now]);

  const activeInstrument = useMemo(
    () =>
      WORKSPACE_TRADINGVIEW_INSTRUMENTS.find(
        (item) => item.id === selectedInstrumentId
      ) ?? WORKSPACE_TRADINGVIEW_INSTRUMENTS[0],
    [selectedInstrumentId]
  );

  const activeTimeframeLabel = useMemo(
    () =>
      TIMEFRAME_OPTIONS.find((tf) => tf.value === intervalValue)?.label ?? '1H',
    [intervalValue]
  );

  const instrumentsForClass = useMemo(
    () =>
      WORKSPACE_TRADINGVIEW_INSTRUMENTS.filter(
        (item) => item.assetClass === activeAssetClass
      ),
    [activeAssetClass]
  );

  const quickDefaults = useMemo(
    () =>
      WORKSPACE_TRADINGVIEW_INSTRUMENTS.filter((item) =>
        QUICK_DEFAULT_IDS.includes(item.id)
      ),
    []
  );

  const handleSelectInstrument = (inst: TradingViewInstrument) => {
    setSelectedInstrumentId(inst.id);
    setActiveAssetClass(inst.assetClass);
  };

  useEffect(() => {
    const matched = WORKSPACE_TRADINGVIEW_INSTRUMENTS.find(
      (i) => i.id === initialInstrumentId
    );
    if (matched) {
      setSelectedInstrumentId(matched.id);
      setActiveAssetClass(matched.assetClass);
    }
  }, [initialInstrumentId]);

  useEffect(() => {
    const host = widgetHostRef.current;
    if (!host) return;

    let cancelled = false;
    setWidgetStatus('loading');
    host.innerHTML = '';

    const widgetContainer = document.createElement('div');
    widgetContainer.className = 'tradingview-widget-container';
    widgetContainer.style.width = '100%';
    widgetContainer.style.height = '100%';

    const widgetSlot = document.createElement('div');
    widgetSlot.className = 'tradingview-widget-container__widget';
    widgetSlot.style.width = '100%';
    widgetSlot.style.height = '100%';
    widgetContainer.appendChild(widgetSlot);

    const script = document.createElement('script');
    script.src =
      'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: activeInstrument.tvSymbol,
      interval: intervalValue,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      backgroundColor: '#030B1C',
      gridColor: 'rgba(148, 163, 184, 0.08)',
      allow_symbol_change: true,
      withdateranges: true,
      hide_top_toolbar: false,
      hide_side_toolbar: false,
      hide_legend: false,
      hide_volume: false,
      details: true,
      hotlist: true,
      calendar: true,
      show_popup_button: true,
      popup_width: '1280',
      popup_height: '780',
      save_image: true,
      watchlist: WORKSPACE_TRADINGVIEW_INSTRUMENTS.map((i) => i.tvSymbol),
      support_host: 'https://www.tradingview.com',
    });

    const observer = new MutationObserver(() => {
      if (cancelled) return;
      if (widgetContainer.querySelector('iframe')) {
        setWidgetStatus('ready');
      }
    });
    observer.observe(widgetContainer, { childList: true, subtree: true });

    script.onerror = () => {
      if (!cancelled) {
        setWidgetStatus('fallback');
      }
    };

    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled && !widgetContainer.querySelector('iframe')) {
        setWidgetStatus('fallback');
      }
    }, 8500);

    widgetContainer.appendChild(script);
    host.appendChild(widgetContainer);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      observer.disconnect();
      host.innerHTML = '';
    };
  }, [activeInstrument.tvSymbol, intervalValue, reloadNonce]);

  return (
    <section
      aria-label={title}
      className={`flex h-full min-h-[560px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#07152B] text-white ${className}`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-white/10 bg-[#07152B] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <CandlestickChart
              className="h-4 w-4 shrink-0 text-[#F4BE2C]"
              aria-hidden="true"
            />
            <span className="truncate text-sm font-bold text-white">{title}</span>
            <span className="font-mono-tabular text-xs font-semibold text-[#F4BE2C] whitespace-nowrap">
              {activeInstrument.symbol} · {activeTimeframeLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            {quickDefaults.map((inst) => {
              const isSel = inst.id === activeInstrument.id;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => handleSelectInstrument(inst)}
                  className={`min-h-[32px] rounded-md px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSel
                      ? 'bg-[#F4BE2C] text-[#030B1C]'
                      : 'border border-white/15 bg-[#0A1D3D] text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white'
                  }`}
                >
                  {inst.symbol}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label="Reload TradingView chart"
              title="Reload chart"
              className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#0A1D3D] text-[#CBD5E1] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <a
              href={activeInstrument.chartUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open full chart on TradingView"
              className="inline-flex h-[32px] shrink-0 items-center gap-1 rounded-md border border-white/15 bg-[#0A1D3D] px-2.5 text-[11px] font-semibold text-[#CBD5E1] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap"
            >
              <span>TradingView</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Category, Instrument & Timeframe Controls */}
        <div className="flex flex-col gap-2 border-t border-white/10 pt-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
            <div
              className="flex items-center gap-1 pr-2 border-r border-white/10 shrink-0"
              role="group"
              aria-label="Asset class selector"
            >
              {ASSET_CLASSES.map((assetClass) => {
                const active = assetClass === activeAssetClass;
                return (
                  <button
                    key={assetClass}
                    type="button"
                    onClick={() => {
                      setActiveAssetClass(assetClass);
                      const firstInClass = WORKSPACE_TRADINGVIEW_INSTRUMENTS.find(
                        (item) => item.assetClass === assetClass
                      );
                      if (
                        firstInClass &&
                        activeInstrument.assetClass !== assetClass
                      ) {
                        setSelectedInstrumentId(firstInClass.id);
                      }
                    }}
                    className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border border-[#F4BE2C] bg-[#0A1D3D] text-[#F4BE2C]'
                        : 'border border-white/10 bg-[#030B1C] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {assetClass}
                  </button>
                );
              })}
            </div>

            <div
              className="flex items-center gap-1 shrink-0"
              role="group"
              aria-label={`${activeAssetClass} symbols`}
            >
              {instrumentsForClass.map((inst) => {
                const isSel = inst.id === activeInstrument.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => handleSelectInstrument(inst)}
                    className={`min-h-[30px] rounded-md px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSel
                        ? 'bg-[#F4BE2C] text-[#030B1C]'
                        : 'border border-white/10 bg-[#030B1C] text-[#CBD5E1] hover:border-white/30'
                    }`}
                  >
                    {inst.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="flex items-center gap-1 overflow-x-auto"
            role="group"
            aria-label="Chart timeframe"
          >
            {TIMEFRAME_OPTIONS.map((tf) => {
              const active = tf.value === intervalValue;
              return (
                <button
                  key={tf.value}
                  type="button"
                  onClick={() => setIntervalValue(tf.value)}
                  className={`min-h-[30px] rounded-md px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#030B1C]'
                      : 'border border-white/10 bg-[#030B1C] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live FX Market Session Reference Strip */}
        {showSessionStrip && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {sessionOverview.sessions.map((s) => (
                <span
                  key={s.name}
                  className={`inline-flex items-center gap-1.5 font-mono-tabular ${
                    s.isOpen ? 'text-emerald-300 font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <span>{s.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{s.isOpen ? 'Open' : s.windowUtc}</span>
                </span>
              ))}
            </div>
            <div className="inline-flex items-center gap-2 font-mono-tabular text-[#94A3B8]">
              <Clock className="h-3 w-3 text-[#F4BE2C]" aria-hidden="true" />
              <span>{sessionOverview.eatClock}</span>
              <span aria-hidden="true">/</span>
              <span>{sessionOverview.utcClock}</span>
            </div>
          </div>
        )}
      </div>

      {/* Chart Canvas */}
      <div className="relative flex-1 min-h-[440px] bg-[#030B1C]">
        <div
          ref={widgetHostRef}
          className="h-full w-full"
          aria-label={`TradingView chart for ${activeInstrument.symbol}`}
        />

        {widgetStatus === 'loading' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#030B1C]/90 p-6 text-center">
            <Loader2
              className="h-6 w-6 animate-spin text-[#F4BE2C]"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-white">
              Loading {activeInstrument.symbol} ({activeTimeframeLabel}) chart...
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              Provided by TradingView.
            </p>
          </div>
        )}

        {widgetStatus === 'fallback' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#030B1C] p-6 text-center">
            <AlertTriangle
              className="h-7 w-7 text-[#D97706]"
              aria-hidden="true"
            />
            <div className="max-w-sm space-y-1">
              <p className="text-sm font-bold text-white">
                Chart Temporarily Unavailable
              </p>
              <p className="text-xs leading-relaxed text-[#94A3B8]">
                Could not load the embedded TradingView chart. Retry below or open it directly on
                TradingView.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry Chart</span>
              </button>
              <a
                href={activeInstrument.chartUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#0A1D3D] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
              >
                <span>Open on TradingView</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Attribution Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#07152B] px-4 py-2 text-[11px] text-[#94A3B8]">
        <span>
          Chart &amp; market quotes provided by{' '}
          <a
            href={activeInstrument.chartUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#CBD5E1] underline decoration-white/25 hover:text-[#F4BE2C]"
          >
            TradingView
          </a>
        </span>
        <span className="font-mono-tabular text-[#CBD5E1]">
          {activeInstrument.tvSymbol} · {activeTimeframeLabel}
        </span>
      </div>
    </section>
  );
};
