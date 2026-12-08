import { useEffect, useState } from 'react';
import { ArrowRight, Globe, Layers, MessageSquare, ShieldCheck, X } from 'lucide-react';
import type { FeatureCardItem, PageId } from '../utils/heroData';
import { useLanguage } from '../contexts/LanguageContext';
import { FadeInSection } from './MotionPrimitives';

interface SiteFooterProps {
  onNavigate: (page: PageId, category?: FeatureCardItem['id'], sectionId?: string) => void;
}

type FooterDocKey = 'terms' | 'privacy' | 'cookies' | 'sitemap';

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { copy } = useLanguage();
  const [activeDoc, setActiveDoc] = useState<FooterDocKey | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDoc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc]);

  return (
    <>
      <footer className="relative mt-6 border-t border-cyan-400/20 bg-[#050b18]/75 backdrop-blur-md">
        {/* Subtle glowing hairline along top border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent shadow-[0_0_16px_rgba(56,189,248,0.45)]"
        />

        <FadeInSection>
          <div className="mx-auto max-w-[1220px] px-6 pt-14 pb-9 lg:px-10">
            {/* Main 4-Column Footer Grid */}
            <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.85fr_1fr_1.1fr] lg:gap-8">
              {/* Column 1: L&P Brand + Full Name + Tagline + Description */}
              <div>
                <a
                  href="#home"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('home');
                  }}
                  className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
                  aria-label={copy.nav.brandAria}
                >
                  <svg
                    viewBox="0 0 36 36"
                    className="h-7 w-7 drop-shadow-[0_0_12px_rgba(56,189,248,0.6)]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="astra-footer-logo" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#22d3ee" />
                        <stop offset="50%" stopColor="#38bdf8" />
                        <stop offset="100%" stopColor="#a855f7" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M18 2C19.6 11.4 24.6 16.4 34 18C24.6 19.6 19.6 24.6 18 34C16.4 24.6 11.4 19.6 2 18C11.4 16.4 16.4 11.4 18 2Z"
                      fill="url(#astra-footer-logo)"
                    />
                  </svg>
                  <span className="font-display text-[20px] font-bold tracking-[-0.02em] text-white">
                    L<span className="text-[#38bdf8]">&amp;</span>P
                  </span>
                </a>

                <p className="mt-3 text-xs font-semibold tracking-wide text-cyan-300">
                  {copy.footer.fullName}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-200">{copy.footer.tagline}</p>

                <p className="mt-3 max-w-[300px] text-[14px] leading-[1.65] text-slate-300">
                  {copy.footer.description}
                </p>
              </div>

              {/* Column 2: Navigation */}
              <div>
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-white">
                  {copy.footer.quickLinksHeading}
                </h2>
                <ul className="mt-4 space-y-3 text-[14px]">
                  {copy.footer.quickLinks.map((item) => (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(item.page, undefined, item.sectionId);
                        }}
                        className="text-slate-300 transition-colors duration-150 hover:text-cyan-300"
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 3: Three Core Services */}
              <div>
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-white">
                  {copy.footer.capabilitiesHeading}
                </h2>
                <ul className="mt-4 space-y-3 text-[14px]">
                  {copy.footer.capabilityLinks.map((item) => (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.page, item.category, item.sectionId)}
                        className="cursor-pointer text-left text-slate-300 transition-colors duration-150 hover:text-cyan-300"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 4: Connect & Policies (No fabricated contacts/social handles) */}
              <div>
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-white">
                  {copy.footer.contactHeading}
                </h2>
                <ul className="mt-4 space-y-4 text-[14px] text-slate-300">
                  <li className="flex items-start gap-3">
                    <Layers
                      className="mt-0.5 h-4.5 w-4.5 shrink-0 text-purple-400 drop-shadow-[0_0_8px_rgba(168,85,247,0.75)]"
                      aria-hidden="true"
                    />
                    <span className="leading-[1.5]">
                      {copy.footer.addressLine1}
                      <br />
                      {copy.footer.addressLine2}
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <MessageSquare
                      className="h-4.5 w-4.5 shrink-0 text-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.75)]"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => onNavigate('contact')}
                      className="cursor-pointer text-left transition-colors duration-150 hover:text-cyan-300"
                    >
                      {copy.footer.contactPortalLink}
                    </button>
                  </li>
                  <li className="flex items-center gap-3">
                    <Globe
                      className="h-4.5 w-4.5 shrink-0 text-purple-400 drop-shadow-[0_0_8px_rgba(168,85,247,0.75)]"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => onNavigate('contact')}
                      className="cursor-pointer text-left transition-colors duration-150 hover:text-cyan-300"
                    >
                      {copy.contactPage.trackedTitle}
                    </button>
                  </li>
                  <li className="flex items-center gap-3">
                    <ShieldCheck
                      className="h-4.5 w-4.5 shrink-0 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.65)]"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveDoc('privacy')}
                      className="cursor-pointer text-left transition-colors duration-150 hover:text-cyan-300"
                    >
                      {copy.footer.privacy}
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            {/* Bottom Copyright & Legal Bar */}
            <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-7 text-[13px] text-slate-400 sm:flex-row sm:items-center">
              <p>{copy.footer.copyright}</p>

              <nav
                className="flex flex-wrap items-center gap-x-7 gap-y-2"
                aria-label={copy.footer.legalNavAria}
              >
                <button
                  type="button"
                  onClick={() => setActiveDoc('terms')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  {copy.footer.terms}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDoc('privacy')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  {copy.footer.privacy}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDoc('cookies')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  {copy.footer.cookies}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDoc('sitemap')}
                  className="cursor-pointer text-slate-300 transition-colors hover:text-white"
                >
                  {copy.footer.sitemap}
                </button>
              </nav>
            </div>
          </div>
        </FadeInSection>
      </footer>

      {/* Footer Info / Legal & Sitemap Modal */}
      {activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDoc(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-doc-title"
            className="astra-fade-in-up relative w-full max-w-lg rounded-2xl border border-sky-400/40 bg-[#071124]/95 p-6 text-white shadow-[0_0_50px_rgba(56,189,248,0.24)] backdrop-blur-xl sm:p-7"
          >
            <button
              type="button"
              onClick={() => setActiveDoc(null)}
              aria-label={copy.footer.closeDialog}
              className="absolute top-4 right-4 cursor-pointer rounded-full p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {activeDoc === 'sitemap' ? (
              <div>
                <p className="text-xs font-semibold text-cyan-300">{copy.footer.sitemapKicker}</p>
                <h2 id="footer-doc-title" className="mt-1 font-display text-2xl font-bold text-white">
                  {copy.footer.sitemap}
                </h2>
                <p className="mt-2 text-sm text-slate-300">{copy.footer.sitemapDesc}</p>
                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {copy.footer.quickLinks.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setActiveDoc(null);
                        onNavigate(item.page, undefined, item.sectionId);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-left text-sm font-medium text-white transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/10"
                    >
                      <span>{item.label}</span>
                      <ArrowRight className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-semibold text-cyan-300">
                  {copy.footer.legalDocs[activeDoc].updated}
                </p>
                <h2 id="footer-doc-title" className="mt-1 font-display text-2xl font-bold text-white">
                  {copy.footer.legalDocs[activeDoc].title}
                </h2>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-200">
                  {copy.footer.legalDocs[activeDoc].points.map((point) => (
                    <li
                      key={point}
                      className="rounded-xl border border-white/10 bg-black/35 px-4 py-3"
                    >
                      {point}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  className="astra-btn-gradient mt-6 cursor-pointer rounded-full px-6 py-2.5 text-sm font-medium text-white"
                >
                  {copy.footer.done}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
