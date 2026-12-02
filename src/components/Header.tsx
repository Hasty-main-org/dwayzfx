import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import { PageId } from '../types';
import { RESOURCE_CATEGORIES } from '../data/academyData';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activePage: PageId;
  onNavigate: (page: PageId, anchorId?: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ activePage, onNavigate }) => {
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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
    `relative rounded-lg px-2.5 xl:px-3.5 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
      isActive
        ? 'bg-[#F4BE2C] text-[#030B1C]'
        : 'text-white hover:text-[#F4BE2C]'
    }`;

  return (
    <header className="sticky top-0 z-50 w-full border-b-2 border-[#F4BE2C] bg-[#030B1C]">
      <div className="mx-auto flex h-16 sm:h-[74px] max-w-[1360px] items-center justify-between gap-3 px-3 sm:px-6 lg:px-6 xl:px-8">
        {/* Left: Uploaded Logo + Dwayz Lockup + Vertical Gold Divider + Nav */}
        <div className="flex items-center gap-4 xl:gap-6 min-w-0">
          <BrandLogo onClick={() => handleNav('home')} />

          {/* Vertical divider */}
          <div
            className="hidden lg:block h-9 w-px bg-[#F4BE2C]/80 shrink-0"
            aria-hidden="true"
          />

          {/* Desktop Navigation (optimized spacing from 1024px to 1920px+) */}
          <nav
            className="hidden lg:flex items-center gap-1.5 xl:gap-4"
            aria-label="Primary Navigation"
          >
            <button
              type="button"
              onClick={() => handleNav('home')}
              className={navLinkClass(activePage === 'home')}
            >
              Home
            </button>

            <button
              type="button"
              onClick={() => handleNav('courses')}
              className={navLinkClass(activePage === 'courses')}
            >
              Courses
            </button>

            <button
              type="button"
              onClick={() => handleNav('about')}
              className={navLinkClass(activePage === 'about')}
            >
              About Us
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
              </button>

              {resourcesOpen && (
                <div
                  className="absolute left-0 top-full mt-3 w-72 overflow-hidden rounded-xl border border-[#F4BE2C]/45 bg-[#07152B] py-2 shadow-2xl"
                  role="menu"
                >
                  <button
                    type="button"
                    onClick={() => handleNav('resources')}
                    className="flex w-full items-center justify-between border-b border-white/10 px-4 py-2.5 text-left text-xs font-semibold tracking-wider text-[#F4BE2C] uppercase hover:bg-white/5 cursor-pointer"
                    role="menuitem"
                  >
                    <span>All Study Resources</span>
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
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNav('blog')}
              className={navLinkClass(activePage === 'blog')}
            >
              Blog
            </button>

            <button
              type="button"
              onClick={() => handleNav('contact')}
              className={navLinkClass(activePage === 'contact')}
            >
              Contact
            </button>
          </nav>
        </div>

        {/* Right: Gold Get Started Button & Hamburger */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('courses')}
            className="hidden sm:inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-4 xl:px-5 py-2.5 text-sm font-bold text-[#030B1C] transition-colors duration-150 hover:bg-[#D99B13] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4BE2C]/45 bg-[#07152B] text-white transition-colors hover:border-[#F4BE2C] lg:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[#F4BE2C]/25 bg-[#030B1C] lg:hidden">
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
                    All Resource Categories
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

            <div className="pt-4 pb-2">
              <button
                type="button"
                onClick={() => handleNav('courses')}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-3 text-sm font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
