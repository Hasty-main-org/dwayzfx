import { AdminSectionId, PageId } from '../types';

export const CANONICAL_ORIGIN = 'https://dwayzfx.com';
export const DEFAULT_SOCIAL_IMAGE = `${CANONICAL_ORIGIN}/assets/aistudio/main_35a5c85b.jpg`;

interface PageSeoConfig {
  title: string;
  description: string;
  canonicalPath: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'article';
}

const PUBLIC_PAGE_SEO: Record<
  | 'home'
  | 'courses'
  | 'about'
  | 'resources'
  | 'blog'
  | 'contact'
  | 'terms'
  | 'privacy'
  | 'risk-disclosure'
  | 'refund-policy'
  | 'lifestyle',
  PageSeoConfig
> = {
  home: {
    title: 'DWAYZ Forex Academy | Forex Education in Uganda',
    description:
      'DWAYZ Forex Academy offers structured Forex trading education in Uganda focused on market structure, Forex trading psychology, and disciplined risk management.',
    canonicalPath: '/',
    robots: 'index, follow',
    ogType: 'website',
  },
  courses: {
    title: 'Forex Trading Courses & Curriculum | DWAYZ Forex Academy',
    description:
      'Explore DWAYZ Forex Academy courses from free Forex foundations to Forex trading psychology and the 9-module curriculum covering risk management and price action.',
    canonicalPath: '/courses',
    robots: 'index, follow',
    ogType: 'website',
  },
  about: {
    title: 'About DWAYZ Forex Academy | Forex Education in Uganda',
    description:
      'Learn about DWAYZ Forex Academy—our vision, philosophy, and step-by-step Forex trading education built on trading discipline, patience, and risk awareness.',
    canonicalPath: '/about',
    robots: 'index, follow',
    ogType: 'website',
  },
  resources: {
    title: 'Forex Study Resources & Risk Lab | DWAYZ Forex Academy',
    description:
      'Access Forex education resources, risk and expectancy simulation tools, drawdown math tables, pre-trade checklists, and a core trading terminology glossary.',
    canonicalPath: '/resources',
    robots: 'index, follow',
    ogType: 'website',
  },
  blog: {
    title: 'Forex Education Journal & Articles | DWAYZ Forex Academy',
    description:
      'Read DWAYZ Forex Academy educational articles on market foundations, price action structure, Forex trading psychology, and trading discipline and risk management.',
    canonicalPath: '/blog',
    robots: 'index, follow',
    ogType: 'website',
  },
  contact: {
    title: 'Contact DWAYZ Forex Academy | Curriculum Inquiries',
    description:
      'Contact DWAYZ Forex Academy for curriculum questions, Forex education in Uganda inquiries, or to connect with our moderated WhatsApp learning community.',
    canonicalPath: '/contact',
    robots: 'index, follow',
    ogType: 'website',
  },
  terms: {
    title: 'Terms of Service | DWAYZ Forex Academy',
    description:
      'Read the DWAYZ Forex Academy Terms of Service covering account eligibility, curriculum tiers, community conduct, and intellectual property safeguards.',
    canonicalPath: '/terms',
    robots: 'index, follow',
    ogType: 'website',
  },
  privacy: {
    title: 'Privacy Policy | DWAYZ Forex Academy',
    description:
      'Learn how DWAYZ Forex Academy protects learner profiles, payment verification records, and support tickets with least-privilege security controls.',
    canonicalPath: '/privacy',
    robots: 'index, follow',
    ogType: 'website',
  },
  'risk-disclosure': {
    title: 'Forex Risk & Educational Disclaimer | DWAYZ Academy',
    description:
      'Review the DWAYZ Forex Academy risk disclosure on leveraged Forex trading, demo practice standards, and our strict educational non-advisory boundary.',
    canonicalPath: '/risk-disclosure',
    robots: 'index, follow',
    ogType: 'website',
  },
  'refund-policy': {
    title: 'Payments & Refund Policy | DWAYZ Forex Academy',
    description:
      'Understand DWAYZ Forex Academy UGX tuition pricing, MTN Mobile Money, Airtel Money, and LworxPay verification, and duplicate-payment refund eligibility.',
    canonicalPath: '/refund-policy',
    robots: 'index, follow',
    ogType: 'website',
  },
  lifestyle: {
    title: 'DWAYZ Lifestyle — Beyond The Ordinary | Digital World',
    description:
      'Enter the DWAYZ Lifestyle 3D digital world—exploring personal moments, style, automobiles, travel, and verified milestones beyond the ordinary.',
    canonicalPath: '/lifestyle',
    robots: 'index, follow',
    ogType: 'website',
  },
};

