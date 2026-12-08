import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  AuthUser,
  FeatureCardItem,
  validatePasswordResetEmail,
  validateSignInForm,
} from '../utils/heroData';
import {
  getLocalizedFeatureCards,
  getLocalizedRoleLabel,
  getLocalizedVideoChapters,
  toDashboardLang,
} from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import {
  DualDbHealthReport,
  StorageSyncStatus,
  detectCurrentClientPlatform,
  formatStorageTargetLabel,
} from '../utils/storageRouting';
import {
  validateStaffCredentialStrength,
  validateStrongPasswordClient,
} from '../utils/staffProvisioning';
import { signInWithGoogleFirebase } from '../services/firebaseClient';
import {
  AdminBootstrapStatus,
  acceptStaffInvite,
  claimAdminFirstRunPasscode,
  exchangeGitHubOAuthCode,
  fetchAdminBootstrapStatus,
  runDualDatabaseHealthCheck,
  signInStaffWithCredentials,
  submitMfaChallenge,
  syncGoogleUserSession,
} from '../services/userStorageService';

interface GetStartedModalProps {
  open: boolean;
  initialMode?: 'signup' | 'signin';
  currentUser: AuthUser | null;
  onAuthSuccess: (user: AuthUser, preSyncedStatus?: StorageSyncStatus) => void;
  onSignOut: () => void;
  onExploreWorkspace: () => void;
  onClose: () => void;
}

