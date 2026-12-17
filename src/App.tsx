/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AdminSectionId, CourseItem, LearnerSectionId, PageId } from './types';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import {
  LiveClassroomProvider,
  useLiveClassroom,
} from './contexts/LiveClassroomContext';
import { ProtectedRouteGate } from './components/ProtectedRouteGate';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { HomeSections } from './components/HomeSections';
import { Footer } from './components/Footer';
import { CoursePreviewModal } from './components/CoursePreviewModal';
import { FaqAssistant } from './components/FaqAssistant';
import { DottedSpherePreloader } from './components/lifestyle/DottedSpherePreloader';
import { applyPageSeo } from './lib/seo';

const TradingVisualGallerySection = lazy(() =>
  import('./components/TradingVisualGallerySection').then((m) => ({
    default: m.TradingVisualGallerySection,
  }))
);

const CoursesPage = lazy(() =>
  import('./pages/CoursesPage').then((m) => ({ default: m.CoursesPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ResourcesPage = lazy(() =>
  import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage }))
);
const BlogPage = lazy(() =>
  import('./pages/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const LegalCompliancePage = lazy(() =>
  import('./pages/LegalCompliancePage').then((m) => ({
    default: m.LegalCompliancePage,
  }))
);
const LifestylePage = lazy(() =>
  import('./pages/LifestylePage').then((m) => ({ default: m.LifestylePage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SignUpPage = lazy(() =>
  import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  }))
);
const PendingApprovalPage = lazy(() =>
  import('./pages/PendingApprovalPage').then((m) => ({
    default: m.PendingApprovalPage,
  }))
);
const LearnerDashboardPage = lazy(() =>
  import('./pages/LearnerDashboardPage').then((m) => ({
    default: m.LearnerDashboardPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  }))
);

const VALID_PAGES: PageId[] = [
  'home',
  'courses',
  'about',
  'resources',
  'blog',
  'contact',
  'terms',
  'privacy',
  'risk-disclosure',
  'refund-policy',
  'lifestyle',
  'login',
  'signup',
  'forgot-password',
  'reset-password',
  'pending-approval',
  'dashboard',
  'admin',
];

const ADMIN_SECTION_SLUGS: Record<AdminSectionId, string> = {
  overview: 'overview',
  'live-classroom': 'live-classroom',
  'payment-verification': 'payments',
  'learner-management': 'learners',
  'support-tickets': 'support',
  'course-management': 'courses',
  'lesson-management': 'curriculum',
  'learning-resources': 'resources',
  'chat-moderation': 'community',
  'reports-analytics': 'analytics',
  'platform-settings': 'settings',
};

const SLUG_TO_ADMIN_SECTION: Record<string, AdminSectionId> = {
  ...Object.fromEntries(
    Object.entries(ADMIN_SECTION_SLUGS).map(([section, slug]) => [slug, section as AdminSectionId])
  ),
  registrations: 'learner-management',
  'chat-moderation': 'chat-moderation',
  'community-moderation': 'chat-moderation',
};

function extractSupportTicketIdFromSearch(): string | null {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('ticket') || params.get('ticketId') || '';
  const trimmed = raw.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    trimmed
  )
    ? trimmed
    : null;
}

function getInitialLocationState(): {
  page: PageId;
  adminSection: AdminSectionId;
  ticketId: string | null;
} {
  const ticketId = extractSupportTicketIdFromSearch();
  const pathParts = window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);
  const firstSegment = pathParts[0] as PageId | undefined;
  const secondSegment = pathParts[1] ?? '';

  if (firstSegment && VALID_PAGES.includes(firstSegment)) {
    const adminSection =
      firstSegment === 'admin' && secondSegment && SLUG_TO_ADMIN_SECTION[secondSegment]
        ? SLUG_TO_ADMIN_SECTION[secondSegment]
        : 'overview';
    return {
      page: firstSegment,
      adminSection,
      ticketId: firstSegment === 'admin' && adminSection === 'support-tickets' ? ticketId : null,
    };
  }

  const hashRaw = window.location.hash.replace('#', '');
  const [hashPath] = hashRaw.split('?');
  const hashParts = hashPath.split('/').filter(Boolean);
  const hashFirst = hashParts[0] as PageId | undefined;
  if (hashFirst && VALID_PAGES.includes(hashFirst)) {
    const adminSection =
      hashFirst === 'admin' && hashParts[1] && SLUG_TO_ADMIN_SECTION[hashParts[1]]
        ? SLUG_TO_ADMIN_SECTION[hashParts[1]]
        : 'overview';
    return {
      page: hashFirst,
      adminSection,
      ticketId: hashFirst === 'admin' && adminSection === 'support-tickets' ? ticketId : null,
    };
  }

  return { page: 'home', adminSection: 'overview', ticketId: null };
}

function AppShell() {
  const { accessState, isPasswordRecovery } = useAuth();
  const { registerReturnHandler } = useLiveClassroom();
  const [initialLocation] = useState(getInitialLocationState);
  const [activePage, setActivePage] = useState<PageId>(initialLocation.page);
  const [activeAdminSection, setActiveAdminSection] = useState<AdminSectionId>(
    initialLocation.adminSection
  );
  const [pendingSupportTicketId, setPendingSupportTicketId] = useState<string | null>(
    initialLocation.ticketId
  );
  const [activeLearnerSection, setActiveLearnerSection] =
    useState<LearnerSectionId>('overview');
  const [selectedCourse, setSelectedCourse] = useState<CourseItem | null>(null);
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);

  useEffect(() => {
    applyPageSeo(activePage, activeAdminSection);
  }, [activePage, activeAdminSection]);

  useEffect(() => {
    const handlePopOrHash = () => {
      const next = getInitialLocationState();
      setActivePage(next.page);
      setActiveAdminSection(next.adminSection);
      setPendingSupportTicketId(next.ticketId);
    };
    window.addEventListener('popstate', handlePopOrHash);
    window.addEventListener('hashchange', handlePopOrHash);
    return () => {
      window.removeEventListener('popstate', handlePopOrHash);
      window.removeEventListener('hashchange', handlePopOrHash);
    };
  }, []);

  useEffect(() => {
    if (pendingAnchor) {
      const timer = window.setTimeout(() => {
        const target = document.getElementById(`resource-${pendingAnchor}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        setPendingAnchor(null);
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [activePage, pendingAnchor]);

  const handleNavigate = useCallback(
    (page: PageId, anchorId?: string) => {
      setActivePage(page);
      const nextPath =
        page === 'home'
          ? '/'
          : page === 'admin'
            ? activeAdminSection === 'overview'
              ? '/admin'
              : `/admin/${ADMIN_SECTION_SLUGS[activeAdminSection]}`
            : `/${page}`;
      if (window.location.pathname !== nextPath || window.location.hash) {
        window.history.pushState(null, '', nextPath);
      }

      if (anchorId && page === 'resources') {
        setPendingAnchor(anchorId);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeAdminSection]
  );

  const handleSelectAdminSection = useCallback((section: AdminSectionId) => {
    setActiveAdminSection(section);
    setActivePage('admin');
    if (section !== 'support-tickets') {
      setPendingSupportTicketId(null);
    }
    const nextPath =
      section === 'overview' ? '/admin' : `/admin/${ADMIN_SECTION_SLUGS[section]}`;
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
  }, []);

  const handleSelectLearnerSection = useCallback((section: LearnerSectionId) => {
    setActiveLearnerSection(section);
    setActivePage('dashboard');
    if (window.location.pathname !== '/dashboard' || window.location.hash) {
      window.history.pushState(null, '', '/dashboard');
    }
  }, []);

  useEffect(() => {
    return registerReturnHandler((role) => {
      if (role === 'instructor') {
        handleSelectAdminSection('live-classroom');
      } else {
        handleSelectLearnerSection('live-classroom');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [registerReturnHandler, handleSelectAdminSection, handleSelectLearnerSection]);

  useEffect(() => {
    if (isPasswordRecovery && activePage !== 'reset-password') {
      handleNavigate('reset-password');
    }
  }, [isPasswordRecovery, activePage, handleNavigate]);

  const isStandaloneAdminShell = activePage === 'admin' && accessState === 'admin';

  if (isStandaloneAdminShell) {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#030B1C] text-sm text-[#B8C2D2]">
              Loading DWAYZ Administrator Portal...
            </div>
          }
        >
          <ProtectedRouteGate requiredLevel="admin" onNavigate={handleNavigate}>
            <AdminDashboardPage
              onNavigate={handleNavigate}
              activeSection={activeAdminSection}
              onSelectSection={handleSelectAdminSection}
              initialSupportTicketId={pendingSupportTicketId}
            />
          </ProtectedRouteGate>
        </Suspense>
      </MotionConfig>
    );
  }

  if (activePage === 'lifestyle') {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={<DottedSpherePreloader />}>
          <LifestylePage onNavigate={handleNavigate} />
        </Suspense>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#030B1C] text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-[#F4BE2C] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-[#030B1C]"
        >
          Skip to main content
        </a>
        <Header
          activePage={activePage}
          onNavigate={handleNavigate}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'home' && (
                <>
                  <Hero onNavigate={handleNavigate} />
                  <HomeSections onNavigate={handleNavigate} />
                  <Suspense fallback={null}>
                    <TradingVisualGallerySection />
                  </Suspense>
                </>
              )}

              {activePage !== 'home' && (
                <Suspense
                  fallback={
                    <div className="mx-auto max-w-[1360px] px-4 py-20 text-center text-sm text-[#B8C2D2]">
                      Loading page...
                    </div>
                  }
                >
                  {activePage === 'courses' && (
                    <CoursesPage
                      onSelectCourse={setSelectedCourse}
                      onNavigate={handleNavigate}
                    />
                  )}

                  {activePage === 'about' && <AboutPage onNavigate={handleNavigate} />}

                  {activePage === 'resources' && <ResourcesPage />}

                  {activePage === 'blog' && <BlogPage />}

                  {activePage === 'contact' && (
                    <ContactPage onNavigate={handleNavigate} />
                  )}

                  {(activePage === 'terms' ||
                    activePage === 'privacy' ||
                    activePage === 'risk-disclosure' ||
                    activePage === 'refund-policy') && (
                    <LegalCompliancePage
                      documentId={activePage}
                      onNavigate={handleNavigate}
                    />
                  )}

                  {activePage === 'login' && <LoginPage onNavigate={handleNavigate} />}

                  {activePage === 'signup' && <SignUpPage onNavigate={handleNavigate} />}

                  {activePage === 'forgot-password' && (
                    <ForgotPasswordPage onNavigate={handleNavigate} />
                  )}

                  {activePage === 'reset-password' && (
                    <ResetPasswordPage onNavigate={handleNavigate} />
                  )}

                  {activePage === 'pending-approval' && (
                    <ProtectedRouteGate
                      requiredLevel="pending_or_active"
                      onNavigate={handleNavigate}
                    >
                      <PendingApprovalPage onNavigate={handleNavigate} />
                    </ProtectedRouteGate>
                  )}

                  {activePage === 'dashboard' && (
                    <ProtectedRouteGate
                      requiredLevel="approved_learner"
                      onNavigate={handleNavigate}
                    >
                      <LearnerDashboardPage
                        onNavigate={handleNavigate}
                        activeSection={activeLearnerSection}
                        onSelectSection={handleSelectLearnerSection}
                      />
                    </ProtectedRouteGate>
                  )}

                  {activePage === 'admin' && (
                    <ProtectedRouteGate requiredLevel="admin" onNavigate={handleNavigate}>
                      <AdminDashboardPage
                        onNavigate={handleNavigate}
                        activeSection={activeAdminSection}
                        onSelectSection={handleSelectAdminSection}
                        initialSupportTicketId={pendingSupportTicketId}
                      />
                    </ProtectedRouteGate>
                  )}
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <Footer onNavigate={handleNavigate} />

        <CoursePreviewModal
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
          onNavigate={handleNavigate}
        />

        {activePage !== 'home' &&
          activePage !== 'pending-approval' &&
          activePage !== 'dashboard' &&
          activePage !== 'admin' && (
            <FaqAssistant
              onNavigate={handleNavigate}
              onSelectCourse={setSelectedCourse}
            />
          )}
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <LiveClassroomProvider>
        <AppShell />
      </LiveClassroomProvider>
    </AuthProvider>
  );
}
