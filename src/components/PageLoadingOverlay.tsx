import { PageId } from '../utils/heroData';
import { getLocalizedPageDisplayName } from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';

export type LoadingOverlayPhase = 'idle' | 'loading' | 'fading';

interface PageLoadingOverlayProps {
  phase: LoadingOverlayPhase;
  progress: number;
  targetPage: PageId;
}

function TrackedRobotMascot({ isComplete }: { isComplete: boolean }) {
  return (
    <div className="relative flex flex-col items-center">
      {/* Subtle floor shadow beneath tracks */}
      <div
        aria-hidden="true"
        className="astra-robot-shadow pointer-events-none absolute -bottom-1.5 h-3.5 w-28 rounded-full bg-gradient-to-r from-cyan-400/35 via-sky-400/45 to-purple-500/35 blur-sm"
      />

      <svg
        viewBox="0 0 160 144"
        className="astra-robot-bounce relative z-10 h-32 w-36 drop-shadow-[0_12px_26px_rgba(34,211,238,0.22)] sm:h-36 sm:w-40"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="astra-bot-shell" x1="28" y1="16" x2="132" y2="124" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="52%" stopColor="#293548" />
            <stop offset="100%" stopColor="#141c2c" />
          </linearGradient>
          <linearGradient id="astra-bot-rim" x1="34" y1="14" x2="126" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.85" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="astra-bot-visor" x1="44" y1="30" x2="116" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#09111f" />
            <stop offset="100%" stopColor="#050811" />
          </linearGradient>
          <linearGradient id="astra-bot-tread" x1="20" y1="88" x2="20" y2="126" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#090f1a" />
          </linearGradient>
          <filter id="astra-bot-eye-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Left & Right Track Wheels / Treads */}
        <g>
          {/* Left Track */}
          <rect
            x="22"
            y="84"
            width="28"
            height="40"
            rx="12"
            fill="url(#astra-bot-tread)"
            stroke="#38bdf8"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          <line x1="24" y1="95" x2="32" y2="95" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <line x1="24" y1="104" x2="32" y2="104" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <line x1="24" y1="113" x2="32" y2="113" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <circle cx="35" cy="104" r="7" fill="#0f172a" stroke="#475569" strokeWidth="1.8" />
          <circle cx="35" cy="104" r="2.6" fill="#22d3ee" fillOpacity="0.85" />

          {/* Right Track */}
          <rect
            x="110"
            y="84"
            width="28"
            height="40"
            rx="12"
            fill="url(#astra-bot-tread)"
            stroke="#a855f7"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          <line x1="128" y1="95" x2="136" y2="95" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <line x1="128" y1="104" x2="136" y2="104" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <line x1="128" y1="113" x2="136" y2="113" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <circle cx="125" cy="104" r="7" fill="#0f172a" stroke="#475569" strokeWidth="1.8" />
          <circle cx="125" cy="104" r="2.6" fill="#c084fc" fillOpacity="0.85" />
        </g>

        {/* Left & Right Ear Pods */}
        <rect
          x="22"
          y="43"
          width="14"
          height="28"
          rx="7"
          fill="#1e293b"
          stroke="url(#astra-bot-rim)"
          strokeWidth="2"
        />
        <rect x="26" y="49" width="4" height="16" rx="2" fill="#38bdf8" fillOpacity="0.55" />

        <rect
          x="124"
          y="43"
          width="14"
          height="28"
          rx="7"
          fill="#1e293b"
          stroke="url(#astra-bot-rim)"
          strokeWidth="2"
        />
        <rect x="130" y="49" width="4" height="16" rx="2" fill="#a855f7" fillOpacity="0.55" />

        {/* Main Domed Robot Chassis */}
        <path
          d="M34 44C34 26 48 16 80 16C112 16 126 26 126 44V98C126 112 117 120 102 120H58C43 120 34 112 34 98V44Z"
          fill="url(#astra-bot-shell)"
          stroke="url(#astra-bot-rim)"
          strokeWidth="2.4"
        />

        {/* Top-left glossy highlight */}
        <path
          d="M44 33C48 25 58 22 68 22"
          stroke="#bae6fd"
          strokeOpacity="0.55"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Lower chassis contour seams & sensor */}
        <path
          d="M36 96C46 96 54 104 58 117"
          stroke="#94a3b8"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M124 96C114 96 106 104 102 117"
          stroke="#94a3b8"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="64" cy="105" r="2.8" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.65" strokeWidth="1.4" />
        <rect x="74" y="94" width="12" height="2.6" rx="1.3" fill="#64748b" fillOpacity="0.7" />

        {/* Dark Recessed Visor Face Screen */}
        <rect
          x="45"
          y="29"
          width="70"
          height="56"
          rx="16"
          fill="url(#astra-bot-visor)"
          stroke="#38bdf8"
          strokeOpacity="0.28"
          strokeWidth="1.6"
        />

        {/* Subtle visor reflection */}
        <path
          d="M53 40C55 35 61 34 67 34"
          stroke="#ffffff"
          strokeOpacity="0.16"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Glowing Eyes & Friendly Smile */}
        <g filter="url(#astra-bot-eye-glow)">
          <circle
            cx="63"
            cy="55"
            r="6.2"
            className="astra-robot-eye"
            fill={isComplete ? '#67e8f9' : '#e0f7ff'}
          />
          <circle
            cx="97"
            cy="55"
            r="6.2"
            className="astra-robot-eye"
            fill={isComplete ? '#c084fc' : '#e0f7ff'}
          />
          <path
            d="M73 66C76 70.5 84 70.5 87 66"
            stroke="#e0f7ff"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}

