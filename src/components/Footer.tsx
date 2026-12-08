import React from 'react';
import { BRAND } from '../data/academyData';
import { PageId } from '../types';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (page: PageId, anchorId?: string) => void;
}

const FOOTER_LINKS: { id: PageId; label: string }[] = [
  { id: 'courses', label: 'Courses' },
  { id: 'about', label: 'About' },
  { id: 'resources', label: 'Resources' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'blog', label: 'Blog' },
  { id: 'contact', label: 'Contact' },
  { id: 'login', label: 'Login' },
  { id: 'signup', label: 'Sign Up' },
];

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-[#F4BE2C]/25 bg-[#030B1C] text-white">
      <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <BrandLogo compact onClick={() => onNavigate('home')} />
            <p className="mt-3 text-sm font-medium text-[#F4BE2C]">
              {BRAND.slogan}
            </p>
          </div>

          <nav
            aria-label="Footer Navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#B8C2D2]"
          >
            {FOOTER_LINKS.map((link) => {
              const isAuthRoute = link.id === 'login' || link.id === 'signup';
              if (isAuthRoute) {
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => onNavigate(link.id)}
                    className="py-1 font-medium transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
                  >
                    {link.label}
                  </button>
                );
              }
              return (
                <a
                  key={link.id}
                  href={`/${link.id}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onNavigate(link.id);
                    }
                  }}
                  className="py-1 font-medium transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
                >
                  {link.label}
                </a>
              );
            })}
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-[#94A3B8] sm:flex-row sm:items-center sm:justify-between">
          <p>
            Educational use only. Forex trading carries risk and requires strict risk management.
          </p>
          <p className="shrink-0">
            © {new Date().getFullYear()} {BRAND.name}.
          </p>
        </div>
      </div>
    </footer>
  );
};
