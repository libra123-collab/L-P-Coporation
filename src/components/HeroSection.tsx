import { useState } from 'react';
import { ArrowRight, Compass, Shield, Sparkles, Zap } from 'lucide-react';
import type { FeatureCardItem } from '../utils/heroData';
import { getLocalizedCreatorAvatars, getLocalizedFeatureCards } from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import { FadeInMount } from './MotionPrimitives';

interface HeroSectionProps {
  onStartExploring: () => void;
  onExploreServices: () => void;
  onSelectFeature: (feature: FeatureCardItem) => void;
}

function FeatureIconBox({ feature }: { feature: FeatureCardItem }) {
  if (feature.id === 'productivity') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#0ea5e9] shadow-[0_0_20px_rgba(37,99,235,0.65)]">
        <Zap className="h-5 w-5 fill-white text-white" aria-hidden="true" />
      </div>
    );
  }
  if (feature.id === 'creative') {
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#a855f7] shadow-[0_0_20px_rgba(147,51,234,0.65)]">
        <Sparkles className="h-5 w-5 fill-white text-white" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#06b6d4] to-[#22d3ee] shadow-[0_0_20px_rgba(6,182,212,0.6)]">
      <Shield className="h-5 w-5 fill-white text-white" aria-hidden="true" />
    </div>
  );
}

function getCardStyleClasses(theme: FeatureCardItem['accentTheme']) {
  if (theme === 'blue') {
    return 'border-sky-400/55 bg-[linear-gradient(125deg,rgba(14,42,88,0.72)_0%,rgba(8,22,48,0.86)_65%,rgba(12,34,70,0.72)_100%)] shadow-[0_10px_35px_rgba(14,165,233,0.18),inset_0_1px_0_rgba(255,255,255,0.16)] hover:border-sky-300/85 hover:shadow-[0_12px_40px_rgba(56,189,248,0.28)]';
  }
  if (theme === 'purple') {
    return 'border-purple-400/50 bg-[linear-gradient(125deg,rgba(46,24,92,0.72)_0%,rgba(16,18,46,0.88)_65%,rgba(18,38,72,0.72)_100%)] shadow-[0_10px_35px_rgba(147,51,234,0.2),inset_0_1px_0_rgba(255,255,255,0.15)] hover:border-purple-300/85 hover:shadow-[0_12px_40px_rgba(168,85,247,0.3)]';
  }
  return 'border-cyan-400/50 bg-[linear-gradient(125deg,rgba(12,48,72,0.72)_0%,rgba(8,22,44,0.88)_65%,rgba(12,36,68,0.72)_100%)] shadow-[0_10px_35px_rgba(34,211,238,0.16),inset_0_1px_0_rgba(255,255,255,0.15)] hover:border-cyan-300/85 hover:shadow-[0_12px_40px_rgba(34,211,238,0.28)]';
}