const PRIVATE_PAGE_SEO: Record<
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'reset-password'
  | 'pending-approval'
  | 'dashboard'
  | 'admin',
  PageSeoConfig
> = {
  login: {
    title: 'Member Login — DWAYZ Forex Academy',
    description: 'Sign in to access your DWAYZ Forex Academy learner account.',
    canonicalPath: '/login',
    robots: 'noindex, nofollow',
  },
  signup: {
    title: 'Learner Registration — DWAYZ Forex Academy',
    description: 'Create a learner account with DWAYZ Forex Academy.',
    canonicalPath: '/signup',
    robots: 'noindex, nofollow',
  },
  'forgot-password': {
    title: 'Forgot Password — DWAYZ Forex Academy',
    description: 'Request a password reset link for your DWAYZ Forex Academy account.',
    canonicalPath: '/forgot-password',
    robots: 'noindex, nofollow',
  },
  'reset-password': {
    title: 'Reset Password — DWAYZ Forex Academy',
    description: 'Set a new password for your DWAYZ Forex Academy account.',
    canonicalPath: '/reset-password',
    robots: 'noindex, nofollow',
  },
  'pending-approval': {
    title: 'Account Approval Status — DWAYZ Forex Academy',
    description: 'Review your DWAYZ Forex Academy registration approval status.',
    canonicalPath: '/pending-approval',
    robots: 'noindex, nofollow',
  },
  dashboard: {
    title: 'Learner Dashboard — DWAYZ Forex Academy',
    description: 'Private DWAYZ Forex Academy learning portal for approved learners.',
    canonicalPath: '/dashboard',
    robots: 'noindex, nofollow',
  },
  admin: {
    title: 'Administrator Console — DWAYZ Forex Academy',
    description: 'Restricted administration portal for DWAYZ Forex Academy.',
    canonicalPath: '/admin',
    robots: 'noindex, nofollow',
  },
};

const ADMIN_SECTION_TITLES: Record<AdminSectionId, string> = {
  overview: 'Admin Overview — DWAYZ Forex Academy',
  'live-classroom': 'Live Classroom Control Room — DWAYZ Admin',
  'registration-approvals': 'Registration Management — DWAYZ Admin',
  'payment-verification': 'Payments & Merchant — DWAYZ Admin',
  'learner-management': 'Learner Management — DWAYZ Admin',
  'support-tickets': 'Support Tickets — DWAYZ Admin',
  'course-management': 'Course Management — DWAYZ Admin',
  'lesson-management': 'Curriculum & Lessons — DWAYZ Admin',
  'learning-resources': 'Learning Resources — DWAYZ Admin',
  'chat-moderation': 'Community Moderation — DWAYZ Admin',
  'reports-analytics': 'Reports & Analytics — DWAYZ Admin',
  'platform-settings': 'Platform Settings — DWAYZ Admin',
};

function upsertMetaTag(
  attribute: 'name' | 'property',
  key: string,
  content: string
): void {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`
  );
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function applyPageSeo(
  page: PageId,
  adminSection: AdminSectionId = 'overview'
): void {
  const config: PageSeoConfig =
    page in PUBLIC_PAGE_SEO
      ? PUBLIC_PAGE_SEO[page as keyof typeof PUBLIC_PAGE_SEO]
      : PRIVATE_PAGE_SEO[page as keyof typeof PRIVATE_PAGE_SEO];

  const resolvedTitle =
    page === 'admin' ? ADMIN_SECTION_TITLES[adminSection] : config.title;
  const canonicalUrl = `${CANONICAL_ORIGIN}${config.canonicalPath}`;

  document.title = resolvedTitle;
  upsertMetaTag('name', 'description', config.description);
  upsertMetaTag('name', 'robots', config.robots);
  upsertCanonicalLink(canonicalUrl);

  upsertMetaTag('property', 'og:type', config.ogType ?? 'website');
  upsertMetaTag('property', 'og:site_name', 'DWAYZ Forex Academy');
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:title', resolvedTitle);
  upsertMetaTag('property', 'og:description', config.description);
  upsertMetaTag('property', 'og:image', DEFAULT_SOCIAL_IMAGE);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', resolvedTitle);
  upsertMetaTag('name', 'twitter:description', config.description);
  upsertMetaTag('name', 'twitter:image', DEFAULT_SOCIAL_IMAGE);
}
