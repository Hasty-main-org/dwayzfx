/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { CourseItem, PageId } from './types';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { FeatureStrip } from './components/FeatureStrip';
import { HomeSections } from './components/HomeSections';
import { Footer } from './components/Footer';
import { CoursePreviewModal } from './components/CoursePreviewModal';
import { FaqAssistant } from './components/FaqAssistant';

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

const VALID_PAGES: PageId[] = ['home', 'courses', 'about', 'resources', 'blog', 'contact'];

const PAGE_TITLES: Record<PageId, string> = {
  home: 'DWAYZ Forex Academy — Learn • Grow • Excel',
  courses: 'Courses — DWAYZ Forex Academy',
  about: 'About Us — DWAYZ Forex Academy',
  resources: 'Study Resources — DWAYZ Forex Academy',
  blog: 'Academy Journal — DWAYZ Forex Academy',
  contact: 'Contact — DWAYZ Forex Academy',
};

function getInitialPage(): PageId {
  const pathSegment = window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')[0] as PageId;
  if (VALID_PAGES.includes(pathSegment)) {
    return pathSegment;
  }

  const hashSegment = window.location.hash.replace('#', '').split('/')[0] as PageId;
  if (VALID_PAGES.includes(hashSegment)) {
    return hashSegment;
  }

  return 'home';
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>(getInitialPage);
  const [selectedCourse, setSelectedCourse] = useState<CourseItem | null>(null);
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);

  useEffect(() => {
    document.title = PAGE_TITLES[activePage];
  }, [activePage]);

  useEffect(() => {
    const handlePopOrHash = () => {
      setActivePage(getInitialPage());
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

  const handleNavigate = (page: PageId, anchorId?: string) => {
    setActivePage(page);
    const nextPath = page === 'home' ? '/' : `/${page}`;
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }

    if (anchorId && page === 'resources') {
      setPendingAnchor(anchorId);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#030B1C] text-white">
        <Header activePage={activePage} onNavigate={handleNavigate} />

        <main className="flex-1">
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
                  <FeatureStrip />
                  <HomeSections
                    onNavigate={handleNavigate}
                    onSelectCourse={setSelectedCourse}
                  />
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
                    <CoursesPage onSelectCourse={setSelectedCourse} />
                  )}

                  {activePage === 'about' && <AboutPage onNavigate={handleNavigate} />}

                  {activePage === 'resources' && <ResourcesPage />}

                  {activePage === 'blog' && <BlogPage />}

                  {activePage === 'contact' && <ContactPage />}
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

        <FaqAssistant
          onNavigate={handleNavigate}
          onSelectCourse={setSelectedCourse}
        />
      </div>
    </MotionConfig>
  );
}
