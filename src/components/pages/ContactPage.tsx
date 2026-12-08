import { FormEvent, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, Clock, Mail, MapPin } from 'lucide-react';
import { validateContactForm } from '../../utils/heroData';
import { getLocalizedContactFaqs } from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import { FadeInMount } from '../MotionPrimitives';
import { submitContactTicketApi } from '../../services/userStorageService';

export function ContactPage() {
  const { language, copy } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<{
    name: string;
    email: string;
    topic: string;
    ticketCode: string;
    emailSent: boolean;
    message: string;
  } | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const contactFaqs = getLocalizedContactFaqs(language);
  const selectedTopicLabel =
    copy.contactPage.topics.find((t) => t.value === topic)?.label ?? topic;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateContactForm({ name, email, topic, message }, language);
    if (!validation.valid) {
      setError(validation.error ?? copy.contactPage.fallbackError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await submitContactTicketApi({
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
        website,
      });
      setSubmittedData({
        name: name.trim(),
        email: email.trim(),
        topic,
        ticketCode: result.ticketCode,
        emailSent: result.emailSent,
        message: result.message,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.contactPage.fallbackError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-12 lg:px-10 lg:py-16">
      <FadeInMount>
        <div className="max-w-2xl [text-shadow:0_2px_18px_rgba(0,0,0,0.96),0_1px_4px_rgba(0,0,0,0.96)]">
          <p className="inline-block rounded-md border border-sky-400/30 bg-[#050d1e]/80 px-3 py-1 text-xs font-semibold text-cyan-300 [text-shadow:none] backdrop-blur-sm">
            {copy.contactPage.badge}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {copy.contactPage.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white">{copy.contactPage.subtitle}</p>
        </div>
      </FadeInMount>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        {/* Contact Form Card */}
        <FadeInMount delay={0.08} className="lg:col-span-7">
          <div className="rounded-2xl border border-sky-400/45 bg-[#060e1f]/90 p-7 backdrop-blur-xl">
            {!submittedData ? (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium text-slate-200">
                      {copy.contactPage.fullNameLabel}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={copy.contactPage.fullNamePlaceholder}
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-slate-200">
                      {copy.contactPage.emailLabel}
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={copy.contactPage.emailPlaceholder}
                      className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-topic" className="block text-xs font-medium text-slate-200">
                    {copy.contactPage.topicLabel}
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#040914] px-4 py-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {copy.contactPage.topics.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-medium text-slate-200">
                    {copy.contactPage.messageLabel}
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={copy.contactPage.messagePlaceholder}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="contact-website">{copy.contactPage.websiteLabel}</label>
                  <input
                    id="contact-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-300">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting ? copy.contactPage.sending : copy.contactPage.sendMessage}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="py-8 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-cyan-400" aria-hidden="true" />
                <h2 className="mt-4 font-display text-2xl font-bold text-white">
                  {copy.contactPage.ticketSavedPrefix} ({submittedData.ticketCode})
                </h2>
                <p className="mt-2 text-sm text-slate-200">
                  {copy.contactPage.thankYouPrefix}{' '}
                  <span className="font-semibold text-white">{submittedData.name}</span>.{' '}
                  {copy.contactPage.thankYouMiddle}{' '}
                  <span className="text-cyan-300">{selectedTopicLabel}</span>{' '}
                  {copy.contactPage.thankYouFrom}{' '}
                  <span className="font-medium text-white">{submittedData.email}</span>{' '}
                  {copy.contactPage.thankYouEnd}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {submittedData.emailSent
                    ? copy.contactPage.emailDispatched
                    : submittedData.message}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedData(null);
                    setName('');
                    setEmail('');
                    setMessage('');
                  }}
                  className="mt-6 cursor-pointer rounded-full border border-sky-400/50 bg-sky-500/15 px-6 py-2.5 text-sm font-medium text-white hover:bg-sky-500/25"
                >
                  {copy.contactPage.sendAnother}
                </button>
              </div>
            )}
          </div>
        </FadeInMount>

        {/* Studio Channels & Info */}
        <FadeInMount delay={0.14} className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md">
            <h2 className="font-display text-lg font-semibold text-white">
              {copy.contactPage.directChannels}
            </h2>
            <div className="mt-4 space-y-4 text-sm text-slate-200">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4.5 w-4.5 text-cyan-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">{copy.contactPage.portalChannelTitle}</div>
                  <div className="text-xs text-slate-400">{copy.contactPage.portalChannelDesc}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4.5 w-4.5 text-cyan-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">{copy.contactPage.trackedTitle}</div>
                  <div className="text-xs text-slate-400">{copy.contactPage.trackedDesc}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4.5 w-4.5 text-cyan-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">{copy.contactPage.unifiedOpsTitle}</div>
                  <div className="text-xs text-slate-400">{copy.contactPage.unifiedOpsDesc}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive FAQ Accordion */}
          <div className="rounded-2xl border border-white/15 bg-[#060c18]/85 p-6 backdrop-blur-md">
            <h2 className="font-display text-lg font-semibold text-white">
              {copy.contactPage.quickAnswers}
            </h2>
            <div className="mt-4 space-y-3">
              {contactFaqs.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={faq.question} className="border-b border-white/10 pb-3 last:border-none last:pb-0">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-medium text-white hover:text-cyan-200"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-cyan-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{faq.answer}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </FadeInMount>
      </div>
    </div>
  );
}
