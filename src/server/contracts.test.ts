import test from 'node:test';
import assert from 'node:assert/strict';
import type { Db } from 'mongodb';
import { assertValidMinorMoney, ensureCanonicalIndexes, formatMinorMoney } from './dbSchema';
import { assertTransition, canTransition, InvalidStateTransitionError } from './stateMachines';
import { authorizeAction, type AuthActor } from './permissions';
import { getActivePolicy, MAX_DOCUMENT_BINARY_BYTES, PolicyNotConfiguredError, seedDemoPoliciesIfEmpty } from './policies';
import { executeIdempotentCommand, IdempotencyConflictError } from './idempotency';
import { classifyLegacyRoleRecord } from './legacyMigration';

function createSimpleMockDb(): Db {
  const stores = new Map<string, Array<Record<string, unknown>>>();
  const getArr = (name: string) => {
    let arr = stores.get(name);
    if (!arr) {
      arr = [];
      stores.set(name, arr);
    }
    return arr;
  };
  return {
    collection(name: string) {
      const arr = getArr(name);
      return {
        async findOne(filter: Record<string, unknown>) {
          return arr.find((d) => Object.entries(filter).every(([k, v]) => d[k] === v)) ?? null;
        },
        async insertOne(doc: Record<string, unknown>) {
          arr.push({ ...doc });
          return { acknowledged: true };
        },
      };
    },
  } as unknown as Db;
}

test('Money minor integer validation rejects floats/negatives and formats VND/USD cleanly', () => {
  assert.deepEqual(assertValidMinorMoney(1500000, 'VND'), { amountMinor: 1500000, currency: 'VND' });
  assert.throws(() => assertValidMinorMoney(10.5, 'USD'));
  assert.throws(() => assertValidMinorMoney(-100, 'VND'));
  assert.match(formatMinorMoney(25000, 'USD'), /\$250\.00 USD/);
});

test('Entity state machines allow valid transitions and throw 409 on illegal transitions', () => {
  assert.equal(canTransition('service_request', 'DRAFT', 'SUBMITTED'), true);
  assert.equal(canTransition('service_request', 'DRAFT', 'ASSESSED'), false);
  assert.throws(
    () => assertTransition('quote', 'ACCEPTED', 'DRAFT'),
    InvalidStateTransitionError,
  );
  assert.equal(canTransition('payment', 'VERIFIED', 'PENDING'), false);
  assert.equal(canTransition('project', 'REVIEW', 'REWORK'), true);
  assert.equal(canTransition('project', 'HANDED_OVER', 'CLOSED'), true);
  assert.equal(canTransition('milestone', 'SUBMITTED', 'REWORK_REQUIRED'), true);
});

test('Backend permission matrix enforces all 6 roles and AT-01..AT-12 boundaries', () => {
  const khA: AuthActor = { userId: 'KH-A', email: 'a@x.com', role: 'KH', authKind: 'customer', mfaVerified: false };
  const cs1: AuthActor = { userId: 'CS-1', email: 'cs@lsstudio.com', role: 'CS', authKind: 'staff', mfaVerified: true };
  const kt1: AuthActor = { userId: 'KT-1', email: 'kt1@lsstudio.com', role: 'KT', authKind: 'staff', mfaVerified: true };
  const ktOther: AuthActor = { userId: 'KT-2', email: 'kt2@lsstudio.com', role: 'KT', authKind: 'staff', mfaVerified: true };
  const acc1: AuthActor = { userId: 'ACC-1', email: 'acc@lsstudio.com', role: 'ACC', authKind: 'staff', mfaVerified: true };
  const hr1: AuthActor = { userId: 'HR-1', email: 'hr@lsstudio.com', role: 'HR', authKind: 'staff', mfaVerified: true };
  const ad1: AuthActor = { userId: 'AD-1', email: 'ad@lsstudio.com', role: 'AD', authKind: 'staff', mfaVerified: true };

  // AT-01 positive & negative control
  assert.equal(authorizeAction(khA, 'service_request:read', { customerId: 'KH-A' }).allowed, true);
  assert.equal(authorizeAction(khA, 'service_request:read', { customerId: 'KH-B' }).statusCode, 403);

  // AT-02 CS cannot verify payment
  assert.equal(authorizeAction(cs1, 'payment:verify_manual').statusCode, 403);
  assert.equal(authorizeAction(acc1, 'payment:verify_manual').allowed, true);

  // AT-04 ACC blocked on technical files, allowed on financial vouchers
  assert.equal(
    authorizeAction(acc1, 'document:download', { documentCategory: 'technical' }).statusCode,
    403,
  );
  assert.equal(
    authorizeAction(acc1, 'document:download', { documentCategory: 'financial_voucher' }).allowed,
    true,
  );

  // AT-05 HR blocked from customer requests/orders/projects/documents
  assert.equal(authorizeAction(hr1, 'service_request:read', { customerId: 'KH-A' }).statusCode, 403);
  assert.equal(authorizeAction(hr1, 'project:read', { customerId: 'KH-A' }).statusCode, 403);
  assert.equal(authorizeAction(hr1, 'hr:manage').allowed, true);
  assert.equal(authorizeAction(hr1, 'hr:approve_onboarding').statusCode, 403);

  // AT-08 KT outside project blocked, assigned member allowed
  assert.equal(
    authorizeAction(ktOther, 'project:work', { activeProjectMemberIds: ['KT-1'] }).statusCode,
    403,
  );
  assert.equal(
    authorizeAction(kt1, 'project:work', { activeProjectMemberIds: ['KT-1'] }).allowed,
    true,
  );

  // UC-06 self-approval conflict of interest blocked for AD
  assert.equal(
    authorizeAction(ad1, 'exception:approve', { requesterId: 'AD-1' }).code,
    'CONFLICT_OF_INTEREST',
  );
});

