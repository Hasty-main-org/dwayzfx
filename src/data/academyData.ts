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
  coursesVisual: '/src/assets/images/courses_overview_visual_1796200376975.jpg',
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
    summary: 'Currency pairs, market sessions, pips, spreads, and how global foreign exchange operates.',
    courseId: 'forex-foundations',
  },
  {
    step: '02',
    title: 'Chart Fundamentals',
    summary: 'Reading price axes, timeframes, scaling, and setting up a clean analytical workspace.',
    courseId: 'chart-fundamentals',
  },
  {
    step: '03',
    title: 'Candlestick Analysis',
    summary: 'Interpreting open, high, low, and close price behaviour alongside rejection wicks and momentum.',
    courseId: 'candlestick-analysis',
  },
  {
    step: '04',
    title: 'Market Structure',
    summary: 'Identifying swing highs, swing lows, trend continuation, breaks of structure, and shifts in order flow.',
    courseId: 'market-structure',
  },
  {
    step: '05',
    title: 'Support & Resistance',
    summary: 'Mapping horizontal key levels, historical reaction zones, and role reversals with clarity.',
    courseId: 'support-resistance',
  },
  {
    step: '06',
    title: 'Supply & Demand',
    summary: 'Understanding institutional imbalance zones where strong buying or selling pressure originated.',
    courseId: 'supply-demand',
  },
  {
    step: '07',
    title: 'Fair Value Gaps',
    summary: 'Spotting three-candle displacement inefficiencies and assessing price rebalancing behaviour.',
    courseId: 'fair-value-gaps',
  },
  {
    step: '08',
    title: 'Trade Planning',
    summary: 'Combining higher-timeframe bias, entry triggers, invalidation levels, and predefined targets.',
  },
  {
    step: '09',
    title: 'Risk Management',
    summary: 'Position sizing formulas, fixed fractional risk, drawdown limits, and risk-to-reward discipline.',
    courseId: 'risk-management',
  },
  {
    step: '10',
    title: 'Trading Psychology',
    summary: 'Cultivating patience, emotional neutrality, routine review habits, and rule adherence.',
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
      'Build a solid grasp of currency pairs, base and quote mechanics, trading sessions, pips, spreads, and leverage fundamentals.',
    studyFocus: 'Understand the structure and terminology of global currency markets before placing any chart study.',
    topics: [
      'Major, minor, and cross currency pairs',
      'Pip values, lot sizing, and spread mechanics',
      'Sydney, Tokyo, London, and New York sessions',
      'Bid, ask, margin, and responsible leverage awareness',
    ],
  },
  {
    id: 'chart-fundamentals',
    order: '02',
    title: 'Chart Fundamentals',
    level: 'Foundation',
    diagram: 'charts',
    description:
      'Learn how price charts display time and value, compare chart types, and navigate multi-timeframe analysis cleanly.',
    studyFocus: 'Establish clutter-free charting habits and top-down timeframe alignment.',
    topics: [
      'Line, bar, and candlestick chart comparison',
      'Timeframe hierarchy: Monthly, Weekly, Daily, H4, H1',
      'Price scales, session separators, and clean layouts',
      'Avoiding indicator overload and visual noise',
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
      'Read buyer and seller intent through candle bodies, upper and lower wicks, engulfing formations, and contextual placement.',
    studyFocus: 'Interpret individual and multi-candle formations within market context rather than memorising isolated patterns.',
    topics: [
      'Anatomy of OHLC candlesticks and wick rejection',
      'Momentum expansion versus indecision candles',
      'Bullish and bearish engulfing patterns in context',
      'Why location on the chart matters more than shape alone',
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
      'Map uptrends, downtrends, and ranges objectively using swing points, breaks of structure, and structural shifts.',
    studyFocus: 'Develop an objective framework for identifying trend direction and structural transitions.',
    topics: [
      'Higher highs, higher lows, lower highs, lower lows',
      'Identifying valid swing points across timeframes',
      'Break of Structure (BOS) vs Change of Character',
      'Navigating consolidation and range boundaries',
    ],
  },
  {
    id: 'support-resistance',
    order: '05',
    title: 'Support & Resistance',
    level: 'Technical Analysis',
    diagram: 'support-resistance',
    description:
      'Draw high-clarity horizontal zones rather than arbitrary lines, and study how broken levels transition into new barriers.',
    studyFocus: 'Focus on major inflection zones that attract repeated market reaction.',
    topics: [
      'Distinguishing major key levels from minor noise',
      'Drawing horizontal zones using wicks and bodies',
      'Support-turned-resistance and resistance-turned-support',
      'False breakouts and liquidity sweeps around key highs/lows',
    ],
  },
  {
    id: 'supply-demand',
    order: '06',
    title: 'Supply & Demand',
    level: 'Technical Analysis',
    diagram: 'supply-demand',
    description:
      'Examine zones of strong directional departure, base formations, and how unmitigated orders influence returning price.',
    studyFocus: 'Identify clean origin zones of aggressive price movement with strict zone-quality criteria.',
    topics: [
      'Rally-Base-Rally and Drop-Base-Drop structures',
      'Evaluating departure strength and fresh vs tested zones',
      'Refining zones from higher to lower timeframes',
      'Combining supply and demand with overall trend bias',
    ],
  },
  {
    id: 'fair-value-gaps',
    order: '07',
    title: 'Fair Value Gaps',
    level: 'Technical Analysis',
    diagram: 'fvg',
    description:
      'Recognise three-candle price imbalances created by rapid displacement and study how price often rebalances inefficient ranges.',
    studyFocus: 'Understand fair value gaps as structural context tools—never as standalone blind entries.',
    topics: [
      'Three-candle imbalance anatomy (BISI and SIBI)',
      'Displacement quality and volume context',
      'Consequent encroachment and partial fills',
      'Integrating gaps with market structure and key levels',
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
      'Protect trading capital through exact position sizing, fixed percentage risk, stop-loss placement, and realistic expectancy math.',
    studyFocus: 'Make capital preservation the cornerstone of every trading decision.',
    topics: [
      'Fixed percentage risk per position (0.5%–1% models)',
      'Calculating lot sizes from stop-loss distance',
      'Risk-to-reward ratios and win-rate expectancy',
      'Managing losing streaks and daily drawdown rules',
    ],
  },
  {
    id: 'trading-psychology',
    order: '09',
    title: 'Trading Psychology',
    level: 'Execution & Mindset',
    diagram: 'psychology',
    description:
      'Build the patience, emotional awareness, and rule-based routine required to execute sound analysis consistently over time.',
    studyFocus: 'Bridge the gap between knowing what to do and executing calmly under live market conditions.',
    topics: [
      'Recognising FOMO, revenge trading, and hesitation',
      'Developing a repeatable pre-market study routine',
      'Objective trade journaling and self-evaluation',
      'Thinking in probabilities across large sample sizes',
    ],
  },
];

export const WHY_DWAYZ_PILLARS = [
  {
    number: '01',
    title: 'Structured Learning',
    description:
      'Every concept builds logically on the previous one—moving from foundational market mechanics to disciplined execution without skipping steps.',
  },
  {
    number: '02',
    title: 'Practical Knowledge',
    description:
      'Lessons focus on real price behaviour, clear chart reading, and repeatable analytical frameworks instead of vague promises or overcomplicated indicators.',
  },
  {
    number: '03',
    title: 'Risk Awareness',
    description:
      'Capital protection comes first. Learners study position sizing, invalidation, and drawdown control alongside technical analysis from the start.',
  },
  {
    number: '04',
    title: 'Discipline & Consistency',
    description:
      'Long-term growth relies on patience, structured review, and adherence to a written plan rather than impulsive reactions to market movement.',
  },
] as const;

export const ABOUT_PHILOSOPHY = [
  {
    title: 'Education before speculation',
    description:
      'Understanding how markets move, why liquidity shifts, and what defines risk must always precede risking real capital.',
  },
  {
    title: 'Discipline before emotion',
    description:
      'Consistent execution stems from predefined rules, written checklists, and calm decision-making rather than impulse or excitement.',
  },
  {
    title: 'Risk awareness',
    description:
      'Every setup carries uncertainty. Respecting stop-loss boundaries and sizing positions conservatively keeps learners in the game long enough to improve.',
  },
  {
    title: 'Patience',
    description:
      'Waiting for alignment across structure, key levels, and risk criteria is an active skill that protects both capital and focus.',
  },
  {
    title: 'Continuous learning',
    description:
      'Markets evolve and personal habits require constant review. Progress comes from deliberate study, evaluation, and steady refinement.',
  },
] as const;

export const ABOUT_APPROACH_STEPS = [
  {
    step: '01',
    label: 'Learn',
    description: 'Study core concepts clearly through structured modules and clean chart examples.',
  },
  {
    step: '02',
    label: 'Understand',
    description: 'Connect the reasoning behind price behaviour, market structure, and risk mechanics.',
  },
  {
    step: '03',
    label: 'Practice',
    description: 'Apply concepts in historical chart markup and simulated observation without financial pressure.',
  },
  {
    step: '04',
    label: 'Evaluate',
    description: 'Review marked charts, check rule adherence, and identify recurring strengths or errors.',
  },
  {
    step: '05',
    label: 'Improve',
    description: 'Refine execution habits step by step through patient feedback and disciplined repetition.',
  },
] as const;

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  {
    id: 'forex-notes',
    title: 'Forex Notes',
    subtitle: 'Structured Concept Summaries',
    description:
      'Concise study notes designed to reinforce core definitions, session overlaps, and foundational price-action principles.',
    highlights: [
      'Currency pair structure and pip calculation notes',
      'Trading session timing and volatility characteristics',
      'Market structure definitions and swing-point rules',
    ],
  },
  {
    id: 'chart-illustrations',
    title: 'Chart Illustrations',
    subtitle: 'Visual Price-Action Diagrams',
    description:
      'Clean annotated schematics demonstrating candlestick anatomy, structural breaks, supply and demand zones, and fair value gaps.',
    highlights: [
      'Bullish vs bearish structural transition schematics',
      'Support-to-resistance polarity shift diagrams',
      'Three-candle fair value gap formation reference',
    ],
  },
  {
    id: 'trading-checklists',
    title: 'Trading Checklists',
    subtitle: 'Pre-Session & Pre-Trade Discipline',
    description:
      'Step-by-step verification prompts that help learners slow down, check higher-timeframe alignment, and confirm risk rules.',
    highlights: [
      'Higher-timeframe bias & key-level confirmation',
      'Invalidation level and stop-loss placement check',
      'Emotional readiness & news-calendar awareness',
    ],
  },
  {
    id: 'risk-management',
    title: 'Risk Management',
    subtitle: 'Capital Preservation Frameworks',
    description:
      'Educational guides and reference tables explaining fixed fractional risk, lot-size math, and drawdown recovery realities.',
    highlights: [
      'Position sizing formula: Account Risk ÷ Stop Distance',
      'Why a 50% drawdown requires a 100% gain to recover',
      'Expectancy across 1:2 and 1:3 risk-to-reward profiles',
    ],
  },
  {
    id: 'glossary',
    title: 'Glossary',
    subtitle: 'Essential Forex Terminology',
    description:
      'Clear, plain-language definitions for foundational market, technical, and risk terms encountered throughout the curriculum.',
    highlights: [
      'Base & Quote Currency, Pip, Spread, Leverage',
      'BOS, Liquidity Sweep, Imbalance, Retest',
      'Drawdown, Expectancy, Risk-to-Reward Ratio',
    ],
  },
  {
    id: 'practice-materials',
    title: 'Practice Materials',
    subtitle: 'Guided Chart Markup Exercises',
    description:
      'Structured self-study prompts encouraging learners to mark historical charts, log observations, and build pattern recognition.',
    highlights: [
      '50-chart historical market structure mapping drill',
      'Weekly session-open support & resistance journal prompt',
      'Post-study self-evaluation reflection framework',
    ],
  },
];

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    term: 'Pip (Percentage in Point)',
    category: 'Foundations',
    definition:
      'The standard unit of price movement in Forex, typically the fourth decimal place (0.0001) for most currency pairs and the second decimal place (0.01) for JPY pairs.',
  },
  {
    term: 'Spread',
    category: 'Foundations',
    definition:
      'The difference between the bid price and the ask price of a currency pair, representing a core transaction cost in market execution.',
  },
  {
    term: 'Market Structure',
    category: 'Technical Analysis',
    definition:
      'The sequence of swing highs and swing lows that defines whether a market is trending upward, trending downward, or moving within a range.',
  },
  {
    term: 'Fair Value Gap (FVG)',
    category: 'Technical Analysis',
    definition:
      'A three-candle price imbalance created when rapid directional movement leaves a gap between the first candle wick and the third candle wick.',
  },
  {
    term: 'Risk-to-Reward Ratio (R:R)',
    category: 'Risk Management',
    definition:
      'A comparison between the potential loss defined by a stop-loss and the planned target distance, such as risking 1 unit to target 2 or 3 units.',
  },
  {
    term: 'Drawdown',
    category: 'Risk Management',
    definition:
      'The percentage decline from an account peak to a subsequent trough, used to measure capital preservation and strategy stability.',
  },
];

