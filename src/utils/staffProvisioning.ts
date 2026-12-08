import {
  SIGN_IN_ROLES,
  StaffRoleCode,
  ValidationResult,
  getUserRoleByCode,
  isValidSignInRole,
} from './heroData';
import {
  formatBirthDateLabel,
  formatBirthDateTo8DigitPassword,
  isValidBirthDateInput,
  normalizeBirthDateInput,
  validateStaffBirthDatePassword,
  validateStaffSelfPasswordChange,
} from '../server/staffPasswordRule';

export {
  formatBirthDateLabel,
  formatBirthDateTo8DigitPassword,
  isValidBirthDateInput,
  normalizeBirthDateInput,
  validateStaffBirthDatePassword,
  validateStaffSelfPasswordChange,
};

export type StaffAccountStatus = 'active' | 'disabled';

export interface StaffAccountRecord {
  userId?: string;
  code: string;
  name: string;
  email: string;
  role: StaffRoleCode;
  status: StaffAccountStatus;
  birthDate?: string | null;
  passwordChangedAt?: string | null;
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
  birthDate: string;
  password: string;
  role: string;
  createdDate?: string;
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
  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[A-Za-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return {
      valid: false,
      error: 'Mật khẩu phải từ 8–128 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số.',
    };
  }
  return { valid: true };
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

  const dobPwCheck = validateStaffBirthDatePassword(input.password, input.birthDate);
  if (!dobPwCheck.valid) {
    return {
      valid: false,
      error: dobPwCheck.error,
    };
  }

  return { valid: true };
}

export function generateReadableStaffPasscode(role: StaffRoleCode): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const suffixLength = 6;
  const bytes = new Uint8Array(suffixLength);

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < suffixLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let suffix = '';
  for (let i = 0; i < suffixLength; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${role}-${suffix}!`;
}

export function formatProvisionedCredentialsNote(
  account: {
    name: string;
    email: string;
    role: StaffRoleCode;
    birthDate?: string | null;
    createdAt?: string;
  },
  password: string,
  lang: 'VN' | 'ENG' = 'VN',
): string {
  const roleLabel = getUserRoleByCode(account.role).label;
  const birthLine = account.birthDate
    ? lang === 'ENG'
      ? `\nDate of Birth: ${formatBirthDateLabel(account.birthDate, 'ENG')}`
      : `\nNgày sinh: ${formatBirthDateLabel(account.birthDate, 'VN')}`
    : '';
  const createdLine = account.createdAt
    ? lang === 'ENG'
      ? `\nCreated Date: ${formatCreatedDateLabel(account.createdAt, 'ENG')}`
      : `\nNgày tạo: ${formatCreatedDateLabel(account.createdAt, 'VN')}`
    : '';
  if (lang === 'ENG') {
    return `L&P Staff Account (${roleLabel} - ${account.role})\nName: ${account.name}\nEmail: ${account.email}${birthLine}\nPassword: ${password}${createdLine}\nNote: You can change your password anytime in Account Settings after signing in.`;
  }
  return `Thông tin đăng nhập L&P (${roleLabel} - ${account.role})\nHọ tên: ${account.name}\nEmail: ${account.email}${birthLine}\nMật khẩu: ${password}${createdLine}\nLưu ý: Nhân viên có thể tự đổi mật khẩu trong mục Cài đặt tài khoản sau khi đăng nhập.`;
}

export function getProvisionableStaffRoles() {
  return SIGN_IN_ROLES;
}