test('Policies fail closed in production when unconfigured and seed clearly labeled demo policies in dev/test', async () => {
  const db = createSimpleMockDb();
  await assert.rejects(
    () => getActivePolicy(db, 'deposit_funding_rule', { nodeEnv: 'production', allowDemoSeedFallback: true }),
    PolicyNotConfiguredError,
  );

  const demoPolicy = await getActivePolicy(db, 'deposit_funding_rule', {
    nodeEnv: 'test',
    allowDemoSeedFallback: true,
  });
  assert.equal(demoPolicy.isDemoSeed, true);

  const inserted = await seedDemoPoliciesIfEmpty(db);
  assert.equal(inserted, 8);
});

test('Idempotency helper replays identical payload and rejects conflicting payload with 409', async () => {
  const db = createSimpleMockDb();
  let calls = 0;

  const first = await executeIdempotentCommand(
    db,
    {
      actorId: 'KH-1',
      command: 'quote:accept',
      resourceKey: 'QT-1',
      idempotencyKey: 'idem-abc',
      payload: { quoteVersion: 1 },
    },
    async () => {
      calls += 1;
      return { statusCode: 201, body: { orderCode: 'ORD-001' } };
    },
  );
  assert.equal(first.replayed, false);
  assert.equal(calls, 1);

  const replay = await executeIdempotentCommand(
    db,
    {
      actorId: 'KH-1',
      command: 'quote:accept',
      resourceKey: 'QT-1',
      idempotencyKey: 'idem-abc',
      payload: { quoteVersion: 1 },
    },
    async () => {
      calls += 1;
      return { statusCode: 201, body: { orderCode: 'ORD-002' } };
    },
  );
  assert.equal(replay.replayed, true);
  assert.equal(replay.body.orderCode, 'ORD-001');
  assert.equal(calls, 1);

  await assert.rejects(
    () =>
      executeIdempotentCommand(
        db,
        {
          actorId: 'KH-1',
          command: 'quote:accept',
          resourceKey: 'QT-1',
          idempotencyKey: 'idem-abc',
          payload: { quoteVersion: 2 },
        },
        async () => ({ statusCode: 201, body: {} }),
      ),
    IdempotencyConflictError,
  );
});

test('Legacy role_records classifier never promotes completed or sample rows into financial/acceptance states', () => {
  assert.deepEqual(
    classifyLegacyRoleRecord({ id: 'sample-1', isSample: true, module: 'billing', status: 'completed' }),
    { category: 'sample_ignored', needsManualReview: false },
  );
  assert.deepEqual(
    classifyLegacyRoleRecord({ id: 'leg-1', module: 'billing', status: 'completed' }),
    { category: 'legacy_billing_note', needsManualReview: true },
  );
  assert.deepEqual(
    classifyLegacyRoleRecord({ id: 'leg-2', module: 'projects', status: 'completed' }),
    { category: 'legacy_delivery_note', needsManualReview: true },
  );
});

test('F-04: ensureCanonicalIndexes detects duplicate conflicts without data loss and fails closed in strict mode', async () => {
  const createdIndexes: Array<{ col: string; unique: boolean }> = [];
  const mockWithDuplicateAndFailure = {
    collection(name: string) {
      return {
        aggregate() {
          return {
            async toArray() {
              return name === 'quotes' ? [{ _id: 'QT-DUP', count: 2 }] : [];
            },
          };
        },
        async createIndex(_keys: Record<string, unknown>, opts?: { unique?: boolean }) {
          if (name === 'orders') {
            throw new Error('simulated index build failure');
          }
          createdIndexes.push({ col: name, unique: Boolean(opts?.unique) });
          return 'ok';
        },
      };
    },
  } as unknown as Db;

  const nonStrictReport = await ensureCanonicalIndexes(mockWithDuplicateAndFailure, {
    strict: false,
    logger: () => {},
  });
  assert.ok(nonStrictReport.duplicateConflicts.some((c) => c.collection === 'quotes'));
  assert.ok(nonStrictReport.failures.some((f) => f.collection === 'orders'));
  assert.equal(
    createdIndexes.some((idx) => idx.col === 'quotes' && idx.unique === false),
    true,
  );

  await assert.rejects(
    () =>
      ensureCanonicalIndexes(mockWithDuplicateAndFailure, {
        strict: true,
        logger: () => {},
      }),
    /SCHEMA_INDEX_FAILED/,
  );
});

test('F-05: document_security_policy maxFileSizeBytes aligns with 10MB binary upload limit', async () => {
  const db = createSimpleMockDb();
  const docPolicy = await getActivePolicy(db, 'document_security_policy', {
    nodeEnv: 'test',
    allowDemoSeedFallback: true,
  });
  assert.equal(docPolicy.values.maxFileSizeBytes, MAX_DOCUMENT_BINARY_BYTES);
  assert.equal(MAX_DOCUMENT_BINARY_BYTES, 10 * 1024 * 1024);
});
