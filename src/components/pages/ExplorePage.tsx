import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Play,
  Search,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  ExploreTemplate,
  FeatureCardItem,
  PageId,
  filterExploreTemplates,
  validateOnboardingForm,
} from '../../utils/heroData';
import { getLocalizedExploreTemplates } from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import { FadeInMount, FadeInSection } from '../MotionPrimitives';
import {
  AiPreviewApiResponse,
  runAiPreviewApi,
  submitWorkspaceRequestApi,
} from '../../services/userStorageService';

interface ExplorePageProps {
  initialCategory?: 'all' | FeatureCardItem['id'];
  onNavigate: (page: PageId) => void;
}

export function ExplorePage({ initialCategory = 'all', onNavigate }: ExplorePageProps) {
  const { language, copy } = useLanguage();
  const templates = useMemo(() => getLocalizedExploreTemplates(language), [language]);
  const enTemplates = useMemo(() => getLocalizedExploreTemplates('en'), []);
  const viTemplates = useMemo(() => getLocalizedExploreTemplates('vi'), []);

  const [category, setCategory] = useState<'all' | FeatureCardItem['id']>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0].id);
  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0],
    [templates, selectedTemplateId],
  );
  const [customPrompt, setCustomPrompt] = useState(selectedTemplate.defaultPrompt);
  const [tone, setTone] = useState<'Concise' | 'Detailed' | 'Executive'>('Concise');
  const [runCount, setRunCount] = useState(1);
  const [copied, setCopied] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<AiPreviewApiResponse | null>(null);

  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [workspaceSubmitting, setWorkspaceSubmitting] = useState(false);
  const [workspaceCreated, setWorkspaceCreated] = useState<{
    email: string;
    workspaceId: string;
    message: string;
  } | null>(null);

  // Sync defaultPrompt smoothly when switching EN <-> VI unless user entered custom text
  useEffect(() => {
    const enDefault = enTemplates.find((t) => t.id === selectedTemplate.id)?.defaultPrompt;
    const viDefault = viTemplates.find((t) => t.id === selectedTemplate.id)?.defaultPrompt;
    setCustomPrompt((prev) => {
      if (prev === enDefault || prev === viDefault) {
        return selectedTemplate.defaultPrompt;
      }
      return prev;
    });
  }, [language, selectedTemplate, enTemplates, viTemplates]);

  const filteredTemplates = useMemo(
    () => filterExploreTemplates(templates, category, searchQuery),
    [templates, category, searchQuery],
  );

  const activeOutput = previewResult?.output ?? selectedTemplate.sampleOutput;
  const localizedToneLabel = copy.explorePage.tones[tone];
  const activeHeading = previewResult?.output
    ? previewResult.output.heading
    : `${selectedTemplate.sampleOutput.heading} (${localizedToneLabel})`;

  const handleSelectTemplate = (template: ExploreTemplate) => {
    setSelectedTemplateId(template.id);
    setCustomPrompt(template.defaultPrompt);
    setCopied(false);
    setPreviewError(null);
    setPreviewResult(null);
  };

  const handleRunPreview = async () => {
    const trimmedPrompt = customPrompt.trim();
    if (trimmedPrompt.length < 4) {
      setPreviewError(copy.explorePage.promptTooShortError);
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    setCopied(false);
    try {
      const result = await runAiPreviewApi({
        templateId: selectedTemplate.id,
        prompt: trimmedPrompt,
        tone,
      });
      setPreviewResult(result);
      setRunCount((prev) => prev + 1);
    } catch (error) {
      setPreviewError(
        error instanceof Error ? error.message : copy.explorePage.previewErrorFallback,
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCopyOutput = async () => {
    const text = [
      activeHeading,
      ...activeOutput.bullets.map((b) => `- ${b}`),
      `${copy.explorePage.recommendedNext} ${activeOutput.nextStep}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  const handleLaunchWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateOnboardingForm(
      {
        email,
        focusArea: selectedTemplate.category,
      },
      language,
    );
    if (!validation.valid) {
      setFormError(validation.error ?? copy.explorePage.workspaceErrorFallback);
      return;
    }
    setFormError(null);
    setWorkspaceSubmitting(true);
    try {
      const result = await submitWorkspaceRequestApi({
        email: email.trim(),
        templateId: selectedTemplate.id,
        category: selectedTemplate.category,
      });
      setWorkspaceCreated({
        email: result.email,
        workspaceId: result.workspaceId,
        message: result.message,
      });
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : copy.explorePage.workspaceErrorFallback,
      );
    } finally {
      setWorkspaceSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-12 lg:px-10 lg:py-16">
      <FadeInMount>
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#050d1e]/80 px-3.5 py-1.5 text-xs font-medium text-cyan-200 backdrop-blur-sm transition-colors hover:border-cyan-400/50 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.explorePage.backToHome}</span>
        </button>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
            <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
              {copy.explorePage.badge}
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              {copy.explorePage.title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-white">{copy.explorePage.subtitle}</p>
          </div>
          <div className="rounded-xl border border-sky-400/40 bg-[#07152a]/85 px-4 py-2.5 text-xs font-medium text-slate-200 backdrop-blur-md">
            {copy.explorePage.showingPrefix}{' '}
            <span className="font-bold text-white tabular-nums">{filteredTemplates.length}</span>{' '}
            {copy.explorePage.showingOf} {templates.length} {copy.explorePage.showingSuffix}
          </div>
        </div>
      </FadeInMount>

      {/* Filter & Search Bar */}
      <FadeInMount delay={0.08} className="mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label={copy.explorePage.categoriesAria}
        >
          {copy.explorePage.categories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`cursor-pointer whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-all ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_18px_rgba(34,211,238,0.25)]'
                    : 'border-white/15 bg-[#060c18]/75 text-slate-200 backdrop-blur-md hover:border-white/30 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="explore-search" className="sr-only">
            {copy.explorePage.searchSrLabel}
          </label>
          <input
            id="explore-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={copy.explorePage.searchPlaceholder}
            className="w-full rounded-full border border-white/15 bg-[#060c18]/85 py-2.5 pr-4 pl-10 text-sm text-white placeholder:text-slate-400 backdrop-blur-md focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </FadeInMount>

      {/* Main Interactive Studio Split */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Template Selector Grid */}
        <div className="space-y-3 lg:col-span-5" aria-label={copy.explorePage.templatesAria}>
          {filteredTemplates.length > 0 ? (
            filteredTemplates.map((template, idx) => {
              const isSelected = selectedTemplate.id === template.id;
              const Icon =
                template.category === 'productivity'
                  ? Zap
                  : template.category === 'creative'
                    ? Sparkles
                    : Shield;

              return (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => handleSelectTemplate(template)}
                  style={{ animationDelay: `${idx * 0.04}s` }}
                  className={`astra-fade-in-up flex w-full cursor-pointer items-start gap-4 rounded-2xl border p-4 text-left backdrop-blur-md transition-all ${
                    isSelected
                      ? 'border-cyan-400/75 bg-[#0a1c38]/90 shadow-[0_0_26px_rgba(34,211,238,0.2)]'
                      : 'border-white/15 bg-[#060c18]/80 hover:border-white/30'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-violet-600 text-white">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-white">
                        {template.title}
                      </h2>
                      <span className="shrink-0 text-[11px] font-medium text-cyan-300 tabular-nums">
                        {template.estimatedTime}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {template.summary}
                    </p>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="rounded-2xl border border-white/15 bg-[#060c18]/80 p-8 text-center backdrop-blur-md">
              <p className="text-sm text-slate-200">
                {copy.explorePage.noMatchesPrefix}
                {searchQuery}
                {copy.explorePage.noMatchesSuffix}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setSearchQuery('');
                }}
                className="mt-3 cursor-pointer text-xs font-semibold text-cyan-300 hover:text-cyan-200"
              >
                {copy.explorePage.resetFilters}
              </button>
            </div>
          )}
        </div>

        {/* Live Interactive Runner & Preview */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-sky-400/45 bg-[#060e1f]/90 p-6 shadow-[0_0_40px_rgba(14,165,233,0.16)] backdrop-blur-xl sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="text-xs font-medium text-cyan-300">
                  {copy.explorePage.activeWorkbench}
                </span>
                <h2 className="font-display text-xl font-bold text-white">
                  {selectedTemplate.title}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 p-1">
                {(['Concise', 'Detailed', 'Executive'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTone(mode)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      tone === mode ? 'bg-sky-500/30 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {copy.explorePage.tones[mode]}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="explore-prompt-input" className="block text-xs font-medium text-slate-300">
                {copy.explorePage.instructionLabel}
              </label>
              <textarea
                id="explore-prompt-input"
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                className="mt-2 w-full rounded-xl border border-white/15 bg-black/50 p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400 tabular-nums">
                  {copy.explorePage.stylePrefix}: {localizedToneLabel} · {copy.explorePage.runsPrefix}:{' '}
                  {runCount}
                </span>
                <button
                  type="button"
                  disabled={previewLoading}
                  onClick={handleRunPreview}
                  className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
                  <span>
                    {previewLoading ? copy.explorePage.runningAi : copy.explorePage.runPreview}
                  </span>
                </button>
              </div>
              {previewError && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-300">
                  {previewError}
                </p>
              )}
            </div>

            {/* Animated Preview Output */}
            <div
              key={`${selectedTemplate.id}-${tone}-${runCount}`}
              className="astra-fade-in-up mt-6 rounded-xl border border-cyan-400/30 bg-[#040a16]/90 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-semibold text-white">
                    {activeHeading}
                  </h3>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      previewResult?.mode === 'live_gemini'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : previewResult?.mode === 'demo_preview'
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    {previewResult?.mode === 'live_gemini'
                      ? `${copy.explorePage.liveGeminiPrefix} (${previewResult.model || 'gemini'})`
                      : previewResult?.mode === 'demo_preview'
                        ? copy.explorePage.demoPreviewBadge
                        : copy.explorePage.sampleTemplateBadge}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyOutput}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      <span>{copy.explorePage.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copy.explorePage.copy}</span>
                    </>
                  )}
                </button>
              </div>

              {previewResult?.mode === 'demo_preview' && previewResult.message && (
                <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  {previewResult.message}
                </p>
              )}

              {customPrompt.trim() && customPrompt.trim() !== selectedTemplate.defaultPrompt && (
                <p className="mt-2 text-xs text-cyan-300">
                  {copy.explorePage.tailoredFor} “{customPrompt.trim()}”
                </p>
              )}

              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-200">
                {activeOutput.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-300">
                {copy.explorePage.recommendedNext}{' '}
                <span className="font-medium text-white">{activeOutput.nextStep}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Quick Activation Strip */}
      <FadeInSection className="mt-12">
        <div className="rounded-2xl border border-sky-400/45 bg-[linear-gradient(125deg,rgba(14,42,84,0.82),rgba(8,18,38,0.9))] p-7 backdrop-blur-md">
          {!workspaceCreated ? (
            <form
              onSubmit={handleLaunchWorkspace}
              className="flex flex-col justify-between gap-6 md:flex-row md:items-center"
              noValidate
            >
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  {copy.explorePage.activateHeading}
                </h2>
                <p className="mt-1 text-sm text-slate-200">{copy.explorePage.activateSubtitle}</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-start">
                <div>
                  <label htmlFor="explore-email-input" className="sr-only">
                    {copy.explorePage.emailSrLabel}
                  </label>
                  <input
                    id="explore-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={copy.explorePage.emailPlaceholder}
                    className="w-full rounded-full border border-white/20 bg-black/55 px-5 py-3 text-sm text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none sm:w-64"
                  />
                  {formError && (
                    <p role="alert" className="mt-1.5 pl-3 text-xs text-rose-300">
                      {formError}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={workspaceSubmitting}
                  className="astra-btn-gradient inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {workspaceSubmitting
                      ? copy.explorePage.activating
                      : copy.explorePage.activateBtn}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-7 w-7 text-cyan-400" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    {copy.explorePage.workspaceRequestedPrefix} ({workspaceCreated.workspaceId}){' '}
                    {copy.explorePage.workspaceRequestedFor} {workspaceCreated.email}
                  </h2>
                  <p className="text-sm text-slate-200">{workspaceCreated.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceCreated(null);
                  setEmail('');
                }}
                className="cursor-pointer rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                {copy.explorePage.useAnotherEmail}
              </button>
            </div>
          )}
        </div>
      </FadeInSection>
    </div>
  );
}
