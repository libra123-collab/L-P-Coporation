import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  RecordStatus,
  RoleDashboardConfig,
  RoleRecord,
  computeRoleMetricsSummary,
  filterRoleRecords,
} from '../../utils/dashboardData';
import {
  DashboardLang,
  formatDynamicScheduleDateLabel,
  getRecordStatusLabel,
} from '../../utils/dashboardLocale';
import { AuthUser, USER_ROLES, UserRoleCode } from '../../utils/heroData';
import {
  AdminDbDiagnostics,
  DualDbHealthReport,
  StorageSyncStatus,
  detectCurrentClientPlatform,
  formatStorageTargetLabel,
} from '../../utils/storageRouting';
import {
  DashboardSettingsState,
  MfaEnrollResponse,
  MfaStatusResponse,
  changeStaffPassword,
  enrollMfaTotp,
  fetchAdminDbDiagnostics,
  fetchMfaStatus,
  runDualDatabaseHealthCheck,
  verifyMfaEnrollment,
} from '../../services/userStorageService';
import { validateStaffSelfPasswordChange } from '../../utils/staffProvisioning';
import { AdminProvisioningPanel } from './AdminProvisioningPanel';
import { IntakeOrderPanel } from './IntakeOrderPanel';
import { FinanceLedgerPanel } from './FinanceLedgerPanel';
import { DeliveryProjectPanel } from './DeliveryProjectPanel';
import { DocumentVaultPanel } from './DocumentVaultPanel';
import { SupportTicketsPanel } from './SupportTicketsPanel';
import { HrRecruitmentPanel } from './HrRecruitmentPanel';
import { AdminGovernancePanel } from './AdminGovernancePanel';

interface RoleModuleViewProps {
  activeTab: string;
  userName: string;
  userEmail: string;
  lang: DashboardLang;
  emailAlerts: boolean;
  config: RoleDashboardConfig;
  records: RoleRecord[];
  storageStatus: StorageSyncStatus | null;
  searchQuery: string;
  isLiveDb: boolean;
  usingSampleData: boolean;
  actionError: string | null;
  onSearchChange: (q: string) => void;
  onProcessRecord: (recordId: string, nextRole?: UserRoleCode) => void;
  onAddRecord: (input: {
    moduleId: string;
    title: string;
    subtitle: string;
    metricValue: string;
    actionLabel: string;
    completedLabel: string;
    assignedRole?: UserRoleCode;
  }) => void;
  onSaveSettings: (
    next: DashboardSettingsState,
  ) => Promise<{ saved: boolean; settings: DashboardSettingsState; message: string }>;
  onUpdateMfaStatus?: (mfaEnabled: boolean, mfaVerified: boolean) => void;
  onPasswordRotated?: (updatedUser?: AuthUser) => void;
  onLoadSamplePreview: () => void;
  onExitSamplePreview?: () => void;
  onRequestAdminSignIn?: () => void;
  onNavigateTab: (tabId: string) => void;
  onToggleLang: () => void;
  onBackToWebsite: () => void;
}

const STATUS_STYLE: Record<RecordStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  in_progress: 'bg-indigo-50 text-[#2E3C96] border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  alert: 'bg-rose-50 text-rose-800 border-rose-200',
};

