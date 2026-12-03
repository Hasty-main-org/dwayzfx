import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { BRAND, FAQ_STARTER_PROMPTS } from '../data/academyData';
import { CourseItem, FaqMessage, PageId } from '../types';
import { buildVerifiedDwayzReply } from '../utils/dwayzFaqResponder';
import { matchCurriculumWithTf, MatchedTopic } from '../utils/tfTopicMatcher';

interface FaqAssistantProps {
  onNavigate?: (page: PageId) => void;
  onSelectCourse?: (course: CourseItem) => void;
}

const INITIAL_ASSISTANT_MESSAGE: FaqMessage = {
  id: 'welcome',
  role: 'assistant',
  content: `Welcome to ${BRAND.name}. Ask me anything about our Free Course, Psychological Part (UGX 100,000), Full Course (UGX 200,000), 9-module curriculum, or joining our live WhatsApp community.`,
};

const MAX_INPUT_CHARS = 600;
const URL_REGEX = /(https:\/\/[^\s)]+)/g;
const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function renderSafeMessageText(text: string): React.ReactNode {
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
                className="underline decoration-[#F4BE2C]/80 underline-offset-2 text-[#F4BE2C] hover:text-white break-all"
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

export const FaqAssistant: React.FC<FaqAssistantProps> = ({
  onNavigate,
  onSelectCourse,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<FaqMessage[]>([INITIAL_ASSISTANT_MESSAGE]);
  const [matchedTopics, setMatchedTopics] = useState<MatchedTopic[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 90);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading, errorMessage, matchedTopics, isOpen]);

  const sendQuestion = async (rawQuestion: string, appendUserTurn = true) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    setErrorMessage(null);
    setLastFailedQuestion(null);

    const userMsg: FaqMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed.slice(0, MAX_INPUT_CHARS),
    };

    const nextMessages = appendUserTurn ? [...messages, userMsg] : messages;
    if (appendUserTurn) {
      setMessages(nextMessages);
      setInputValue('');
    }

    const historyForApi = nextMessages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setIsLoading(true);

    // Run client-side TensorFlow.js cosine similarity topic matching alongside API FAQ call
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
        setErrorMessage(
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
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
        },
      ]);
    } catch {
      const localReply = buildVerifiedDwayzReply(historyForApi);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: localReply,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(inputValue, true);
  };

  const handleReset = () => {
    if (isLoading) return;
    setMessages([INITIAL_ASSISTANT_MESSAGE]);
    setMatchedTopics([]);
    setErrorMessage(null);
    setLastFailedQuestion(null);
    setInputValue('');
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  return (
    <AnimatePresence>
      {!isOpen ? (
        <motion.div
          key="faq-trigger"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6"
        >
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            onClick={() => setIsOpen(true)}
            aria-label="Open DWAYZ Assistant Bot"
            className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full border border-[#F4BE2C]/80 bg-[#07152B] pl-2.5 pr-4 py-2 text-sm font-semibold text-white shadow-lg transition-colors duration-150 hover:border-[#F4BE2C] hover:bg-[#0B1E3D] cursor-pointer"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F4BE2C] text-[#030B1C]">
              <Bot className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <span className="whitespace-nowrap">Ask Bot</span>
          </motion.button>
        </motion.div>
      ) : (
        <motion.div
          key="faq-drawer"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          role="dialog"
          aria-modal="false"
          aria-label="DWAYZ Forex Academy FAQ Assistant"
          className="fixed inset-x-3 bottom-3 z-50 flex max-h-[min(82dvh,640px)] flex-col overflow-hidden rounded-2xl border border-[#F4BE2C]/40 bg-[#030B1C] text-white shadow-2xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[400px]"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#07152B] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                <h2 className="truncate font-display text-base font-semibold text-white">
                  DWAYZ FAQ Assistant
                </h2>
              </div>
              <p className="mt-0.5 text-[11px] text-[#B8C2D2]">
                Courses, UGX pricing & community guide
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hasUserMessages && (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isLoading}
                  title="Start a fresh FAQ conversation"
                  aria-label="Reset conversation"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#B8C2D2] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close FAQ assistant"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#B8C2D2] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Direct Community Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F4BE2C]/20 bg-[#030B1C] px-4 py-2 text-xs">
            <span className="text-[#B8C2D2]">Live markets & trader peers:</span>
            <a
              href={BRAND.whatsappCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#F4BE2C] hover:text-white transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Join WhatsApp Community</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>

          {/* Messages & Starter Prompts */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-[#F4BE2C] text-[#030B1C] font-medium'
                        : 'border border-white/10 bg-[#07152B] text-[#E2E8F0]'
                    }`}
                  >
                    {renderSafeMessageText(msg.content)}
                  </div>
                </motion.div>
              );
            })}

            {!hasUserMessages && (
              <div className="pt-1 space-y-2">
                <p className="text-[11px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                  Quick Questions
                </p>
                <div className="flex flex-col gap-2">
                  {FAQ_STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void sendQuestion(prompt, true)}
                      className="min-h-[40px] rounded-lg border border-white/15 bg-[#07152B] px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] disabled:opacity-50 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TensorFlow.js Matched Curriculum Topics */}
            {matchedTopics.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-white/10 bg-[#07152B]/80 p-3 space-y-2"
              >
                <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#F4BE2C] uppercase">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Relevant DWAYZ Modules</span>
                </p>
                <div className="flex flex-col gap-1.5">
                  {matchedTopics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => {
                        if (topic.course && onSelectCourse) {
                          onSelectCourse(topic.course);
                        } else if (onNavigate) {
                          setIsOpen(false);
                          onNavigate('courses');
                        }
                      }}
                      className="flex min-h-[38px] items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#030B1C] px-3 py-1.5 text-left text-xs transition-colors hover:border-[#F4BE2C] cursor-pointer"
                    >
                      <span className="truncate font-medium text-white">
                        {topic.title}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#F4BE2C]" />
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#07152B] px-3.5 py-2.5 text-xs text-[#B8C2D2]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#F4BE2C]" />
                  <span>Checking academy FAQ...</span>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-[#F4BE2C]/40 bg-[#07152B] p-3 text-xs leading-relaxed text-[#E2E8F0]"
              >
                <p>{errorMessage}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {lastFailedQuestion && (
                    <button
                      type="button"
                      onClick={() => void sendQuestion(lastFailedQuestion, false)}
                      className="min-h-[36px] rounded-lg bg-[#F4BE2C] px-3 py-1.5 font-semibold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                  <a
                    href={BRAND.whatsappCommunityUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F4BE2C]/50 px-3 py-1.5 font-semibold text-[#F4BE2C] hover:border-[#F4BE2C] hover:text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp Community</span>
                  </a>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onNavigate('contact');
                      }}
                      className="min-h-[36px] rounded-lg border border-white/15 px-3 py-1.5 font-medium text-[#B8C2D2] hover:text-white cursor-pointer"
                    >
                      Contact Form
                    </button>
                  )}
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-white/10 bg-[#07152B] p-3"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="faq-assistant-input" className="sr-only">
                Ask a question about DWAYZ Forex Academy
              </label>
              <input
                ref={inputRef}
                id="faq-assistant-input"
                type="text"
                maxLength={MAX_INPUT_CHARS}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask about UGX tiers, courses, WhatsApp..."
                disabled={isLoading}
                className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#030B1C] px-3 text-sm text-white placeholder:text-[#94A3B8] focus:border-[#F4BE2C] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading || !inputValue.trim()}
                aria-label="Send question"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#F4BE2C] text-[#030B1C] transition-colors hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-[#94A3B8]">
              Educational FAQ only — no trade signals or financial advice.
            </p>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

