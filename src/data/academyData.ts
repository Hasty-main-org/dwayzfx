import {
  BlogArticle,
  CourseItem,
  CourseTier,
  GlossaryEntry,
  LearningStage,
  MarketInstrument,
  ResourceCategory,
} from '../types';

export const BRAND = {
  name: 'DWAYZ Forex Academy',
  shortName: 'Dwayz',
  subtitle: 'FOREX ACADEMY',
  tagline: 'Learn • Grow • Excel',
  slogan: 'Learn Today, Lead Tomorrow.',
  vision:
    'To become a leading centre of excellence in forex education, empowering a new generation of knowledgeable, disciplined and confident traders who achieve financial independence through skill, patience and continuous learning.',
  whatsappCommunityUrl: 'https://chat.whatsapp.com/HBRIxhgrr2sAED2z97b8LP?s=cl&p=i&iam=2',
} as const;

export const ASSETS = {
  logo: '/assets/aistudio/logo_0c28d758.jpeg',
  heroMain: '/assets/aistudio/main_35a5c85b.jpg',
  heroBg: '/assets/aistudio/herogb_ef9f5d11.jpg',
  aboutDesk: '/src/assets/images/about_academy_desk_1796200376787.jpg',
  blogFeatured: '/src/assets/images/blog_featured_study_1796200377877.jpg',
  coursesVisual: '/src/assets/images/forex_courses_hero_1796552186640.jpg',
} as const;

export const HERO_FEATURES = [
  {
    id: 'expert-led',
    title: 'Expert-Led Education',
    subtitle: 'Clear, structured market instruction',
  },
  {
    id: 'practical-knowledge',
    title: 'Practical Knowledge',
    subtitle: 'Real chart concepts over hype',
  },
  {
    id: 'supportive-community',
    title: 'Supportive Community',
    subtitle: 'Focused environment for steady growth',
  },
  {
    id: 'path-to-success',
    title: 'A Path to Success',
    subtitle: 'Built on discipline and consistency',
  },
] as const;

export const LEARNING_PATH_STAGES: LearningStage[] = [
  {
    step: '01',
    title: 'Forex Foundations',
    summary: 'Currency pairs, sessions, pips, spreads, and market mechanics.',
    courseId: 'forex-foundations',
  },
  {
    step: '02',
    title: 'Chart Fundamentals',
    summary: 'Timeframe hierarchy, scaling, and clean chart setup.',
    courseId: 'chart-fundamentals',
  },
  {
    step: '03',
    title: 'Candlestick Analysis',
    summary: 'OHLC structure, rejection wicks, and momentum context.',
    courseId: 'candlestick-analysis',
  },
  {
    step: '04',
    title: 'Market Structure',
    summary: 'Swing highs, lows, trends, and structural shifts.',
    courseId: 'market-structure',
  },
  {
    step: '05',
    title: 'Support & Resistance',
    summary: 'Key horizontal zones, reactions, and level flips.',
    courseId: 'support-resistance',
  },
  {
    step: '06',
    title: 'Supply & Demand',
    summary: 'Institutional imbalance zones and directional origin points.',
    courseId: 'supply-demand',
  },
  {
    step: '07',
    title: 'Fair Value Gaps',
    summary: 'Three-candle imbalances and price rebalancing behaviour.',
    courseId: 'fair-value-gaps',
  },
  {
    step: '08',
    title: 'Trade Planning',
    summary: 'Bias, entry triggers, invalidation levels, and clear targets.',
  },
  {
    step: '09',
    title: 'Risk Management',
    summary: 'Position sizing, fixed risk limits, and drawdown control.',
    courseId: 'risk-management',
  },
  {
    step: '10',
    title: 'Trading Psychology',
    summary: 'Patience, emotional control, journaling, and rule discipline.',
    courseId: 'trading-psychology',
  },
];

