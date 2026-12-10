import React from 'react';
import { BRAND } from '../data/academyData';
import { ACADEMY_CREDENTIALS, LEGAL_DOCUMENT_NAV } from '../data/legalComplianceData';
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
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand & Operating Summary */}
          <div className="lg:col-span-5 space-y-3">
            <BrandLogo compact onClick={() => onNavigate('home')} />
            <p className="text-sm font-medium text-[#F4BE2C]">{BRAND.slogan}</p>
            <p className="max-w-md text-xs leading-relaxed text-[#B8C2D2]">
              {ACADEMY_CREDENTIALS.legalName} · {ACADEMY_CREDENTIALS.jurisdiction}. Structured
              Forex education focused on price action, trading psychology, and strict risk
              discipline.
            </p>
            <p className="text-xs text-[#94A3B8]">
              Support Hours: {ACADEMY_CREDENTIALS.supportHours}
            </p>
          </div>

          {/* Academy Navigation */}
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              Academy
            </p>
            <nav
              aria-label="Footer Navigation"
              className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm text-[#CBD5E1]"
            >
              {FOOTER_LINKS.map((link) => {
                const isAuthRoute = link.id === 'login' || link.id === 'signup';
                if (isAuthRoute) {
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onNavigate(link.id)}
                      className="py-1 text-left font-medium transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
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

          {/* Legal & Compliance Links */}
          <div className="lg:col-span-3">
            <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
              Compliance & Legal
            </p>
            <nav
              aria-label="Legal and Compliance"
              className="mt-4 flex flex-col gap-2 text-sm text-[#CBD5E1]"
            >
              {LEGAL_DOCUMENT_NAV.map((doc) => (
                <a
                  key={doc.id}
                  href={`/${doc.id}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onNavigate(doc.id);
                    }
                  }}
                  className="py-1 font-medium transition-colors hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
                >
                  {doc.label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {/* Educational Risk Warning & Quiet Copyright */}
        <div className="mt-10 border-t border-white/10 pt-6 flex flex-col gap-3 text-xs leading-relaxed text-[#94A3B8] md:flex-row md:items-center md:justify-between">
          <p className="max-w-3xl">
            <strong className="font-semibold text-[#E2E8F0]">Risk Warning:</strong> Trading
            leveraged Forex products carries a high level of risk and is not suitable for every
            investor. DWAYZ Forex Academy provides educational instruction only—never investment
            advice, trade signals, or managed accounts.
          </p>
          <p className="shrink-0">
            © {new Date().getFullYear()} {BRAND.name}.
          </p>
        </div>
      </div>
    </footer>
  );
};
