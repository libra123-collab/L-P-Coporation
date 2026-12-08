import { ArrowRight } from 'lucide-react';
import { PageId } from '../../utils/heroData';
import {
  getLocalizedCompanyMilestones,
  getLocalizedCompanyPrinciples,
  getLocalizedCreatorAvatars,
  getLocalizedImpactMetrics,
} from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import { FadeInMount, FadeInSection } from '../MotionPrimitives';

interface AboutPageProps {
  onStartExploring: () => void;
  onNavigate: (page: PageId) => void;
}

export function AboutPage({ onStartExploring, onNavigate }: AboutPageProps) {
  const { language, copy } = useLanguage();
  const impactMetrics = getLocalizedImpactMetrics(language);
  const companyPrinciples = getLocalizedCompanyPrinciples(language);
  const creatorAvatars = getLocalizedCreatorAvatars(language);
  const companyMilestones = getLocalizedCompanyMilestones(language);

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-12 lg:px-10 lg:py-16">
      <FadeInMount>
        <div className="max-w-3xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
          <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
            {copy.aboutPage.badge}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {copy.aboutPage.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white">{copy.aboutPage.subtitle}</p>
        </div>
      </FadeInMount>

      {/* Metrics Summary */}
      <FadeInMount delay={0.08} className="mt-10">
        <div className="grid gap-4 rounded-2xl border border-sky-400/40 bg-[#060e1f]/85 p-6 backdrop-blur-md sm:grid-cols-2 lg:grid-cols-4">
          {impactMetrics.map((metric) => (
            <div key={metric.label} className="px-2 py-1">
              <div className="font-display text-3xl font-bold text-white tabular-nums">
                {metric.value}
              </div>
              <div className="mt-1 text-xs font-medium text-cyan-300">{metric.label}</div>
            </div>
          ))}
        </div>
      </FadeInMount>

      {/* Core Principles */}
      <section className="mt-16">
        <FadeInSection>
          <h2 className="font-display text-2xl font-bold text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.85)] sm:text-3xl">
            {copy.aboutPage.principlesHeading}
          </h2>
        </FadeInSection>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {companyPrinciples.map((principle, idx) => (
            <FadeInSection key={principle.number} delay={idx * 0.08}>
              <div className="h-full rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md">
                <div className="font-display text-sm font-bold text-cyan-400 tabular-nums">
                  {principle.number}.
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-white">
                  {principle.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">
                  {principle.description}
                </p>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* Leadership & Community Voices */}
      <section className="mt-16">
        <FadeInSection>
          <h2 className="font-display text-2xl font-bold text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.85)] sm:text-3xl">
            {copy.aboutPage.teamHeading}
          </h2>
        </FadeInSection>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {creatorAvatars.map((member, idx) => (
            <FadeInSection key={member.id} delay={idx * 0.07}>
              <div className="rounded-2xl border border-white/15 bg-[#060c18]/80 p-5 text-center backdrop-blur-md">
                <img
                  src={member.src}
                  alt={`${member.name}, ${member.role}`}
                  referrerPolicy="no-referrer"
                  className="mx-auto h-20 w-20 rounded-full object-cover ring-2 ring-cyan-400/60"
                />
                <h3 className="mt-4 font-display text-base font-semibold text-white">
                  {member.name}
                </h3>
                <p className="mt-1 text-xs text-cyan-300">{member.role}</p>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* Milestones */}
      <section className="mt-16">
        <FadeInSection>
          <h2 className="font-display text-2xl font-bold text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.85)] sm:text-3xl">
            {copy.aboutPage.milestonesHeading}
          </h2>
        </FadeInSection>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {companyMilestones.map((milestone, idx) => (
            <FadeInSection key={milestone.year} delay={idx * 0.08}>
              <div className="h-full rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md">
                <span className="font-display text-lg font-bold text-cyan-300 tabular-nums">
                  {milestone.year}
                </span>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  {milestone.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">{milestone.detail}</p>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      <FadeInSection className="mt-14">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-sky-400/45 bg-[linear-gradient(125deg,rgba(14,42,84,0.82),rgba(8,18,38,0.9))] p-7 backdrop-blur-md">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              {copy.aboutPage.ctaHeading}
            </h2>
            <p className="mt-1 text-sm text-slate-200">{copy.aboutPage.ctaSubtitle}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onStartExploring}
              className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 rounded-full px-6 py-3 text-sm font-medium text-white"
            >
              <span>{copy.aboutPage.startExploring}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="cursor-pointer rounded-full border border-white/20 px-6 py-3 text-sm font-medium text-white hover:bg-white/10"
            >
              {copy.aboutPage.contactUs}
            </button>
          </div>
        </div>
      </FadeInSection>
    </div>
  );
}