export const COURSES: CourseItem[] = [
  {
    id: 'forex-foundations',
    order: '01',
    title: 'Forex Foundations',
    level: 'Foundation',
    featured: true,
    diagram: 'foundations',
    description:
      'Learn currency pairs, trading sessions, pips, spreads, and responsible leverage basics.',
    studyFocus: 'Master global currency market terminology before analysing live charts.',
    topics: [
      'Major, minor, and cross pairs',
      'Pip values, lot size, and spreads',
      'Sydney, Tokyo, London, and NY sessions',
      'Bid, ask, margin, and leverage',
    ],
  },
  {
    id: 'chart-fundamentals',
    order: '02',
    title: 'Chart Fundamentals',
    level: 'Foundation',
    diagram: 'charts',
    description:
      'Compare chart types, configure clean workspaces, and align multiple timeframes.',
    studyFocus: 'Build clutter-free charting habits with clear top-down alignment.',
    topics: [
      'Line, bar, and candlestick charts',
      'Monthly to H1 timeframe hierarchy',
      'Price scales and clean chart layouts',
      'Eliminating indicator noise',
    ],
  },
  {
    id: 'candlestick-analysis',
    order: '03',
    title: 'Candlestick Analysis',
    level: 'Technical Analysis',
    featured: true,
    diagram: 'candlesticks',
    description:
      'Read buyer and seller intent through candle bodies, wicks, and chart location.',
    studyFocus: 'Interpret candlestick formations in structural context—not isolation.',
    topics: [
      'OHLC anatomy and wick rejection',
      'Momentum vs indecision candles',
      'Bullish and bearish engulfing patterns',
      'Why chart location beats shape alone',
    ],
  },
  {
    id: 'market-structure',
    order: '04',
    title: 'Market Structure',
    level: 'Technical Analysis',
    featured: true,
    diagram: 'structure',
    description:
      'Map uptrends, downtrends, and ranges objectively using swing points and structure breaks.',
    studyFocus: 'Follow an objective framework for trend direction and structural shifts.',
    topics: [
      'Higher highs, higher lows, lower highs, lower lows',
      'Valid swing points across timeframes',
      'Break of Structure (BOS) vs Change of Character',
      'Consolidation and range boundaries',
    ],
  },
  {
    id: 'support-resistance',
    order: '05',
    title: 'Support & Resistance',
    level: 'Technical Analysis',
    diagram: 'support-resistance',
    description:
      'Mark key horizontal zones and study how broken levels flip into new barriers.',
    studyFocus: 'Prioritise major inflection zones with proven market reactions.',
    topics: [
      'Major key levels vs minor noise',
      'Drawing horizontal zones cleanly',
      'Support and resistance role reversals',
      'False breakouts and liquidity sweeps',
    ],
  },
  {
    id: 'supply-demand',
    order: '06',
    title: 'Supply & Demand',
    level: 'Technical Analysis',
    diagram: 'supply-demand',
    description:
      'Spot strong directional origin zones and evaluate how price reacts on return.',
    studyFocus: 'Filter high-quality imbalance zones using strict departure rules.',
    topics: [
      'Rally-Base-Rally and Drop-Base-Drop',
      'Fresh vs tested zone quality',
      'Higher-to-lower timeframe zone refinement',
      'Aligning zones with trend bias',
    ],
  },
  {
    id: 'fair-value-gaps',
    order: '07',
    title: 'Fair Value Gaps',
    level: 'Technical Analysis',
    diagram: 'fvg',
    description:
      'Identify three-candle price imbalances caused by rapid displacement and rebalancing.',
    studyFocus: 'Use fair value gaps for structural context—never as blind entries.',
    topics: [
      'Three-candle imbalance anatomy (BISI & SIBI)',
      'Displacement quality and context',
      'Consequent encroachment and partial fills',
      'Confluence with market structure',
    ],
  },
  {
    id: 'risk-management',
    order: '08',
    title: 'Risk Management',
    level: 'Execution & Mindset',
    featured: true,
    diagram: 'risk',
    description:
      'Protect capital with exact position sizing, fixed risk limits, and expectancy math.',
    studyFocus: 'Make capital preservation the foundation of every trading decision.',
    topics: [
      'Fixed fractional risk (0.5%–1% models)',
      'Lot sizing from stop-loss distance',
      'Risk-to-reward and win-rate expectancy',
      'Losing streaks and daily drawdown limits',
    ],
  },
  {
    id: 'trading-psychology',
    order: '09',
    title: 'Trading Psychology',
    level: 'Execution & Mindset',
    diagram: 'psychology',
    description:
      'Build patience, emotional neutrality, and rule-based routines for consistent execution.',
    studyFocus: 'Bridge technical knowledge and calm execution under live conditions.',
    topics: [
      'Overcoming FOMO, hesitation, and revenge trading',
      'Repeatable pre-market study routines',
      'Objective journaling and self-review',
      'Thinking in probabilities',
    ],
  },
];

