import {
  SIGN_IN_ROLES,
  StaffRoleCode,
  ValidationResult,
  getUserRoleByCode,
  isValidSignInRole,
} from './heroData';
import {
  generateTemporaryStaffPassword,
  isPasswordDerivedFromBirthDate,
  validateStaffCredentialStrength,
  validateStaffSelfPasswordChange,
} from '../server/staffPasswordRule';

export {
  generateTemporaryStaffPassword,
  isPasswordDerivedFromBirthDate,
  validateStaffCredentialStrength,
  validateStaffSelfPasswordChange,
};

export type StaffAccountStatus = 'active' | 'disabled';
export type StaffInviteStatus = 'pending' | 'accepted' | 'revoked';

export interface StaffAccountRecord {
  userId?: string;
  code: string;
  name: string;
  email: string;
  role: StaffRoleCode;
  status: StaffAccountStatus;
  mustChangePassword?: boolean;
  passwordChangedAt?: string | null;
  inviteStatus?: StaffInviteStatus | null;
  inviteExpiresAt?: string | null;
  mfaEnabled?: boolean;
  mfaEnrolledAt?: string | null;
  departmentId?: string | null;
  position?: string | null;
  createdAt: string;
  updatedAt?: string;
  isBootstrapAdmin?: boolean;
}

export interface StaffProvisionInput {
  name: string;
  email: string;
  role: string;
  createdDate?: string;
  temporaryPassword?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function extractLastNameEmailSlug(fullName: string): string {
  const tokens = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return '';

  const lastToken = tokens[tokens.length - 1];
  const ascii = lastToken
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return ascii;
}

export function buildConstrainedStaffEmail(
  fullName: string,
  role: string,
  existingEmails?: string[],
): string {
  const slug = extractLastNameEmailSlug(fullName);
  const trimmedRole = role.trim().toUpperCase();
  if (!slug || !isValidSignInRole(trimmedRole)) {
    return '';
  }
  const roleLower = trimmedRole.toLowerCase();
  const baseEmail = `${slug}.${roleLower}@lsstudio.com`;
  if (!existingEmails || existingEmails.length === 0) {
    return baseEmail;
  }
  const taken = new Set(existingEmails.map((e) => e.trim().toLowerCase()));
  if (!taken.has(baseEmail)) {
    return baseEmail;
  }
  let suffix = 2;
  while (taken.has(`${slug}${suffix}.${roleLower}@lsstudio.com`)) {
    suffix += 1;
  }
  return `${slug}${suffix}.${roleLower}@lsstudio.com`;
}

export function isMatchingConstrainedStaffEmailClient(
  candidateEmail: string,
  fullName: string,
  role: string,
): boolean {
  const slug = extractLastNameEmailSlug(fullName);
  const trimmedRole = role.trim().toUpperCase();
  if (!slug || !isValidSignInRole(trimmedRole)) return false;
  const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `^${escapedSlug}([2-9]|[1-9][0-9]+)?\\.${trimmedRole.toLowerCase()}@lsstudio\\.com$`,
  );
  return pattern.test(candidateEmail.trim().toLowerCase());
}