export const PRE_TRADE_CHECKLIST = [
  'Higher-timeframe (Daily / H4) market structure bias is clearly identified.',
  'Price has reached a predefined key Support/Resistance, Supply/Demand, or FVG zone.',
  'Major high-impact economic news releases have been checked for the session.',
  'Stop-loss invalidation point sits logically beyond structure, not arbitrarily.',
  'Position size is calculated to stay strictly within fixed account risk limits.',
  'Decision is calm and plan-driven—not motivated by missed moves or recent losses.',
];

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'why-risk-management-comes-first',
    title: 'Why Risk Management Determines Longevity Before Any Strategy',
    category: 'Risk & Psychology',
    sampleLabel: 'Sample Article',
    readTime: '5 min read',
    featured: true,
    excerpt:
      'An educational breakdown of why position sizing, asymmetric drawdown math, and predefined invalidation matter more than chasing high win rates.',
    sections: [
      {
        heading: 'The Asymmetry of Losses',
        body: 'In currency trading, losses and gains do not scale symmetrically. A 10% decline requires an 11.1% gain to break even, whereas a 50% drawdown demands a 100% return just to return to the starting balance. Understanding this mathematical reality shifts a learner’s focus from aggressive sizing to steady capital preservation.',
      },
      {
        heading: 'Fixed Fractional Risk in Practice',
        body: 'Risking a small, consistent percentage of equity per trade—such as 0.5% or 1%—ensures that normal losing streaks remain manageable. Rather than resizing based on confidence or frustration, disciplined traders calculate lot size directly from stop-loss distance.',
      },
      {
        heading: 'Predefined Invalidation',
        body: 'Every trade idea carries a point where the market proves the thesis wrong. Placing a stop-loss at that structural invalidation level keeps uncertainty bounded before entry.',
      },
    ],
  },
  {
    id: 'reading-market-structure-objectively',
    title: 'Reading Market Structure Without Overcomplicating Your Chart',
    category: 'Price Action',
    sampleLabel: 'Sample Article',
    readTime: '4 min read',
    excerpt:
      'How to identify true swing highs and swing lows, distinguish pullbacks from structural reversals, and keep charts clean.',
    sections: [
      {
        heading: 'Start With Clear Swing Points',
        body: 'Before drawing zones or looking for entries, step back to the Daily or 4-hour chart and mark the obvious turning points. An uptrend is simply a series of higher highs and higher lows; a downtrend is lower lows and lower highs.',
      },
      {
        heading: 'Respecting Context Over Noise',
        body: 'Lower-timeframe fluctuations often look dramatic in isolation, yet sit cleanly inside a normal higher-timeframe retracement. Anchoring bias on higher-timeframe structure reduces impulsive counter-trend decisions.',
      },
    ],
  },
  {
    id: 'understanding-trading-sessions',
    title: 'Currency Sessions Explained: Tokyo, London, and New York Flows',
    category: 'Market Foundations',
    sampleLabel: 'Sample Article',
    readTime: '4 min read',
    excerpt:
      'A foundational overview of global Forex trading hours, liquidity overlaps, and why session timing shapes intraday volatility.',
    sections: [
      {
        heading: 'A 24-Hour Decentralised Market',
        body: 'Because foreign exchange trades across major financial centres from Sydney and Tokyo through London and New York, liquidity rises and falls in predictable daily waves.',
      },
      {
        heading: 'Why Session Overlaps Matter',
        body: 'The London–New York overlap typically brings the deepest participation for major USD and EUR pairs, while quieter hours often produce tighter ranges and wider relative spreads.',
      },
    ],
  },
  {
    id: 'patience-and-written-plans',
    title: 'The Quiet Edge of Patience and a Written Study Plan',
    category: 'Risk & Psychology',
    sampleLabel: 'Sample Article',
    readTime: '5 min read',
    excerpt:
      'Why sitting on your hands when market conditions are unclear is one of the hardest—and most valuable—habits in Forex education.',
    sections: [
      {
        heading: 'Not Every Candle Requires Action',
        body: 'Beginners often equate screen time with productivity. In reality, disciplined traders spend most of their time observing, marking levels, and waiting for price to reach predefined areas of interest.',
      },
      {
        heading: 'Evaluating Process Over Single Outcomes',
        body: 'A single profitable trade taken outside your rules reinforces bad habits, while a small loss taken within your plan is an example of sound execution. Review consistency across dozens of decisions rather than judging one chart.',
      },
    ],
  },
];

