import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CandlestickChart,
  Loader2,
  MessageCircle,
  MessagesSquare,
  RotateCcw,
  Send,
  Users,
} from 'lucide-react';
import {
  BRAND,
  COMMUNITY_HIGHLIGHTS,
  FAQ_STARTER_PROMPTS,
  HOMEPAGE_INSTRUMENTS,
} from '../data/academyData';
import { CourseItem, FaqMessage, PageId } from '../types';
import { buildVerifiedDwayzReply } from '../utils/dwayzFaqResponder';
import { matchCurriculumWithTf, MatchedTopic } from '../utils/tfTopicMatcher';

interface HomeMarketCommunitySectionProps {
  onNavigate: (page: PageId) => void;
  onSelectCourse: (course: CourseItem) => void;
}

type WorkspaceTab = 'chart' | 'chat';
type WidgetStatus = 'loading' | 'ready' | 'fallback';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const MAX_CHAT_CHARS = 600;
const URL_REGEX = /(https:\/\/[^\s)]+)/g;

const INITIAL_STUDY_MESSAGE: FaqMessage = {
  id: 'study-welcome',
  role: 'assistant',
  content: `Welcome to the DWAYZ Study & Community Hub. Ask about our Free Course, Psychological Part (UGX 100,000), Full Course (UGX 200,000), chart lessons, or join fellow traders in our WhatsApp Community.`,
};

