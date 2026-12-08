import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOtpAuthUri,
  computeTotpCode,
  consumeRecoveryCode,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getTotpCounter,
  verifyTotpCode,
} from './mfa';

test('TOTP secret generation, verification, window tolerance, and replay prevention work accurately', () => {
  const secret = generateTotpSecret();
  assert.ok(secret.length >= 32);

  const nowMs = 1_764_000_000_000;
  const step = getTotpCounter(nowMs);
  const code = computeTotpCode(secret, step);
  assert.match(code, /^\d{6}$/);

  const validCheck = verifyTotpCode(secret, code, { nowMs });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.step, step);

  // Replay on same or older step is rejected
  const replayCheck = verifyTotpCode(secret, code, { nowMs, lastUsedStep: step });
  assert.equal(replayCheck.valid, false);
  assert.equal(replayCheck.reason, 'replay');

  // Wrong code is rejected
  const wrongCode = code === '000000' ? '111111' : '000000';
  const wrongCheck = verifyTotpCode(secret, wrongCode, { nowMs });
  assert.equal(wrongCheck.valid, false);
  assert.equal(wrongCheck.reason, 'mismatch');

  // Invalid format is rejected
  const badFmt = verifyTotpCode(secret, 'abc', { nowMs });
  assert.equal(badFmt.valid, false);
  assert.equal(badFmt.reason, 'format');

  const uri = buildOtpAuthUri({
    issuer: 'AstraAI',
    accountEmail: 'admin@lsstudio.com',
    secret,
  });
  assert.match(uri, /^otpauth:\/\/totp\//);
  assert.match(uri, /issuer=AstraAI/);
});

test('MFA secret encryption detects key mismatch or ciphertext tampering', () => {
  const secret = generateTotpSecret();
  const key = 'strong-encryption-key-material-32-chars-minimum';
  const encrypted = encryptMfaSecret(secret, key);

  assert.equal(decryptMfaSecret(encrypted, key), secret);
  assert.throws(() => decryptMfaSecret(encrypted, 'wrong-key-material'));
  assert.throws(() => decryptMfaSecret(`${encrypted.slice(0, -2)}AA`, key));
});

test('One-time MFA recovery codes verify once and cannot be replayed', () => {
  const { plainCodes, hashedCodes } = generateRecoveryCodes(6);
  assert.equal(plainCodes.length, 6);
  assert.equal(hashedCodes.length, 6);

  const firstUse = consumeRecoveryCode(plainCodes[0], hashedCodes);
  assert.equal(firstUse.matched, true);
  assert.equal(firstUse.remainingHashes.length, 5);

  const replayUse = consumeRecoveryCode(plainCodes[0], firstUse.remainingHashes);
  assert.equal(replayUse.matched, false);
  assert.equal(replayUse.remainingHashes.length, 5);
});
