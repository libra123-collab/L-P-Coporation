import { Component, ErrorInfo, ReactNode, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { ExploreSections } from './components/ExploreSections';
import { SiteFooter } from './components/SiteFooter';
import { PageFadeWrapper } from './components/MotionPrimitives';
import { LoadingOverlayPhase, PageLoadingOverlay } from './components/PageLoadingOverlay';

const RoleDashboardShell = lazy(() =>
  import('./components/dashboard/RoleDashboardShell').then((m) => ({
    default: m.RoleDashboardShell,
  })),
);
const ExplorePage = lazy(() =>
  import('./components/pages/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const FeaturesPage = lazy(() =>
  import('./components/pages/FeaturesPage').then((m) => ({ default: m.FeaturesPage })),
);
const AboutPage = lazy(() =>
  import('./components/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const ServicesPage = lazy(() =>
  import('./components/pages/ServicesPage').then((m) => ({ default: m.ServicesPage })),
);
const ContactPage = lazy(() =>
  import('./components/pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);
import {
  FeatureDetailModal,
  GetStartedModal,
  WatchVideoModal,
} from './components/InteractiveModals';
import {
  AuthUser,
  FeatureCardItem,
  HERO_BACKGROUND_VIDEO_URL,
  LOADING_COMPLETE_HOLD_MS,
  LOADING_DURATION_MS,
  LOADING_FADE_OUT_MS,
  PageId,
  computeLoadingProgress,
  parsePageFromHash,
} from './utils/heroData';
import { useLanguage } from './contexts/LanguageContext';
import { StorageSyncStatus, detectCurrentClientPlatform } from './utils/storageRouting';
import { signOutFirebase } from './services/firebaseClient';
import {
  fetchCurrentSession,
  setMemorySessionToken,
  signOutSession,
} from './services/userStorageService';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<
  { children: ReactNode; title: string; recoverLabel: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('L&P ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#050b18] p-6 text-white">
          <div className="max-w-md rounded-2xl border border-rose-400/40 bg-[#0b152a] p-6 text-center">
            <h1 className="font-display text-xl font-bold">{this.props.title}</h1>
            <p className="mt-2 text-sm text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 cursor-pointer rounded-full bg-sky-500 px-5 py-2 text-xs font-semibold text-white"
            >
              {this.props.recoverLabel}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const LEGACY_AUTH_STORAGE_KEY = 'astraai_auth_user';

export default function App() {
  const { language, copy } = useLanguage();
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [storageStatus, setStorageStatus] = useState<StorageSyncStatus | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const [currentPage, setCurrentPage] = useState<PageId>(() => {
    if (typeof window === 'undefined') return 'home';
    const initialHashPage = parsePageFromHash(window.location.hash);
    return initialHashPage === 'dashboard' ? 'home' : initialHashPage;
  });
  const [activeHomeSection, setActiveHomeSection] = useState<string | null>(null);
  const [exploreCategory, setExploreCategory] = useState<'all' | FeatureCardItem['id']>('all');
  const [getStartedOpen, setGetStartedOpen] = useState(false);
  const [getStartedInitialMode, setGetStartedInitialMode] = useState<'signup' | 'signin'>('signup');
  const [videoOpen, setVideoOpen] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<FeatureCardItem | null>(null);
  const [bgVideoFailed, setBgVideoFailed] = useState(false);

  const [loadingPhase, setLoadingPhase] = useState<LoadingOverlayPhase>('idle');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingTargetPage, setLoadingTargetPage] = useState<PageId>(currentPage);

  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const currentPageRef = useRef<PageId>(currentPage);
  const exploreCategoryRef = useRef<'all' | FeatureCardItem['id']>(exploreCategory);
  const authUserRef = useRef<AuthUser | null>(authUser);
  const programmaticHashRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  useEffect(() => {
    exploreCategoryRef.current = exploreCategory;
  }, [exploreCategory]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  // Verify HttpOnly server session on mount instead of trusting localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage access restriction
    }

    const wantedDashboard = parsePageFromHash(window.location.hash) === 'dashboard';
    let cancelled = false;

    void fetchCurrentSession().then((res) => {
      if (cancelled) return;
      if (res.authenticated && res.user) {
        setAuthUser(res.user);
        authUserRef.current = res.user;
        setStorageStatus(res.storageStatus);
        setSessionExpiredNotice(false);
        if (wantedDashboard) {
          setCurrentPage('dashboard');
          currentPageRef.current = 'dashboard';
        }
      } else if (wantedDashboard) {
        programmaticHashRef.current = '#home';
        window.location.hash = 'home';
        setSessionExpiredNotice(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const clearTransitionTimers = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTransitionTimers();
  }, [clearTransitionTimers]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.title =
      language === 'vi'
        ? 'L&P – Lucky & Power | Trao quyền cho ý tưởng. Tiếp sức cho dự án.'
        : 'L&P – Lucky & Power | Empowering Ideas. Powering Projects.';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        language === 'vi'
          ? 'L&P – Lucky & Power: Nền tảng hợp nhất hỗ trợ thiết kế và kỹ thuật, quản lý triển khai dự án và bảo mật tài liệu.'
          : 'L&P – Lucky & Power: Unified operations and project delivery platform connecting design support, project management, and document security.',
      );
    }
  }, [language]);

  const scrollToHomeSection = useCallback((sectionId: string) => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }, []);

  const navigateTo = useCallback(
    (
      page: PageId,
      category?: FeatureCardItem['id'],
      updateHash = true,
      sectionId?: string,
    ) => {
      const targetPage: PageId = page === 'dashboard' && !authUserRef.current ? 'home' : page;
      const nextCategory = category ?? 'all';
      const isSameDestination =
        targetPage === currentPageRef.current &&
        (targetPage !== 'explore' || nextCategory === exploreCategoryRef.current);

      setGetStartedOpen(false);
      setVideoOpen(false);
      setSelectedFeature(null);
      setActiveHomeSection(targetPage === 'home' ? sectionId ?? null : null);

      if (isSameDestination) {
        if (typeof window !== 'undefined') {
          if (targetPage === 'home' && sectionId) {
            scrollToHomeSection(sectionId);
          } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
        return;
      }

      clearTransitionTimers();

      setLoadingTargetPage(targetPage);
      setLoadingProgress(0);
      setLoadingPhase('loading');

      if (targetPage === 'explore') {
        setExploreCategory(nextCategory);
        exploreCategoryRef.current = nextCategory;
      }
      setCurrentPage(targetPage);
      currentPageRef.current = targetPage;

      if (typeof window !== 'undefined') {
        if (updateHash) {
          programmaticHashRef.current = `#${targetPage}`;
          window.location.hash = targetPage;
        }
        if (targetPage === 'home' && sectionId) {
          window.setTimeout(() => scrollToHomeSection(sectionId), 60);
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const durationMs = prefersReducedMotion ? 260 : LOADING_DURATION_MS;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const nextProgress = computeLoadingProgress(elapsed, durationMs);
        setLoadingProgress(nextProgress);

        if (elapsed < durationMs) {
          rafRef.current = window.requestAnimationFrame(step);
          return;
        }

        rafRef.current = null;
        setLoadingProgress(100);

        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null;
          setLoadingPhase('fading');

          fadeTimerRef.current = window.setTimeout(() => {
            fadeTimerRef.current = null;
            setLoadingPhase('idle');
            setLoadingProgress(0);
          }, LOADING_FADE_OUT_MS);
        }, LOADING_COMPLETE_HOLD_MS);
      };

      rafRef.current = window.requestAnimationFrame(step);
    },
    [clearTransitionTimers, scrollToHomeSection],
  );

  useEffect(() => {
    const video = bgVideoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback when autoplay is blocked; muted and loop attributes stay active.
      });
    }
  }, [currentPage]);

  useEffect(() => {
    const onHashChange = () => {
      if (programmaticHashRef.current && window.location.hash === programmaticHashRef.current) {
        programmaticHashRef.current = null;
        return;
      }
      const nextPage = parsePageFromHash(window.location.hash);
      navigateTo(nextPage, undefined, false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [navigateTo]);

  const openGetStarted = (initialMode?: 'signup' | 'signin') => {
    setSelectedFeature(null);
    setGetStartedInitialMode(initialMode === 'signin' ? 'signin' : 'signup');
    setGetStartedOpen(true);
  };

  const handleAuthSuccess = (user: AuthUser, preSyncedStatus?: StorageSyncStatus) => {
    const resolvedPlatform = user.platform ?? detectCurrentClientPlatform();
    const nextUser: AuthUser = {
      ...user,
      platform: resolvedPlatform,
      provider: user.provider ?? 'password',
    };
    setAuthUser(nextUser);
    authUserRef.current = nextUser;
    setSessionExpiredNotice(false);
    setStorageStatus(
      preSyncedStatus ?? {
        platform: resolvedPlatform,
        engine: 'mongodb',
        synced: true,
        persistedMode: 'mongodb_live',
        message: copy.app.sessionVerifiedMsg,
        updatedAt: new Date().toISOString(),
      },
    );
    navigateTo('dashboard');
  };

  const handleUpdateUserName = (nextName: string) => {
    setAuthUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, name: nextName };
      authUserRef.current = updated;
      return updated;
    });
  };

  const handleUpdateMfaStatus = (mfaEnabled: boolean, mfaVerified: boolean) => {
    setAuthUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, mfaEnabled, mfaVerified };
      authUserRef.current = updated;
      return updated;
    });
  };

  const handlePasswordRotated = (updatedUser?: AuthUser) => {
    setAuthUser((prev) => {
      if (!prev) return prev;
      const next = updatedUser
        ? { ...prev, ...updatedUser, mustChangePassword: false }
        : { ...prev, mustChangePassword: false };
      authUserRef.current = next;
      return next;
    });
  };

  const handleSignOut = () => {
    setAuthUser(null);
    authUserRef.current = null;
    setStorageStatus(null);
    setMemorySessionToken(null);
    void signOutSession();
    void signOutFirebase();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
    }
    if (currentPageRef.current === 'dashboard') {
      navigateTo('home');
    }
  };

  const isDashboardActive = currentPage === 'dashboard' && authUser !== null;

  return (
    <AppErrorBoundary
      title={copy.app.errorBoundaryTitle}
      recoverLabel={copy.app.errorBoundaryRecover}
    >
      <div className="relative min-h-screen bg-black text-white">
        {isDashboardActive ? (
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm font-medium text-slate-600">
                {copy.app.loadingWorkspace}
              </div>
            }
          >
            <RoleDashboardShell
              user={authUser}
              storageStatus={storageStatus}
              onUpdateUserName={handleUpdateUserName}
              onUpdateMfaStatus={handleUpdateMfaStatus}
              onPasswordRotated={handlePasswordRotated}
              onRequestAdminSignIn={() => openGetStarted('signin')}
              onBackToWebsite={() => navigateTo('home')}
              onSignOut={handleSignOut}
            />
          </Suspense>
        ) : (
        <>
          {!bgVideoFailed && (
            <video
              ref={bgVideoRef}
              data-testid="hero-bg-video"
              src={HERO_BACKGROUND_VIDEO_URL}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-hidden="true"
              onError={() => setBgVideoFailed(true)}
              className="pointer-events-none fixed inset-0 z-0 h-screen w-screen object-cover"
            />
          )}

          <div className="relative z-10 flex min-h-screen flex-col">
            <Navbar
              activePage={currentPage}
              activeSectionId={activeHomeSection}
              onNavigate={(page, sectionId) => navigateTo(page, undefined, true, sectionId)}
              onSignIn={() => openGetStarted('signin')}
              onGetStarted={() => openGetStarted('signup')}
            />

            {sessionExpiredNotice && (
              <div
                role="status"
                className="mx-auto mt-3 flex max-w-2xl items-center justify-between gap-3 rounded-xl border border-amber-400/45 bg-[#081226]/95 px-4 py-2.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md"
              >
                <span>{copy.app.sessionExpiredNotice}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openGetStarted('signin')}
                    className="cursor-pointer rounded-lg bg-cyan-500 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    {copy.app.signInAgain}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionExpiredNotice(false)}
                    className="cursor-pointer text-[11px] text-slate-300 hover:text-white"
                  >
                    {copy.app.dismiss}
                  </button>
                </div>
              </div>
            )}

            <main className="flex-1">
              {currentPage === 'home' && (
                <PageFadeWrapper pageKey="home">
                  <HeroSection
                    onStartExploring={() => navigateTo('explore')}
                    onExploreServices={() => navigateTo('services')}
                    onSelectFeature={(feature) => setSelectedFeature(feature)}
                  />
                  <ExploreSections
                    onStartExploring={(category) => navigateTo('explore', category)}
                    onNavigate={(page, sectionId) => navigateTo(page, undefined, true, sectionId)}
                    onGetStarted={() => openGetStarted('signin')}
                  />
                </PageFadeWrapper>
              )}

              <Suspense
                fallback={
                  <div className="mx-auto my-24 flex max-w-md items-center justify-center rounded-2xl border border-white/10 bg-[#081226]/80 px-6 py-8 text-sm text-slate-300 backdrop-blur-md">
                    {copy.app.loadingPage}
                  </div>
                }
              >
                {currentPage === 'explore' && (
                  <PageFadeWrapper pageKey={`explore-${exploreCategory}`}>
                    <ExplorePage
                      initialCategory={exploreCategory}
                      onNavigate={(page) => navigateTo(page)}
                    />
                  </PageFadeWrapper>
                )}

                {currentPage === 'features' && (
                  <PageFadeWrapper pageKey="features">
                    <FeaturesPage
                      onStartExploring={(category) => navigateTo('explore', category)}
                      onNavigate={(page) => navigateTo(page)}
                    />
                  </PageFadeWrapper>
                )}

                {currentPage === 'about' && (
                  <PageFadeWrapper pageKey="about">
                    <AboutPage
                      onStartExploring={() => navigateTo('explore')}
                      onNavigate={(page) => navigateTo(page)}
                    />
                  </PageFadeWrapper>
                )}

                {currentPage === 'services' && (
                  <PageFadeWrapper pageKey="services">
                    <ServicesPage
                      onGetStarted={() => openGetStarted('signup')}
                      onNavigate={(page) => navigateTo(page)}
                    />
                  </PageFadeWrapper>
                )}

                {currentPage === 'contact' && (
                  <PageFadeWrapper pageKey="contact">
                    <ContactPage />
                  </PageFadeWrapper>
                )}
              </Suspense>
            </main>

            <SiteFooter
              onNavigate={(page, category, sectionId) =>
                navigateTo(page, category, true, sectionId)
              }
            />
          </div>
        </>
      )}

      <GetStartedModal
        open={getStartedOpen}
        initialMode={getStartedInitialMode}
        currentUser={authUser}
        onAuthSuccess={handleAuthSuccess}
        onSignOut={handleSignOut}
        onExploreWorkspace={() => {
          setGetStartedOpen(false);
          navigateTo('dashboard');
        }}
        onClose={() => setGetStartedOpen(false)}
      />
      <WatchVideoModal open={videoOpen} onClose={() => setVideoOpen(false)} />
      <FeatureDetailModal
        feature={selectedFeature}
        onClose={() => setSelectedFeature(null)}
        onTryFeature={(featureId) => {
          setSelectedFeature(null);
          navigateTo('explore', featureId);
        }}
      />

      <PageLoadingOverlay
        phase={loadingPhase}
        progress={loadingProgress}
        targetPage={loadingTargetPage}
      />
      </div>
    </AppErrorBoundary>
  );
}
