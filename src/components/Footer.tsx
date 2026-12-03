import React from 'react';
import { MessageCircle } from 'lucide-react';
import { BRAND, RESOURCE_CATEGORIES } from '../data/academyData';
import { PageId } from '../types';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (page: PageId, anchorId?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-[#F4BE2C]/30 bg-[#030B1C] text-white">
      <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <BrandLogo onClick={() => onNavigate('home')} />
            <p className="mt-4 text-sm font-semibold tracking-[0.14em] text-[#F4BE2C]">
              {BRAND.tagline}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#B8C2D2]">
              {BRAND.vision}
            </p>
            <p className="mt-4 text-xs font-medium text-white/80">{BRAND.slogan}</p>
            <div className="mt-5">
              <a
                href={BRAND.whatsappCommunityUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F4BE2C]/45 bg-[#07152B] px-4 py-2 text-xs font-semibold text-[#F4BE2C] transition-colors hover:border-[#F4BE2C] hover:bg-[#F4BE2C] hover:text-[#030B1C]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Join WhatsApp Community</span>
              </a>
            </div>
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
              Academy
            </h3>
            <ul className="mt-4 space-y-1.5 text-sm text-[#B8C2D2]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  Home
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  Courses
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('blog')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  Blog
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="py-1.5 hover:text-[#F4BE2C] transition-colors cursor-pointer"
                >
                  Member Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('signup')}
                  className="py-1.5 text-[#F4BE2C] hover:text-white transition-colors cursor-pointer"
                >
                  Sign Up (Learner)
                </button>
              </li>
            </ul>
          </div>

          {/* Resources Column */}
          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#F4BE2C] uppercase">
              Learning Resources
            </h3>
            <ul className="mt-4 grid grid-cols-1 gap-1.5 min-[380px]:grid-cols-2 text-sm text-[#B8C2D2]">
              {RESOURCE_CATEGORIES.map((category) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('resources', category.id)}
                    className="py-1.5 text-left hover:text-[#F4BE2C] transition-colors cursor-pointer"
                  >
                    {category.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Educational Risk Notice & Copyright */}
        <div className="mt-12 border-t border-white/10 pt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#B8C2D2] max-w-2xl leading-relaxed">
            Educational Notice: DWAYZ Forex Academy provides structured Forex education and
            analytical training only. Currency trading carries risk and requires disciplined risk
            management.
          </p>
          <p className="text-xs text-[#B8C2D2] shrink-0">
            © {new Date().getFullYear()} {BRAND.name}.
          </p>
        </div>
      </div>
    </footer>
  );
};
