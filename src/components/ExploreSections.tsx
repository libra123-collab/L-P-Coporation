import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Coins,
  Compass,
  DraftingCompass,
  FileCheck2,
  FolderKanban,
  Globe,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  Layers,
  Monitor,
  MonitorSmartphone,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';
import type { FeatureCardItem, PageId, UserRoleCode } from '../utils/heroData';
import {
  type HomeFeatureBannerItem,
  getLocalizedFeatureCards,
  getLocalizedHomeAboutAudiences,
  getLocalizedHomeBrandValues,
  getLocalizedHomeFeatureBanner,
  getLocalizedHomePlatformFeatures,
  getLocalizedHomePlatforms,
  getLocalizedHomeRoleEcosystem,
  getLocalizedHomeSecurityControls,
  getLocalizedHomeServices,
  getLocalizedHowItWorksSteps,
} from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import { FadeInSection } from './MotionPrimitives';

interface ExploreSectionsProps {
  onStartExploring: (category?: FeatureCardItem['id']) => void;
  onNavigate: (page: PageId, sectionId?: string) => void;
  onGetStarted: () => void;
}

function FeatureBannerIcon({ id }: { id: HomeFeatureBannerItem['id'] }) {
  if (id === 'design-support') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/15 shadow-[0_0_14px_rgba(168,85,247,0.22)]">
        <DraftingCompass className="h-4.5 w-4.5 text-purple-300" aria-hidden="true" />
      </div>
    );
  }
  if (id === 'project-management') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/15 shadow-[0_0_14px_rgba(56,189,248,0.22)]">
        <Workflow className="h-4.5 w-4.5 text-sky-300" aria-hidden="true" />
      </div>
    );
  }
  if (id === 'document-security') {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 shadow-[0_0_14px_rgba(34,211,238,0.22)]">
        <ShieldCheck className="h-4.5 w-4.5 text-cyan-300" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/15 shadow-[0_0_14px_rgba(99,102,241,0.22)]">
      <MonitorSmartphone className="h-4.5 w-4.5 text-cyan-200" aria-hidden="true" />
    </div>
  );
}

function BrandValueIcon({ id }: { id: string }) {
  if (id === 'opportunity') {
    return <Compass className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  }
  if (id === 'empowerment') {
    return <Zap className="h-5 w-5 text-purple-300" aria-hidden="true" />;
  }
  return <TrendingUp className="h-5 w-5 text-sky-300" aria-hidden="true" />;
}

function AudienceIcon({ id }: { id: string }) {
  if (id === 'students') {
    return <GraduationCap className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  }
  if (id === 'individuals') {
    return <Sparkles className="h-5 w-5 text-purple-300" aria-hidden="true" />;
  }
  return <Briefcase className="h-5 w-5 text-sky-300" aria-hidden="true" />;
}

function ServiceIcon({ index }: { index: number }) {
  if (index === 0) return <Sparkles className="h-5 w-5 text-purple-300" aria-hidden="true" />;
  if (index === 1) return <FolderKanban className="h-5 w-5 text-sky-300" aria-hidden="true" />;
  return <ShieldCheck className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
}

function PlatformFeatureIcon({ id }: { id: string }) {
  if (id === 'project-management') {
    return <Layers className="h-4.5 w-4.5 text-sky-300" aria-hidden="true" />;
  }
  if (id === 'financial-management') {
    return <Coins className="h-4.5 w-4.5 text-amber-300" aria-hidden="true" />;
  }
  if (id === 'document-management') {
    return <FileCheck2 className="h-4.5 w-4.5 text-cyan-300" aria-hidden="true" />;
  }
  if (id === 'customer-experience') {
    return <HeartHandshake className="h-4.5 w-4.5 text-purple-300" aria-hidden="true" />;
  }
  return <Globe className="h-4.5 w-4.5 text-emerald-300" aria-hidden="true" />;
}

function SecurityControlIcon({ id }: { id: string }) {
  if (id === 'auth-mfa') return <KeyRound className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  if (id === 'server-rbac') return <Users className="h-5 w-5 text-sky-300" aria-hidden="true" />;
  if (id === 'document-vault') {
    return <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />;
  }
  return <ScrollText className="h-5 w-5 text-purple-300" aria-hidden="true" />;
}

