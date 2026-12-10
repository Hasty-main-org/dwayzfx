import React from 'react';
import { ArrowRight, FileCheck2, ShieldCheck } from 'lucide-react';
import {
  ACADEMY_CREDENTIALS,
  LEGAL_DOCUMENT_NAV,
  LEGAL_DOCUMENTS,
  LegalDocumentId,
} from '../data/legalComplianceData';
import { PageId } from '../types';

interface LegalCompliancePageProps {
  documentId: LegalDocumentId;
  onNavigate: (page: PageId) => void;
}

export const LegalCompliancePage: React.FC<LegalCompliancePageProps> = ({
  documentId,
  onNavigate,
}) => {
  const doc = LEGAL_DOCUMENTS[documentId];

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Dark Institutional Header */}
      <section className="border-b border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            {doc.eyebrow}
          </p>
          <h1 className="mt-3 max-w-3xl font-display text-[clamp(1.85rem,4.5vw,3rem)] font-bold tracking-tight text-white text-balance">
            {doc.title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            {doc.subtitle}
          </p>

          {/* Clean unboxed typographic metadata (no pill badges) */}
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
            <span>Effective {doc.effectiveDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Policy {doc.version}</span>
            <span aria-hidden="true">·</span>
            <span>{doc.jurisdiction}</span>
          </div>

          {/* Interactive Policy Switcher */}
          <nav
            aria-label="Compliance Documents"
            className="mt-8 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#07152B] p-1.5 w-fit"
          >
            {LEGAL_DOCUMENT_NAV.map((item) => {
              const isActive = item.id === documentId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[38px] rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#F4BE2C] text-[#030B1C]'
                      : 'text-[#CBD5E1] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Main Legal Reading Canvas */}
      <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Rail: Document Outline & Credentials */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6">
              <p className="text-xs font-semibold tracking-[0.16em] text-[#9A6700] uppercase">
                On This Page
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {doc.sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(sec.id);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className="block py-1 font-medium text-[#334155] transition-colors hover:text-[#030B1C] hover:underline"
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#07152B]/12 bg-[#030B1C] p-6 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Compliance Contact</span>
              </div>
              <p className="mt-3 text-sm font-semibold text-white">
                {ACADEMY_CREDENTIALS.legalName}
              </p>
              <dl className="mt-3 space-y-2 text-xs leading-relaxed text-[#B8C2D2]">
                <div>
                  <dt className="font-semibold text-white">Jurisdiction</dt>
                  <dd>{ACADEMY_CREDENTIALS.jurisdiction}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">Support Hours</dt>
                  <dd>{ACADEMY_CREDENTIALS.supportHours}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-white">Target Response</dt>
                  <dd>{ACADEMY_CREDENTIALS.responseSla}</dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-4 py-2.5 text-xs font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
              >
                <span>Open Support Ticket</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </aside>

          {/* Right Column: Structured Policy Text */}
          <article className="lg:col-span-8 rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-10">
            <div className="rounded-xl border border-[#07152B]/12 bg-[#F8FAFC] p-5">
              <div className="flex items-start gap-3">
                <FileCheck2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#9A6700]"
                  aria-hidden="true"
                />
                <p className="text-sm leading-relaxed text-[#1E293B]">
                  {doc.summaryNotice}
                </p>
              </div>
            </div>

            <div className="mt-8 divide-y divide-[#07152B]/10">
              {doc.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24 py-7 first:pt-0 last:pb-0"
                >
                  <h2 className="font-display text-xl font-bold text-[#030B1C] sm:text-2xl">
                    {section.heading}
                  </h2>

                  <div className="mt-3.5 space-y-3 text-sm leading-relaxed text-[#334155] sm:text-[15px]">
                    {section.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="mt-4 space-y-2 pl-5 list-disc text-sm leading-relaxed text-[#334155] sm:text-[15px]">
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
};
