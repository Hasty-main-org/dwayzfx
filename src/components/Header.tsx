import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activePage: PageId;
  onNavigate: (page: PageId, anchorId?: string) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

const NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'courses', label: 'Courses' },
  { id: 'about', label: 'About' },
  { id: 'resources', label: 'Resources' },
  { id: 'contact', label: 'Contact' },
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
    `relative px-2.5 xl:px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
      isActive ? 'text-[#F4BE2C]' : 'text-[#E2E8F0] hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#030B1C]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 sm:h-[74px] max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand */}
        <BrandLogo onClick={() => handleNav('home')} />

        {/* Zone 2: Minimal Navigation */}
        <nav className="hidden lg:flex items-center gap-4 xl:gap-6" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            const href = item.id === 'home' ? '/' : `/${item.id}`;
            return (
              <a
                key={item.id}
                href={href}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    handleNav(item.id);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                className={navLinkClass(isActive)}
              >
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="header-nav-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-2.5 xl:inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-[#F4BE2C]"
                    aria-hidden="true"
                  />
                )}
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
              className="mx-auto flex max-w-[1280px] flex-col divide-y divide-white/10 px-4 py-3 sm:px-6"
              aria-label="Mobile Navigation"
            >
              {NAV_ITEMS.map((item) => {
                const href = item.id === 'home' ? '/' : `/${item.id}`;
                return (
                  <a
                    key={item.id}
                    href={href}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        handleNav(item.id);
                      }
                    }}
                    aria-current={activePage === item.id ? 'page' : undefined}
                    className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium cursor-pointer ${
                      activePage === item.id ? 'text-[#F4BE2C]' : 'text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                  </a>
                );
              })}

              <div className="flex flex-col gap-3 pt-4 pb-2">
                {accessState === 'anonymous' ? (
                  <button
                    type="button"
                    onClick={() => handleNav('login')}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Login
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNav(portalTarget)}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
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