export function getTodayDateInputValue(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateInputValue(value: string): boolean {
  if (!DATE_INPUT_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatCreatedDateLabel(isoOrDate: string, lang: 'VN' | 'ENG' = 'VN'): string {
  if (!isoOrDate) return '—';
  if (DATE_INPUT_PATTERN.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split('-');
    return lang === 'VN' ? `${d}/${m}/${y}` : `${y}-${m}-${d}`;
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return lang === 'VN' ? `${d}/${m}/${y}` : `${y}-${m}-${d}`;
}

export function validateStrongPasswordClient(password: string): ValidationResult {
  const res = validateStaffCredentialStrength(password);
  return res.valid ? { valid: true } : { valid: false, error: res.error };
}

export function validateStaffProvisionForm(input: StaffProvisionInput): ValidationResult {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    return { valid: false, error: 'Vui lòng nhập họ tên nhân viên (từ 2 đến 100 ký tự).' };
  }

  if (!isValidSignInRole(input.role)) {
    return {
      valid: false,
      error: 'Chỉ được cấp tài khoản cho các vai trò nghiệp vụ (AD, ACC, CS, KT, HR).',
    };
  }

  if (input.createdDate !== undefined && !isValidDateInputValue(input.createdDate.trim())) {
    return { valid: false, error: 'Vui lòng chọn ngày tạo tài khoản hợp lệ.' };
  }

  const expectedEmail = buildConstrainedStaffEmail(trimmedName, input.role);
  if (!expectedEmail) {
    return {
      valid: false,
      error: 'Tên cuối của nhân viên phải chứa chữ cái hoặc số hợp lệ để tạo email.',
    };
  }

  const trimmedEmail = input.email.trim();
  if (
    !trimmedEmail ||
    trimmedEmail.length > 160 ||
    !EMAIL_PATTERN.test(trimmedEmail) ||
    !isMatchingConstrainedStaffEmailClient(trimmedEmail, trimmedName, input.role)
  ) {
    return {
      valid: false,
      error: `Email đăng nhập phải theo đúng định dạng ${expectedEmail} (hoặc thêm số thứ tự nếu trùng tên).`,
    };
  }

  if (input.temporaryPassword !== undefined && input.temporaryPassword !== '') {
    const pwCheck = validateStaffCredentialStrength(input.temporaryPassword, {
      email: trimmedEmail,
    });
    if (!pwCheck.valid) {
      return {
        valid: false,
        error: pwCheck.error,
      };
    }
  }

  return { valid: true };
}

export function generateReadableStaffPasscode(_role: StaffRoleCode): string {
  return generateTemporaryStaffPassword(14);
}

export function formatProvisionedCredentialsNote(
  account: {
    name: string;
    email: string;
    role: StaffRoleCode;
    createdAt?: string;
    inviteExpiresAt?: string | null;
  },
  handoff: { temporaryPassword?: string; inviteToken?: string },
  lang: 'VN' | 'ENG' = 'VN',
): string {
  const roleLabel = getUserRoleByCode(account.role).label;
  const createdLine = account.createdAt
    ? lang === 'ENG'
      ? `\nCreated Date: ${formatCreatedDateLabel(account.createdAt, 'ENG')}`
      : `\nNgày tạo: ${formatCreatedDateLabel(account.createdAt, 'VN')}`
    : '';
  const expiryLine = account.inviteExpiresAt
    ? lang === 'ENG'
      ? `\nExpires At: ${new Date(account.inviteExpiresAt).toISOString()}`
      : `\nHiệu lực đến: ${new Date(account.inviteExpiresAt).toLocaleString('vi-VN')}`
    : '';
  const tempPwLine = handoff.temporaryPassword
    ? lang === 'ENG'
      ? `\nOne-Time Temporary Password: ${handoff.temporaryPassword}`
      : `\nMật khẩu tạm (dùng 1 lần): ${handoff.temporaryPassword}`
    : '';
  const tokenLine = handoff.inviteToken
    ? lang === 'ENG'
      ? `\nOne-Time Activation Token: ${handoff.inviteToken}`
      : `\nMã kích hoạt 1 lần: ${handoff.inviteToken}`
    : '';

  if (lang === 'ENG') {
    return `L&P Staff Onboarding (${roleLabel} - ${account.role})\nName: ${account.name}\nEmail: ${account.email}${tempPwLine}${tokenLine}${createdLine}${expiryLine}\nSecurity Notice: This credential/token is one-time only. You must set a new personal password on first login.`;
  }
  return `Thông tin kích hoạt tài khoản L&P (${roleLabel} - ${account.role})\nHọ tên: ${account.name}\nEmail: ${account.email}${tempPwLine}${tokenLine}${createdLine}${expiryLine}\nLưu ý bảo mật: Thông tin cấp lần đầu chỉ dùng 1 lần. Nhân viên bắt buộc đổi sang mật khẩu cá nhân ngay khi đăng nhập.`;
}

export function getProvisionableStaffRoles() {
  return SIGN_IN_ROLES;
}