function renderSafeChatText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(URL_REGEX);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, partIdx) => {
          if (part.startsWith('https://')) {
            return (
              <a
                key={partIdx}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-[#F4BE2C] underline decoration-[#F4BE2C]/80 underline-offset-2 hover:text-white"
              >
                {part}
              </a>
            );
          }
          return <React.Fragment key={partIdx}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const HomeMarketCommunitySection: React.FC<HomeMarketCommunitySectionProps> = ({
  onNavigate,
  onSelectCourse,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chart');
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<string>(
    HOMEPAGE_INSTRUMENTS[0].id
  );
  const [widgetStatus, setWidgetStatus] = useState<WidgetStatus>('loading');
  const [chartReloadKey, setChartReloadKey] = useState(0);

  // Inline AI Study & Community Chat state (connects to POST /api/faq + TensorFlow.js topic matching)
  const [messages, setMessages] = useState<FaqMessage[]>([INITIAL_STUDY_MESSAGE]);
  const [matchedTopics, setMatchedTopics] = useState<MatchedTopic[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);

  const widgetHostRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeInstrument =
    HOMEPAGE_INSTRUMENTS.find((item) => item.id === selectedInstrumentId) ??
    HOMEPAGE_INSTRUMENTS[0];

  // Mount / refresh the official TradingView Advanced Chart widget safely when Chart tab is active
  useEffect(() => {
    if (activeTab !== 'chart') return;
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

    const compactToolbar =
      typeof window !== 'undefined' ? window.innerWidth < 640 : false;

    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: activeInstrument.tvSymbol,
      interval: '60',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      backgroundColor: '#07152B',
      gridColor: 'rgba(184, 194, 210, 0.08)',
      allow_symbol_change: true,
      withdateranges: true,
      hide_side_toolbar: compactToolbar,
      calendar: false,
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
    }, 8000);

    widgetContainer.appendChild(script);
    host.appendChild(widgetContainer);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      observer.disconnect();
      host.innerHTML = '';
    };
  }, [activeTab, activeInstrument.tvSymbol, chartReloadKey]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeTab, messages, isSending, chatError, matchedTopics]);

  const sendChatQuestion = async (rawQuestion: string, appendUserTurn = true) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isSending) return;

    setChatError(null);
    setLastFailedQuestion(null);

    const userMsg: FaqMessage = {
      id: `home-u-${Date.now()}`,
      role: 'user',
      content: trimmed.slice(0, MAX_CHAT_CHARS),
    };

    const nextMessages = appendUserTurn ? [...messages, userMsg] : messages;
    if (appendUserTurn) {
      setMessages(nextMessages);
      setChatInput('');
    }

    const historyForApi = nextMessages
      .filter((m) => m.id !== 'study-welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setIsSending(true);

    void matchCurriculumWithTf(trimmed, 2)
      .then((topics) => setMatchedTopics(topics))
      .catch(() => setMatchedTopics([]));

    try {
      const response = await fetch('/api/faq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historyForApi }),
      });

      const payload = (await response.json().catch(() => null)) as {
        reply?: string;
        error?: string;
      } | null;

      if (response.status === 400) {
        setChatError(
          payload?.error || 'Please enter a valid question for the DWAYZ assistant.'
        );
        setLastFailedQuestion(trimmed);
        return;
      }

      const replyText =
        response.ok && payload?.reply
          ? payload.reply
          : buildVerifiedDwayzReply(historyForApi);

      setMessages((prev) => [
        ...prev,
        {
          id: `home-a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
        },
      ]);
    } catch {
      const localReply = buildVerifiedDwayzReply(historyForApi);
      setMessages((prev) => [
        ...prev,
        {
          id: `home-a-${Date.now()}`,
          role: 'assistant',
          content: localReply,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendChatQuestion(chatInput, true);
  };

  const handleResetChat = () => {
    if (isSending) return;
    setMessages([INITIAL_STUDY_MESSAGE]);
    setMatchedTopics([]);
    setChatError(null);
    setLastFailedQuestion(null);
    setChatInput('');
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <section
      id="live-market-community"
      aria-label="Live TradingView Chart and DWAYZ Community"
      className="border-t border-[#F4BE2C]/25 bg-[#030B1C] text-white"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
        className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      >
        {/* Top Section Header + Primary Actions */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
              Live Market Workspace & Community
            </p>
            <h2 className="mt-2 font-display text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold tracking-tight text-white leading-[1.15] text-balance">
              Observe Live TradingView Charts or Go Chatting
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#B8C2D2] sm:text-base">
              Switch seamlessly between real-time TradingView price charts on major currency pairs
              and Gold, or talk directly with our study assistant and WhatsApp trading community.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <a
              href={activeInstrument.chartUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#07152B] px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap shrink-0"
            >
              <CandlestickChart className="h-4 w-4 text-[#F4BE2C] shrink-0" aria-hidden="true" />
              <span>Open TradingView</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>

            <a
              href={BRAND.whatsappCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-6 py-3 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Join the Community</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Workspace Container (Single-Elevation Card) */}
        <div className="mt-8 rounded-2xl border border-[#F4BE2C]/25 bg-[#07152B] p-4 sm:p-6">
          {/* Toolbar Row: Mode Switcher Tabs + Pair Selector */}
          <div className="flex flex-col gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-center lg:justify-between">
            {/* Segmented Mode Tabs: Go Charting vs Go Chatting */}
            <div
              role="tablist"
              aria-label="Workspace mode"
              className="inline-grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#030B1C] p-1.5 w-full sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chart'}
                onClick={() => setActiveTab('chart')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'chart'
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'text-[#B8C2D2] hover:text-white'
                }`}
              >
                <CandlestickChart className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Go Charting</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chat'}
                onClick={() => setActiveTab('chat')}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'chat'
                    ? 'bg-[#F4BE2C] text-[#030B1C]'
                    : 'text-[#B8C2D2] hover:text-white'
                }`}
              >
                <MessagesSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Go Chatting</span>
              </button>
            </div>

            {/* Instrument Selector when in Chart Mode, or Quick Link when in Chat Mode */}
            {activeTab === 'chart' ? (
              <div className="flex flex-wrap items-center gap-2">
                {HOMEPAGE_INSTRUMENTS.map((instrument) => {
                  const isActive = instrument.id === activeInstrument.id;
                  return (
                    <button
                      key={instrument.id}
                      type="button"
                      onClick={() => setSelectedInstrumentId(instrument.id)}
                      className={`min-h-[42px] rounded-lg border px-3.5 py-2 font-mono-tabular text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'border-[#F4BE2C] bg-[#030B1C] text-[#F4BE2C]'
                          : 'border-white/10 bg-[#030B1C]/60 text-[#B8C2D2] hover:border-[#F4BE2C]/50 hover:text-white'
                      }`}
                    >
                      {instrument.symbol}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#B8C2D2]">
                <span>DWAYZ Community & AI Study Desk</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#F4BE2C]">Live WhatsApp Group Open</span>
              </div>
            )}
          </div>

          {/* Animated Main Workspace Stage */}
          <div className="mt-5">
            <AnimatePresence mode="wait">
              {activeTab === 'chart' ? (
                <motion.div
                  key="tab-chart"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                >
                  {/* Unboxed Instrument Metadata Strip */}
                  <div className="mb-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#B8C2D2]">
                      <span className="font-mono-tabular font-semibold text-white">
                        {activeInstrument.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-[#F4BE2C]">
                        {activeInstrument.tvSymbol}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeInstrument.category}</span>
                    </div>

                    <a
                      href={activeInstrument.chartUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4BE2C] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open Full {activeInstrument.symbol} Chart</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  {/* TradingView Chart Container */}
                  <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#030B1C]">
                    <div
                      ref={widgetHostRef}
                      className="h-full w-full"
                      aria-label={`Live TradingView chart for ${activeInstrument.label}`}
                    />

                    {widgetStatus === 'loading' && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#030B1C]/85 px-4 text-center">
                        <Loader2
                          className="h-6 w-6 animate-spin text-[#F4BE2C]"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-medium text-white">
                          Loading live {activeInstrument.label} TradingView chart...
                        </p>
                        <p className="text-xs text-[#B8C2D2]">
                          Powered by TradingView real-time market display
                        </p>
                      </div>
                    )}

                    {widgetStatus === 'fallback' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030B1C] px-6 py-8 text-center">
                        <CandlestickChart
                          className="h-10 w-10 text-[#F4BE2C]"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <h3 className="mt-4 font-display text-xl font-bold text-white">
                          Live {activeInstrument.label} Chart on TradingView
                        </h3>
                        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#B8C2D2]">
                          Your browser or network restricted the embedded chart frame. Launch the
                          full interactive TradingView chart directly, or switch to community chat.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                          <a
                            href={activeInstrument.chartUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
                          >
                            <span>Open {activeInstrument.symbol} on TradingView</span>
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setChartReloadKey((k) => k + 1)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            <span>Retry Embed</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Study Note & Quick Switch Footer */}
                  <div className="mt-4 flex flex-col justify-between gap-4 border-t border-white/10 pt-4 md:flex-row md:items-center">
                    <p className="text-xs leading-relaxed text-[#B8C2D2] max-w-3xl">
                      <span className="font-semibold text-white">Chart Study Focus: </span>
                      {activeInstrument.studyNote} Educational observation only—not financial advice.
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('chat')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessagesSquare className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
                        <span>Go Chatting</span>
                      </button>
                      <a
                        href={BRAND.whatsappCommunityUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F4BE2C]/60 px-4 py-2 text-xs font-semibold text-[#F4BE2C] transition-colors hover:bg-[#F4BE2C] hover:text-[#030B1C] whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Join the Community</span>
                      </a>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="tab-chat"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="grid grid-cols-1 gap-6 lg:grid-cols-12"
                >
                  {/* Left: Community Hub & WhatsApp Peer Group */}
                  <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-white/10 bg-[#030B1C] p-5 sm:p-6">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                        <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>DWAYZ WhatsApp Community</span>
                      </div>
                      <h3 className="mt-2 font-display text-2xl font-bold text-white">
                        Learn Together. Trade With Discipline.
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#B8C2D2]">
                        Connect directly with fellow learners and experienced traders to share
                        chart breakdowns, stay patient between setups, and grow with accountability.
                      </p>

                      <div className="mt-6 space-y-4 border-t border-white/10 pt-5">
                        {COMMUNITY_HIGHLIGHTS.map((item, idx) => (
                          <div key={item.title} className="flex items-start gap-3">
                            <span className="font-mono-tabular text-xs font-semibold text-[#F4BE2C] pt-0.5 shrink-0">
                              0{idx + 1}.
                            </span>
                            <div>
                              <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                              <p className="mt-0.5 text-xs leading-relaxed text-[#B8C2D2]">
                                {item.description}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-6 flex flex-col gap-2.5 border-t border-white/10 pt-5">
                      <a
                        href={BRAND.whatsappCommunityUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Join the Community on WhatsApp</span>
                        <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>

                      <button
                        type="button"
                        onClick={() => onNavigate('login')}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#F4BE2C]/45 bg-[#07152B] px-4 py-2.5 text-xs font-semibold text-[#F4BE2C] transition-colors hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                      >
                        <span>Private LMS Member Chat (Login Required)</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('chart')}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                      >
                        <CandlestickChart className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
                        <span>Back to Live TradingView Chart</span>
                      </button>
                    </div>
                  </div>

                  {/* Right: Inline AI Study & FAQ Chat Desk */}
                  <div className="lg:col-span-7 flex h-[470px] sm:h-[500px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#030B1C]">
                    <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-bold text-white">
                          DWAYZ Study & FAQ Chat
                        </h3>
                        <p className="text-xs text-[#B8C2D2]">
                          Ask about courses, UGX fees, chart structure, or WhatsApp access
                        </p>
                      </div>
                      {hasUserMessages && (
                        <button
                          type="button"
                          onClick={handleResetChat}
                          disabled={isSending}
                          aria-label="Reset study chat"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#B8C2D2] transition-colors hover:border-[#F4BE2C] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-3">
                      {messages.map((msg) => {
                        const isUser = msg.role === 'user';
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                                isUser
                                  ? 'bg-[#F4BE2C] font-medium text-[#030B1C]'
                                  : 'border border-white/10 bg-[#07152B] text-[#E2E8F0]'
                              }`}
                            >
                              {renderSafeChatText(msg.content)}
                            </div>
                          </div>
                        );
                      })}

                      {!hasUserMessages && (
                        <div className="pt-2 space-y-2">
                          <p className="text-[11px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                            Suggested Study Questions
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {FAQ_STARTER_PROMPTS.map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                disabled={isSending}
                                onClick={() => void sendChatQuestion(prompt, true)}
                                className="min-h-[42px] rounded-lg border border-white/15 bg-[#07152B] px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] disabled:opacity-50 cursor-pointer"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {matchedTopics.length > 0 && (
                        <div className="rounded-xl border border-white/10 bg-[#07152B]/80 p-3 space-y-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Related Curriculum Modules</span>
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {matchedTopics.map((topic) => (
                              <button
                                key={topic.id}
                                type="button"
                                onClick={() => {
                                  if (topic.course) {
                                    onSelectCourse(topic.course);
                                  } else {
                                    onNavigate('courses');
                                  }
                                }}
                                className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#030B1C] px-3 py-1.5 text-left text-xs transition-colors hover:border-[#F4BE2C] cursor-pointer"
                              >
                                <span className="truncate font-medium text-white">
                                  {topic.title}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {isSending && (
                        <div className="flex justify-start">
                          <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07152B] px-3.5 py-2.5 text-xs text-[#B8C2D2]">
                            <Loader2 className="h-4 w-4 animate-spin text-[#F4BE2C]" />
                            <span>Preparing academy response...</span>
                          </div>
                        </div>
                      )}

                      {chatError && (
                        <div
                          role="alert"
                          className="rounded-xl border border-[#F4BE2C]/40 bg-[#07152B] p-3 text-xs leading-relaxed text-[#E2E8F0]"
                        >
                          <p>{chatError}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {lastFailedQuestion && (
                              <button
                                type="button"
                                onClick={() => void sendChatQuestion(lastFailedQuestion, false)}
                                className="min-h-[38px] rounded-lg bg-[#F4BE2C] px-3 py-1.5 font-semibold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                              >
                                Retry
                              </button>
                            )}
                            <a
                              href={BRAND.whatsappCommunityUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/50 px-3 py-1.5 font-semibold text-[#F4BE2C] hover:border-[#F4BE2C] hover:text-white"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Join the Community</span>
                            </a>
                          </div>
                        </div>
                      )}

                      <div ref={chatEndRef} />
                    </div>

                    <form
                      onSubmit={handleChatSubmit}
                      className="border-t border-white/10 bg-[#07152B] p-3 sm:px-4"
                    >
                      <div className="flex items-center gap-2">
                        <label htmlFor="home-community-chat-input" className="sr-only">
                          Ask a question to DWAYZ Forex Academy
                        </label>
                        <input
                          id="home-community-chat-input"
                          type="text"
                          maxLength={MAX_CHAT_CHARS}
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder="Ask about UGX tiers, chart lessons, or WhatsApp..."
                          disabled={isSending}
                          className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white placeholder:text-[#94A3B8] focus:border-[#F4BE2C] focus:outline-none disabled:opacity-60"
                        />
                        <button
                          type="submit"
                          disabled={isSending || !chatInput.trim()}
                          aria-label="Send message"
                          className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#F4BE2C] px-4 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="hidden sm:inline">Send</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </section>
  );
};