function PlatformDeviceIcon({ id }: { id: string }) {
  if (id === 'web') {
    return <Monitor className="h-5 w-5 text-cyan-300" aria-hidden="true" />;
  }
  return <Smartphone className="h-5 w-5 text-purple-300" aria-hidden="true" />;
}

function getRoleBadgeTone(code: UserRoleCode): string {
  switch (code) {
    case 'AD':
      return 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200';
    case 'ACC':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
    case 'CS':
      return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
    case 'KT':
      return 'border-sky-400/45 bg-sky-500/15 text-sky-200';
    case 'HR':
      return 'border-purple-400/45 bg-purple-500/15 text-purple-200';
    default:
      return 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200';
  }
}

export function ExploreSections({
  onStartExploring,
  onNavigate,
  onGetStarted,
}: ExploreSectionsProps) {
  const { language, copy } = useLanguage();
  const featureBannerItems = getLocalizedHomeFeatureBanner(language);
  const brandValues = getLocalizedHomeBrandValues(language);
  const aboutAudiences = getLocalizedHomeAboutAudiences(language);
  const homeServices = getLocalizedHomeServices(language);
  const platformFeatures = getLocalizedHomePlatformFeatures(language);
  const howItWorksSteps = getLocalizedHowItWorksSteps(language);
  const roleEcosystem = getLocalizedHomeRoleEcosystem(language);
  const securityControls = getLocalizedHomeSecurityControls(language);
  const homePlatforms = getLocalizedHomePlatforms(language);
  // Keep reference to localized feature cards to guarantee compile-time alignment
  const _coreCards = getLocalizedFeatureCards(language);
  void _coreCards;

  return (
    <div className="bg-transparent text-white">
      {/* L&P Core Capabilities Feature Banner */}
      <section
        id="home-feature-banner"
        aria-label={copy.hero.capabilitiesAria}
        className="mx-auto max-w-[1220px] px-6 py-10 lg:px-10"
      >
        <FadeInSection>
          <div className="relative overflow-hidden rounded-2xl border border-sky-400/25 bg-[linear-gradient(125deg,rgba(8,16,34,0.84)_0%,rgba(6,12,24,0.88)_60%,rgba(14,22,48,0.84)_100%)] shadow-[0_12px_40px_rgba(14,165,233,0.12),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-6 left-6 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent"
            />
            <div className="grid grid-cols-1 divide-y divide-white/10 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x lg:divide-white/10">
              {featureBannerItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-start gap-2.5 px-5 py-5 sm:[&:nth-child(-n+2)]:border-b sm:[&:nth-child(-n+2)]:border-white/10 sm:[&:nth-child(odd)]:border-r sm:[&:nth-child(odd)]:border-white/10 lg:px-6 lg:py-5 lg:[&:nth-child(-n+2)]:border-b-0 lg:[&:nth-child(odd)]:border-r-0"
                >
                  <div className="flex items-center gap-3">
                    <FeatureBannerIcon id={item.id} />
                    <h2 className="font-display text-[15.5px] leading-snug font-semibold text-white">
                      {item.title}
                    </h2>
                  </div>
                  <p className="text-[13px] leading-relaxed text-slate-200/90">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </FadeInSection>
      </section>

      {/* 1. About Brand Section: L&P – Lucky & Power & 3 Brand Values */}
      <section
        id="home-about"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
              <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
                {copy.homeSections.aboutBadge}
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {copy.homeSections.aboutHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
                {copy.homeSections.aboutSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/45 bg-[#071326]/85 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-cyan-300"
            >
              <span>{copy.homeSections.learnMoreAbout}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </FadeInSection>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {brandValues.map((value, idx) => (
            <FadeInSection key={value.id} delay={idx * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md transition-transform duration-200 hover:-translate-y-1">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-cyan-300">{value.tag}</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5">
                      <BrandValueIcon id={value.id} />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold text-white">
                    {value.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    {value.description}
                  </p>
                </div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 2. Target Audience Section: Students, Individuals & Startups, Businesses */}
      <section
        id="home-audience"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
            <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
              {copy.homeSections.audienceBadge}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {copy.homeSections.audienceHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
              {copy.homeSections.audienceSubtitle}
            </p>
          </div>
        </FadeInSection>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {aboutAudiences.map((audience, idx) => (
            <FadeInSection key={audience.id} delay={idx * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md transition-transform duration-200 hover:-translate-y-1">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-xs font-bold text-cyan-300 tabular-nums">
                      {audience.number} · {audience.tag}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5">
                      <AudienceIcon id={audience.id} />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold text-white">
                    {audience.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">{audience.summary}</p>
                </div>
                <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                  {audience.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 3. Services Section: Strictly 3 Core Service Groups */}
      <section
        id="home-services"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
              <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
                {copy.homeSections.servicesBadge}
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {copy.homeSections.servicesHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
                {copy.homeSections.servicesSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/45 bg-[#071326]/85 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-cyan-300"
            >
              <span>{copy.homeSections.viewAllServices}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </FadeInSection>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {homeServices.map((service, idx) => (
            <FadeInSection key={service.number} delay={idx * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md transition-transform duration-200 hover:-translate-y-1">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-xs font-bold text-cyan-400">
                      {service.codeLabel}
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5">
                      <ServiceIcon index={idx} />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold text-white">
                    {service.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">{service.tagline}</p>

                  <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                    {service.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onStartExploring(service.category)}
                  className="mt-6 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan-200"
                >
                  <span>{service.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </FadeInSection>
          ))}
        </div>

        {/* Cross-Cutting Customer Care & Coordination Note */}
        <FadeInSection delay={0.18}>
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-400/30 bg-[#061422]/80 px-6 py-4 backdrop-blur-md sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <HeartHandshake
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300"
                aria-hidden="true"
              />
              <p className="text-xs leading-relaxed text-slate-200 sm:text-sm">
                {copy.homeSections.servicesCoordinationNote}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-emerald-300 hover:text-emerald-200"
            >
              <span>{copy.homeSections.contactTeam}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </FadeInSection>
      </section>

      {/* 4. Platform Features Section: 5 Implemented Functional Groups */}
      <section
        id="home-features"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
              <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
                {copy.homeSections.coreBadge}
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {copy.homeSections.coreHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
                {copy.homeSections.coreSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('features')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/45 bg-[#071326]/85 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-cyan-300"
            >
              <span>{copy.homeSections.viewAllFeatures}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </FadeInSection>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-6">
          {platformFeatures.map((feature, idx) => (
            <FadeInSection
              key={feature.id}
              delay={(idx % 3) * 0.05}
              className={idx < 3 ? 'lg:col-span-2' : 'lg:col-span-3'}
            >
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md transition-colors duration-200 hover:border-sky-400/45">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-bold text-cyan-300 tabular-nums">
                      {feature.code} · {feature.groupLabel}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                      <PlatformFeatureIcon id={feature.id} />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold text-white">
                    {feature.title}
                  </h3>

                  <ul className="mt-4 space-y-2 text-xs leading-relaxed text-slate-200">
                    {feature.items.map((item) => (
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

                <div className="mt-5 space-y-1.5 border-t border-white/10 pt-4 text-xs">
                  <p className="text-slate-300">
                    <span className="font-semibold text-cyan-300">
                      {copy.homeSections.benefitLabel}:
                    </span>{' '}
                    {feature.benefit}
                  </p>
                  <p className="text-slate-400">
                    <span className="font-semibold text-slate-200">
                      {copy.homeSections.beneficiaryLabel}:
                    </span>{' '}
                    {feature.audience}
                  </p>
                </div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 5. Workflow Section: 6-Stage End-to-End Pipeline */}
      <section
        id="home-workflow"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
            <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
              {copy.homeSections.workflowBadge}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {copy.homeSections.workflowHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
              {copy.homeSections.workflowSubtitle}
            </p>
          </div>
        </FadeInSection>

        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {howItWorksSteps.map((item, idx) => (
            <FadeInSection key={item.step} delay={(idx % 3) * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md">
                <div>
                  <div className="font-display text-sm font-bold text-cyan-400 tabular-nums">
                    {item.step}.
                  </div>
                  <h3 className="mt-2 font-display text-lg font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">{item.detail}</p>
                </div>
                <div className="mt-5 space-y-1 border-t border-white/10 pt-3.5 text-xs">
                  <div className="text-slate-300">
                    <span className="font-semibold text-cyan-300">
                      {copy.homeSections.workflowOwnerLabel}:
                    </span>{' '}
                    {item.owner}
                  </div>
                  <div className="text-slate-400">
                    <span className="font-semibold text-slate-200">
                      {copy.homeSections.workflowOutputLabel}:
                    </span>{' '}
                    {item.output}
                  </div>
                </div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 6. Operational Ecosystem Section: 6 Connected Roles */}
      <section
        id="home-ecosystem"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
              <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
                {copy.homeSections.ecosystemBadge}
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {copy.homeSections.ecosystemHeading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
                {copy.homeSections.ecosystemSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/45 bg-[#071326]/85 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-cyan-300"
            >
              <span>{copy.nav.signIn}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </FadeInSection>

        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {roleEcosystem.map((role, idx) => (
            <FadeInSection key={role.code} delay={(idx % 3) * 0.06}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/80 p-6 backdrop-blur-md">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 font-display text-xs font-bold ${getRoleBadgeTone(
                        role.code,
                      )}`}
                    >
                      {role.code}
                    </span>
                    <span className="text-xs font-medium text-slate-400">{role.scope}</span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold text-white">
                    {role.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {role.responsibility}
                  </p>
                </div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 7. Security & Trust Section: Real Implemented Controls */}
      <section
        id="home-security"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
            <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
              {copy.homeSections.securityBadge}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {copy.homeSections.securityHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
              {copy.homeSections.securitySubtitle}
            </p>
          </div>
        </FadeInSection>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {securityControls.map((control, idx) => (
            <FadeInSection key={control.id} delay={(idx % 2) * 0.06}>
              <div className="flex h-full gap-4 rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10">
                  <SecurityControlIcon id={control.id} />
                </div>
                <div>
                  <span className="text-xs font-semibold text-cyan-300">{control.badge}</span>
                  <h3 className="mt-1 font-display text-lg font-semibold text-white">
                    {control.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-200">{control.detail}</p>
                </div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 8. Web & Mobile Connected Platform Section */}
      <section
        id="home-platforms"
        className="mx-auto max-w-[1220px] scroll-mt-6 border-t border-white/15 px-6 py-20 lg:px-10"
      >
        <FadeInSection>
          <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
            <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
              {copy.homeSections.platformsBadge}
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {copy.homeSections.platformsHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
              {copy.homeSections.platformsSubtitle}
            </p>
          </div>
        </FadeInSection>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {homePlatforms.map((platform, idx) => (
            <FadeInSection key={platform.id} delay={idx * 0.08}>
              <div className="flex h-full flex-col justify-between rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-cyan-300">{platform.badge}</span>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5">
                      <PlatformDeviceIcon id={platform.id} />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-semibold text-white">
                    {platform.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    {platform.summary}
                  </p>
                </div>
                <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                  {platform.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </FadeInSection>
          ))}
        </div>
      </section>

      {/* 9. Final Home CTA Banner */}
      <section id="home-cta" className="mx-auto max-w-[1220px] px-6 pb-20 lg:px-10">
        <FadeInSection>
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-sky-400/45 bg-[linear-gradient(125deg,rgba(14,42,84,0.82),rgba(10,18,38,0.9))] p-8 backdrop-blur-md lg:flex-row lg:items-center">
            <div className="max-w-lg">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                {copy.homeSections.ctaHeading}
              </h2>
              <p className="mt-2 text-sm text-slate-200">
                {copy.homeSections.ctaDescription}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:shrink-0">
              <button
                type="button"
                onClick={() => onStartExploring()}
                className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-5 py-3 text-sm font-medium text-white"
              >
                <span>{copy.homeSections.startProject}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="cursor-pointer whitespace-nowrap rounded-full border border-sky-400/45 bg-sky-500/15 px-5 py-3 text-sm font-medium text-white hover:bg-sky-500/25"
              >
                {copy.homeSections.exploreServices}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="cursor-pointer whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-medium text-white hover:bg-white/10"
              >
                {copy.homeSections.contactTeam}
              </button>
            </div>
          </div>
        </FadeInSection>
      </section>
    </div>
  );
}
