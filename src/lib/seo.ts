import { AdminSectionId, PageId } from '../types';

export const CANONICAL_ORIGIN = 'https://dwayzfx.com';
export const DEFAULT_SOCIAL_IMAGE = `${CANONICAL_ORIGIN}/assets/aistudio/main_35a5c85b.jpg`;

interface PageSeoConfig {
  title: string;
  breadcrumbName: string;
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
    breadcrumbName: 'Home',
    description:
      'DWAYZ Forex Academy offers structured Forex trading education in Uganda focused on market structure, trading psychology, and disciplined risk management.',
    canonicalPath: '/',
    robots: 'index, follow',
    ogType: 'website',
  },
  courses: {
    title: 'Forex Courses & Curriculum | DWAYZ Forex Academy',
    breadcrumbName: 'Courses',
    description:
      'Explore DWAYZ Forex Academy tracks from Free Foundations to Trading Psychology and our complete 9-module curriculum priced transparently in UGX.',
    canonicalPath: '/courses',
    robots: 'index, follow',
    ogType: 'website',
  },
  about: {
    title: 'About DWAYZ Forex Academy | Uganda Forex Education',
    breadcrumbName: 'About',
    description:
      'Discover DWAYZ Forex Academy—our governance, philosophy, and step-by-step Forex education grounded in trading discipline, patience, and risk awareness.',
    canonicalPath: '/about',
    robots: 'index, follow',
    ogType: 'website',
  },
  resources: {
    title: 'Forex Study Resources & Risk Lab | DWAYZ Academy',
    breadcrumbName: 'Resources',
    description:
      'Use interactive risk and expectancy simulation tools, drawdown recovery tables, pre-trade checklists, and a core Forex terminology glossary.',
    canonicalPath: '/resources',
    robots: 'index, follow',
    ogType: 'website',
  },
  blog: {
    title: 'Forex Education Journal | DWAYZ Forex Academy',
    breadcrumbName: 'Blog',
    description:
      'Read DWAYZ Forex Academy study guides on currency market foundations, price action structure, trading psychology, and disciplined risk habits.',
    canonicalPath: '/blog',
    robots: 'index, follow',
    ogType: 'website',
  },
  contact: {
    title: 'Support Desk & Contact | DWAYZ Forex Academy',
    breadcrumbName: 'Support & Contact',
    description:
      'Open a tracked support ticket with DWAYZ Forex Academy for curriculum inquiries, UGX billing verification, or moderated community access.',
    canonicalPath: '/contact',
    robots: 'index, follow',
    ogType: 'website',
  },
  terms: {
    title: 'Terms of Service | DWAYZ Forex Academy',
    breadcrumbName: 'Terms of Service',
    description:
      'Review the DWAYZ Forex Academy Terms of Service covering account eligibility, curriculum tiers, community conduct, and intellectual property safeguards.',
    canonicalPath: '/terms',
    robots: 'index, follow',
    ogType: 'website',
  },
  privacy: {
    title: 'Privacy Policy | DWAYZ Forex Academy',
    breadcrumbName: 'Privacy Policy',
    description:
      'Learn how DWAYZ Forex Academy safeguards learner profiles, payment verification records, and support tickets with least-privilege access controls.',
    canonicalPath: '/privacy',
    robots: 'index, follow',
    ogType: 'website',
  },
  'risk-disclosure': {
    title: 'Forex Risk Disclosure | DWAYZ Forex Academy',
    breadcrumbName: 'Risk Disclosure',
    description:
      'Review the DWAYZ Forex Academy risk disclosure on leveraged Forex trading, demo study standards, and our strict educational non-advisory boundary.',
    canonicalPath: '/risk-disclosure',
    robots: 'index, follow',
    ogType: 'website',
  },
  'refund-policy': {
    title: 'Payments & Refund Policy | DWAYZ Forex Academy',
    breadcrumbName: 'Refund Policy',
    description:
      'Understand DWAYZ Forex Academy UGX tuition pricing, MTN Mobile Money and Airtel Money verification, and duplicate-payment refund eligibility.',
    canonicalPath: '/refund-policy',
    robots: 'index, follow',
    ogType: 'website',
  },
  lifestyle: {
    title: 'DWAYZ Lifestyle — Digital World | DWAYZ Academy',
    breadcrumbName: 'Lifestyle',
    description:
      'Explore the DWAYZ Lifestyle interactive gallery featuring personal milestones, discipline, travel, and behind-the-scenes culture.',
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
    breadcrumbName: 'Login',
    description: 'Sign in to access your DWAYZ Forex Academy learner account.',
    canonicalPath: '/login',
    robots: 'noindex, nofollow',
  },
  signup: {
    title: 'Learner Registration — DWAYZ Forex Academy',
    breadcrumbName: 'Sign Up',
    description: 'Create a learner account with DWAYZ Forex Academy.',
    canonicalPath: '/signup',
    robots: 'noindex, nofollow',
  },
  'forgot-password': {
    title: 'Forgot Password — DWAYZ Forex Academy',
    breadcrumbName: 'Forgot Password',
    description: 'Request a password reset link for your DWAYZ Forex Academy account.',
    canonicalPath: '/forgot-password',
    robots: 'noindex, nofollow',
  },
  'reset-password': {
    title: 'Reset Password — DWAYZ Forex Academy',
    breadcrumbName: 'Reset Password',
    description: 'Set a new password for your DWAYZ Forex Academy account.',
    canonicalPath: '/reset-password',
    robots: 'noindex, nofollow',
  },
  'pending-approval': {
    title: 'Account Approval Status — DWAYZ Forex Academy',
    breadcrumbName: 'Approval Status',
    description: 'Review your DWAYZ Forex Academy registration approval status.',
    canonicalPath: '/pending-approval',
    robots: 'noindex, nofollow',
  },
  dashboard: {
    title: 'Client & Learner Portal — DWAYZ Forex Academy',
    breadcrumbName: 'Learner Portal',
    description: 'Private DWAYZ Forex Academy learning portal and trading desk.',
    canonicalPath: '/dashboard',
    robots: 'noindex, nofollow',
  },
  admin: {
    title: 'Administrator Console — DWAYZ Forex Academy',
    breadcrumbName: 'Admin Console',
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

function upsertRouteStructuredData(
  isPublic: boolean,
  config: PageSeoConfig,
  canonicalUrl: string
): void {
  const scriptId = 'dwayz-route-jsonld';
  const existing = document.getElementById(scriptId);
  if (!isPublic) {
    existing?.remove();
    return;
  }

  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: `${CANONICAL_ORIGIN}/`,
    },
  ];
  if (config.canonicalPath !== '/') {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: config.breadcrumbName,
      item: canonicalUrl,
    });
  }

  const payload = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: canonicalUrl,
        name: config.title,
        description: config.description,
        isPartOf: { '@id': `${CANONICAL_ORIGIN}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: items,
      },
    ],
  };

  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applyPageSeo(
  page: PageId,
  adminSection: AdminSectionId = 'overview'
): void {
  const isPublic = page in PUBLIC_PAGE_SEO;
  const config: PageSeoConfig = isPublic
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

  upsertRouteStructuredData(isPublic, config, canonicalUrl);
}
