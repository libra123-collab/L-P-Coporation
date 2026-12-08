export interface BirthDatePasswordValidationResult {
  valid: boolean;
  code?: 'INVALID_BIRTH_DATE' | 'BIRTH_DATE_PASSWORD_MISMATCH';
  expectedPassword?: string;
  normalizedBirthDate?: string;
  error?: string;
}

export interface SelfPasswordChangeValidationResult {
  valid: boolean;
  error?: string;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const VN_DATE_PATTERN = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;
const EIGHT_DIGIT_PATTERN = /^\d{8}$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function normalizeBirthDateInput(
  raw: string,
  now: Date = new Date(),
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let year: number;
  let month: number;
  let day: number;

  const isoMatch = ISO_DATE_PATTERN.exec(trimmed);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const vnMatch = VN_DATE_PATTERN.exec(trimmed);
    if (!vnMatch) return null;
    day = Number(vnMatch[1]);
    month = Number(vnMatch[2]);
    year = Number(vnMatch[3]);
  }

  if (year < 1920 || !isValidCalendarDate(year, month, day)) {
    return null;
  }

  const normalized = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const todayIso = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
  if (normalized > todayIso) {
    return null;
  }

  return normalized;
}

export function isValidBirthDateInput(value: string, now: Date = new Date()): boolean {
  return normalizeBirthDateInput(value, now) !== null;
}

export function formatBirthDateTo8DigitPassword(
  birthDate: string,
  now: Date = new Date(),
): string {
  const normalized = normalizeBirthDateInput(birthDate, now);
  if (!normalized) return '';
  const [year, month, day] = normalized.split('-');
  return `${day}${month}${year}`;
}

export function formatBirthDateLabel(
  birthDate: string | null | undefined,
  lang: 'VN' | 'ENG' = 'VN',
): string {
  if (!birthDate) return '—';
  const normalized = normalizeBirthDateInput(birthDate);
  if (!normalized) return '—';
  const [year, month, day] = normalized.split('-');
  return lang === 'VN' ? `${day}/${month}/${year}` : `${year}-${month}-${day}`;
}

export function validateStaffBirthDatePassword(
  password: string,
  birthDate: string,
  now: Date = new Date(),
): BirthDatePasswordValidationResult {
  const normalized = normalizeBirthDateInput(birthDate, now);
  if (!normalized) {
    return {
      valid: false,
      code: 'INVALID_BIRTH_DATE',
      error:
        'Vui lòng nhập ngày tháng năm sinh hợp lệ của nhân viên (không lớn hơn ngày hiện tại).',
    };
  }

  const expectedPassword = formatBirthDateTo8DigitPassword(normalized, now);
  if (!EIGHT_DIGIT_PATTERN.test(password) || password !== expectedPassword) {
    const [year, month, day] = normalized.split('-');
    return {
      valid: false,
      code: 'BIRTH_DATE_PASSWORD_MISMATCH',
      expectedPassword,
      normalizedBirthDate: normalized,
      error: `Mật khẩu cấp bắt buộc phải là đúng 8 chữ số theo ngày tháng năm sinh (${day}/${month}/${year} → ${expectedPassword}).`,
    };
  }

  return {
    valid: true,
    expectedPassword,
    normalizedBirthDate: normalized,
  };
}

export function validateStaffSelfPasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  lang?: 'VN' | 'ENG';
}): SelfPasswordChangeValidationResult {
  const isVn = (input.lang ?? 'VN') === 'VN';
  if (!input.currentPassword || input.currentPassword.length < 6) {
    return {
      valid: false,
      error: isVn
        ? 'Vui lòng nhập mật khẩu hiện tại (tối thiểu 6 ký tự).'
        : 'Please enter your current password (minimum 6 characters).',
    };
  }

  if (
    input.newPassword.length < 8 ||
    input.newPassword.length > 128 ||
    !/[A-Za-z]/.test(input.newPassword) ||
    !/[0-9]/.test(input.newPassword)
  ) {
    return {
      valid: false,
      error: isVn
        ? 'Mật khẩu mới phải từ 8–128 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số.'
        : 'New password must be 8–128 characters and include at least 1 letter and 1 digit.',
    };
  }

  if (input.newPassword === input.currentPassword) {
    return {
      valid: false,
      error: isVn
        ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
        : 'New password must be different from your current password.',
    };
  }

  if (input.newPassword !== input.confirmPassword) {
    return {
      valid: false,
      error: isVn
        ? 'Xác nhận mật khẩu mới chưa khớp.'
        : 'New password confirmation does not match.',
    };
  }

  return { valid: true };
}