export const WHY_DWAYZ_PILLARS = [
  {
    number: '01',
    title: 'Structured Learning',
    description:
      'Concepts build step by step from market foundations to disciplined execution.',
  },
  {
    number: '02',
    title: 'Practical Knowledge',
    description:
      'Focus on real price action and repeatable frameworks over hype or indicator clutter.',
  },
  {
    number: '03',
    title: 'Risk Awareness',
    description:
      'Position sizing, invalidation, and drawdown control come before every trade idea.',
  },
  {
    number: '04',
    title: 'Discipline & Consistency',
    description:
      'Steady growth through patience, review habits, and strict adherence to a plan.',
  },
] as const;

export const ABOUT_PHILOSOPHY = [
  {
    title: 'Education First',
    description:
      'Understand market mechanics, liquidity, and risk before committing real capital.',
  },
  {
    title: 'Discipline Over Emotion',
    description:
      'Rely on written checklists and clear rules rather than impulse or excitement.',
  },
  {
    title: 'Risk Awareness',
    description:
      'Every trade carries risk. Strict stop-losses and conservative sizing protect longevity.',
  },
  {
    title: 'Patience',
    description:
      'Waiting for aligned structure and risk criteria protects both capital and focus.',
  },
  {
    title: 'Continuous Learning',
    description:
      'Consistent review, chart practice, and self-evaluation drive steady improvement.',
  },
] as const;

export const ABOUT_APPROACH_STEPS = [
  {
    step: '01',
    label: 'Learn',
    description: 'Study core concepts through structured modules and clean charts.',
  },
  {
    step: '02',
    label: 'Understand',
    description: 'Grasp the logic behind price movement, structure, and risk.',
  },
  {
    step: '03',
    label: 'Practice',
    description: 'Mark historical charts and rehearse setups without financial pressure.',
  },
  {
    step: '04',
    label: 'Evaluate',
    description: 'Audit your marked charts against your checklist to spot errors.',
  },
  {
    step: '05',
    label: 'Improve',
    description: 'Refine execution habits steadily through feedback and repetition.',
  },
] as const;

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  {
    id: 'forex-notes',
    title: 'Forex Notes',
    subtitle: 'Core Concept Summaries',
    description:
      'Concise study notes covering currency definitions, trading sessions, and market structure.',
    highlights: [
      'Currency pairs and pip math',
      'Session timing and volatility',
      'Swing-point and structure rules',
    ],
  },
  {
    id: 'chart-illustrations',
    title: 'Chart Illustrations',
    subtitle: 'Price-Action Diagrams',
    description:
      'Clean schematics illustrating candlestick anatomy, structure breaks, and key zones.',
    highlights: [
      'Bullish and bearish structure shifts',
      'Support-to-resistance role reversals',
      'Fair value gap formations',
    ],
  },
  {
    id: 'trading-checklists',
    title: 'Trading Checklists',
    subtitle: 'Pre-Trade Discipline',
    description:
      'Step-by-step verification prompts to confirm bias, key levels, and risk limits.',
    highlights: [
      'Higher-timeframe bias & key levels',
      'Stop-loss and invalidation check',
      'Emotional readiness & news check',
    ],
  },
  {
    id: 'risk-management',
    title: 'Risk Management',
    subtitle: 'Capital Preservation',
    description:
      'Guides and tables explaining fixed fractional risk, lot sizing, and drawdown math.',
    highlights: [
      'Position size: Account Risk ÷ Stop Distance',
      'Why a 50% drawdown needs 100% to recover',
      '1:2 and 1:3 risk-to-reward expectancy',
    ],
  },
  {
    id: 'glossary',
    title: 'Glossary',
    subtitle: 'Essential Terms',
    description:
      'Plain-language definitions for key market, technical, and risk terminology.',
    highlights: [
      'Base/Quote Currency, Pip, Spread, Leverage',
      'BOS, Liquidity Sweep, Imbalance, Retest',
      'Drawdown, Expectancy, R:R Ratio',
    ],
  },
  {
    id: 'practice-materials',
    title: 'Practice Materials',
    subtitle: 'Chart Markup Drills',
    description:
      'Guided historical chart exercises to build pattern recognition and review habits.',
    highlights: [
      '50-chart market structure drill',
      'Weekly support & resistance mapping',
      'Post-session self-review template',
    ],
  },
];

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    term: 'Pip (Percentage in Point)',
    category: 'Foundations',
    definition:
      'Standard price movement unit—typically the fourth decimal (0.0001) on most pairs and the second (0.01) on JPY pairs.',
  },
  {
    term: 'Spread',
    category: 'Foundations',
    definition:
      'The gap between bid and ask prices, representing the built-in execution cost of a trade.',
  },
  {
    term: 'Market Structure',
    category: 'Technical Analysis',
    definition:
      'The sequence of swing highs and lows showing whether price is trending up, down, or ranging.',
  },
  {
    term: 'Fair Value Gap (FVG)',
    category: 'Technical Analysis',
    definition:
      'A three-candle price imbalance left when rapid movement creates a gap between the first and third wicks.',
  },
  {
    term: 'Risk-to-Reward Ratio (R:R)',
    category: 'Risk Management',
    definition:
      'Ratio comparing potential stop-loss risk against planned target reward, such as 1:2 or 1:3.',
  },
  {
    term: 'Drawdown',
    category: 'Risk Management',
    definition:
      'The percentage drop from an account peak to a subsequent low, measuring capital stability.',
  },
];

