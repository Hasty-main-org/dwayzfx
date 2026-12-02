export type PageId = 'home' | 'courses' | 'about' | 'resources' | 'blog' | 'contact';

export type CourseDiagramType =
  | 'foundations'
  | 'charts'
  | 'candlesticks'
  | 'structure'
  | 'support-resistance'
  | 'supply-demand'
  | 'fvg'
  | 'risk'
  | 'psychology';

export type CourseLevel = 'Foundation' | 'Technical Analysis' | 'Execution & Mindset';

export interface CourseItem {
  id: string;
  order: string;
  title: string;
  level: CourseLevel;
  description: string;
  diagram: CourseDiagramType;
  featured?: boolean;
  topics: string[];
  studyFocus: string;
}

export interface LearningStage {
  step: string;
  title: string;
  summary: string;
  courseId?: string;
}

export interface ResourceCategory {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
}

export interface GlossaryEntry {
  term: string;
  category: string;
  definition: string;
}

export type BlogCategory = 'All' | 'Market Foundations' | 'Price Action' | 'Risk & Psychology';

export interface BlogArticle {
  id: string;
  title: string;
  category: Exclude<BlogCategory, 'All'>;
  sampleLabel: string;
  readTime: string;
  excerpt: string;
  featured?: boolean;
  sections: {
    heading: string;
    body: string;
  }[];
}

export interface CourseTier {
  id: string;
  name: string;
  categoryLabel: string;
  priceLabel: string;
  currencyNote: string;
  summary: string;
  includes: string[];
  recommended?: boolean;
  filterLevel?: CourseLevel | 'All';
}

export interface FaqMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface MarketInstrument {
  id: string;
  symbol: string;
  tvSymbol: string;
  label: string;
  category: string;
  studyNote: string;
  chartUrl: string;
}


