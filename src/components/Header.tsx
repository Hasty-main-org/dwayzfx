import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, LogIn, Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageId } from '../types';
import { RESOURCE_CATEGORIES } from '../data/academyData';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activePage: PageId;
  onNavigate: (page: PageId, anchorId?: string) => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const Header: React.FC<HeaderProps> = ({ activePage, onNavigate }) => {
  const { accessState } = useAuth();
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const portalTarget: PageId =
    accessState === 'admin'
      ? 'admin'
      : accessState === 'approved_learner'
        ? 'dashboard'
        : accessState === 'pending_learner' || accessState === 'rejected'
          ? 'pending-approval'
          : 'signup';

  const portalLabel =
    accessState === 'admin'
      ? 'Admin Console'
      : accessState === 'approved_learner'
        ? 'Learner Portal'
        : accessState === 'pending_learner' || accessState === 'rejected'
          ? 'Approval Status'
          : 'Get Started';

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setResourcesOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setResourcesOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleNav = (page: PageId, anchorId?: string) => {
    setResourcesOpen(false);
    setMobileMenuOpen(false);
    onNavigate(page, anchorId);
  };

  const navLinkClass = (isActive: boolean) =>
    `relative px-2.5 xl:px-3.5 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
      isActive ? 'text-[#F4BE2C]' : 'text-[#E2E8F0] hover:text-white'
    }`;

  const renderActiveUnderline = (isActive: boolean) =>
    isActive ? (
      <motion.span
        layoutId="header-nav-indicator"
        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
        className="absolute inset-x-2.5 xl:inset-x-3.5 -bottom-[1px] h-[2px] rounded-full bg-[#F4BE2C]"
        aria-hidden="true"
      />
    ) : null;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#F4BE2C]/75 bg-[#030B1C]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 sm:h-[74px] max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Lockup + Desktop Hairline Divider */}
        <div className="flex items-center gap-5 xl:gap-7 shrink-0">
          <BrandLogo onClick={() => handleNav('home')} />
          <span
            aria-hidden="true"
            className="hidden lg:block h-7 w-px bg-white/20"
          />
        </div>

        {/* Zone 2: Clean Typographic Navigation */}
        <nav
          className="hidden lg:flex items-center gap-2 xl:gap-5"
          aria-label="Primary Navigation"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={navLinkClass(activePage === 'home')}
          >
            <span>Home</span>
            {renderActiveUnderline(activePage === 'home')}
          </button>

          <button
            type="button"
            onClick={() => handleNav('courses')}
            className={navLinkClass(activePage === 'courses')}
          >
            <span>Courses</span>
            {renderActiveUnderline(activePage === 'courses')}
          </button>

          <button
            type="button"
            onClick={() => handleNav('about')}
            className={navLinkClass(activePage === 'about')}
          >
            <span>About Us</span>
            {renderActiveUnderline(activePage === 'about')}
          </button>

          {/* Resources Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setResourcesOpen((prev) => !prev)}
              aria-expanded={resourcesOpen}
              aria-haspopup="true"
              className={`${navLinkClass(activePage === 'resources')} inline-flex items-center gap-1`}
            >
              <span>Resources</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  resourcesOpen ? 'rotate-180' : ''
                }`}
              />
              {renderActiveUnderline(activePage === 'resources')}
            </button>

            <AnimatePresence>
              {resourcesOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  className="absolute left-0 top-full mt-3 w-72 overflow-hidden rounded-xl border border-[#F4BE2C]/35 bg-[#07152B] py-2 shadow-2xl"
                  role="menu"
                >
                  <button
                    type="button"
                    onClick={() => handleNav('resources')}
                    className="flex w-full items-center justify-between border-b border-white/10 px-4 py-2.5 text-left text-xs font-semibold tracking-wider text-[#F4BE2C] uppercase hover:bg-white/5 cursor-pointer"
                    role="menuitem"
                  >
                    <span>All Study Resources & Risk Lab</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <div className="py-1">
                    {RESOURCE_CATEGORIES.map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => handleNav('resources', category.id)}
                        className="flex w-full flex-col px-4 py-2 text-left transition-colors hover:bg-white/5 cursor-pointer"
                        role="menuitem"
                      >
                        <span className="text-sm font-medium text-white">
                          {category.title}
                        </span>
                        <span className="text-xs text-[#B8C2D2]">{category.subtitle}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => handleNav('blog')}
            className={navLinkClass(activePage === 'blog')}
          >
            <span>Blog</span>
            {renderActiveUnderline(activePage === 'blog')}
          </button>

          <button
            type="button"
            onClick={() => handleNav('contact')}
            className={navLinkClass(activePage === 'contact')}
          >
            <span>Contact</span>
            {renderActiveUnderline(activePage === 'contact')}
          </button>
        </nav>

        {/* Zone 3: Member Login, Get Started / Portal Action & Mobile Drawer Button */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {accessState === 'anonymous' && (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className={`hidden sm:inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                activePage === 'login'
                  ? 'border-[#F4BE2C] text-[#F4BE2C]'
                  : 'border-white/15 text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-white'
              }`}
            >
              <LogIn className="h-3.5 w-3.5 text-[#F4BE2C]" aria-hidden="true" />
              <span>Login</span>
            </button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => handleNav(portalTarget)}
            className="hidden sm:inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-4 xl:px-5 py-2 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{portalLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </motion.button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4BE2C]/35 bg-[#07152B] text-white transition-colors hover:border-[#F4BE2C] lg:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[#F4BE2C]/25 bg-[#030B1C] lg:hidden"
          >
            <nav
              className="mx-auto flex max-w-[1360px] flex-col divide-y divide-white/10 px-4 py-3 sm:px-6"
              aria-label="Mobile Navigation"
            >
              <button
                type="button"
                onClick={() => handleNav('home')}
                className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium ${
                  activePage === 'home' ? 'text-[#F4BE2C]' : 'text-white'
                }`}
              >
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('courses')}
                className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium ${
                  activePage === 'courses' ? 'text-[#F4BE2C]' : 'text-white'
                }`}
              >
                <span>Courses</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('about')}
                className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium ${
                  activePage === 'about' ? 'text-[#F4BE2C]' : 'text-white'
                }`}
              >
                <span>About Us</span>
              </button>
              <div>
                <button
                  type="button"
                  onClick={() => setMobileResourcesOpen((prev) => !prev)}
                  className={`flex min-h-[46px] w-full items-center justify-between py-2 text-left text-base font-medium ${
                    activePage === 'resources' ? 'text-[#F4BE2C]' : 'text-white'
                  }`}
                  aria-expanded={mobileResourcesOpen}
                >
                  <span>Resources</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-150 ${
                      mobileResourcesOpen ? 'rotate-180 text-[#F4BE2C]' : 'text-[#B8C2D2]'
                    }`}
                  />
                </button>
                {mobileResourcesOpen && (
                  <div className="mb-2 flex flex-col gap-1 border-t border-white/10 pt-2 pl-3">
                    <button
                      type="button"
                      onClick={() => handleNav('resources')}
                      className="min-h-[44px] py-1.5 text-left text-sm font-semibold text-[#F4BE2C]"
                    >
                      All Study Resources & Risk Lab
                    </button>
                    {RESOURCE_CATEGORIES.map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => handleNav('resources', category.id)}
                        className="min-h-[44px] py-1.5 text-left text-sm text-[#B8C2D2] hover:text-white"
                      >
                        {category.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleNav('blog')}
                className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium ${
                  activePage === 'blog' ? 'text-[#F4BE2C]' : 'text-white'
                }`}
              >
                <span>Blog</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('contact')}
                className={`flex min-h-[46px] items-center justify-between py-2 text-left text-base font-medium ${
                  activePage === 'contact' ? 'text-[#F4BE2C]' : 'text-white'
                }`}
              >
                <span>Contact</span>
              </button>

              <div className="flex flex-col gap-2.5 pt-4 pb-2">
                {accessState === 'anonymous' && (
                  <button
                    type="button"
                    onClick={() => handleNav('login')}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-[#07152B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C]"
                  >
                    <LogIn className="h-4 w-4 text-[#F4BE2C]" aria-hidden="true" />
                    <span>Member Login</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNav(portalTarget)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
                >
                  <span>{portalLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

