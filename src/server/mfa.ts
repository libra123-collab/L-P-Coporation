import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpSecret(numBytes = 20): string {
  return base32Encode(crypto.randomBytes(numBytes));
}

export function getTotpCounter(nowMs: number = Date.now(), periodSec = TOTP_PERIOD_SECONDS): number {
  return Math.floor(nowMs / 1000 / periodSec);
}

export function computeTotpCode(secret: string, counter: number): string {
  const key = base32Decode(secret);
  if (key.length === 0) {
    throw new Error('Invalid Base32 TOTP secret.');
  }

  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % Math.pow(10, TOTP_DIGITS);
  return String(otp).padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(
  secret: string,
  candidateCode: string,
  options: {
    nowMs?: number;
    window?: number;
    lastUsedStep?: number;
  } = {},
): { valid: boolean; step?: number; reason?: 'format' | 'replay' | 'mismatch' } {
  const cleaned = candidateCode.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleaned)) {
    return { valid: false, reason: 'format' };
  }

  const nowMs = options.nowMs ?? Date.now();
  const window = options.window ?? 1;
  const currentStep = getTotpCounter(nowMs);
  const candidateBuf = Buffer.from(cleaned, 'utf8');

  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = computeTotpCode(secret, step);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      if (options.lastUsedStep !== undefined && step <= options.lastUsedStep) {
        return { valid: false, reason: 'replay' };
      }
      return { valid: true, step };
    }
  }

  return { valid: false, reason: 'mismatch' };
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountEmail: string;
  secret: string;
}): string {
  const label = encodeURIComponent(`${params.issuer}:${params.accountEmail}`);
  const query = new URLSearchParams({
    secret: params.secret,
    issuer: params.issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

function deriveAes256Key(keyMaterial: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`astraai-mfa-aes256-v1:${keyMaterial}`, 'utf8')
    .digest();
}

export function encryptMfaSecret(plainSecret: string, keyMaterial: string): string {
  const key = deriveAes256Key(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptMfaSecret(encoded: string, keyMaterial: string): string {
  const parts = encoded.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted MFA secret format.');
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = deriveAes256Key(keyMaterial);
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const data = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(`astraai-recovery-v1:${normalized}`, 'utf8').digest('hex');
}

export function generateRecoveryCodes(count = 6): { plainCodes: string[]; hashedCodes: string[] } {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let token = '';
    for (let j = 0; j < 8; j += 1) {
      token += alphabet[bytes[j] % alphabet.length];
    }
    const formatted = `${token.slice(0, 4)}-${token.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(formatted));
  }

  return { plainCodes, hashedCodes };
}

export function consumeRecoveryCode(
  candidate: string,
  hashedCodes: string[],
): { matched: boolean; remainingHashes: string[] } {
  const normalized = candidate.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 6) {
    return { matched: false, remainingHashes: hashedCodes };
  }
  const candidateDigest = Buffer.from(hashRecoveryCode(normalized), 'hex');
  let matchIdx = -1;

  for (let i = 0; i < hashedCodes.length; i += 1) {
    const expectedDigest = Buffer.from(hashedCodes[i], 'hex');
    if (
      expectedDigest.length === candidateDigest.length &&
      crypto.timingSafeEqual(expectedDigest, candidateDigest)
    ) {
      matchIdx = i;
      break;
    }
  }

  if (matchIdx < 0) {
    return { matched: false, remainingHashes: hashedCodes };
  }

  return {
    matched: true,
    remainingHashes: hashedCodes.filter((_, idx) => idx !== matchIdx),
  };
}
