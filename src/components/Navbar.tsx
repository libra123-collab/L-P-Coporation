import { useState } from 'react';
import { ArrowRight, Globe, LogIn, Menu, X } from 'lucide-react';
import { PageId } from '../utils/heroData';
import { getLocalizedNavItems } from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';

interface NavbarProps {
  activePage: PageId;
  activeSectionId?: string | null;
  onNavigate: (page: PageId, sectionId?: string) => void;
  onSignIn: () => void;
  onGetStarted: () => void;
}

export function Navbar({
  activePage,
  activeSectionId = null,
  onNavigate,
  onSignIn,
  onGetStarted,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { language, setLanguage, toggleLanguage, copy } = useLanguage();
  const navItems = getLocalizedNavItems(language);

  const handleLinkClick = (page: PageId, sectionId?: string) => {
    onNavigate(page, sectionId);
    setMobileMenuOpen(false);
  };

  return (
    <header className="relative z-30 w-full bg-transparent">
      <div className="mx-auto flex h-[84px] max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 lg:gap-5 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('home');
          }}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg [text-shadow:0_2px_10px_rgba(0,0,0,0.85)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 sm:gap-2.5"
          aria-label={copy.nav.brandAria}
        >
          <svg
            viewBox="0 0 36 36"
            className="h-7 w-7 drop-shadow-[0_0_14px_rgba(56,189,248,0.65)] sm:h-8 sm:w-8"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="astra-logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <path
              d="M18 2C19.6 11.4 24.6 16.4 34 18C24.6 19.6 19.6 24.6 18 34C16.4 24.6 11.4 19.6 2 18C11.4 16.4 16.4 11.4 18 2Z"
              fill="url(#astra-logo-grad)"
            />
          </svg>
          <span className="font-display text-[19px] font-bold tracking-[-0.02em] text-white sm:text-[21px]">
            L<span className="text-[#38bdf8]">&amp;</span>P
          </span>
        </a>

        {/* Zone 2: Primary Navigation Links */}
        <nav
          className="hidden items-center gap-3.5 lg:flex xl:gap-5"
          aria-label={copy.nav.mainNavAria}
        >
          {navItems.map((item) => {
            const isActive = item.sectionId
              ? activePage === 'home' && activeSectionId === item.sectionId
              : activePage === item.id && (item.id !== 'home' || !activeSectionId);
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.id, item.sectionId);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative shrink-0 whitespace-nowrap py-2 text-[13px] font-medium [text-shadow:0_2px_10px_rgba(0,0,0,0.9)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 xl:text-[13.5px] ${
                  isActive ? 'text-white' : 'text-slate-100/90 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="astra-fade-in absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-400 shadow-[0_0_10px_rgba(56,189,248,0.95)]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher & Auth Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {/* Desktop / Tablet segmented EN | VI toggle */}
          <div
            role="group"
            aria-label={copy.nav.languageGroupAria}
            data-testid="navbar-language-toggle"
            className="hidden shrink-0 items-center rounded-full border border-white/15 bg-[#071326]/80 p-0.5 backdrop-blur-md sm:inline-flex"
          >
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              aria-label={copy.nav.switchToEnAria}
              className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                language === 'en'
                  ? 'bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('vi')}
              aria-pressed={language === 'vi'}
              aria-label={copy.nav.switchToViAria}
              className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                language === 'vi'
                  ? 'bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(34,211,238,0.28)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              VI
            </button>
          </div>

          {/* Mobile compact language toggle */}
          <button
            type="button"
            onClick={toggleLanguage}
            data-testid="navbar-language-toggle-mobile"
            aria-label={language === 'vi' ? copy.nav.switchToEnAria : copy.nav.switchToViAria}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-[#071326]/80 px-2.5 text-xs font-semibold whitespace-nowrap text-white backdrop-blur-md transition-colors hover:border-cyan-400/50 focus-visible:outline-2 focus-visible:outline-cyan-400 sm:hidden"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>{language.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={onSignIn}
            className="hidden h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-[#071326]/80 px-3.5 text-[13px] font-medium text-slate-100 backdrop-blur-md transition-colors duration-150 hover:border-cyan-400/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:inline-flex"
          >
            <LogIn className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span>{copy.nav.signIn}</span>
          </button>

          <button
            type="button"
            onClick={onGetStarted}
            className="astra-btn-gradient inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-medium text-white transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300 sm:px-4 sm:text-[13px] xl:px-5 xl:py-2"
          >
            <span>{copy.nav.getStarted}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/45 text-slate-200 backdrop-blur-md transition-colors hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-cyan-400 lg:hidden"
            aria-label={mobileMenuOpen ? copy.nav.closeMenu : copy.nav.openMenu}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Subtle hairline divider */}
      <div
        aria-hidden="true"
        className="mx-auto h-px max-w-[1320px] bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />

      {/* Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label={copy.nav.mobileNavAria}
          className="border-b border-white/10 bg-[#050a14]/95 px-6 py-4 backdrop-blur-xl lg:hidden"
        >
          <div className="flex flex-col gap-2">
            {navItems.map((item) => {
              const isActive = item.sectionId
                ? activePage === 'home' && activeSectionId === item.sectionId
                : activePage === item.id && (item.id !== 'home' || !activeSectionId);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.id, item.sectionId);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-sky-500/15 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="h-1.5 w-6 rounded-full bg-cyan-400" />}
                </a>
              );
            })}

            <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3 sm:hidden">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-sm font-medium text-white hover:bg-white/10"
              >
                <LogIn className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                <span>{copy.nav.signIn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onGetStarted();
                }}
                className="astra-btn-gradient flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-white"
              >
                <span>{copy.nav.getStarted}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-xs font-medium text-slate-400">
                {copy.nav.languageGroupAria}
              </span>
              <div className="inline-flex items-center rounded-full border border-white/15 bg-black/45 p-0.5">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  aria-pressed={language === 'en'}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                    language === 'en' ? 'bg-cyan-500/25 text-white' : 'text-slate-300'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('vi')}
                  aria-pressed={language === 'vi'}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                    language === 'vi' ? 'bg-cyan-500/25 text-white' : 'text-slate-300'
                  }`}
                >
                  Tiếng Việt
                </button>
              </div>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