export const PRE_TRADE_CHECKLIST = [
  'Daily / H4 market structure bias is clearly defined.',
  'Price sits at a predefined key Support/Resistance, Supply/Demand, or FVG zone.',
  'High-impact economic news events have been checked.',
  'Stop-loss is placed logically beyond structural invalidation.',
  'Position size obeys fixed account risk limits.',
  'Execution is calm and plan-driven—never impulsive.',
];

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'why-risk-management-comes-first',
    title: 'Why Risk Management Comes First',
    category: 'Risk & Psychology',
    sampleLabel: 'Study Guide',
    readTime: '5 min read',
    featured: true,
    excerpt:
      'Why position sizing, drawdown math, and strict invalidation matter more than chasing high win rates.',
    sections: [
      {
        heading: 'Asymmetric Losses',
        body: 'Losses and gains scale unequally. A 10% loss needs an 11.1% gain to recover, while a 50% drawdown requires a 100% return—making steady capital preservation essential.',
      },
      {
        heading: 'Fixed Fractional Risk',
        body: 'Risking a fixed 0.5% or 1% per trade keeps losing streaks manageable. Always calculate lot size from your stop-loss distance, never from emotion.',
      },
      {
        heading: 'Clear Invalidation',
        body: 'Every setup has a point where your thesis is wrong. Place your stop-loss there before entering to keep risk strictly defined.',
      },
    ],
  },
  {
    id: 'reading-market-structure-objectively',
    title: 'Reading Market Structure Clearly',
    category: 'Price Action',
    sampleLabel: 'Study Guide',
    readTime: '4 min read',
    excerpt:
      'Identify true swing points, separate pullbacks from reversals, and keep your charts uncluttered.',
    sections: [
      {
        heading: 'Mark Major Swings',
        body: 'Start on the Daily or 4-hour chart and mark clear turning points. Uptrends form higher highs and higher lows; downtrends form lower lows and lower highs.',
      },
      {
        heading: 'Context Over Noise',
        body: 'Sharp lower-timeframe moves often sit inside normal higher-timeframe pullbacks. Anchor your bias to the bigger picture to avoid impulsive trades.',
      },
    ],
  },
  {
    id: 'understanding-trading-sessions',
    title: 'Global Forex Trading Sessions',
    category: 'Market Foundations',
    sampleLabel: 'Study Guide',
    readTime: '4 min read',
    excerpt:
      'How Tokyo, London, and New York session hours drive liquidity and intraday volatility.',
    sections: [
      {
        heading: '24-Hour Market Flow',
        body: 'Currency trading shifts smoothly across Sydney, Tokyo, London, and New York, creating predictable daily waves of liquidity and volume.',
      },
      {
        heading: 'Session Overlaps',
        body: 'The London–New York overlap brings peak participation on USD and EUR pairs, whereas quieter hours tend to range with wider spreads.',
      },
    ],
  },
  {
    id: 'patience-and-written-plans',
    title: 'Patience and Written Plans',
    category: 'Risk & Psychology',
    sampleLabel: 'Study Guide',
    readTime: '5 min read',
    excerpt:
      'Why waiting on unclear markets is one of the most valuable habits in Forex trading.',
    sections: [
      {
        heading: 'Avoid Overtrading',
        body: 'Screen time does not equal productivity. Disciplined traders spend most of their time observing, mapping levels, and waiting for price to reach key zones.',
      },
      {
        heading: 'Judge Process, Not Luck',
        body: 'A lucky win outside your rules reinforces bad habits, while a small planned loss reflects good discipline. Evaluate consistency across many trades.',
      },
    ],
  },
];