export function RoleModuleView({
  activeTab,
  userName,
  userEmail,
  lang,
  emailAlerts: initialEmailAlerts,
  config,
  records,
  storageStatus,
  searchQuery,
  isLiveDb,
  usingSampleData,
  actionError,
  onSearchChange,
  onProcessRecord,
  onAddRecord,
  onSaveSettings,
  onUpdateMfaStatus,
  onPasswordRotated,
  onLoadSamplePreview,
  onExitSamplePreview,
  onRequestAdminSignIn,
  onNavigateTab,
  onToggleLang,
  onBackToWebsite,
}: RoleModuleViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | RecordStatus>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newMetric, setNewMetric] = useState('');
  const [newAssignedRole, setNewAssignedRole] = useState<UserRoleCode>('KH');
  const [roleEdits, setRoleEdits] = useState<Record<string, UserRoleCode>>({});

  // Settings form state
  const [draftName, setDraftName] = useState(userName);
  const [emailAlerts, setEmailAlerts] = useState(initialEmailAlerts);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    setDraftName(userName);
  }, [userName]);

  useEffect(() => {
    setEmailAlerts(initialEmailAlerts);
  }, [initialEmailAlerts]);
  const [dbReport, setDbReport] = useState<DualDbHealthReport | null>(null);
  const [adminDiag, setAdminDiag] = useState<AdminDbDiagnostics | null>(null);
  const [checkingDb, setCheckingDb] = useState(false);

  // Staff TOTP MFA management state (CM-01 / F09)
  const [mfaStatus, setMfaStatus] = useState<MfaStatusResponse | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaEnrollData, setMfaEnrollData] = useState<MfaEnrollResponse | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[] | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaSuccess, setMfaSuccess] = useState<string | null>(null);

  // Staff self-service password change state
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showChangePasswords, setShowChangePasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState<string | null>(null);
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState<string | null>(null);

  const isStaffAccount = config.roleCode !== 'KH';

  useEffect(() => {
    if (activeTab !== 'settings' || !isStaffAccount) return;
    let cancelled = false;
    setMfaLoading(true);
    setMfaError(null);
    void fetchMfaStatus()
      .then((res) => {
        if (!cancelled) setMfaStatus(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setMfaError(err instanceof Error ? err.message : 'Không thể tải trạng thái MFA.');
        }
      })
      .finally(() => {
        if (!cancelled) setMfaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, isStaffAccount, userEmail]);

  const handleStartMfaEnroll = async () => {
    setMfaError(null);
    setMfaSuccess(null);
    setMfaRecoveryCodes(null);
    setMfaLoading(true);
    try {
      const data = await enrollMfaTotp();
      setMfaEnrollData(data);
      setMfaVerifyCode('');
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Không thể khởi tạo khóa TOTP MFA.');
    } finally {
      setMfaLoading(false);
    }
  };

  const handleConfirmMfaEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaVerifyCode.trim()) {
      setMfaError(isVn ? 'Vui lòng nhập mã TOTP 6 chữ số.' : 'Enter the 6-digit TOTP code.');
      return;
    }
    setMfaError(null);
    setMfaLoading(true);
    try {
      const res = await verifyMfaEnrollment(mfaVerifyCode);
      setMfaEnrollData(null);
      setMfaVerifyCode('');
      setMfaRecoveryCodes(res.recoveryCodes);
      setMfaStatus((prev) => ({
        enabled: true,
        mfaVerified: true,
        enrolledAt: res.enrolledAt,
        recoveryCodesRemaining: res.recoveryCodes.length,
        requiredForSensitiveActions: prev?.requiredForSensitiveActions ?? false,
      }));
      onUpdateMfaStatus?.(true, true);
      setMfaSuccess(
        isVn
          ? 'Đã bật xác thực 2 bước (TOTP MFA). Hãy lưu lại 8 mã khôi phục bên dưới.'
          : 'TOTP MFA enabled. Save your 8 one-time recovery codes below.',
      );
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Mã TOTP không hợp lệ.');
    } finally {
      setMfaLoading(false);
    }
  };

  const isVn = lang === 'VN';
  const detectedPlatform = storageStatus?.platform ?? detectCurrentClientPlatform();
  const activeNavItem = config.sidebarItems.find((item) => item.id === activeTab);
  const summary = computeRoleMetricsSummary(records);

  const handleRunDbDiagnostics = async () => {
    setCheckingDb(true);
    try {
      const [report, adminStats] = await Promise.all([
        runDualDatabaseHealthCheck(detectedPlatform),
        config.roleCode === 'AD' ? fetchAdminDbDiagnostics() : Promise.resolve(null),
      ]);
      setDbReport(report);
      setAdminDiag(adminStats);
    } finally {
      setCheckingDb(false);
    }
  };

  if (activeTab === 'settings') {
    const handleSaveSettings = async (e: FormEvent) => {
      e.preventDefault();
      setSavedNotice(null);
      setSettingsError(null);
      if (draftName.trim().length < 2) {
        setSettingsError(
          isVn ? 'Tên hiển thị phải có ít nhất 2 ký tự.' : 'Display name must be at least 2 characters.',
        );
        return;
      }
      setSavingSettings(true);
      try {
        const res = await onSaveSettings({
          displayName: draftName.trim(),
          emailAlerts,
          preferredLang: lang,
        });
        setSavedNotice(res.message);
      } catch (err) {
        setSettingsError(
          err instanceof Error
            ? err.message
            : isVn
              ? 'Không thể lưu cài đặt vào cơ sở dữ liệu.'
              : 'Unable to save settings to database.',
        );
      } finally {
        setSavingSettings(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {isVn ? 'Cài đặt tài khoản & Vai trò' : 'Workspace Settings'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isVn ? 'Vai trò hiện tại:' : 'Active role:'}{' '}
            <span className="font-semibold text-[#2E3C96]">
              {config.roleTitle} ({config.roleCode})
            </span>{' '}
            · {config.portalLabel}
          </p>

          <form onSubmit={handleSaveSettings} className="mt-6 max-w-lg space-y-4">
            <div>
              <label htmlFor="dash-display-name" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Tên hiển thị' : 'Display Name'}
              </label>
              <input
                id="dash-display-name"
                type="text"
                value={draftName}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  setSavedNotice(null);
                  setSettingsError(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#1E2545]">
                  {isVn ? 'Thông báo xử lý công việc' : 'Workflow Notifications'}
                </p>
                <p className="text-xs text-slate-500">
                  {isVn
                    ? `Nhận cảnh báo tức thì cho các hạng mục ${config.roleTitle}`
                    : `Receive instant alerts for ${config.roleTitle} items`}
                </p>
              </div>
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                aria-label={isVn ? 'Bật thông báo xử lý công việc' : 'Toggle workflow notifications'}
                className="h-4 w-4 accent-[#2E3C96]"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#1E2545]">
                  {isVn ? 'Ngôn ngữ giao diện' : 'Interface Language'}
                </p>
                <p className="text-xs text-slate-500">
                  {isVn ? 'Đang dùng: Tiếng Việt (VN)' : 'Current: English (ENG)'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleLang}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2E3C96] hover:bg-[#EEF2FA]"
              >
                {isVn ? 'Chuyển sang English' : 'Chuyển sang Tiếng Việt'}
              </button>
            </div>

            {savedNotice && (
              <p className="text-xs font-semibold text-emerald-700" role="status">
                {savedNotice}
              </p>
            )}

            {settingsError && (
              <p className="text-xs font-semibold text-rose-700" role="alert">
                {settingsError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
              >
                {savingSettings
                  ? isVn
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : isVn
                    ? 'Lưu thay đổi'
                    : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={onBackToWebsite}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {isVn ? 'Về trang chủ AstraAI' : 'Back to AstraAI Website'}
              </button>
            </div>
          </form>
        </div>

        {isStaffAccount && (
          <div
            data-testid="staff-change-password-card"
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#1E2545]">
                  <KeyRound className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
                  <span>{isVn ? 'Đổi mật khẩu tài khoản' : 'Change Account Password'}</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {isVn
                    ? 'Đổi sang mật khẩu cá nhân mạnh (tối thiểu 8 ký tự gồm chữ cái và chữ số; không dùng ngày sinh hoặc chuỗi 8 chữ số).'
                    : 'Update to a strong personal password (at least 8 characters with letters and digits; DOB or 8-digit numbers are rejected).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePasswords((prev) => !prev)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {showChangePasswords ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showChangePasswords
                    ? isVn
                      ? 'Ẩn mật khẩu'
                      : 'Hide passwords'
                    : isVn
                      ? 'Hiện mật khẩu'
                      : 'Show passwords'}
                </span>
              </button>
            </div>

            <form
              onSubmit={async (e: FormEvent) => {
                e.preventDefault();
                setPasswordChangeError(null);
                setPasswordChangeSuccess(null);
                const check = validateStaffSelfPasswordChange({
                  currentPassword: currentPasswordInput,
                  newPassword: newPasswordInput,
                  confirmPassword: confirmPasswordInput,
                  email: userEmail,
                  lang,
                });
                if (!check.valid) {
                  setPasswordChangeError(
                    check.error ?? (isVn ? 'Thông tin mật khẩu chưa hợp lệ.' : 'Invalid password input.'),
                  );
                  return;
                }
                setChangingPassword(true);
                try {
                  const res = await changeStaffPassword({
                    currentPassword: currentPasswordInput,
                    newPassword: newPasswordInput,
                    confirmPassword: confirmPasswordInput,
                  });
                  setPasswordChangeSuccess(res.message);
                  setCurrentPasswordInput('');
                  setNewPasswordInput('');
                  setConfirmPasswordInput('');
                  onPasswordRotated?.(res.user);
                } catch (err) {
                  setPasswordChangeError(
                    err instanceof Error
                      ? err.message
                      : isVn
                        ? 'Không thể đổi mật khẩu.'
                        : 'Failed to change password.',
                  );
                } finally {
                  setChangingPassword(false);
                }
              }}
              className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-3"
            >
              <div>
                <label htmlFor="settings-current-password" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Mật khẩu hiện tại' : 'Current Password'}
                </label>
                <input
                  id="settings-current-password"
                  type={showChangePasswords ? 'text' : 'password'}
                  required
                  value={currentPasswordInput}
                  onChange={(e) => {
                    setCurrentPasswordInput(e.target.value);
                    setPasswordChangeError(null);
                    setPasswordChangeSuccess(null);
                  }}
                  placeholder={isVn ? 'Nhập mật khẩu hiện tại' : 'Current password'}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="settings-new-password" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Mật khẩu mới' : 'New Password'}
                </label>
                <input
                  id="settings-new-password"
                  type={showChangePasswords ? 'text' : 'password'}
                  required
                  value={newPasswordInput}
                  onChange={(e) => {
                    setNewPasswordInput(e.target.value);
                    setPasswordChangeError(null);
                    setPasswordChangeSuccess(null);
                  }}
                  placeholder={isVn ? '≥8 ký tự (chữ + số)' : '8+ chars (letter + digit)'}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="settings-confirm-password" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Xác nhận mật khẩu mới' : 'Confirm New Password'}
                </label>
                <input
                  id="settings-confirm-password"
                  type={showChangePasswords ? 'text' : 'password'}
                  required
                  value={confirmPasswordInput}
                  onChange={(e) => {
                    setConfirmPasswordInput(e.target.value);
                    setPasswordChangeError(null);
                    setPasswordChangeSuccess(null);
                  }}
                  placeholder={isVn ? 'Nhập lại mật khẩu mới' : 'Re-enter new password'}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
              </div>

              {(passwordChangeError || passwordChangeSuccess) && (
                <div className="sm:col-span-3">
                  {passwordChangeError && (
                    <p role="alert" className="text-xs font-semibold text-rose-700">
                      {passwordChangeError}
                    </p>
                  )}
                  {passwordChangeSuccess && (
                    <p role="status" className="text-xs font-semibold text-emerald-700">
                      {passwordChangeSuccess}
                    </p>
                  )}
                </div>
              )}

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
                >
                  {changingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>{isVn ? 'Cập nhật mật khẩu mới' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {isStaffAccount && (
          <div
            data-testid="staff-mfa-settings-card"
            className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#1E2545]">
                  <ShieldCheck className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
                  <span>{isVn ? 'Xác thực 2 bước (TOTP MFA)' : 'Two-Factor Authentication (TOTP MFA)'}</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {isVn
                    ? 'Bảo vệ tài khoản nhân sự và quyền Admin (AD) bằng ứng dụng xác thực TOTP chuẩn RFC 6238 cùng mã khôi phục một lần.'
                    : 'Protect staff and Admin actions with RFC 6238 TOTP authenticator codes and single-use recovery codes.'}
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center rounded-lg border px-3 py-1 text-xs font-semibold ${
                  mfaStatus?.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {mfaStatus?.enabled
                  ? isVn
                    ? `Đã kích hoạt (${mfaStatus.recoveryCodesRemaining} mã khôi phục)`
                    : `Enabled (${mfaStatus.recoveryCodesRemaining} recovery codes)`
                  : isVn
                    ? 'Chưa bật MFA'
                    : 'Not enrolled'}
              </span>
            </div>

            {mfaError && (
              <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">
                {mfaError}
              </p>
            )}
            {mfaSuccess && (
              <p role="status" className="mt-3 text-xs font-semibold text-emerald-700">
                {mfaSuccess}
              </p>
            )}

            {mfaRecoveryCodes && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-950">
                    {isVn ? 'Mã khôi phục một lần (chỉ hiển thị 1 lần)' : 'One-Time Recovery Codes'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(mfaRecoveryCodes.join('\n'))}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{isVn ? 'Sao chép' : 'Copy'}</span>
                  </button>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {mfaRecoveryCodes.map((code) => (
                    <code
                      key={code}
                      className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-bold text-emerald-950"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {mfaEnrollData ? (
              <form onSubmit={handleConfirmMfaEnroll} className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
                <p className="text-xs font-semibold text-[#1E2545]">
                  {isVn
                    ? 'Bước 1: Thêm khóa TOTP vào Google Authenticator / 1Password / Authy'
                    : 'Step 1: Add secret to your TOTP authenticator app'}
                </p>
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                  <p className="text-slate-500">{isVn ? 'Khóa thủ công (Base32):' : 'Manual Secret:'}</p>
                  <p className="mt-1 font-mono font-bold break-all text-[#2E3C96]">{mfaEnrollData.manualEntryKey}</p>
                  <p className="mt-2 text-slate-500">URI (otpauth):</p>
                  <p className="mt-0.5 font-mono text-[11px] break-all text-slate-600">{mfaEnrollData.otpauthUri}</p>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[200px] flex-1">
                    <label htmlFor="settings-mfa-verify-code" className="block text-xs font-semibold text-slate-700">
                      {isVn ? 'Bước 2: Nhập mã 6 số để xác nhận' : 'Step 2: Enter 6-digit code to verify'}
                    </label>
                    <input
                      id="settings-mfa-verify-code"
                      type="text"
                      inputMode="numeric"
                      value={mfaVerifyCode}
                      onChange={(e) => setMfaVerifyCode(e.target.value)}
                      placeholder="123456"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={mfaLoading}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75] disabled:opacity-60"
                  >
                    {mfaLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{isVn ? 'Kích hoạt MFA' : 'Verify & Enable'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMfaEnrollData(null)}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {isVn ? 'Hủy' : 'Cancel'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4">
                <button
                  type="button"
                  disabled={mfaLoading}
                  onClick={() => void handleStartMfaEnroll()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {mfaStatus?.enabled
                      ? isVn
                        ? 'Thiết lập lại khóa TOTP mới'
                        : 'Re-enroll TOTP MFA'
                      : isVn
                        ? 'Thiết lập TOTP MFA'
                        : 'Enroll TOTP MFA'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Unified Database Connection Diagnostics (MongoDB & Firebase) */}
        <div
          data-testid="database-diagnostics-card"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1E2545]">
                {isVn
                  ? 'Kết nối Cơ sở dữ liệu (MongoDB & Firebase)'
                  : 'Database Routing & Connection Check'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {isVn ? (
                  <>
                    Cả Website &amp; Điện thoại dùng nguồn dữ liệu hợp nhất tại{' '}
                    <strong className="text-[#2E3C96]">MongoDB</strong> ·{' '}
                    <strong className="text-[#2E3C96]">Firebase</strong> phục vụ xác thực Google
                    OAuth &amp; kiểm tra kết nối.
                  </>
                ) : (
                  <>
                    Website &amp; Mobile both persist operational data in unified{' '}
                    <strong className="text-[#2E3C96]">MongoDB</strong> ·{' '}
                    <strong className="text-[#2E3C96]">Firebase</strong> handles verified Google
                    OAuth &amp; connectivity checks.
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunDbDiagnostics}
              disabled={checkingDb}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingDb ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>
                {checkingDb
                  ? isVn
                    ? 'Đang kiểm tra cả hai CSDL...'
                    : 'Testing Both Databases...'
                  : isVn
                    ? 'Kiểm tra MongoDB & Firebase'
                    : 'Test MongoDB & Firebase'}
              </span>
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-[#1E2545]">
                {detectedPlatform === 'mobile' ? (
                  <Smartphone className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                ) : (
                  <Monitor className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                )}
                <span>
                  {isVn ? 'Tuyến lưu trữ hiện tại:' : 'Active Device Route:'}{' '}
                  {formatStorageTargetLabel(detectedPlatform, lang)}
                </span>
              </span>
              <span
                className={`text-xs font-semibold ${
                  storageStatus?.synced ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {storageStatus?.synced
                  ? isVn
                    ? `Đã đồng bộ (${storageStatus.engine.toUpperCase()})`
                    : `Synced (${storageStatus.engine.toUpperCase()})`
                  : isVn
                    ? 'Sẵn sàng / Chờ cấu hình khóa live'
                    : 'Ready / Pending Live Credentials'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              {isVn ? 'Tài khoản:' : 'Account:'}{' '}
              <span className="font-medium text-[#1E2545]">{userEmail}</span> —{' '}
              {storageStatus?.message || formatStorageTargetLabel(detectedPlatform, lang)}
            </p>
          </div>

          {dbReport && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E2545]">
                    <Database className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                    <span>{isVn ? 'MongoDB (CSDL hợp nhất)' : 'MongoDB (Unified DB)'}</span>
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      dbReport.mongodb.connected ? 'text-emerald-700' : 'text-amber-800'
                    }`}
                  >
                    {dbReport.mongodb.connected
                      ? isVn
                        ? `Đã kết nối · ${dbReport.mongodb.latencyMs}ms`
                        : `Connected · ${dbReport.mongodb.latencyMs}ms`
                      : dbReport.mongodb.status === 'not_configured'
                        ? isVn
                          ? 'Cần cấu hình MONGODB_URI'
                          : 'Needs MONGODB_URI'
                        : isVn
                          ? 'Lỗi kết nối'
                          : 'Connection Error'}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{dbReport.mongodb.message}</p>
                {adminDiag?.connected && (
                  <div className="mt-2 space-y-2 border-t border-slate-200/80 pt-2">
                    <p className="text-[11px] font-medium text-slate-600 tabular-nums">
                      DB: <span className="font-semibold text-[#1E2545]">{adminDiag.databaseName}</span> ·{' '}
                      {isVn ? 'Người dùng' : 'Users'}: {adminDiag.usersCount ?? 0} ·{' '}
                      {isVn ? 'Nhân sự' : 'Staff'}: {adminDiag.staffCount} ·{' '}
                      {isVn ? 'Bản ghi' : 'Records'}: {adminDiag.recordsCount ?? 0}
                    </p>
                    {adminDiag.indexHealth && (
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {isVn ? 'Chỉ mục (Indexes)' : 'Index Health'}:{' '}
                        <span
                          className={`font-semibold ${
                            adminDiag.indexHealth.status === 'healthy'
                              ? 'text-emerald-700'
                              : adminDiag.indexHealth.status === 'degraded'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {adminDiag.indexHealth.status}
                        </span>{' '}
                        · {isVn ? 'Đã xác minh' : 'Verified'}: {adminDiag.indexHealth.verifiedCount} ·{' '}
                        {isVn ? 'Trùng khóa' : 'Duplicates'}: {adminDiag.indexHealth.duplicateConflictsCount} ·{' '}
                        {isVn ? 'Lỗi' : 'Failures'}: {adminDiag.indexHealth.failuresCount}
                      </p>
                    )}
                    {adminDiag.migrationStatus && (
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Migration:{' '}
                        <span className="font-mono font-semibold text-[#1E2545]">
                          {adminDiag.migrationStatus.version}
                        </span>{' '}
                        ({adminDiag.migrationStatus.applied ? (isVn ? 'Đã áp dụng' : 'Applied') : (isVn ? 'Chờ chạy' : 'Pending')})
                      </p>
                    )}
                    {adminDiag.collections && (
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-slate-200/70 bg-white px-2.5 py-2 text-[11px] text-slate-600 tabular-nums sm:grid-cols-3">
                        {Object.entries(adminDiag.collections).map(([colName, count]) => (
                          <div key={colName} className="flex items-center justify-between gap-1">
                            <span className="truncate font-mono text-[10px] text-slate-500">{colName}</span>
                            <span className="font-semibold text-[#1E2545]">{count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E2545]">
                    <Database className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                    <span>{isVn ? 'Firebase (Auth & Kết nối)' : 'Firebase (Auth & Connectivity)'}</span>
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      dbReport.firebase.connected ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {dbReport.firebase.connected
                      ? isVn
                        ? `Đã kết nối · ${dbReport.firebase.latencyMs}ms`
                        : `Connected · ${dbReport.firebase.latencyMs}ms`
                      : dbReport.firebase.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{dbReport.firebase.message}</p>
                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  {isVn ? 'Dự án' : 'Project'}: {dbReport.firebase.projectId} · Auth:{' '}
                  {dbReport.firebase.signedInEmail ||
                    (isVn ? 'Chưa đăng nhập bằng Google' : 'Not signed in with Google')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'schedule') {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {activeNavItem ? (isVn ? activeNavItem.viLabel : activeNavItem.label) : isVn ? 'Lịch làm việc' : 'Schedule'}
          </h1>
          <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
            {isVn ? 'Lịch mẫu (Demo Preview)' : 'Demo Preview Template'}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {config.roleTitle} ({config.roleCode}) ·{' '}
          {isVn ? 'Kế hoạch hôm nay & ngày mai' : 'Today & Tomorrow timeline'}
        </p>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {(['Today', 'Tomorrow'] as const).map((day) => (
            <div key={day} className="space-y-3">
              <h2 className="text-sm font-bold text-[#2E3C96]">
                {formatDynamicScheduleDateLabel(day, lang)}
              </h2>
              {config.scheduleByDay[day].map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1E2545]">{slot.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{slot.meta}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#EEF2FA] px-2.5 py-1 text-xs font-semibold text-[#2E3C96] tabular-nums">
                    {slot.timeSlot}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (config.roleCode === 'AD' && activeTab === 'users') {
    return (
      <AdminProvisioningPanel
        lang={lang}
        currentAdminEmail={userEmail}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        onRequestAdminSignIn={onRequestAdminSignIn}
        onOpenSettings={() => onNavigateTab('settings')}
      />
    );
  }

  if (
    activeTab === 'catalog' ||
    activeTab === 'requests' ||
    activeTab === 'assessments' ||
    activeTab === 'quotes' ||
    activeTab === 'orders'
  ) {
    return (
      <IntakeOrderPanel
        role={config.roleCode}
        lang={lang}
        mode={activeTab}
        onGoToFinance={() => onNavigateTab('payments')}
        onGoToProjects={() => onNavigateTab('projects')}
      />
    );
  }

  if (activeTab === 'payments') {
    return <FinanceLedgerPanel role={config.roleCode} lang={lang} />;
  }

  if (activeTab === 'projects') {
    return <DeliveryProjectPanel role={config.roleCode} lang={lang} />;
  }

  if (activeTab === 'documents') {
    return <DocumentVaultPanel role={config.roleCode} lang={lang} />;
  }

  if (activeTab === 'tickets') {
    return <SupportTicketsPanel role={config.roleCode} lang={lang} />;
  }

  if (activeTab === 'hr_jobs' || activeTab === 'hr_candidates' || activeTab === 'hr_onboarding') {
    const hrMode =
      activeTab === 'hr_jobs'
        ? 'jobs'
        : activeTab === 'hr_candidates'
          ? 'candidates'
          : 'onboarding';
    return <HrRecruitmentPanel role={config.roleCode} lang={lang} mode={hrMode} />;
  }

  if (
    config.roleCode === 'AD' &&
    (activeTab === 'exceptions' || activeTab === 'policies' || activeTab === 'logs')
  ) {
    return <AdminGovernancePanel lang={lang} mode={activeTab} />;
  }

  // Standard operational records view (F16: never fallback across modules when activeTab is empty)
  const visibleRecords = filterRoleRecords(records, activeTab, statusFilter, searchQuery);
  const isReadOnlyDemo = usingSampleData || !isLiveDb;

  const handleCreateRecord = (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) return;
    if (!newTitle.trim()) return;
    onAddRecord({
      moduleId: activeTab,
      title: newTitle,
      subtitle: newSubtitle,
      metricValue:
        newMetric ||
        (config.roleCode === 'AD'
          ? `${newAssignedRole} Role`
          : isVn
            ? 'Đang mở'
            : 'Active'),
      actionLabel: config.initialRecords[0]?.actionLabel ?? (isVn ? 'Xử lý' : 'Process'),
      completedLabel: config.initialRecords[0]?.completedLabel ?? (isVn ? 'Hoàn tất' : 'Completed'),
      assignedRole: config.roleCode === 'AD' ? newAssignedRole : undefined,
    });
    setNewTitle('');
    setNewSubtitle('');
    setNewMetric('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-5">
      {isReadOnlyDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          <span>
            {isVn
              ? 'Đang ở chế độ Xem thử dữ liệu mẫu (Chỉ đọc) — thao tác ghi/cập nhật vào dữ liệu thực bị khóa.'
              : 'Read-only Demo Preview mode — live database writes are disabled.'}
          </span>
          {isLiveDb && onExitSamplePreview && (
            <button
              type="button"
              onClick={onExitSamplePreview}
              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              {isVn ? 'Quay lại Dữ liệu thực' : 'Return to Live Data'}
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Header & Summary Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {activeNavItem ? (isVn ? activeNavItem.viLabel : activeNavItem.label) : config.portalLabel}
          </h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {config.roleTitle} ({config.roleCode}) ·{' '}
            {isVn
              ? `Đã xử lý ${summary.completed}/${summary.total} hạng mục (${summary.completionRate}%)`
              : `${summary.completed}/${summary.total} processed (${summary.completionRate}%)`}
            {' · '}
            <span className={isLiveDb && !usingSampleData ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
              {isLiveDb && !usingSampleData
                ? isVn
                  ? 'Dữ liệu thực MongoDB'
                  : 'Live MongoDB'
                : isVn
                  ? 'Dữ liệu mẫu (Chỉ đọc)'
                  : 'Demo Preview (Read-only)'}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={isReadOnlyDemo}
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{config.newRecordLabel}</span>
        </button>
      </div>

      {/* Inline Create Record Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateRecord}
          className="rounded-2xl border border-[#4353C9]/35 bg-white p-5 shadow-xs"
        >
          <h2 className="font-display text-sm font-bold text-[#1E2545]">
            {config.newRecordLabel}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isVn ? 'Tiêu đề / Tên tài khoản' : 'Title / Item name'}
              aria-label={isVn ? 'Tiêu đề bản ghi mới' : 'New record title'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
            />
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder={isVn ? 'Chi tiết / Ghi chú phụ trách' : 'Details / Owner notes'}
              aria-label={isVn ? 'Chi tiết bản ghi mới' : 'New record details'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
            />
            {config.roleCode === 'AD' ? (
              <select
                aria-label={isVn ? 'Chọn vai trò cấp quyền' : 'Assign role'}
                value={newAssignedRole}
                onChange={(e) => setNewAssignedRole(e.target.value as UserRoleCode)}
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
              >
                {USER_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={newMetric}
                onChange={(e) => setNewMetric(e.target.value)}
                placeholder={isVn ? 'Giá trị / Mức độ ưu tiên' : 'Amount / Priority'}
                aria-label={isVn ? 'Giá trị bản ghi mới' : 'New record metric'}
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-sm text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
              />
            )}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {isVn ? 'Hủy bỏ' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
            >
              {isVn ? 'Thêm mới' : 'Add Item'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Records Table Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F2F4FA] p-1">
            {(['all', 'pending', 'in_progress', 'alert', 'completed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === status
                    ? 'bg-white text-[#2E3C96] shadow-xs'
                    : 'text-slate-600 hover:text-[#1E2545]'
                }`}
              >
                {status === 'all' ? (isVn ? 'Tất cả' : 'All') : getRecordStatusLabel(status, lang)}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:max-w-[250px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={isVn ? 'Lọc bản ghi...' : 'Filter records...'}
              aria-label={isVn ? 'Lọc danh sách bản ghi' : 'Filter role records'}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2 pr-3 pl-8 text-xs text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {visibleRecords.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFF] p-8 text-center">
              <p className="text-sm font-semibold text-[#1E2545]">
                {records.length === 0 && isLiveDb
                  ? isVn
                    ? 'Chưa có dữ liệu công việc nào được lưu trong MongoDB'
                    : 'No persisted records yet in MongoDB'
                  : isVn
                    ? 'Không tìm thấy bản ghi phù hợp'
                    : 'No matching items found'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isVn
                  ? `Hãy tạo mới một hạng mục ${config.roleTitle} ở nút phía trên hoặc tải dữ liệu mẫu xem thử.`
                  : `Create a new ${config.roleTitle} entry above or load sample preview items.`}
              </p>
              {records.length === 0 && isLiveDb && (
                <button
                  type="button"
                  onClick={onLoadSamplePreview}
                  className="mt-3 cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2E3C96] hover:bg-[#EEF2FA]"
                >
                  {isVn ? 'Tải dữ liệu mẫu xem thử' : 'Load sample preview'}
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">{isVn ? 'Mã' : 'ID'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Hạng mục / Quy trình' : 'Item / Workflow'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Vai trò / Giá trị' : 'Value / Role'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Trạng thái' : 'Status'}</th>
                  <th className="py-2.5 text-right">{isVn ? 'Thao tác' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRecords.map((record) => {
                  const statusLabel =
                    record.status === 'completed'
                      ? record.completedLabel
                      : getRecordStatusLabel(record.status, lang);
                  const selectedRole = roleEdits[record.id] ?? record.assignedRole ?? 'KH';
                  return (
                    <tr key={record.id} className="transition-colors hover:bg-[#F8FAFF]">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {record.code}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#1E2545]">{record.title}</p>
                        <p className="text-xs text-slate-500">{record.subtitle}</p>
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#1E2545] tabular-nums">
                        {config.roleCode === 'AD' && record.assignedRole ? (
                          <select
                            aria-label={isVn ? `Vai trò của ${record.title}` : `Role for ${record.title}`}
                            value={selectedRole}
                            onChange={(e) =>
                              setRoleEdits((prev) => ({
                                ...prev,
                                [record.id]: e.target.value as UserRoleCode,
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2E3C96]"
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.code} — {r.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          record.metricValue
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[record.status]}`}
                        >
                          {record.status === 'completed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : record.status === 'alert' ? (
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {record.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isVn ? 'Đã xong' : 'Done'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isReadOnlyDemo}
                            onClick={() =>
                              onProcessRecord(
                                record.id,
                                config.roleCode === 'AD' && record.assignedRole
                                  ? selectedRole
                                  : undefined,
                              )
                            }
                            className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {record.actionLabel}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
