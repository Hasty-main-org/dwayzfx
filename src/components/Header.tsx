import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, BookOpen, Compass, Home, Layers, Mail, Menu, Orbit, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activePage: PageId;
  onNavigate: (page: PageId, anchorId?: string) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

let lifestylePrefetched = false;
function prefetchLifestyle() {
  if (lifestylePrefetched) return;
  lifestylePrefetched = true;
  void import('../pages/LifestylePage');
}

const DESKTOP_NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: 'courses', label: 'Courses' },
  { id: 'about', label: 'About' },
  { id: 'resources', label: 'Resources' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'contact', label: 'Support' },
];

const MOBILE_NAV_ITEMS: {
  id: PageId;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'courses', label: 'Courses', Icon: BookOpen },
  { id: 'about', label: 'About', Icon: Compass },
  { id: 'resources', label: 'Resources', Icon: Layers },
  { id: 'lifestyle', label: 'Lifestyle', Icon: Orbit },
  { id: 'contact', label: 'Support & Contact', Icon: Mail },
];

export const Header: React.FC<HeaderProps> = ({ activePage, onNavigate }) => {
  const { accessState, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const portalTarget: PageId =
    accessState === 'admin'
      ? 'admin'
      : accessState === 'approved_learner'
        ? 'dashboard'
        : accessState === 'pending_learner' ||
            accessState === 'rejected' ||
            accessState === 'suspended' ||
            accessState === 'profile_unavailable'
          ? 'pending-approval'
          : 'signup';

  const portalLabel =
    accessState === 'admin'
      ? 'Admin Console'
      : accessState === 'approved_learner'
        ? 'Learner Portal'
        : accessState === 'rejected' || accessState === 'suspended'
          ? 'Account Status'
          : accessState === 'pending_learner' || accessState === 'profile_unavailable'
            ? 'Approval Status'
            : 'Get Started';

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const handleNav = (page: PageId) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
    onNavigate('home');
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#030B1C]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:h-[72px] lg:px-8">
        {/* Zone 1: Clean Single-Line Brand Mark */}
        <BrandLogo variant="header" onClick={() => handleNav('home')} />

        {/* Zone 2: Clean Typographic Nav Links */}
        <nav
          className="hidden lg:flex items-center gap-7"
          aria-label="Primary Navigation"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            const href = `/${item.id}`;
            return (
              <a
                key={item.id}
                href={href}
                onMouseEnter={item.id === 'lifestyle' ? prefetchLifestyle : undefined}
                onFocus={item.id === 'lifestyle' ? prefetchLifestyle : undefined}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    handleNav(item.id);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex min-h-[40px] items-center py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'text-[#F4BE2C]'
                    : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-1 h-0.5 bg-[#F4BE2C]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Auth Actions + Mobile Trigger */}
        <div className="flex items-center gap-4 shrink-0">
          {accessState === 'anonymous' ? (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className={`hidden sm:inline-flex min-h-[40px] items-center text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                activePage === 'login'
                  ? 'text-[#F4BE2C]'
                  : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              Login
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="hidden sm:inline-flex min-h-[40px] items-center text-sm font-semibold text-[#CBD5E1] hover:text-white whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
            >
              Sign Out
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav(portalTarget)}
            className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#F4BE2C] px-4 py-2 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {portalLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#07152B] text-white transition-colors hover:border-[#F4BE2C] lg:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-white/10 bg-[#030B1C] lg:hidden"
          >
            <nav
              className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-4 sm:px-6"
              aria-label="Mobile Navigation"
            >
              {MOBILE_NAV_ITEMS.map((item) => {
                const isActive = activePage === item.id;
                const href = item.id === 'home' ? '/' : `/${item.id}`;
                const { Icon } = item;
                return (
                  <a
                    key={item.id}
                    href={href}
                    onMouseEnter={item.id === 'lifestyle' ? prefetchLifestyle : undefined}
                    onTouchStart={item.id === 'lifestyle' ? prefetchLifestyle : undefined}
                    onFocus={item.id === 'lifestyle' ? prefetchLifestyle : undefined}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        handleNav(item.id);
                      }
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? 'border-[#F4BE2C] bg-[#F4BE2C] text-[#030B1C]'
                        : 'border-white/10 bg-[#07152B] text-[#E2E8F0] hover:border-[#F4BE2C]/60 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 ${
                          isActive ? 'text-[#030B1C]' : 'text-[#F4BE2C]'
                        }`}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 ${
                        isActive ? 'text-[#030B1C]' : 'text-[#94A3B8]'
                      }`}
                      aria-hidden="true"
                    />
                  </a>
                );
              })}

              <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
                {accessState === 'anonymous' ? (
                  <button
                    type="button"
                    onClick={() => handleNav('login')}
                    className="flex min-h-[46px] items-center justify-center rounded-xl border border-white/20 bg-[#07152B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Login
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex min-h-[46px] items-center justify-center rounded-xl border border-white/20 bg-[#07152B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNav(portalTarget)}
                  className="flex min-h-[46px] items-center justify-center rounded-xl bg-[#F4BE2C] px-4 py-2.5 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
                >
                  {portalLabel}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-[#94A3B8]">
                <button
                  type="button"
                  onClick={() => handleNav('risk-disclosure')}
                  className="py-1 hover:text-white cursor-pointer"
                >
                  Risk Disclosure
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleNav('terms')}
                  className="py-1 hover:text-white cursor-pointer"
                >
                  Terms
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleNav('privacy')}
                  className="py-1 hover:text-white cursor-pointer"
                >
                  Privacy
                </button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