export const COURSE_TIERS: CourseTier[] = [
  {
    id: 'free-course',
    name: 'Free Course',
    categoryLabel: 'Foundation Track',
    priceLabel: 'UGX 0',
    currencyNote: 'Free starter access',
    summary:
      'Build core Forex foundations, chart navigation, candlestick basics, and capital preservation awareness.',
    filterLevel: 'Foundation',
    includes: [
      'Module 01: Forex Foundations',
      'Module 02: Chart Fundamentals',
      'Core risk guides & checklists',
      'DWAYZ WhatsApp Community access',
    ],
  },
  {
    id: 'psychological-part',
    name: 'Psychological Part',
    categoryLabel: 'Mindset Track',
    priceLabel: 'UGX 100,000',
    currencyNote: 'Ugandan Shillings (UGX)',
    summary:
      'Master trading psychology, emotional control, patience, Demo Account drills, and Trading Journal habits.',
    filterLevel: 'Execution & Mindset',
    includes: [
      'Module 09: Trading Psychology',
      'FOMO & impulse control',
      'Pre-trade routine checklists',
      'Demo Account & Journal guide',
    ],
  },
  {
    id: 'full-course',
    name: 'Full Course',
    categoryLabel: 'Complete Academy',
    priceLabel: 'UGX 200,000',
    currencyNote: 'Ugandan Shillings (UGX)',
    recommended: true,
    summary:
      'Complete 9-module training from Forex foundations and price action to risk management and psychology.',
    filterLevel: 'All',
    includes: [
      'All 9 curriculum modules',
      '10-stage learning progression',
      'Risk models, checklists & drills',
      'Demo, Journal & WhatsApp track',
    ],
  },
];

export const FAQ_STARTER_PROMPTS: string[] = [
  'What does the Full Course (UGX 200,000) cover?',
  'What is in the Psychological Part (UGX 100,000)?',
  'What is included in the Free Course?',
  'How do I join the WhatsApp community?',
];

export const HOMEPAGE_INSTRUMENTS: MarketInstrument[] = [
  {
    id: 'eurusd',
    symbol: 'EUR/USD',
    tvSymbol: 'FX:EURUSD',
    label: 'EUR/USD',
    category: 'Major · London & NY',
    studyNote:
      'Study higher-timeframe structure, London–NY overlaps, and key horizontal levels.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AEURUSD',
  },
  {
    id: 'gbpusd',
    symbol: 'GBP/USD',
    tvSymbol: 'FX:GBPUSD',
    label: 'GBP/USD',
    category: 'Major · Intraday Flow',
    studyNote:
      'Observe daily high/low liquidity sweeps, displacement, and clean pullback zones.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AGBPUSD',
  },
  {
    id: 'usdjpy',
    symbol: 'USD/JPY',
    tvSymbol: 'FX:USDJPY',
    label: 'USD/JPY',
    category: 'Major · Tokyo & NY',
    studyNote:
      'Track trend continuations, Asian range breaks, and clear stop-loss invalidation.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AUSDJPY',
  },
  {
    id: 'xauusd',
    symbol: 'XAU/USD',
    tvSymbol: 'OANDA:XAUUSD',
    label: 'Gold (XAU/USD)',
    category: 'Commodity · Supply & Demand',
    studyNote:
      'Analyse sharp displacement, fair value gaps, and strict position sizing on Gold.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD',
  },
];

export const COMMUNITY_HIGHLIGHTS = [
  {
    title: 'Live Markets',
    description:
      'Discuss active London and New York market structure and key levels.',
  },
  {
    title: 'Experienced Mentors',
    description:
      'Ask focused questions on chart markups, risk ratios, and trading mindset.',
  },
  {
    title: 'Peer Accountability',
    description:
      'Stay disciplined alongside DWAYZ learners committed to steady growth.',
  },
] as const;


