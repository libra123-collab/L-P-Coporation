import { useState } from 'react';
import { ArrowRight, CheckCircle2, Command, Cpu, Lock, Shield, Sparkles, Zap } from 'lucide-react';
import { FeatureCardItem, PageId } from '../../utils/heroData';
import { getLocalizedFeatureCards, getLocalizedFeaturesMatrix } from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import { FadeInMount, FadeInSection } from '../MotionPrimitives';

interface FeaturesPageProps {
  onStartExploring: (category?: FeatureCardItem['id']) => void;
  onNavigate: (page: PageId) => void;
}

const ICON_BY_ID: Record<FeatureCardItem['id'], typeof Zap> = {
  productivity: Zap,
  creative: Sparkles,
  security: Shield,
};

const HIGHLIGHT_ICONS = [
  { Icon: Cpu, colorClass: 'text-sky-400' },
  { Icon: Sparkles, colorClass: 'text-purple-400' },
  { Icon: Lock, colorClass: 'text-cyan-400' },
];

export function FeaturesPage({ onStartExploring, onNavigate }: FeaturesPageProps) {
  const [selectedId, setSelectedId] = useState<FeatureCardItem['id']>('productivity');
  const { language, copy } = useLanguage();

  const featureCards = getLocalizedFeatureCards(language);
  const capabilityMatrix = getLocalizedFeaturesMatrix(language);

  const activeCard = featureCards.find((c) => c.id === selectedId) ?? featureCards[0];
  const activeDetail = capabilityMatrix.find((m) => m.id === selectedId) ?? capabilityMatrix[0];
  const ActiveIcon = ICON_BY_ID[activeDetail.id];

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-12 lg:px-10 lg:py-16">
      <FadeInMount>
        <div className="max-w-3xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
          <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
            {copy.featuresPage.badge}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {copy.featuresPage.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white">{copy.featuresPage.subtitle}</p>
        </div>
      </FadeInMount>

      {/* Interactive Feature Deep-Dive Switcher */}
      <FadeInMount delay={0.08} className="mt-10">
        <div className="flex flex-wrap gap-3" role="tablist" aria-label={copy.featuresPage.tablistAria}>
          {featureCards.map((card) => {
            const active = selectedId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(card.id)}
                className={`cursor-pointer rounded-full border px-5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_20px_rgba(34,211,238,0.28)]'
                    : 'border-white/15 bg-[#060c18]/80 text-slate-200 backdrop-blur-md hover:border-white/30'
                }`}
              >
                {card.title}
              </button>
            );
          })}
        </div>

        <div
          key={selectedId}
          className="astra-fade-in-up mt-6 grid gap-8 rounded-2xl border border-sky-400/40 bg-[#060e1f]/88 p-7 backdrop-blur-xl lg:grid-cols-12 lg:p-9"
        >
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <ActiveIcon className="h-4 w-4" aria-hidden="true" />
              <span>{activeCard.title}</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              {activeDetail.headline}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{activeCard.description}</p>

            <ul className="mt-6 space-y-3">
              {activeCard.highlights.map((highlight) => (
                <li key={highlight} className="flex items-start gap-2.5 text-sm text-white">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onStartExploring(selectedId)}
                className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 rounded-full px-6 py-3 text-sm font-medium text-white"
              >
                <span>
                  {copy.featuresPage.tryPrefix} {activeCard.title}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="cursor-pointer rounded-full border border-white/20 px-5 py-3 text-sm font-medium text-slate-100 hover:bg-white/10"
              >
                {copy.featuresPage.seeServices}
              </button>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-white/10 bg-black/45 p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Command className="h-4 w-4" aria-hidden="true" />
                <span>{copy.featuresPage.workflowStages}</span>
              </div>
              <div className="mt-4 space-y-3">
                {activeDetail.shortcuts.map((shortcut) => (
                  <div
                    key={shortcut.keys}
                    className="flex items-center justify-between gap-3 border-b border-white/10 pb-2.5 last:border-none last:pb-0"
                  >
                    <span className="text-xs text-slate-200">{shortcut.action}</span>
                    <kbd className="shrink-0 rounded-md border border-white/20 bg-white/10 px-2 py-1 font-mono text-[11px] text-cyan-200">
                      {shortcut.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/45 p-5">
              <div className="text-xs font-semibold text-slate-300">
                {copy.featuresPage.implementedControls}
              </div>
              <ul className="mt-3 space-y-2 text-xs text-slate-200">
                {activeDetail.metrics.map((metric) => (
                  <li key={metric} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
                    <span>{metric}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </FadeInMount>

      {/* Architectural Highlights Grid */}
      <FadeInSection className="mt-14">
        <div className="grid gap-6 md:grid-cols-3">
          {copy.featuresPage.highlights.map((item, idx) => {
            const { Icon, colorClass } = HIGHLIGHT_ICONS[idx] ?? HIGHLIGHT_ICONS[0];
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md"
              >
                <Icon className={`h-6 w-6 ${colorClass}`} aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">{item.description}</p>
              </div>
            );
          })}
        </div>
      </FadeInSection>
    </div>
  );
}