export const COURSE_TIERS: CourseTier[] = [
  {
    id: 'free-course',
    name: 'Free Course',
    categoryLabel: 'Foundation Access',
    priceLabel: 'UGX 0',
    currencyNote: 'Free starter track',
    summary:
      'Start with core Forex foundations, chart navigation, candlestick basics, and essential capital preservation awareness.',
    filterLevel: 'Foundation',
    includes: [
      'Module 01: Forex Foundations & currency mechanics',
      'Module 02: Chart Fundamentals & multi-timeframe flow',
      'Essential risk terminology & study checklists',
      'Open invitation to the DWAYZ WhatsApp Community',
    ],
  },
  {
    id: 'psychological-part',
    name: 'Psychological Part',
    categoryLabel: 'Mindset & Discipline',
    priceLabel: 'UGX 100,000',
    currencyNote: 'Ugandan Shillings (UGX)',
    summary:
      'Focused training on trading psychology, emotional control, patience, and building disciplined review habits alongside Demo Account and Journal workflows.',
    filterLevel: 'Execution & Mindset',
    includes: [
      'Module 09: Trading Psychology & probability thinking',
      'Managing FOMO, hesitation & revenge trading',
      'Pre-trade routine & emotional readiness checklists',
      'Demo Account & Trading Journal discipline prep',
    ],
  },
  {
    id: 'full-course',
    name: 'Full Course',
    categoryLabel: 'Complete Academy Track',
    priceLabel: 'UGX 200,000',
    currencyNote: 'Ugandan Shillings (UGX)',
    recommended: true,
    summary:
      'Complete 9-module curriculum covering foundations, price action, market structure, supply & demand, fair value gaps, risk management, and psychology.',
    filterLevel: 'All',
    includes: [
      'All 9 structured modules (Foundations to Psychology)',
      'Full 10-stage progression from charts to execution',
      'Risk sizing frameworks, checklists & chart drills',
      'Demo Account, Trading Journal & WhatsApp Community track',
    ],
  },
];