export function HeroSection({
  onStartExploring,
  onExploreServices,
  onSelectFeature,
}: HeroSectionProps) {
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const { language, copy } = useLanguage();
  const featureCards = getLocalizedFeatureCards(language);
  const creatorAvatars = getLocalizedCreatorAvatars(language);

  return (
    <section
      id="home"
      className="relative min-h-[calc(100vh-84px)] overflow-hidden bg-transparent"
      aria-labelledby="hero-heading"
    >
      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-84px)] max-w-[1220px] flex-col justify-between px-6 pt-10 pb-8 lg:px-10 lg:pt-14 lg:pb-10">
        {/* Main Two-Column Hero Content */}
        <div className="flex flex-1 flex-col justify-center gap-12 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          {/* Left Column */}
          <FadeInMount delay={0.04} className="max-w-[650px]">
            {/* Top Kicker Pill */}
            <div className="inline-flex items-center gap-2.5 rounded-full border border-sky-400/55 bg-[#07162d]/85 px-4 py-1.5 text-[13px] font-medium text-slate-100 shadow-[0_0_22px_rgba(56,189,248,0.25),inset_0_1px_0_rgba(255,255,255,0.16)]">
              <svg
                viewBox="0 0 20 20"
                className="h-3.5 w-3.5 fill-white text-white"
                aria-hidden="true"
              >
                <path d="M10 1.5l2.47 5.26 5.78.73-4.25 4.02 1.09 5.74L10 14.44l-5.09 2.81 1.09-5.74L1.75 7.49l5.78-.73L10 1.5z" />
              </svg>
              <span className="whitespace-nowrap">{copy.hero.kicker}</span>
            </div>

            {/* Display Headline */}
            <h1
              id="hero-heading"
              className="mt-6 font-display text-[36px] leading-[1.12] font-bold tracking-[-0.025em] text-white sm:text-[46px] lg:text-[50px]"
            >
              <span className="[text-shadow:0_2px_16px_rgba(0,0,0,0.85),0_1px_3px_rgba(0,0,0,0.9)]">
                {copy.hero.headlinePrefix}{' '}
              </span>
              <span className="relative inline-block pr-1">
                <span className="astra-ai-text">{copy.hero.headlineAi}</span>
                <svg
                  viewBox="0 0 24 24"
                  className="pointer-events-none absolute -top-0.5 -right-1 h-3 w-3 text-cyan-100 drop-shadow-[0_0_8px_rgba(34,211,238,1)]"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8L12 1Z"
                  />
                </svg>
                <svg
                  viewBox="0 0 24 24"
                  className="pointer-events-none absolute top-3 -right-2.5 h-2 w-2 text-sky-200 opacity-85 drop-shadow-[0_0_6px_rgba(56,189,248,0.95)]"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8L12 1Z"
                  />
                </svg>
              </span>
              <span className="astra-brighter-text mt-1 block">{copy.hero.headlineMiddle}</span>
              <span className="mt-1 block text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.85),0_1px_3px_rgba(0,0,0,0.9)]">
                {copy.hero.headlineEnd}
              </span>
            </h1>

            {/* Description Copy */}
            <p className="mt-5 max-w-[520px] text-[15.5px] leading-[1.6] text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.95),0_1px_3px_rgba(0,0,0,0.95)] sm:text-[16.5px]">
              {copy.hero.description}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onStartExploring}
                className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-full px-7 py-3.5 text-[14.5px] font-medium text-white transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
              >
                <span>{copy.hero.startExploring}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onExploreServices}
                className="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-full border border-sky-400/35 bg-[#091324]/90 px-6 py-3.5 text-[14.5px] font-medium text-white shadow-[0_0_20px_rgba(14,165,233,0.14),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-150 hover:border-sky-300/70 hover:bg-[#0e1d36] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
              >
                <Compass className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                <span>{copy.hero.watchVideo}</span>
              </button>
            </div>
          </FadeInMount>

          {/* Right Column: 3 Aligned Glass Feature Cards */}
          <div
            className="flex w-full max-w-[336px] flex-col gap-5 lg:mr-6 lg:mt-4"
            aria-label={copy.hero.capabilitiesAria}
          >
            {featureCards.map((card, index) => (
              <button
                key={card.id}
                type="button"
                aria-label={`${card.title}: ${card.subtitle}`}
                onClick={() => onSelectFeature(card)}
                style={{ animationDelay: `${0.1 + index * 0.08}s` }}
                className={`astra-fade-in-right group flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-left backdrop-blur-xl transition-all duration-200 hover:-translate-x-1 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 ${getCardStyleClasses(
                  card.accentTheme,
                )}`}
              >
                <div className="flex items-center gap-4">
                  <FeatureIconBox feature={card} />
                  <div>
                    <h2 className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-white">
                      {card.title}
                    </h2>
                    <p className="mt-0.5 text-[12px] text-slate-300/90">{card.subtitle}</p>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-white/90 transition-transform duration-150 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Bar inside Hero: Trust Card */}
        <FadeInMount delay={0.26} className="mt-10 flex flex-wrap items-end justify-between gap-6 lg:mt-10">
          <div className="flex w-full flex-wrap items-center gap-4 rounded-2xl border border-sky-400/50 bg-[linear-gradient(120deg,rgba(14,42,84,0.68)_0%,rgba(8,22,48,0.85)_55%,rgba(12,34,68,0.68)_100%)] px-6 py-4 shadow-[0_0_32px_rgba(14,165,233,0.18),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md sm:w-auto sm:flex-nowrap sm:gap-5">
            <div className="shrink-0 font-display text-[16px] leading-[1.25] font-bold text-white">
              {copy.hero.trustLine1}
              <br />
              {copy.hero.trustLine2}
            </div>

            <div className="hidden h-10 w-px shrink-0 bg-white/15 sm:block" aria-hidden="true" />

            <div className="flex shrink-0 items-center -space-x-2.5" aria-label={copy.hero.avatarsAria}>
              {creatorAvatars.map((avatar) => (
                <div
                  key={avatar.id}
                  className="relative h-10 w-10 overflow-hidden rounded-full bg-slate-800 ring-2 ring-white/90"
                >
                  {!failedAvatars[avatar.id] ? (
                    <img
                      src={avatar.src}
                      alt={`${avatar.name}, ${avatar.role}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedAvatars((prev) => ({ ...prev, [avatar.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-500 to-violet-600 text-xs font-semibold text-white">
                      {avatar.initials}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden h-10 w-px shrink-0 bg-white/15 sm:block" aria-hidden="true" />

            <p className="text-[13.5px] leading-[1.4] text-slate-200">
              {copy.hero.trustDescLine1}{' '}
              <br />
              {copy.hero.trustDescLine2}
            </p>
          </div>
        </FadeInMount>
      </div>
    </section>
  );
}
