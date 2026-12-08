import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { DashboardLang } from '../../utils/dashboardLocale';
import { SIGN_IN_ROLES, StaffRoleCode, getUserRoleByCode } from '../../utils/heroData';
import {
  StaffAccountRecord,
  buildConstrainedStaffEmail,
  formatBirthDateLabel,
  formatBirthDateTo8DigitPassword,
  formatCreatedDateLabel,
  formatProvisionedCredentialsNote,
  getTodayDateInputValue,
  validateStaffBirthDatePassword,
  validateStaffProvisionForm,
} from '../../utils/staffProvisioning';
import {
  ApiRequestError,
  adminResetStaffMfa,
  fetchAdminStaffAccounts,
  provisionStaffAccountAsAdmin,
  updateStaffAccountAsAdmin,
} from '../../services/userStorageService';

interface AdminProvisioningPanelProps {
  lang: DashboardLang;
  currentAdminEmail: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onRequestAdminSignIn?: () => void;
  onOpenSettings?: () => void;
}

interface IssuedCredentialCard {
  name: string;
  email: string;
  role: StaffRoleCode;
  birthDate?: string | null;
  password: string;
  createdAt: string;
  actionLabel: string;
}

export function AdminProvisioningPanel({
  lang,
  currentAdminEmail,
  searchQuery,
  onSearchChange,
  onRequestAdminSignIn,
  onOpenSettings,
}: AdminProvisioningPanelProps) {
  const isVn = lang === 'VN';

  const [accounts, setAccounts] = useState<StaffAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [mfaRequiredNotice, setMfaRequiredNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create staff account form
  const [showCreateForm, setShowCreateForm] = useState(true);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRoleCode>('ACC');
  const [staffBirthDate, setStaffBirthDate] = useState('');
  const [createdDate, setCreatedDate] = useState<string>(() => getTodayDateInputValue());
  const [staffPassword, setStaffPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-constrained login email: <last_name>[2..].<role>@lsstudio.com (F21 collision-safe)
  const staffEmail = buildConstrainedStaffEmail(
    staffName,
    staffRole,
    accounts.map((a) => a.email),
  );

  // Issued credentials banner
  const [issuedCard, setIssuedCard] = useState<IssuedCredentialCard | null>(null);
  const [copiedNote, setCopiedNote] = useState(false);

  // Table filtering & inline edits
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRoleCode>('all');
  const [roleDrafts, setRoleDrafts] = useState<Record<string, StaffRoleCode>>({});
  const [resetEmailTarget, setResetEmailTarget] = useState<string | null>(null);
  const [resetBirthDateInput, setResetBirthDateInput] = useState('');
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [rowBusyEmail, setRowBusyEmail] = useState<string | null>(null);
  const [rowNotice, setRowNotice] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setMfaRequiredNotice(null);
    try {
      const list = await fetchAdminStaffAccounts();
      setAccounts(list);
      setAuthRequired(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AUTH_REQUIRED') {
        setAuthRequired(true);
      } else if (
        err instanceof ApiRequestError &&
        (err.code === 'MFA_ENROLLMENT_REQUIRED' || err.code === 'MFA_REQUIRED')
      ) {
        setMfaRequiredNotice(err.message);
      } else {
        setLoadError(msg || (isVn ? 'Không thể tải danh sách tài khoản.' : 'Unable to load staff accounts.'));
      }
    } finally {
      setLoading(false);
    }
  }, [isVn]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleBirthDateChange = (nextDob: string) => {
    setStaffBirthDate(nextDob);
    setFormError(null);
    const derived = formatBirthDateTo8DigitPassword(nextDob);
    if (derived) {
      setStaffPassword(derived);
    }
  };

  const handleSyncPasswordFromBirthDate = () => {
    setFormError(null);
    const derived = formatBirthDateTo8DigitPassword(staffBirthDate);
    if (!derived) {
      setFormError(
        isVn
          ? 'Vui lòng chọn ngày tháng năm sinh của nhân viên trước khi tạo mật khẩu.'
          : 'Please enter the employee date of birth first.',
      );
      return;
    }
    setStaffPassword(derived);
    setShowPassword(true);
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setRowNotice(null);

    const validation = validateStaffProvisionForm({
      name: staffName,
      email: staffEmail,
      birthDate: staffBirthDate,
      password: staffPassword,
      role: staffRole,
      createdDate,
    });
    if (!validation.valid) {
      setFormError(validation.error ?? (isVn ? 'Thông tin chưa hợp lệ.' : 'Invalid account details.'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await provisionStaffAccountAsAdmin({
        name: staffName.trim(),
        email: staffEmail,
        birthDate: staffBirthDate,
        password: staffPassword,
        role: staffRole,
        createdDate,
      });
      setAccounts((prev) => [res.account, ...prev]);
      setIssuedCard({
        name: res.account.name,
        email: staffEmail,
        role: res.account.role,
        birthDate: res.account.birthDate ?? staffBirthDate,
        password: staffPassword,
        createdAt: res.account.createdAt,
        actionLabel: isVn ? 'Tài khoản mới đã sẵn sàng gửi nhân viên' : 'New staff login ready to share',
      });
      setCopiedNote(false);
      setStaffName('');
      setStaffBirthDate('');
      setStaffPassword('');
      setCreatedDate(getTodayDateInputValue());
    } catch (err) {
      if (
        err instanceof ApiRequestError &&
        (err.code === 'MFA_ENROLLMENT_REQUIRED' || err.code === 'MFA_REQUIRED')
      ) {
        setMfaRequiredNotice(err.message);
      } else {
        setFormError(err instanceof Error ? err.message : (isVn ? 'Không thể cấp tài khoản.' : 'Provisioning failed.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!issuedCard) return;
    const text = formatProvisionedCredentialsNote(
      {
        name: issuedCard.name,
        email: issuedCard.email,
        role: issuedCard.role,
        birthDate: issuedCard.birthDate,
        createdAt: issuedCard.createdAt,
      },
      issuedCard.password,
      lang,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(true);
    } catch {
      setCopiedNote(true);
    }
  };

  const handleSaveRoleChange = async (account: StaffAccountRecord, nextRole: StaffRoleCode) => {
    setRowBusyEmail(account.email);
    setRowNotice(null);
    setLoadError(null);
    try {
      const res = await updateStaffAccountAsAdmin(account.email, { role: nextRole });
      setAccounts((prev) => prev.map((a) => (a.email === account.email ? res.account : a)));
      setRoleDrafts((prev) => {
        const next = { ...prev };
        delete next[account.email];
        return next;
      });
      setRowNotice(res.message);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể cập nhật vai trò.');
    } finally {
      setRowBusyEmail(null);
    }
  };

  const handleToggleStatus = async (account: StaffAccountRecord) => {
    const nextStatus = account.status === 'active' ? 'disabled' : 'active';
    setRowBusyEmail(account.email);
    setRowNotice(null);
    setLoadError(null);
    try {
      const res = await updateStaffAccountAsAdmin(account.email, { status: nextStatus });
      setAccounts((prev) => prev.map((a) => (a.email === account.email ? res.account : a)));
      setRowNotice(res.message);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setRowBusyEmail(null);
    }
  };

  const handleResetPasswordSubmit = async (account: StaffAccountRecord) => {
    const effectiveBirthDate = resetBirthDateInput || account.birthDate || '';
    const dobCheck = validateStaffBirthDatePassword(resetPasswordInput, effectiveBirthDate);
    if (!dobCheck.valid) {
      setLoadError(
        dobCheck.error ??
          (isVn
            ? 'Mật khẩu đặt lại phải là đúng 8 chữ số theo ngày tháng năm sinh của nhân viên.'
            : 'Reset password must be the exact 8-digit DDMMYYYY birth date.'),
      );
      return;
    }
    setRowBusyEmail(account.email);
    setLoadError(null);
    try {
      const res = await updateStaffAccountAsAdmin(account.email, {
        password: resetPasswordInput,
        birthDate: effectiveBirthDate,
      });
      setAccounts((prev) => prev.map((a) => (a.email === account.email ? res.account : a)));
      setIssuedCard({
        name: res.account.name,
        email: res.account.email,
        role: res.account.role,
        birthDate: res.account.birthDate ?? effectiveBirthDate,
        password: resetPasswordInput,
        createdAt: res.account.createdAt,
        actionLabel: isVn ? 'Mật khẩu mới vừa được cập nhật theo ngày sinh' : 'Reset password updated from DOB',
      });
      setCopiedNote(false);
      setResetEmailTarget(null);
      setResetBirthDateInput('');
      setResetPasswordInput('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setRowBusyEmail(null);
    }
  };

  const handleResetStaffMfa = async (account: StaffAccountRecord) => {
    setRowBusyEmail(account.email);
    setRowNotice(null);
    setLoadError(null);
    try {
      const res = await adminResetStaffMfa(account.email);
      setAccounts((prev) => prev.map((a) => (a.email === account.email ? res.account : a)));
      setRowNotice(res.message);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể đặt lại MFA.');
    } finally {
      setRowBusyEmail(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleAccounts = accounts.filter((item) => {
    if (roleFilter !== 'all' && item.role !== roleFilter) return false;
    if (!normalizedQuery) return true;
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.email.toLowerCase().includes(normalizedQuery) ||
      item.code.toLowerCase().includes(normalizedQuery) ||
      item.role.toLowerCase().includes(normalizedQuery)
    );
  });

  if (authRequired) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-xl font-bold text-[#1E2545]">
              {isVn ? 'Phân quyền & Cấp tài khoản (Chỉ Admin)' : 'Staff Account Provisioning (Admin Only)'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isVn
                ? 'Vui lòng xác thực lại phiên đăng nhập Quản trị viên (AD) để cấp tài khoản mới và quản lý mật khẩu nhân sự.'
                : 'Please verify your Admin (AD) session to issue or update staff credentials.'}
            </p>
          </div>
          {onRequestAdminSignIn && (
            <button
              type="button"
              onClick={onRequestAdminSignIn}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#222D75]"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{isVn ? 'Đăng nhập lại (Admin)' : 'Sign In as Admin'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (mfaRequiredNotice) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVn ? 'Yêu cầu xác thực 2 bước (MFA)' : 'Two-Factor Authentication Required'}</span>
            </div>
            <h1 className="font-display mt-2 text-xl font-bold text-[#1E2545]">
              {isVn ? 'Cần kích hoạt TOTP MFA trước khi cấp tài khoản' : 'Enable TOTP MFA to Manage Staff Accounts'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{mfaRequiredNotice}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#222D75]"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{isVn ? 'Mở Cài đặt bật MFA' : 'Open MFA Settings'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAccounts()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVn ? 'Thử lại' : 'Retry'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#EEF2FA] px-2.5 py-1 text-[11px] font-semibold text-[#2E3C96]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVn ? 'Quyền duy nhất của Admin (AD)' : 'Admin-Only Provisioning'}</span>
          </div>
          <h1 className="font-display mt-2 text-xl font-bold text-[#1E2545]">
            {isVn ? 'Cấp tài khoản các vai trò nghiệp vụ' : 'Provision Operational Staff Accounts'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isVn
              ? 'Nhân sự Kỹ thuật (KT), Kế toán (ACC), CSKH (CS), Tuyển dụng (HR) không cần tự đăng ký — chỉ cần đăng nhập bằng Email & Mật khẩu Admin cấp tại đây.'
              : 'Staff roles (KT, ACC, CS, HR) do not self-register—they log in directly with credentials issued here.'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAccounts()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isVn ? 'Làm mới' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isVn ? 'Cấp tài khoản mới' : 'New Staff Account'}</span>
          </button>
        </div>
      </div>

      {/* Admin Create Staff Account Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateAccount}
          data-testid="admin-provision-form"
          className="rounded-2xl border border-[#4353C9]/30 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#1E2545]">
              <UserPlus className="h-4.5 w-4.5 text-[#2E3C96]" aria-hidden="true" />
              <span>{isVn ? 'Tạo tài khoản & mật khẩu cho nhân viên' : 'Issue New Employee Login'}</span>
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {isVn ? `${accounts.length} tài khoản đã cấp` : `${accounts.length} accounts`}
            </span>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="provision-staff-name" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Họ và tên nhân viên' : 'Employee Name'}
              </label>
              <input
                id="provision-staff-name"
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Nguyễn Văn An"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="provision-birth-date" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Ngày tháng năm sinh' : 'Date of Birth'}
              </label>
              <div className="relative mt-1.5">
                <Calendar
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="provision-birth-date"
                  type="date"
                  required
                  max={getTodayDateInputValue()}
                  value={staffBirthDate}
                  onChange={(e) => handleBirthDateChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2.5 pr-3 pl-9 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="provision-staff-role" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Vai trò nghiệp vụ' : 'Operational Role'}
              </label>
              <select
                id="provision-staff-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffRoleCode)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm font-medium text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
              >
                {SIGN_IN_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="provision-created-date" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Ngày tạo' : 'Created Date'}
              </label>
              <div className="relative mt-1.5">
                <Calendar
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="provision-created-date"
                  type="date"
                  required
                  value={createdDate}
                  onChange={(e) => setCreatedDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2.5 pr-3 pl-9 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="provision-staff-email" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Email đăng nhập (@lsstudio.com)' : 'Work Email (@lsstudio.com)'}
                </label>
                <span className="rounded-md bg-[#EEF2FA] px-2 py-0.5 text-[10px] font-semibold text-[#2E3C96]">
                  {isVn ? 'Tự động theo ràng buộc' : 'Auto-generated'}
                </span>
              </div>
              <input
                id="provision-staff-email"
                type="email"
                required
                readOnly
                value={staffEmail}
                placeholder={`an.${staffRole.toLowerCase()}@lsstudio.com`}
                className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100/90 px-3.5 py-2.5 font-mono text-sm font-medium text-[#1E2545] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {isVn
                  ? `Quy tắc: <tên cuối>.${staffRole.toLowerCase()}@lsstudio.com (tự cập nhật khi nhập tên hoặc đổi vai trò)`
                  : `Rule: <last_name>.${staffRole.toLowerCase()}@lsstudio.com`}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="provision-staff-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {isVn ? 'Mật khẩu cấp (8 số ngày sinh)' : 'Assigned Password (8-digit DOB)'}
                </label>
                <button
                  type="button"
                  onClick={handleSyncPasswordFromBirthDate}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2E3C96] hover:underline"
                >
                  <Wand2 className="h-3 w-3" aria-hidden="true" />
                  <span>{isVn ? 'Điền theo ngày sinh' : 'Fill from DOB'}</span>
                </button>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="provision-staff-password"
                  type={showPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={staffPassword}
                  onChange={(e) => {
                    setStaffPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={isVn ? 'VD: 03/02/1990 → 03021990' : 'e.g. 03021990 for 03/02/1990'}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2.5 pr-9 pl-3.5 font-mono text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu cấp' : 'Hiện mật khẩu cấp'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {isVn
                  ? 'Ràng buộc: Đúng 8 số DDMMYYYY theo ngày sinh (VD: 03/02/1990 → 03021990). Nhân viên có thể tự đổi sau khi đăng nhập.'
                  : 'Constraint: Exact 8 digits DDMMYYYY matching DOB (e.g. 03021990). Staff can self-change later in Settings.'}
              </p>
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-3 text-xs font-semibold text-rose-600">
              {formError}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              {isVn
                ? 'Khách hàng (KH) đăng ký tự động qua Google/GitHub — không cấp qua biểu mẫu nội bộ.'
                : 'Customer accounts (KH) register via Google/GitHub on the website.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {isVn ? 'Thu gọn' : 'Collapse'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{isVn ? 'Cấp tài khoản' : 'Issue Account'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Issued Credentials Confirmation Card */}
      {issuedCard && (
        <div
          role="status"
          data-testid="issued-credentials-card"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-emerald-950">{issuedCard.actionLabel}</p>
                <p className="mt-1 text-xs text-emerald-900">
                  {isVn ? 'Gửi thông tin này cho' : 'Share these login details with'}{' '}
                  <span className="font-semibold">{issuedCard.name}</span> —{' '}
                  {getUserRoleByCode(issuedCard.role).label} ({issuedCard.role}).{' '}
                  {isVn
                    ? 'Nhân viên có thể tự đổi mật khẩu trong mục Cài đặt sau khi đăng nhập.'
                    : 'Employee can self-change their password in Settings after signing in.'}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-emerald-950">
                  <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-mono">
                    Email: <strong>{issuedCard.email}</strong>
                  </span>
                  {issuedCard.birthDate && (
                    <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-medium tabular-nums">
                      {isVn ? 'Ngày sinh:' : 'DOB:'}{' '}
                      <strong>{formatBirthDateLabel(issuedCard.birthDate, lang)}</strong>
                    </span>
                  )}
                  <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-mono">
                    {isVn ? 'Mật khẩu:' : 'Password:'} <strong>{issuedCard.password}</strong>
                  </span>
                  <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-semibold">
                    {issuedCard.role} — {getUserRoleByCode(issuedCard.role).label}
                  </span>
                  <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-medium tabular-nums">
                    {isVn ? 'Ngày tạo:' : 'Created:'} {formatCreatedDateLabel(issuedCard.createdAt, lang)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyCredentials()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {copiedNote ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {copiedNote
                  ? isVn
                    ? 'Đã sao chép'
                    : 'Copied'
                  : isVn
                    ? 'Sao chép thông tin đăng nhập'
                    : 'Copy Credentials'}
              </span>
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {loadError}
        </p>
      )}
      {rowNotice && (
        <p role="status" className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-[#2E3C96]">
          {rowNotice}
        </p>
      )}

      {/* Staff Accounts Table */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F2F4FA] p-1">
            {(['all', ...SIGN_IN_ROLES.map((r) => r.code)] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setRoleFilter(code)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  roleFilter === code
                    ? 'bg-white text-[#2E3C96] shadow-xs'
                    : 'text-slate-600 hover:text-[#1E2545]'
                }`}
              >
                {code === 'all' ? (isVn ? 'Tất cả' : 'All') : code}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={isVn ? 'Tìm theo tên, email, mã TK...' : 'Search staff accounts...'}
              aria-label={isVn ? 'Tìm kiếm tài khoản nhân sự' : 'Search staff accounts'}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2 pr-3 pl-8 text-xs text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-medium text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#2E3C96]" aria-hidden="true" />
              <span>{isVn ? 'Đang tải danh sách tài khoản...' : 'Loading staff accounts...'}</span>
            </div>
          ) : visibleAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFF] p-8 text-center">
              <p className="text-sm font-semibold text-[#1E2545]">
                {isVn ? 'Chưa có tài khoản nhân sự phù hợp' : 'No matching staff accounts'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isVn
                  ? 'Sử dụng biểu mẫu phía trên để cấp tài khoản cho Kỹ thuật (KT), Kế toán (ACC), CSKH (CS) hoặc Tuyển dụng (HR).'
                  : 'Use the form above to provision credentials for KT, ACC, CS, or HR.'}
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">{isVn ? 'Mã TK' : 'Code'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Nhân sự & Email đăng nhập' : 'Employee & Login Email'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Vai trò nghiệp vụ' : 'Assigned Role'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Ngày sinh' : 'DOB'}</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Ngày tạo' : 'Created'}</th>
                  <th className="py-2.5 pr-4">MFA</th>
                  <th className="py-2.5 pr-4">{isVn ? 'Trạng thái' : 'Status'}</th>
                  <th className="py-2.5 text-right">{isVn ? 'Quản lý' : 'Manage'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleAccounts.map((account) => {
                  const draftedRole = roleDrafts[account.email] ?? account.role;
                  const roleChanged = draftedRole !== account.role;
                  const isBusy = rowBusyEmail === account.email;
                  const isSelfAdmin = account.email === currentAdminEmail.toLowerCase();

                  return (
                    <tr key={account.email} className="transition-colors hover:bg-[#F8FAFF]">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        {account.code}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#1E2545]">{account.name}</p>
                        <p className="text-xs text-slate-500">{account.email}</p>
                        {resetEmailTarget === account.email && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              max={getTodayDateInputValue()}
                              value={resetBirthDateInput}
                              onChange={(e) => {
                                const nextDob = e.target.value;
                                setResetBirthDateInput(nextDob);
                                const derived = formatBirthDateTo8DigitPassword(nextDob);
                                if (derived) setResetPasswordInput(derived);
                              }}
                              aria-label={isVn ? `Ngày sinh của ${account.email}` : `DOB for ${account.email}`}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={8}
                              value={resetPasswordInput}
                              onChange={(e) => setResetPasswordInput(e.target.value)}
                              placeholder={isVn ? '8 số ngày sinh (DDMMYYYY)' : '8-digit DOB'}
                              aria-label={isVn ? `Mật khẩu mới cho ${account.email}` : `New password for ${account.email}`}
                              className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleResetPasswordSubmit(account)}
                              className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#222D75]"
                            >
                              {isVn ? 'Lưu MK' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetEmailTarget(null);
                                setResetBirthDateInput('');
                                setResetPasswordInput('');
                              }}
                              className="cursor-pointer text-[11px] font-medium text-slate-500 hover:text-slate-800"
                            >
                              {isVn ? 'Hủy' : 'Cancel'}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={isVn ? `Vai trò của ${account.name}` : `Role for ${account.name}`}
                            value={draftedRole}
                            disabled={isBusy || account.isBootstrapAdmin}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({
                                ...prev,
                                [account.email]: e.target.value as StaffRoleCode,
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2E3C96] disabled:opacity-60"
                          >
                            {SIGN_IN_ROLES.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.code} — {r.label}
                              </option>
                            ))}
                          </select>
                          {roleChanged && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveRoleChange(account, draftedRole)}
                              className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#222D75]"
                            >
                              {isVn ? 'Lưu' : 'Save'}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-slate-600 tabular-nums">
                        {formatBirthDateLabel(account.birthDate, lang)}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-slate-600 tabular-nums">
                        {formatCreatedDateLabel(account.createdAt, lang)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                            account.mfaEnabled
                              ? 'border-indigo-200 bg-indigo-50 text-[#2E3C96]'
                              : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          {account.mfaEnabled
                            ? isVn
                              ? 'Đã bật TOTP'
                              : 'TOTP On'
                            : isVn
                              ? 'Chưa bật'
                              : 'Off'}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            account.status === 'active'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {account.status === 'active'
                            ? isVn
                              ? 'Đang hoạt động'
                              : 'Active'
                            : isVn
                              ? 'Tạm khóa'
                              : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              const existingDob = account.birthDate ?? '';
                              setResetEmailTarget(account.email);
                              setResetBirthDateInput(existingDob);
                              setResetPasswordInput(formatBirthDateTo8DigitPassword(existingDob));
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            <span>{isVn ? 'Đặt lại MK' : 'Reset'}</span>
                          </button>
                          {account.mfaEnabled && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleResetStaffMfa(account)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-[#2E3C96] hover:bg-indigo-100"
                            >
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>{isVn ? 'Reset MFA' : 'Reset MFA'}</span>
                            </button>
                          )}
                          {!isSelfAdmin && !account.isBootstrapAdmin && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleStatus(account)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {account.status === 'active' ? (
                                <>
                                  <Lock className="h-3 w-3 text-amber-600" aria-hidden="true" />
                                  <span>{isVn ? 'Khóa' : 'Disable'}</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                  <span>{isVn ? 'Mở' : 'Enable'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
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
