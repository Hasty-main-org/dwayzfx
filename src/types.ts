export type PublicPageId =
  | 'home'
  | 'courses'
  | 'about'
  | 'resources'
  | 'blog'
  | 'contact'
  | 'lifestyle'
  | 'terms'
  | 'privacy'
  | 'risk-disclosure'
  | 'refund-policy'
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'reset-password';

export type ProtectedPageId = 'pending-approval' | 'dashboard' | 'admin';

export type PageId = PublicPageId | ProtectedPageId;

export type AccountRole = 'learner' | 'admin';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type ProfileFetchState = 'idle' | 'loading' | 'loaded' | 'missing' | 'error';

export type AccessState =
  | 'anonymous'
  | 'profile_unavailable'
  | 'pending_learner'
  | 'approved_learner'
  | 'admin'
  | 'rejected'
  | 'suspended';

export interface MemberProfile {
  id: string;
  fullName: string;
  email: string;
  role: AccountRole;
  approvalStatus: ApprovalStatus;
  enrolledTrack?: string | null;
  reviewedAt?: string | null;
  statusReason?: string | null;
  createdAt?: string;
}

export type LearnerSectionId =
  | 'overview'
  | 'trading-desk'
  | 'live-classroom'
  | 'my-courses'
  | 'lessons'
  | 'learning-progress'
  | 'private-chat'
  | 'learning-resources'
  | 'my-profile';

export type AdminSectionId =
  | 'overview'
  | 'live-classroom'
  | 'registration-approvals'
  | 'payment-verification'
  | 'support-tickets'
  | 'learner-management'
  | 'course-management'
  | 'lesson-management'
  | 'learning-resources'
  | 'chat-moderation'
  | 'reports-analytics'
  | 'platform-settings';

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


