export interface StaffCredentialValidationResult {
  valid: boolean;
  code?: 'WEAK_PASSWORD' | 'DOB_PASSWORD_FORBIDDEN';
  error?: string;
}

export interface SelfPasswordChangeValidationResult {
  valid: boolean;
  code?: 'INVALID_CURRENT_PASSWORD' | 'WEAK_PASSWORD' | 'DOB_PASSWORD_FORBIDDEN' | 'SAME_PASSWORD' | 'PASSWORD_CONFIRM_MISMATCH';
  error?: string;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const VN_DATE_PATTERN = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;
const NUMERIC_ONLY_PATTERN = /^\d+$/;
const WEAK_COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'admin123',
  'staff123',
]);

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

export function isPasswordDerivedFromBirthDate(
  password: string,
  birthDate?: string | null,
): boolean {
  const trimmed = password.trim();
  if (!trimmed) return false;
  if (/^\d{8}$/.test(trimmed)) {
    // Reject any 8-digit numeric credential (classic DDMMYYYY pattern)
    return true;
  }
  if (!birthDate) return false;
  const normalized = normalizeBirthDateInput(birthDate);
  if (!normalized) return false;
  const [year, month, day] = normalized.split('-');
  const ddmmyyyy = `${day}${month}${year}`;
  const yyyymmdd = `${year}${month}${day}`;
  const mmddyyyy = `${month}${day}${year}`;
  const compactDigits = trimmed.replace(/[^0-9]/g, '');
  if (compactDigits === ddmmyyyy || compactDigits === yyyymmdd || compactDigits === mmddyyyy) {
    return true;
  }
  return false;
}

export function validateStaffCredentialStrength(
  password: string,
  opts: { birthDate?: string | null; email?: string | null; lang?: 'VN' | 'ENG' } = {},
): StaffCredentialValidationResult {
  const isVn = (opts.lang ?? 'VN') === 'VN';
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      error: isVn
        ? 'Mật khẩu phải từ 8 đến 128 ký tự, gồm chữ cái và chữ số.'
        : 'Password must be 8–128 characters with letters and digits.',
    };
  }

  if (NUMERIC_ONLY_PATTERN.test(password) || isPasswordDerivedFromBirthDate(password, opts.birthDate)) {
    return {
      valid: false,
      code: 'DOB_PASSWORD_FORBIDDEN',
      error: isVn
        ? 'Không được sử dụng ngày sinh hoặc chuỗi 8 chữ số làm mật khẩu. Vui lòng chọn mật khẩu mạnh gồm chữ hoa, chữ thường và chữ số.'
        : 'Birth-date or numeric-only passwords are prohibited. Choose a strong password with letters and digits.',
    };
  }

  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      error: isVn
        ? 'Mật khẩu phải bao gồm cả chữ cái và chữ số (khuyến nghị thêm chữ hoa và ký tự đặc biệt).'
        : 'Password must include both letters and digits.',
    };
  }

  if (WEAK_COMMON_PASSWORDS.has(password.trim().toLowerCase())) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      error: isVn
        ? 'Mật khẩu quá phổ biến hoặc dễ đoán. Vui lòng chọn mật khẩu mạnh hơn.'
        : 'Password is too common. Please choose a stronger password.',
    };
  }

  if (opts.email) {
    const emailLocal = opts.email.trim().toLowerCase().split('@')[0];
    if (emailLocal && emailLocal.length >= 4 && password.trim().toLowerCase() === emailLocal) {
      return {
        valid: false,
        code: 'WEAK_PASSWORD',
        error: isVn
          ? 'Mật khẩu không được trùng với tên tài khoản email.'
          : 'Password must not match your email handle.',
      };
    }
  }

  return { valid: true };
}

function getRandomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] % maxExclusive;
}

export function generateTemporaryStaffPassword(length = 14): string {
  const effectiveLen = Math.max(12, Math.min(32, Math.floor(length)));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%*-_';
  const all = `${upper}${lower}${digits}${symbols}`;

  const chars: string[] = [
    upper[getRandomInt(upper.length)],
    lower[getRandomInt(lower.length)],
    digits[getRandomInt(digits.length)],
    symbols[getRandomInt(symbols.length)],
  ];
  while (chars.length < effectiveLen) {
    chars.push(all[getRandomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function validateStaffSelfPasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  birthDate?: string | null;
  email?: string | null;
  lang?: 'VN' | 'ENG';
}): SelfPasswordChangeValidationResult {
  const isVn = (input.lang ?? 'VN') === 'VN';
  if (!input.currentPassword || input.currentPassword.length < 6) {
    return {
      valid: false,
      code: 'INVALID_CURRENT_PASSWORD',
      error: isVn
        ? 'Vui lòng nhập mật khẩu hiện tại (tối thiểu 6 ký tự).'
        : 'Please enter your current password (minimum 6 characters).',
    };
  }

  const strength = validateStaffCredentialStrength(input.newPassword, {
    birthDate: input.birthDate,
    email: input.email,
    lang: input.lang,
  });
  if (!strength.valid) {
    return {
      valid: false,
      code: strength.code,
      error: strength.error,
    };
  }

  if (input.newPassword === input.currentPassword) {
    return {
      valid: false,
      code: 'SAME_PASSWORD',
      error: isVn
        ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
        : 'New password must be different from your current password.',
    };
  }

  if (input.newPassword !== input.confirmPassword) {
    return {
      valid: false,
      code: 'PASSWORD_CONFIRM_MISMATCH',
      error: isVn
        ? 'Xác nhận mật khẩu mới chưa khớp.'
        : 'New password confirmation does not match.',
    };
  }

  return { valid: true };
}
