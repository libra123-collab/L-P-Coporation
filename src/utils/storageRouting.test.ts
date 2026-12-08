import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIREBASE_EMAIL_MAX_LEN,
  FIREBASE_ID_PATTERN,
  FIREBASE_NAME_MAX_LEN,
  buildValidatedMobileRecordPayload,
  buildValidatedMobileUserPayload,
  detectClientPlatform,
  formatStorageTargetLabel,
  resolveStorageEngine,
  sanitizeFirebaseDocId,
} from './storageRouting';

test('detectClientPlatform identifies mobile phones vs desktop websites', () => {
  assert.equal(
    detectClientPlatform({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      viewportWidth: 390,
      maxTouchPoints: 5,
    }),
    'mobile',
  );
  assert.equal(
    detectClientPlatform({
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Mobile Safari/537.36',
      viewportWidth: 412,
      maxTouchPoints: 5,
    }),
    'mobile',
  );
  assert.equal(
    detectClientPlatform({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      viewportWidth: 1440,
      maxTouchPoints: 0,
    }),
    'website',
  );
  assert.equal(
    detectClientPlatform({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      viewportWidth: 390,
      maxTouchPoints: 0,
    }),
    'mobile',
  );
});

test('resolveStorageEngine unifies storage on MongoDB regardless of website or mobile channel (DB-02)', () => {
  assert.equal(resolveStorageEngine('website'), 'mongodb');
  assert.equal(resolveStorageEngine('mobile'), 'mongodb');
  assert.equal(formatStorageTargetLabel('website'), 'Website (Desktop) → Unified MongoDB');
  assert.equal(formatStorageTargetLabel('mobile'), 'Mobile Phone → Unified MongoDB');
});

test('buildValidatedMobileUserPayload enforces firebase-blueprint.json bounds and ID patterns', () => {
  const safe = buildValidatedMobileUserPayload({
    uid: 'google-uid/123!@#',
    name: 'A'.repeat(200),
    email: 'USER@LSSTUDIO.COM',
    role: 'KH',
    provider: 'google',
    platform: 'mobile',
  });
  assert.match(safe.uid, FIREBASE_ID_PATTERN);
  assert.equal(safe.name.length, FIREBASE_NAME_MAX_LEN);
  assert.equal(safe.email, 'user@lsstudio.com');
  assert.ok(safe.email.length <= FIREBASE_EMAIL_MAX_LEN);
  assert.equal(safe.storageEngine, 'mongodb');

  const safeRecord = buildValidatedMobileRecordPayload({
    ownerId: 'uid_abc',
    moduleId: 'projects/ai',
    code: 'PRJ-101',
    title: 'T'.repeat(250),
    subtitle: 'S'.repeat(400),
    metricValue: 'M'.repeat(99),
    status: 'in_progress',
    platform: 'mobile',
  });
  assert.equal(safeRecord.title.length, 160);
  assert.equal(safeRecord.subtitle.length, 300);
  assert.equal(safeRecord.metricValue.length, 64);
  assert.match(sanitizeFirebaseDocId('bad doc/id!'), FIREBASE_ID_PATTERN);
});
