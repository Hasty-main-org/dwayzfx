export const DWAYZ_WHATSAPP_URL =
  'https://chat.whatsapp.com/HBRIxhgrr2sAED2z97b8LP?s=cl&p=i&iam=2';

export interface SimpleChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface KnowledgeEntry {
  id: string;
  keywords: string[];
  phrases: string[];
  answer: string;
}

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: 'full-course',
    keywords: ['full', '200k', '200000', '200,000', 'complete', 'all', 'nine', '9'],
    phrases: ['full course', 'complete course', 'ugx 200', '200 000'],
    answer: [
      'The DWAYZ Full Course is UGX 200,000 and covers our complete 9-module curriculum:',
      '• Foundations & Technicals: (01) Forex Foundations, (02) Chart Fundamentals, (03) Candlestick Analysis, (04) Market Structure, (05) Support & Resistance, (06) Supply & Demand, and (07) Fair Value Gaps.',
      '• Execution & Mindset: (08) Risk Management and (09) Trading Psychology, plus the 10-stage learning progression, checklists, and Demo Account & Trading Journal prep.',
      `Join fellow students and ask enrollment questions directly in our WhatsApp Community: ${DWAYZ_WHATSAPP_URL}`,
    ].join('\n'),
  },
  {
    id: 'psychological-part',
    keywords: ['psychology', 'psychological', 'mindset', '100k', '100000', '100,000', 'emotion', 'fomo', 'revenge', 'discipline'],
    phrases: ['psychological part', 'trading psychology', 'ugx 100', '100 000', 'emotional control'],
    answer: [
      'The Psychological Part is UGX 100,000 and focuses on building calm, rule-based execution:',
      '• Overcome FOMO, hesitation, and revenge trading under live market movement.',
      '• Think in probabilities across large sample sizes and follow a pre-trade readiness checklist.',
      '• Prepare your routine for structured Demo Account practice and objective Trading Journal reviews.',
      `Connect with disciplined peers in our WhatsApp Community: ${DWAYZ_WHATSAPP_URL}`,
    ].join('\n'),
  },
  {
    id: 'free-course',
    keywords: ['free', 'starter', 'beginner', 'start', 'zero', '0'],
    phrases: ['free course', 'ugx 0', 'for free', 'how to start', 'complete beginner'],
    answer: [
      'The DWAYZ Free Course (UGX 0) is designed for beginners building solid foundations before moving to advanced analysis:',
      '• Module 01 (Forex Foundations): Currency pairs, pips, spreads, trading sessions, and responsible leverage.',
      '• Module 02 (Chart Fundamentals): Timeframe hierarchy (Monthly down to H1) and clutter-free chart reading.',
      '• Essential risk terminology, study checklists, and open access to the DWAYZ WhatsApp Community:',
      DWAYZ_WHATSAPP_URL,
    ].join('\n'),
  },
  {
    id: 'pricing-tiers',
    keywords: ['price', 'pricing', 'cost', 'fee', 'fees', 'ugx', 'shilling', 'shillings', 'tier', 'tiers', 'enroll', 'join', 'register', 'pay', 'payment', 'package'],
    phrases: ['how much', 'course fee', 'course price', 'enrollment'],
    answer: [
      'DWAYZ Forex Academy offers three clear study tracks in Ugandan Shillings (UGX):',
      '1. Free Course — UGX 0: Module 01 (Forex Foundations), Module 02 (Chart Fundamentals), and core study checklists.',
      '2. Psychological Part — UGX 100,000: Focused mindset, FOMO/discipline training, and Trading Journal routine.',
      '3. Full Course — UGX 200,000 (Recommended): All 9 modules from Foundations to Supply & Demand, Fair Value Gaps, Risk Management, and Psychology.',
      `To get started or ask about enrollment, join our WhatsApp Community (${DWAYZ_WHATSAPP_URL}) or reach out via the Contact page.`,
    ].join('\n'),
  },
  {
    id: 'whatsapp-community',
    keywords: ['whatsapp', 'community', 'group', 'friends', 'peers', 'chat', 'mentor', 'experienced'],
    phrases: ['whatsapp community', 'join the community', 'join community', 'chat group', 'make friends'],
    answer: [
      'You are welcome to join the official DWAYZ Forex Academy WhatsApp Community to discuss live market structure, ask questions to experienced traders, and connect with peers:',
      DWAYZ_WHATSAPP_URL,
      'You can also tap "Join the Community" in the homepage Live Market Workspace or on the Contact page.',
    ].join('\n'),
  },
  {
    id: 'tradingview-charts',
    keywords: ['tradingview', 'chart', 'charts', 'eurusd', 'gbpusd', 'usdjpy', 'xauusd', 'gold', 'pair', 'pairs', 'candle', 'candlestick'],
    phrases: ['live chart', 'trading view', 'market chart', 'currency pair', 'gold xauusd'],
    answer: [
      'On the DWAYZ homepage, the Live Market Workspace lets you inspect live TradingView charts for EUR/USD, GBP/USD, USD/JPY, and Gold (XAU/USD), or toggle straight to "Go Chatting".',
      'Inside the curriculum, Module 02 (Chart Fundamentals) and Module 03 (Candlestick Analysis) teach how to read OHLC candle bodies, rejection wicks, and multi-timeframe structure without indicator clutter.',
    ].join('\n'),
  },
  {
    id: 'structure-supply-fvg',
    keywords: ['structure', 'bos', 'supply', 'demand', 'fvg', 'imbalance', 'support', 'resistance', 'liquidity', 'technical'],
    phrases: ['market structure', 'supply and demand', 'fair value gap', 'support and resistance', 'price action'],
    answer: [
      'DWAYZ teaches clean, structured price-action analysis across Modules 04–07 (included in the UGX 200,000 Full Course):',
      '• Module 04 (Market Structure): Swing highs/lows, Breaks of Structure (BOS), and structural shifts.',
      '• Module 05 (Support & Resistance): Major horizontal key zones, role reversals, and liquidity sweeps.',
      '• Module 06 & 07 (Supply & Demand + Fair Value Gaps): Origin zones of strong displacement and three-candle price imbalances.',
    ].join('\n'),
  },
  {
    id: 'risk-management',
    keywords: ['risk', 'lot', 'sizing', 'drawdown', 'stop', 'expectancy', 'ratio', 'capital', 'money', 'simulator', 'tensorflow'],
    phrases: ['risk management', 'position sizing', 'stop loss', 'risk to reward', 'risk simulator'],
    answer: [
      'Capital protection comes first at DWAYZ (Module 08: Risk Management). Learners study fixed fractional risk (typically 0.5%–1% per setup), exact position sizing from stop-loss distance, and asymmetric drawdown recovery (a 50% drawdown needs a 100% gain to recover).',
      'Visit the Resources page to try our interactive TensorFlow.js Risk & Expectancy Simulator, or review the Pre-Trade Checklist before any practice trade.',
    ].join('\n'),
  },
  {
    id: 'demo-journal',
    keywords: ['demo', 'journal', 'account', 'log', 'practice', 'supabase', 'track'],
    phrases: ['demo account', 'trading journal', 'practice account'],
    answer: [
      'Structured Demo Account practice and Trading Journal logging are built into the DWAYZ study roadmap—starting with browser-saved practice entries and expanding to synced Supabase student accounts in a later phase.',
      'Pair your demo observation with the 6-point Pre-Trade Checklist on the Resources page and discuss chart markups inside our WhatsApp Community.',
    ].join('\n'),
  },
  {
    id: 'curriculum-stages',
    keywords: ['curriculum', 'modules', 'syllabus', 'stage', 'stages', 'path', 'approach', 'vision', 'about', 'dwayz'],
    phrases: ['learning path', '10 stage', 'five step', '5 step', 'what is dwayz'],
    answer: [
      'DWAYZ Forex Academy ("Learn • Grow • Excel") follows a 5-step approach—Learn, Understand, Practice, Evaluate, Improve—mapped across a 10-Stage Learning Path and 9 structured modules.',
      'Our vision is to empower knowledgeable, disciplined, and confident traders through skill, patience, and continuous learning. Explore every module on the Courses page or check Study Resources.',
    ].join('\n'),
  },
  {
    id: 'resources-blog-contact',
    keywords: ['resource', 'resources', 'notes', 'glossary', 'checklist', 'blog', 'article', 'contact', 'support'],
    phrases: ['study resources', 'pre trade checklist', 'contact page'],
    answer: [
      'On the Resources page you will find Forex Notes, visual Price-Action Chart Diagrams, an interactive Pre-Trade Checklist, the Risk & Expectancy Simulator, and a searchable Glossary.',
      `For enrollment help or direct questions, send a message via our Contact page or join our WhatsApp Community: ${DWAYZ_WHATSAPP_URL}`,
    ].join('\n'),
  },
];