export const FAQ_STARTER_PROMPTS: string[] = [
  'What does the Full Course (UGX 200,000) cover?',
  'Tell me about the Psychological Part (UGX 100,000)',
  'What is included in the Free Course?',
  'How do I join the WhatsApp community?',
];

export const HOMEPAGE_INSTRUMENTS: MarketInstrument[] = [
  {
    id: 'eurusd',
    symbol: 'EUR/USD',
    tvSymbol: 'FX:EURUSD',
    label: 'EUR/USD',
    category: 'Major Pair · London & NY Flow',
    studyNote:
      'Study clean higher-timeframe swing structure, London-New York session overlaps, and horizontal support/resistance reactions.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AEURUSD',
  },
  {
    id: 'gbpusd',
    symbol: 'GBP/USD',
    tvSymbol: 'FX:GBPUSD',
    label: 'GBP/USD',
    category: 'Major Pair · Intraday Liquidity',
    studyNote:
      'Observe liquidity sweeps around daily highs and lows, impulsive displacement candles, and structured pullback zones.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AGBPUSD',
  },
  {
    id: 'usdjpy',
    symbol: 'USD/JPY',
    tvSymbol: 'FX:USDJPY',
    label: 'USD/JPY',
    category: 'Major Pair · Tokyo & NY Sessions',
    studyNote:
      'Track trend continuation patterns, Asian range boundaries, and clean risk invalidation levels beyond key swing points.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=FX%3AUSDJPY',
  },
  {
    id: 'xauusd',
    symbol: 'XAU/USD',
    tvSymbol: 'OANDA:XAUUSD',
    label: 'Gold (XAU/USD)',
    category: 'Commodity · Supply & Demand Study',
    studyNote:
      'Examine high-momentum displacement, fair value gaps, and strict position-sizing discipline on volatile gold swings.',
    chartUrl: 'https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD',
  },
];

export const COMMUNITY_HIGHLIGHTS = [
  {
    title: 'Live Markets',
    description:
      'Discuss active London and New York session structure and key levels objectively with peers.',
  },
  {
    title: 'Talk to Experienced Traders',
    description:
      'Ask structured questions about chart markups, risk ratios, and mindset habits directly inside the group.',
  },
  {
    title: 'Make Friends & Grow Together',
    description:
      'Build accountability alongside focused DWAYZ students committed to steady, patient growth.',
  },
] as const;