export function PageLoadingOverlay({ phase, progress, targetPage }: PageLoadingOverlayProps) {
  const { language, copy } = useLanguage();
  if (phase === 'idle') return null;

  const clampedProgress = Math.min(100, Math.max(0, Math.round(progress)));
  const targetLabel = getLocalizedPageDisplayName(targetPage, language);
  const isFading = phase === 'fading';
  // Keep a small glowing leading cap visible even at 0%
  const translateXPercent = Math.max(clampedProgress, 4) - 100;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!isFading}
      aria-label={`${copy.loadingOverlay.loadingPrefix} ${targetLabel}: ${clampedProgress}%`}
      data-testid="page-loading-overlay"
      data-loading-phase={phase}
      data-progress={clampedProgress}
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-[#050b18]/85 px-6 backdrop-blur-lg transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isFading ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
      }`}
    >
      {/* Centered Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-gradient-to-tr from-cyan-500/18 via-sky-500/12 to-purple-500/20 blur-3xl"
      />

      {/* Centered Vertical Stack: Robot -> Progress Bar -> Percentage Counter */}
      <div className="relative z-10 flex w-full max-w-[300px] flex-col items-center text-center">
        <TrackedRobotMascot isComplete={clampedProgress >= 100} />

        {/* Rounded Horizontal Progress Bar */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedProgress}
          aria-label={`${copy.loadingOverlay.loadingPrefix} ${targetLabel}`}
          className="mt-6 h-3 w-full overflow-hidden rounded-full border border-white/15 bg-white/10 shadow-[inset_0_1px_4px_rgba(0,0,0,0.65),0_0_20px_rgba(56,189,248,0.14)]"
        >
          <div
            style={{ transform: `translate3d(${translateXPercent}%, 0, 0)` }}
            className="h-full w-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-500 shadow-[0_0_18px_rgba(34,211,238,0.65),0_0_26px_rgba(168,85,247,0.45)]"
          />
        </div>

        {/* Smooth Tabular Percentage Counter */}
        <p
          data-testid="page-loading-percent"
          className="mt-4 bg-gradient-to-r from-cyan-300 via-sky-300 to-purple-400 bg-clip-text font-display text-[30px] leading-none font-bold tracking-tight text-transparent tabular-nums drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]"
        >
          {clampedProgress}%
        </p>

        <p className="mt-2 text-[13px] font-medium tracking-wide text-slate-300/90">
          {copy.loadingOverlay.loadingPrefix} {targetLabel}...
        </p>
      </div>
    </div>
  );
}