export function GetStartedModal({
  open,
  initialMode = 'signup',
  currentUser,
  onAuthSuccess,
  onSignOut,
  onExploreWorkspace,
  onClose,
}: GetStartedModalProps) {
  const { language, copy } = useLanguage();
  const isVi = language === 'vi';
  const [mode, setMode] = useState<'signup' | 'signin'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [oauthPending, setOauthPending] = useState<'google' | 'github' | null>(null);
  const [signInPending, setSignInPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [dbReport, setDbReport] = useState<DualDbHealthReport | null>(null);
  const [checkingDb, setCheckingDb] = useState(false);
  const [showDbCheck, setShowDbCheck] = useState(false);

  // First-run Admin bootstrap state (active only when ADMIN_BOOTSTRAP_SECRET configured and no AD claimed yet)
  const [bootstrapStatus, setBootstrapStatus] = useState<AdminBootstrapStatus | null>(null);
  const [adminClaimEmail, setAdminClaimEmail] = useState('admin@lsstudio.com');
  const [adminClaimSecret, setAdminClaimSecret] = useState('');
  const [adminClaimPassword, setAdminClaimPassword] = useState('');
  const [adminClaimPending, setAdminClaimPending] = useState(false);

  // Staff MFA second-factor challenge state
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaChallengeUser, setMfaChallengeUser] = useState<AuthUser | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaUseRecovery, setMfaUseRecovery] = useState(false);
  const [mfaPending, setMfaPending] = useState(false);

  // Single-use staff invite activation state
  const [signinSubMode, setSigninSubMode] = useState<'password' | 'invite'>('password');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [inviteNewPassword, setInviteNewPassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [inviteShowPasswords, setInviteShowPasswords] = useState(false);
  const [invitePending, setInvitePending] = useState(false);

  const authWindowRef = useRef<Window | null>(null);
  const detectedPlatform = detectCurrentClientPlatform();

  useEffect(() => {
    if (open) {
      setMode(initialMode === 'signin' ? 'signin' : 'signup');
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || mode !== 'signin' || currentUser) return;
    let cancelled = false;
    void fetchAdminBootstrapStatus()
      .then((status) => {
        if (cancelled) return;
        setBootstrapStatus(status);
        if (status.adminEmail) {
          setAdminClaimEmail(status.adminEmail);
        }
      })
      .catch(() => {
        // Ignore transient status fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, currentUser]);

  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return;
      }
      if (authWindowRef.current && event.source !== authWindowRef.current) {
        return;
      }
      const data = event.data as
        | {
            type?: string;
            provider?: 'github';
            code?: string;
            error?: string;
          }
        | undefined;
      if (!data?.type) return;

      if (data.type === 'OAUTH_AUTH_CODE' && typeof data.code === 'string' && data.code.trim()) {
        authWindowRef.current = null;
        void exchangeGitHubOAuthCode(data.code)
          .then((result) => {
            setOauthPending(null);
            setError(null);
            onAuthSuccess(result.user, result.storageStatus);
          })
          .catch((err) => {
            setOauthPending(null);
            setError(
              err instanceof Error
                ? err.message
                : isVi
                  ? 'Xác thực GitHub thất bại.'
                  : 'GitHub authentication failed.',
            );
          });
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        authWindowRef.current = null;
        setOauthPending(null);
        setError(
          data.error ||
            (isVi ? 'Xác thực GitHub thất bại.' : 'GitHub authentication failed.'),
        );
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [onAuthSuccess, isVi]);

  if (!open) return null;

  const switchMode = (nextMode: 'signup' | 'signin') => {
    setMode(nextMode);
    setSigninSubMode('password');
    setError(null);
    setResetNotice(null);
    setMfaChallengeToken(null);
    setMfaChallengeUser(null);
    setMfaCodeInput('');
    setMfaUseRecovery(false);
  };

  const handleRunDbCheck = async () => {
    setShowDbCheck(true);
    setCheckingDb(true);
    try {
      const report = await runDualDatabaseHealthCheck(detectedPlatform);
      setDbReport(report);
    } finally {
      setCheckingDb(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError(null);
    setResetNotice(null);
    setOauthPending('google');
    try {
      const googleUser = await signInWithGoogleFirebase();
      const result = await syncGoogleUserSession({
        idToken: googleUser.idToken,
        rememberMe,
        platform: detectedPlatform,
      });
      onAuthSuccess(result.user, result.storageStatus);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
            ? 'Đăng nhập Google thất bại.'
            : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError(
          isVi
            ? 'Cửa sổ đăng nhập Google đã đóng trước khi hoàn tất.'
            : 'Google sign-in popup was closed before completing.',
        );
      } else if (msg.includes('popup-blocked')) {
        setError(
          isVi
            ? 'Vui lòng cho phép mở cửa sổ bật lên (popup) để đăng nhập Google.'
            : 'Please allow popups in your browser to sign in with Google.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setOauthPending(null);
    }
  };

  const handleGitHubSignUp = async () => {
    setError(null);
    setResetNotice(null);
    setOauthPending('github');
    try {
      const res = await fetch(
        `/api/auth/github/url?platform=${detectedPlatform}&rememberMe=${rememberMe}`,
        { credentials: 'include' },
      );
      if (!res.ok) {
        throw new Error(
          isVi
            ? 'Không thể khởi tạo đường dẫn GitHub OAuth.'
            : 'Could not initialize GitHub OAuth URL.',
        );
      }
      const payload = (await res.json()) as {
        configured: boolean;
        url?: string;
        callbackUrl?: string;
        message?: string;
      };

      if (!payload.configured || !payload.url) {
        setOauthPending(null);
        setError(
          payload.message ||
            `GitHub OAuth requires GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET. Callback URL: ${payload.callbackUrl || ''}`,
        );
        return;
      }

      const authWindow = window.open(
        payload.url,
        'lp_github_oauth',
        'width=600,height=720',
      );
      authWindowRef.current = authWindow;
      if (!authWindow) {
        setOauthPending(null);
        setError(
          isVi
            ? 'Vui lòng cho phép popup cho trang này để kết nối tài khoản GitHub.'
            : 'Please allow popups for this site to connect your GitHub account.',
        );
      }
    } catch (err) {
      setOauthPending(null);
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Đăng nhập GitHub thất bại.'
            : 'GitHub sign-in failed.',
      );
    }
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateSignInForm({ email, password }, language);
    if (!validation.valid) {
      setError(
        validation.error ??
          (isVi
            ? 'Vui lòng nhập email và mật khẩu hợp lệ.'
            : 'Please enter a valid email and password.'),
      );
      return;
    }

    setError(null);
    setResetNotice(null);
    setSignInPending(true);
    try {
      const result = await signInStaffWithCredentials({
        email: email.trim(),
        password,
        rememberMe,
        platform: detectedPlatform,
      });
      setPassword('');
      if (result.mfaRequired) {
        setMfaChallengeToken(result.challengeToken);
        setMfaChallengeUser(result.user);
        setMfaCodeInput('');
        setMfaUseRecovery(false);
        return;
      }
      if ('storageStatus' in result) {
        onAuthSuccess(result.user, result.storageStatus);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể đăng nhập. Vui lòng kiểm tra lại thông tin tài khoản Admin đã cấp.'
            : 'Unable to sign in. Please verify your Admin-issued credentials.',
      );
    } finally {
      setSignInPending(false);
    }
  };

  const handleMfaChallengeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    const trimmed = mfaCodeInput.trim();
    if (!trimmed) {
      setError(
        mfaUseRecovery ? copy.modals.mfaEmptyRecovery : copy.modals.mfaEmptyTotp,
      );
      return;
    }

    setError(null);
    setMfaPending(true);
    try {
      const result = await submitMfaChallenge({
        challengeToken: mfaChallengeToken,
        ...(mfaUseRecovery ? { recoveryCode: trimmed } : { code: trimmed }),
        platform: detectedPlatform,
      });
      setMfaChallengeToken(null);
      setMfaChallengeUser(null);
      setMfaCodeInput('');
      onAuthSuccess(result.user, result.storageStatus);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : copy.modals.mfaFailedFallback,
      );
    } finally {
      setMfaPending(false);
    }
  };

  const handleAdminFirstRunClaim = async () => {
    const trimmedEmail = adminClaimEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(copy.modals.adminClaimInvalidEmail);
      return;
    }
    if (!adminClaimSecret.trim()) {
      setError(copy.modals.adminClaimMissingSecret);
      return;
    }
    const pwCheck = validateStrongPasswordClient(adminClaimPassword);
    if (!pwCheck.valid) {
      setError(pwCheck.error ?? copy.modals.adminClaimInvalidPassword);
      return;
    }

    setError(null);
    setResetNotice(null);
    setAdminClaimPending(true);
    try {
      const result = await claimAdminFirstRunPasscode({
        name: isVi ? 'Quản trị viên L&P' : 'L&P Administrator',
        email: trimmedEmail,
        password: adminClaimPassword,
        bootstrapSecret: adminClaimSecret.trim(),
        rememberMe,
        platform: detectedPlatform,
      });
      setAdminClaimPassword('');
      setAdminClaimSecret('');
      setBootstrapStatus({
        envConfigured: false,
        bootstrapSecretConfigured: true,
        adminClaimed: true,
        adminEmail: trimmedEmail,
      });
      onAuthSuccess(result.user, result.storageStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.modals.adminClaimFailed);
    } finally {
      setAdminClaimPending(false);
    }
  };

  const handleAcceptInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = inviteEmail.trim().toLowerCase();
    const trimmedToken = inviteToken.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(
        isVi
          ? 'Vui lòng nhập email nhân sự hợp lệ.'
          : 'Please enter a valid staff email address.',
      );
      return;
    }
    if (!trimmedToken || trimmedToken.length < 12) {
      setError(
        isVi
          ? 'Vui lòng nhập mã mời kích hoạt 1 lần hợp lệ.'
          : 'Please enter a valid single-use invite token.',
      );
      return;
    }
    const pwCheck = validateStaffCredentialStrength(inviteNewPassword, {
      email: trimmedEmail,
      lang: toDashboardLang(language),
    });
    if (!pwCheck.valid) {
      setError(
        pwCheck.error ??
          (isVi
            ? 'Mật khẩu mới chưa đạt chuẩn bảo mật.'
            : 'New password does not meet security requirements.'),
      );
      return;
    }
    if (inviteNewPassword !== inviteConfirmPassword) {
      setError(
        isVi
          ? 'Mật khẩu mới và mật khẩu xác nhận không khớp.'
          : 'New password and confirmation do not match.',
      );
      return;
    }

    setError(null);
    setResetNotice(null);
    setInvitePending(true);
    try {
      const result = await acceptStaffInvite({
        email: trimmedEmail,
        inviteToken: trimmedToken,
        newPassword: inviteNewPassword,
        confirmPassword: inviteConfirmPassword,
        rememberMe,
        platform: detectedPlatform,
      });
      setInviteToken('');
      setInviteNewPassword('');
      setInviteConfirmPassword('');
      if (result.mfaRequired && result.challengeToken) {
        setMfaChallengeToken(result.challengeToken);
        setMfaChallengeUser(result.user);
        setMfaCodeInput('');
        setMfaUseRecovery(false);
        return;
      }
      if ('storageStatus' in result && result.storageStatus) {
        onAuthSuccess(result.user, result.storageStatus);
      } else {
        onAuthSuccess(result.user);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể kích hoạt mã mời.'
            : 'Failed to activate invite token.',
      );
    } finally {
      setInvitePending(false);
    }
  };

  const handleForgotPassword = () => {
    const validation = validatePasswordResetEmail(email, language);
    if (!validation.valid) {
      setError(
        validation.error ??
          (isVi
            ? 'Nhập địa chỉ email @lsstudio.com của bạn trước.'
            : 'Enter your @lsstudio.com email address first.'),
      );
      setResetNotice(null);
      return;
    }
    setError(null);
    setResetNotice(
      `${copy.modals.forgotPasswordPrefix} ${email.trim().toLowerCase()}.`,
    );
  };

  const needsInitialAdminClaim =
    bootstrapStatus !== null && !bootstrapStatus.envConfigured && !bootstrapStatus.adminClaimed;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="astra-fade-in-up relative my-auto w-full max-w-[490px] rounded-2xl border border-sky-400/45 bg-[#060f22]/95 p-6 shadow-[0_0_60px_rgba(56,189,248,0.24)] backdrop-blur-xl sm:p-8">
        {/* Top neon accent hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-4 left-4 h-[2px] rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-500"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label={copy.modals.closeSignInAria}
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Brand Emblem Header */}
        <div className="flex items-center gap-2.5">
          <svg
            viewBox="0 0 36 36"
            className="h-7 w-7 drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="astra-auth-logo" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <path
              d="M18 2C19.6 11.4 24.6 16.4 34 18C24.6 19.6 19.6 24.6 18 34C16.4 24.6 11.4 19.6 2 18C11.4 16.4 16.4 11.4 18 2Z"
              fill="url(#astra-auth-logo)"
            />
          </svg>
          <span className="font-display text-lg font-bold text-white">
            L<span className="text-[#38bdf8]">&amp;</span>P
          </span>
        </div>

        {currentUser ? (
          <div className="astra-fade-in-up mt-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-500/15 text-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.25)]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 id="auth-modal-title" className="mt-4 font-display text-2xl font-bold text-white">
              {copy.modals.welcomePrefix} {currentUser.name}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {copy.modals.signedInAs}{' '}
              <span className="font-medium text-white">{currentUser.email}</span>
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/10 px-4 py-1.5 text-xs font-medium text-cyan-300">
              <span>{copy.modals.roleLabel}</span>
              <span className="font-semibold text-white">
                {getLocalizedRoleLabel(currentUser.role, language)} ({currentUser.role})
              </span>
            </div>

            <div className="mt-7 flex flex-col gap-3">
              <button
                type="button"
                onClick={onExploreWorkspace}
                className="astra-btn-gradient inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white"
              >
                <span>{copy.modals.openDashboard}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  setError(null);
                  setResetNotice(null);
                }}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{copy.modals.signOut}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <h2 id="auth-modal-title" className="font-display text-2xl font-bold text-white">
                {mode === 'signup'
                  ? copy.modals.customerSignUpTitle
                  : copy.modals.staffSignInTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {mode === 'signup'
                  ? copy.modals.customerSignUpDesc
                  : copy.modals.staffSignInDesc}
              </p>
            </div>

            {/* Sign Up / Sign In Tab Switcher */}
            <div
              role="tablist"
              aria-label={copy.modals.authModeAria}
              className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-black/45 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-all ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-cyan-500/30 to-purple-500/30 text-white shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {copy.modals.signUpTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-all ${
                  mode === 'signin'
                    ? 'bg-gradient-to-r from-cyan-500/30 to-purple-500/30 text-white shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {copy.modals.signInTab}
              </button>
            </div>

            {mode === 'signup' ? (
              <div key="signup-oauth" className="astra-fade-in-up mt-5 space-y-3.5">
                <button
                  type="button"
                  disabled={oauthPending !== null}
                  onClick={handleGoogleSignUp}
                  className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-white/20 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition-all hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {oauthPending === 'google' ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-sky-600" aria-hidden="true" />
                  ) : (
                    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.11-2.95l-3.88-3.05c-1.1.74-2.5 1.18-4.23 1.18-3.26 0-6.02-2.2-7-5.16H1.01v3.14C3.05 21.3 7.21 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5 14.02c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.16H1.01C.37 7.45 0 8.89 0 10.39v3.22c0 1.5.37 2.94 1.01 4.23l3.99-3.82z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.7 1.01 6.66l3.99 3.1C5.98 6.95 8.74 4.75 12 4.75z"
                      />
                    </svg>
                  )}
                  <span>{copy.modals.continueGoogle}</span>
                </button>

                <button
                  type="button"
                  disabled={oauthPending !== null}
                  onClick={handleGitHubSignUp}
                  className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-white/20 bg-[#0d1526] px-4 py-3 text-sm font-semibold text-white transition-all hover:border-cyan-400/50 hover:bg-[#132038] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {oauthPending === 'github' ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-cyan-300" aria-hidden="true" />
                  ) : (
                    <svg className="h-4.5 w-4.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      />
                    </svg>
                  )}
                  <span>{copy.modals.continueGitHub}</span>
                </button>

                <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
                  {copy.modals.customerHintBefore}
                  <span className="font-semibold text-cyan-300">KH</span>
                  {copy.modals.customerHintMiddle}
                  <span className="font-semibold text-white">Admin</span>
                  {copy.modals.customerHintAfter}
                </p>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-300">
                    {error}
                  </p>
                )}

                <p className="pt-1 text-center text-xs text-slate-400">
                  {copy.modals.alreadyStaffPrompt}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="cursor-pointer font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    {copy.modals.signInNow}
                  </button>
                </p>
              </div>
            ) : mfaChallengeToken && mfaChallengeUser ? (
              <form
                key="mfa-challenge-form"
                onSubmit={handleMfaChallengeSubmit}
                className="astra-fade-in-up mt-5 space-y-4"
                noValidate
              >
                <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-cyan-200">
                    <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{copy.modals.mfaTitle}</span>
                  </div>
                  <p className="mt-1 text-slate-300">
                    {copy.modals.mfaDescPrefix}{' '}
                    <span className="font-semibold text-white">{mfaChallengeUser.email}</span> (
                    {mfaChallengeUser.role}) {copy.modals.mfaDescSuffix}
                  </p>
                </div>

                <div>
                  <label htmlFor="auth-mfa-code" className="block text-xs font-medium text-slate-200">
                    {mfaUseRecovery ? copy.modals.mfaRecoveryLabel : copy.modals.mfaTotpLabel}
                  </label>
                  <input
                    id="auth-mfa-code"
                    type="text"
                    inputMode={mfaUseRecovery ? 'text' : 'numeric'}
                    autoComplete="one-time-code"
                    value={mfaCodeInput}
                    onChange={(e) => setMfaCodeInput(e.target.value)}
                    placeholder={mfaUseRecovery ? copy.modals.mfaRecoveryPlaceholder : '123456'}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 font-mono text-sm tracking-wider text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMfaUseRecovery((prev) => !prev);
                      setMfaCodeInput('');
                      setError(null);
                    }}
                    className="cursor-pointer font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    {mfaUseRecovery ? copy.modals.useTotp : copy.modals.useRecovery}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallengeToken(null);
                      setMfaChallengeUser(null);
                      setMfaCodeInput('');
                      setError(null);
                    }}
                    className="cursor-pointer text-slate-400 hover:text-white"
                  >
                    {copy.modals.backToSignIn}
                  </button>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-300">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={mfaPending}
                  className="astra-btn-gradient flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {mfaPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {mfaPending ? copy.modals.verifyingMfa : copy.modals.confirmMfaSignIn}
                  </span>
                  {!mfaPending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </button>
              </form>
            ) : (
              <div className="astra-fade-in-up mt-4">
                <div
                  role="tablist"
                  aria-label={isVi ? 'Hình thức truy cập nhân sự' : 'Staff access mode'}
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/35 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="staff-signin-password-tab"
                    aria-selected={signinSubMode === 'password'}
                    onClick={() => {
                      setSigninSubMode('password');
                      setError(null);
                      setResetNotice(null);
                    }}
                    className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-semibold transition-all ${
                      signinSubMode === 'password'
                        ? 'bg-cyan-500/25 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isVi ? 'Đăng nhập mật khẩu' : 'Password Sign In'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="staff-signin-invite-tab"
                    aria-selected={signinSubMode === 'invite'}
                    onClick={() => {
                      setSigninSubMode('invite');
                      setError(null);
                      setResetNotice(null);
                    }}
                    className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-semibold transition-all ${
                      signinSubMode === 'invite'
                        ? 'bg-cyan-500/25 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isVi ? 'Kích hoạt mã mời' : 'Activate Invite'}
                  </button>
                </div>

                {signinSubMode === 'invite' ? (
                  <form
                    key="invite-activate-form"
                    data-testid="staff-invite-activate-form"
                    onSubmit={handleAcceptInviteSubmit}
                    className="mt-4 space-y-3.5"
                    noValidate
                  >
                    <p className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-cyan-100">
                      {isVi
                        ? 'Nhập email nhân sự, mã mời 1 lần do Admin/HR cấp và đặt mật khẩu cá nhân mạnh để kích hoạt tài khoản.'
                        : 'Enter your staff email, single-use invite token from Admin/HR, and set a strong personal password to activate your account.'}
                    </p>

                    <div>
                      <label htmlFor="auth-invite-email" className="block text-xs font-medium text-slate-200">
                        {copy.modals.emailLabel}
                      </label>
                      <input
                        id="auth-invite-email"
                        type="email"
                        autoComplete="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder={copy.modals.emailPlaceholder}
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="auth-invite-token" className="block text-xs font-medium text-slate-200">
                        {isVi ? 'Mã mời 1 lần (Invite Token)' : 'Single-Use Invite Token'}
                      </label>
                      <input
                        id="auth-invite-token"
                        type="text"
                        value={inviteToken}
                        onChange={(e) => setInviteToken(e.target.value)}
                        placeholder={isVi ? 'Dán mã mời từ bàn giao Admin/HR' : 'Paste invite token'}
                        className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="auth-invite-new-pw" className="block text-xs font-medium text-slate-200">
                          {isVi ? 'Mật khẩu cá nhân mới' : 'New Password'}
                        </label>
                        <input
                          id="auth-invite-new-pw"
                          type={inviteShowPasswords ? 'text' : 'password'}
                          value={inviteNewPassword}
                          onChange={(e) => setInviteNewPassword(e.target.value)}
                          placeholder={isVi ? '≥8 ký tự (chữ + số)' : '8+ chars (letter + digit)'}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="auth-invite-confirm-pw" className="block text-xs font-medium text-slate-200">
                          {isVi ? 'Xác nhận mật khẩu' : 'Confirm Password'}
                        </label>
                        <input
                          id="auth-invite-confirm-pw"
                          type={inviteShowPasswords ? 'text' : 'password'}
                          value={inviteConfirmPassword}
                          onChange={(e) => setInviteConfirmPassword(e.target.value)}
                          placeholder={isVi ? 'Nhập lại mật khẩu' : 'Re-enter password'}
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => setInviteShowPasswords((prev) => !prev)}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300 hover:text-white"
                      >
                        {inviteShowPasswords ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {inviteShowPasswords
                            ? isVi
                              ? 'Ẩn mật khẩu'
                              : 'Hide passwords'
                            : isVi
                              ? 'Hiện mật khẩu'
                              : 'Show passwords'}
                        </span>
                      </button>
                    </div>

                    {error && (
                      <p role="alert" className="text-xs font-medium text-rose-300">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={invitePending}
                      className="astra-btn-gradient flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {invitePending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>
                        {invitePending
                          ? isVi
                            ? 'Đang kích hoạt...'
                            : 'Activating...'
                          : isVi
                            ? 'Kích hoạt tài khoản & Đăng nhập'
                            : 'Activate Account & Sign In'}
                      </span>
                      {!invitePending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </form>
                ) : (
                  <form
                    key="signin-form"
                    onSubmit={handleSignInSubmit}
                    className="mt-4 space-y-4"
                    noValidate
                  >
                    {needsInitialAdminClaim && bootstrapStatus.bootstrapSecretConfigured && (
                      <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3.5 text-xs">
                        <div className="flex items-center gap-2 font-semibold text-cyan-200">
                          <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{copy.modals.adminClaimTitle}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                          {copy.modals.adminClaimDescBefore}{' '}
                          <span className="font-semibold text-white">Bootstrap Secret</span>{' '}
                          {copy.modals.adminClaimDescMiddle}{' '}
                          <span className="font-semibold text-white">{adminClaimEmail}</span>.
                        </p>
                        <div className="mt-2.5 space-y-2">
                          <input
                            type="password"
                            value={adminClaimSecret}
                            onChange={(e) => setAdminClaimSecret(e.target.value)}
                            placeholder={copy.modals.adminClaimPlaceholderSecret}
                            aria-label={copy.modals.adminClaimAriaSecret}
                            className="w-full rounded-lg border border-white/20 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                          />
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              type="password"
                              value={adminClaimPassword}
                              onChange={(e) => setAdminClaimPassword(e.target.value)}
                              placeholder={copy.modals.adminClaimPlaceholderPassword}
                              aria-label={copy.modals.adminClaimAriaPassword}
                              className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={adminClaimPending}
                              onClick={handleAdminFirstRunClaim}
                              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
                            >
                              {adminClaimPending && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              )}
                              <span>{copy.modals.activateAdmin}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {needsInitialAdminClaim && !bootstrapStatus.bootstrapSecretConfigured && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-[11px] leading-relaxed text-amber-100">
                        {copy.modals.adminClaimNoSecretNotice}
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="auth-signin-email" className="block text-xs font-medium text-slate-200">
                          {copy.modals.emailLabel}
                        </label>
                        <span className="text-[11px] font-medium text-cyan-300">@lsstudio.com</span>
                      </div>
                      <div className="relative mt-1.5">
                        <Mail
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-signin-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={copy.modals.emailPlaceholder}
                          className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pr-4 pl-10 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-signin-password"
                        className="block text-xs font-medium text-slate-200"
                      >
                        {copy.modals.passwordLabel}
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-signin-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={copy.modals.passwordPlaceholder}
                          className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pr-10 pl-10 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword ? copy.modals.hidePasswordAria : copy.modals.showPasswordAria
                          }
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-[11px] leading-relaxed text-slate-300">
                      {copy.modals.staffHintBefore}
                      <span className="font-semibold text-cyan-300">KT, ACC, CS, HR, AD</span>
                      {copy.modals.staffHintAfter}
                    </p>

                    <div className="flex items-center justify-between text-xs">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-white/25 bg-black/50 accent-cyan-400"
                        />
                        <span>{copy.modals.rememberMe}</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="cursor-pointer font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        {copy.modals.forgotPassword}
                      </button>
                    </div>

                    {error && (
                      <p role="alert" className="text-xs font-medium text-rose-300">
                        {error}
                      </p>
                    )}

                    {resetNotice && (
                      <p role="status" className="text-xs font-medium text-cyan-300">
                        {resetNotice}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={signInPending}
                      className="astra-btn-gradient flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {signInPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>{signInPending ? copy.modals.signingIn : copy.modals.signInBtn}</span>
                      {!signInPending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    </button>

                    <p className="text-center text-xs text-slate-400">
                      {copy.modals.customerAccountPrompt}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="cursor-pointer font-semibold text-cyan-300 hover:text-cyan-200"
                      >
                        {copy.modals.signUpOAuthLink}
                      </button>
                    </p>
                  </form>
                )}
              </div>
            )}

            {/* Live Device Storage Route & Connection Verification Footer */}
            <div className="mt-5 border-t border-white/10 pt-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  {detectedPlatform === 'mobile' ? (
                    <Smartphone className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  ) : (
                    <Monitor className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  )}
                  <span>
                    {copy.modals.routeLabel}{' '}
                    {formatStorageTargetLabel(detectedPlatform, toDashboardLang(language))}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleRunDbCheck}
                  disabled={checkingDb}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${checkingDb ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{checkingDb ? copy.modals.testingDb : copy.modals.testDbBtn}</span>
                </button>
              </div>

              {showDbCheck && dbReport && (
                <div className="mt-2.5 grid gap-2.5 overflow-hidden rounded-xl border border-white/10 bg-black/45 p-3 text-[11px] sm:grid-cols-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <Database
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        dbReport.mongodb.connected ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white">
                        MongoDB:{' '}
                        <span
                          className={
                            dbReport.mongodb.connected ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          {dbReport.mongodb.connected
                            ? `${copy.modals.connected} (${dbReport.mongodb.latencyMs}ms)`
                            : dbReport.mongodb.status === 'not_configured'
                              ? copy.modals.needsMongoUri
                              : copy.modals.errorLabel}
                        </span>
                      </p>
                      <p className="mt-0.5 break-words text-slate-400" title={dbReport.mongodb.message}>
                        {dbReport.mongodb.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-start gap-2">
                    <Database
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        dbReport.firebase.connected ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white">
                        Firebase:{' '}
                        <span
                          className={
                            dbReport.firebase.connected ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          {dbReport.firebase.connected
                            ? `${copy.modals.connected} (${dbReport.firebase.latencyMs}ms)`
                            : dbReport.firebase.status}
                        </span>
                      </p>
                      <p className="mt-0.5 break-words text-slate-400" title={dbReport.firebase.message}>
                        {dbReport.firebase.projectId}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface WatchVideoModalProps {
  open: boolean;
  onClose: () => void;
}

export function WatchVideoModal({ open, onClose }: WatchVideoModalProps) {
  const { language, copy } = useLanguage();
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  if (!open) return null;

  const videoChapters = getLocalizedVideoChapters(language);
  const chapter = videoChapters[activeChapterIdx] ?? videoChapters[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-modal-title"
    >
      <div className="relative w-full max-w-[680px] rounded-2xl border border-sky-400/40 bg-[#050c1a] p-6 shadow-[0_0_50px_rgba(56,189,248,0.2)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.modals.closeWalkthroughAria}
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 id="video-modal-title" className="font-display text-xl font-bold text-white">
          {copy.modals.walkthroughTitle}
        </h2>

        {/* Interactive Walkthrough Stage */}
        <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(circle_at_30%_25%,rgba(34,211,238,0.18),rgba(124,58,237,0.12)_45%,rgba(2,6,23,0.95)_85%)] p-6">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-medium text-cyan-300">{chapter.title}</span>
            <span className="tabular-nums">{chapter.duration}</span>
          </div>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-white">{chapter.summary}</p>
          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500/25"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? copy.modals.pausePreview : copy.modals.playPreview}</span>
            </button>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all duration-300"
                style={{ width: `${((activeChapterIdx + 1) / videoChapters.length) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Chapter Switcher */}
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {videoChapters.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveChapterIdx(index)}
              className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                index === activeChapterIdx
                  ? 'border-cyan-400/60 bg-cyan-500/10 text-white'
                  : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="text-xs font-semibold">{item.title}</div>
              <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{item.duration}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface FeatureDetailModalProps {
  feature: FeatureCardItem | null;
  onClose: () => void;
  onTryFeature: (featureId: FeatureCardItem['id']) => void;
}

export function FeatureDetailModal({ feature, onClose, onTryFeature }: FeatureDetailModalProps) {
  const { language, copy } = useLanguage();
  if (!feature) return null;

  const localizedFeature =
    getLocalizedFeatureCards(language).find((item) => item.id === feature.id) ?? feature;

  const Icon =
    localizedFeature.id === 'productivity'
      ? Zap
      : localizedFeature.id === 'creative'
        ? Sparkles
        : Shield;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feature-modal-title"
    >
      <div className="relative w-full max-w-[480px] rounded-2xl border border-sky-400/45 bg-[#060f20] p-6 shadow-[0_0_50px_rgba(56,189,248,0.22)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.modals.closeFeatureAria}
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 text-white">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="feature-modal-title" className="font-display text-xl font-bold text-white">
              {localizedFeature.title}
            </h2>
            <p className="text-xs text-cyan-300">{localizedFeature.subtitle}</p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          {localizedFeature.description}
        </p>

        <ul className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-sm text-slate-200">
          {localizedFeature.highlights.map((highlight) => (
            <li key={highlight} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
              <span>{highlight}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-white/15 px-5 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
          >
            {copy.modals.closeBtn}
          </button>
          <button
            type="button"
            onClick={() => onTryFeature(localizedFeature.id)}
            className="astra-btn-gradient inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-sm font-medium text-white"
          >
            <span>
              {copy.modals.tryFeaturePrefix} {localizedFeature.title}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