const SIGNALS_OR_ADVICE_TERMS = [
  'signal',
  'signals',
  'buy now',
  'sell now',
  'should i buy',
  'should i sell',
  'guarantee',
  'guaranteed',
  'get rich',
  'financial advice',
  'invest my money',
  'predict',
  'next candle',
  'profit promise',
];

const GREETING_TERMS = new Set([
  'hi',
  'hello',
  'hey',
  'yo',
  'hola',
  'greetings',
  'morning',
  'afternoon',
  'evening',
  'sup',
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[^a-z0-9/\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildVerifiedDwayzReply(messages: SimpleChatTurn[]): string {
  const userTurns = messages.filter((m) => m.role === 'user');
  const latestRaw = userTurns[userTurns.length - 1]?.content ?? '';
  const query = normalize(latestRaw);

  if (!query) {
    return [
      'Welcome to DWAYZ Forex Academy! Ask me about our Free Course (UGX 0), Psychological Part (UGX 100,000), Full Course (UGX 200,000), 9-module curriculum, or joining our WhatsApp Community:',
      DWAYZ_WHATSAPP_URL,
    ].join('\n');
  }

  // Strict educational guardrail for signals / guaranteed profit / financial advice
  if (SIGNALS_OR_ADVICE_TERMS.some((term) => query.includes(term))) {
    return [
      'DWAYZ Forex Academy provides structured Forex education only—we never issue live buy/sell trade signals, financial advice, or profit guarantees, because trading always carries risk.',
      'Instead, Module 08 (Risk Management) and our Resources Risk & Expectancy Simulator teach how to size positions safely and manage drawdowns.',
      `To discuss chart structure objectively with fellow learners, join our WhatsApp Community: ${DWAYZ_WHATSAPP_URL}`,
    ].join('\n');
  }

  const words = query.split(' ').filter(Boolean);
  const isPureGreeting =
    words.length <= 3 && words.some((w) => GREETING_TERMS.has(w));

  if (isPureGreeting) {
    return [
      'Hello! Welcome to DWAYZ Forex Academy ("Learn • Grow • Excel"). How can I help today?',
      '• Courses in UGX: Free Course (UGX 0), Psychological Part (UGX 100,000), Full Course (UGX 200,000).',
      '• Study Tools: 9 structured modules, Live TradingView charts, Risk & Expectancy Lab, and Pre-Trade Checklists.',
      `• Live Community: ${DWAYZ_WHATSAPP_URL}`,
    ].join('\n');
  }

  // Handle brief follow-ups like "more", "details", "explain more" by checking prior user turn
  const effectiveQuery =
    words.length <= 3 &&
    /\b(more|detail|details|explain|else|yes|ok|okay)\b/.test(query) &&
    userTurns.length >= 2
      ? `${normalize(userTurns[userTurns.length - 2].content)} ${query}`
      : query;

  const queryWordSet = new Set(effectiveQuery.split(' ').filter(Boolean));

  let bestEntry: KnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of KNOWLEDGE_BASE) {
    let score = 0;
    for (const phrase of entry.phrases) {
      if (effectiveQuery.includes(phrase)) {
        score += 4;
      }
    }
    for (const kw of entry.keywords) {
      if (queryWordSet.has(kw)) {
        score += 2;
      } else if (kw.length >= 4 && effectiveQuery.includes(kw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestEntry && bestScore >= 2) {
    return bestEntry.answer;
  }

  // Clear general academy overview for open-ended questions
  return [
    'Here is a quick overview of DWAYZ Forex Academy:',
    '• Course Tiers: Free Course (UGX 0), Psychological Part (UGX 100,000), and Full Course (UGX 200,000 for all 9 modules from Forex Foundations to Supply & Demand, Fair Value Gaps, Risk Management, and Psychology).',
    '• Practice & Tools: Use the homepage Live TradingView Workspace (EUR/USD, GBP/USD, USD/JPY, XAU/USD) and the Resources Risk & Expectancy Simulator.',
    `• Community & Enrollment: Ask questions anytime in our WhatsApp Community: ${DWAYZ_WHATSAPP_URL}`,
  ].join('\n');
}
