import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  LIFESTYLE_MEDIA,
  LifestyleZoneId,
} from '../data/lifestyleData';
import { PageId } from '../types';
import { ambientSoundEngine } from '../utils/ambientSound';
import { LifestyleIntro } from '../components/lifestyle/LifestyleIntro';
import { DigitalWorldNavigation } from '../components/lifestyle/DigitalWorldNavigation';
import { LifestyleZone } from '../components/lifestyle/LifestyleZone';
import { MobileExperience } from '../components/lifestyle/MobileExperience';
import { PhotoViewer } from '../components/lifestyle/PhotoViewer';

const DigitalWorldScene = lazy(() =>
  import('../components/lifestyle/DigitalWorldScene').then((m) => ({
    default: m.DigitalWorldScene,
  }))
);

interface LifestylePageProps {
  onNavigate: (page: PageId) => void;
}

export const LifestylePage: React.FC<LifestylePageProps> = ({ onNavigate }) => {
  const [entered, setEntered] = useState(false);
  const [activeZone, setActiveZone] = useState<LifestyleZoneId | 'portal'>('portal');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [viewerMediaId, setViewerMediaId] = useState<string | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    return () => {
      ambientSoundEngine.stop();
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      if (prev) {
        ambientSoundEngine.stop();
        return false;
      }
      return ambientSoundEngine.start();
    });
  }, []);

  const handleSelectZone = useCallback((zone: LifestyleZoneId | 'portal') => {
    setActiveZone(zone);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackToTop = useCallback(() => {
    setActiveZone('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleExitToAcademy = useCallback(() => {
    ambientSoundEngine.stop();
    setSoundEnabled(false);
    onNavigate('home');
  }, [onNavigate]);

  const activeMediaPool = useMemo(() => {
    if (activeZone === 'portal') {
      return LIFESTYLE_MEDIA.filter((m) => !m.isPlaceholder);
    }
    return LIFESTYLE_MEDIA.filter((m) => m.zoneId === activeZone);
  }, [activeZone]);

  const viewerIndex = useMemo(() => {
    if (!viewerMediaId) return -1;
    const poolIdx = activeMediaPool.findIndex((m) => m.id === viewerMediaId);
    if (poolIdx >= 0) return poolIdx;
    return LIFESTYLE_MEDIA.findIndex((m) => m.id === viewerMediaId);
  }, [viewerMediaId, activeMediaPool]);

  const viewerList = useMemo(() => {
    if (!viewerMediaId) return activeMediaPool;
    const inPool = activeMediaPool.some((m) => m.id === viewerMediaId);
    return inPool ? activeMediaPool : LIFESTYLE_MEDIA;
  }, [viewerMediaId, activeMediaPool]);

  const viewerItem =
    viewerIndex >= 0 && viewerIndex < viewerList.length
      ? viewerList[viewerIndex]
      : null;

  const handlePrevPhoto = useCallback(() => {
    if (viewerList.length === 0 || viewerIndex < 0) return;
    const prevIdx = (viewerIndex - 1 + viewerList.length) % viewerList.length;
    setViewerMediaId(viewerList[prevIdx].id);
  }, [viewerIndex, viewerList]);

  const handleNextPhoto = useCallback(() => {
    if (viewerList.length === 0 || viewerIndex < 0) return;
    const nextIdx = (viewerIndex + 1) % viewerList.length;
    setViewerMediaId(viewerList[nextIdx].id);
  }, [viewerIndex, viewerList]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#020611] text-white">
      {/* Lazy-Loaded Interactive Three.js 3D Digital World */}
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="fixed inset-0 z-0 bg-[radial-gradient(circle_at_50%_40%,rgba(244,190,44,0.14),#020611_70%)]"
          />
        }
      >
        <DigitalWorldScene
          entered={entered}
          activeZone={activeZone}
          scrollProgress={scrollProgress}
          onSelectZone={handleSelectZone}
          onOpenMedia={(mediaId) => setViewerMediaId(mediaId)}
        />
      </Suspense>

      {/* Subtle Spatial Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 bg-[radial-gradient(circle_at_center,transparent_45%,rgba(2,6,17,0.68)_100%)]"
      />

      {/* Opening Gateway vs Interactive World */}
      <AnimatePresence mode="wait">
        {!entered ? (
          <LifestyleIntro
            key="intro"
            onEnter={() => setEntered(true)}
            onExitToAcademy={handleExitToAcademy}
          />
        ) : (
          <div key="world" className="relative z-20 min-h-screen">
            <DigitalWorldNavigation
              activeZone={activeZone}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              onSelectZone={handleSelectZone}
              onBackToTop={handleBackToTop}
              onExitToAcademy={handleExitToAcademy}
            />

            <main>
              <LifestyleZone
                activeZone={activeZone}
                onSelectZone={handleSelectZone}
                onSelectMedia={(id) => setViewerMediaId(id)}
              />
            </main>

            <MobileExperience
              activeZone={activeZone}
              onSelectZone={handleSelectZone}
            />
          </div>
        )}
      </AnimatePresence>

      {/* Full-Screen Photograph Viewer */}
      <PhotoViewer
        item={viewerItem}
        currentIndex={viewerIndex}
        totalCount={viewerList.length}
        onClose={() => setViewerMediaId(null)}
        onPrev={handlePrevPhoto}
        onNext={handleNextPhoto}
      />
    </div>
  );
};
