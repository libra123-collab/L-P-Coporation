import { useState } from 'react';
import { ArrowRight, Check, CheckCircle2 } from 'lucide-react';
import { PageId, computeTierPrice } from '../../utils/heroData';
import { getLocalizedPricingTiers, getLocalizedServiceOfferings } from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import { FadeInMount, FadeInSection } from '../MotionPrimitives';

interface ServicesPageProps {
  onGetStarted: () => void;
  onNavigate: (page: PageId) => void;
}

export function ServicesPage({ onGetStarted, onNavigate }: ServicesPageProps) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');
  const { language, copy } = useLanguage();

  const serviceOfferings = getLocalizedServiceOfferings(language);
  const pricingTiers = getLocalizedPricingTiers(language);

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-12 lg:px-10 lg:py-16">
      <FadeInMount>
        <div className="max-w-3xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
          <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
            {copy.servicesPage.badge}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {copy.servicesPage.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white">{copy.servicesPage.subtitle}</p>
        </div>
      </FadeInMount>

      {/* Numbered Services Section */}
      <section className="mt-12 grid gap-6 md:grid-cols-3">
        {serviceOfferings.map((service, idx) => (
          <FadeInMount key={service.number} delay={0.05 + idx * 0.07}>
            <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md transition-transform duration-200 hover:-translate-y-1">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-cyan-300">
                  <span className="tabular-nums">
                    {service.number}. {copy.servicesPage.serviceLabel}
                  </span>
                  <span className="text-slate-300">{service.turnaround}</span>
                </div>
                <h2 className="mt-3 font-display text-xl font-bold text-white">{service.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">{service.summary}</p>

                <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-200">
                  {service.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="mt-6 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan-200"
              >
                <span>{copy.servicesPage.requestScope}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </FadeInMount>
        ))}
      </section>

      {/* Configurable Service Groups & Engagement Models */}
      <section className="mt-16">
        <FadeInSection>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="[text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
              <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
                {copy.servicesPage.groupsBadge}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-white">
                {copy.servicesPage.groupsHeading}
              </h2>
            </div>

            <div
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#060c18]/85 p-1 backdrop-blur-md"
              role="group"
              aria-label={copy.servicesPage.cadenceAria}
            >
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                  billing === 'monthly'
                    ? 'bg-sky-500/30 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {copy.servicesPage.perMilestone}
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                  billing === 'annual'
                    ? 'bg-sky-500/30 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {copy.servicesPage.scopedRetainer}
              </button>
            </div>
          </div>
        </FadeInSection>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {pricingTiers.map((tier, idx) => {
            const displayPrice = computeTierPrice(tier.monthlyPrice, billing);
            const isCustom = tier.monthlyPrice === null;
            return (
              <FadeInSection key={tier.id} delay={idx * 0.08}>
                <div
                  className={`flex h-full flex-col justify-between rounded-2xl border p-7 backdrop-blur-md ${
                    tier.featured
                      ? 'border-sky-400/60 bg-[linear-gradient(135deg,rgba(14,42,84,0.8),rgba(10,18,38,0.92))] shadow-[0_0_32px_rgba(56,189,248,0.2)]'
                      : 'border-white/15 bg-[#060c18]/85'
                  }`}
                >
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">{tier.name}</h3>
                    <p className="mt-1 text-xs text-slate-300">{tier.tagline}</p>

                    <div className="mt-5 flex items-baseline gap-1.5 font-display text-2xl font-bold text-white tabular-nums">
                      <span>
                        {tier.monthlyPrice === 0
                          ? copy.servicesPage.catalogScope
                          : isCustom
                            ? copy.servicesPage.policyCustomQuote
                            : `${copy.servicesPage.sampleRefPrefix} (${displayPrice})`}
                      </span>
                    </div>

                    <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={isCustom ? () => onNavigate('contact') : onGetStarted}
                    className={`mt-7 w-full cursor-pointer rounded-full px-5 py-3 text-sm font-medium text-white transition-transform hover:scale-[1.02] ${
                      tier.featured
                        ? 'astra-btn-gradient'
                        : 'border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25'
                    }`}
                  >
                    {tier.ctaLabel}
                  </button>
                </div>
              </FadeInSection>
            );
          })}
        </div>
      </section>
    </div>
  );
}
