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

const NAV_ITEMS: {
  id: PageId;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'courses', label: 'Courses', Icon: BookOpen },
  { id: 'about', label: 'About', Icon: Compass },
  { id: 'resources', label: 'Resources', Icon: Layers },
  { id: 'lifestyle', label: 'Lifestyle', Icon: Orbit },
  { id: 'contact', label: 'Contact', Icon: Mail },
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
            : 'Sign Up';

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  const handleNav = (page: PageId) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
    onNavigate('home');
  };

  const navLinkClass = (isActive: boolean) =>
    `group relative inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 xl:px-3.5 py-2 text-sm whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer active:translate-y-0 ${
      isActive
        ? 'border-[#F4BE2C] bg-[#F4BE2C] font-bold text-[#030B1C] shadow-[0_8px_24px_-4px_rgba(244,190,44,0.45)] hover:bg-[#E5AC1A]'
        : 'border-white/15 bg-[#07152B] font-semibold text-[#E2E8F0] shadow-[0_4px_14px_-4px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 hover:border-[#F4BE2C]/75 hover:bg-[#0E2142] hover:text-white hover:shadow-[0_10px_22px_-6px_rgba(244,190,44,0.28)]'
    }`;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#030B1C]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 sm:h-[74px] max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand */}
        <BrandLogo onClick={() => handleNav('home')} />

        {/* Zone 2: Button Navigation */}
        <nav
          className="hidden lg:flex items-center gap-2 xl:gap-2.5"
          aria-label="Primary Navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            const href = item.id === 'home' ? '/' : `/${item.id}`;
            const { Icon } = item;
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
                className={navLinkClass(isActive)}
              >
                <Icon
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    isActive
                      ? 'text-[#030B1C]'
                      : 'text-[#F4BE2C] group-hover:scale-110'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Auth Actions + Mobile Trigger */}
        <div className="flex items-center gap-4 sm:gap-5 shrink-0">
          {accessState === 'anonymous' ? (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className={`hidden sm:inline-flex min-h-[40px] items-center text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                activePage === 'login'
                  ? 'text-[#F4BE2C]'
                  : 'text-[#E2E8F0] hover:text-[#F4BE2C]'
              }`}
            >
              Login
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="hidden sm:inline-flex min-h-[40px] items-center text-sm font-semibold text-[#E2E8F0] hover:text-[#F4BE2C] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
            >
              Sign Out
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav(portalTarget)}
            className="hidden sm:inline-flex min-h-[42px] items-center justify-center rounded-full bg-[#F4BE2C] px-5 py-2 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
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
            className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-white/10 bg-[#030B1C] lg:hidden"
          >
            <nav
              className="mx-auto flex max-w-[1280px] flex-col gap-2.5 px-4 py-4 sm:px-6"
              aria-label="Mobile Navigation"
            >
              {NAV_ITEMS.map((item) => {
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
                    className={`group flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2.5 text-base transition-all duration-150 cursor-pointer active:translate-y-0 ${
                      isActive
                        ? 'border-[#F4BE2C] bg-[#F4BE2C] font-bold text-[#030B1C] shadow-[0_8px_24px_-4px_rgba(244,190,44,0.45)] hover:bg-[#E5AC1A]'
                        : 'border-white/15 bg-[#07152B] font-semibold text-[#E2E8F0] shadow-[0_4px_14px_-4px_rgba(0,0,0,0.45)] hover:-translate-y-0.5 hover:border-[#F4BE2C]/75 hover:bg-[#0E2142] hover:text-white hover:shadow-[0_10px_22px_-6px_rgba(244,190,44,0.28)]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 transition-transform duration-150 ${
                          isActive
                            ? 'text-[#030B1C]'
                            : 'text-[#F4BE2C] group-hover:scale-110'
                        }`}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    <ArrowRight
                      className={`h-4 w-4 transition-transform duration-150 ${
                        isActive
                          ? 'text-[#030B1C]'
                          : 'text-[#94A3B8] group-hover:translate-x-0.5 group-hover:text-[#F4BE2C]'
                      }`}
                      aria-hidden="true"
                    />
                  </a>
                );
              })}

              <div className="flex flex-col gap-2.5 pt-2 pb-1">
                {accessState === 'anonymous' ? (
                  <button
                    type="button"
                    onClick={() => handleNav('login')}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-white/20 bg-[#07152B]/60 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#F4BE2C] hover:bg-[#0E2142] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Login
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-white/20 bg-[#07152B]/60 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:border-[#F4BE2C] hover:bg-[#0E2142] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNav(portalTarget)}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] shadow-[0_8px_24px_-4px_rgba(244,190,44,0.4)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#D99B13] cursor-pointer"
                >
                  {portalLabel}
                </button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
