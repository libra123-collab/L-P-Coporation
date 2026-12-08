import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Db } from 'mongodb';
import { createAstraApp } from '../../server';
import { COLLECTIONS } from './dbSchema';

interface MockDoc {
  [key: string]: unknown;
}

function getNestedValue(obj: MockDoc, pathKey: string): unknown {
  const parts = pathKey.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function matchesFilter(doc: MockDoc, filter: MockDoc): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (k === '$and' && Array.isArray(v)) {
      if (!v.every((sub) => matchesFilter(doc, sub as MockDoc))) return false;
      continue;
    }
    if (k === '$or' && Array.isArray(v)) {
      if (!v.some((sub) => matchesFilter(doc, sub as MockDoc))) return false;
      continue;
    }
    const actual = k.includes('.') ? getNestedValue(doc, k) : doc[k];
    if (v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      const ops = v as Record<string, unknown>;
      const hasOperator = Object.keys(ops).some((ok) => ok.startsWith('$'));
      if (hasOperator) {
        if ('$ne' in ops && actual === ops.$ne) return false;
        if ('$in' in ops && Array.isArray(ops.$in) && !ops.$in.includes(actual)) return false;
        if ('$nin' in ops && Array.isArray(ops.$nin) && ops.$nin.includes(actual)) return false;
        if ('$exists' in ops) {
          const exists = actual !== undefined;
          if (Boolean(ops.$exists) !== exists) return false;
        }
        if ('$gt' in ops && !((actual as number) > (ops.$gt as number))) return false;
        if ('$gte' in ops && !((actual as number) >= (ops.$gte as number))) return false;
        if ('$lt' in ops && !((actual as number) < (ops.$lt as number))) return false;
        if ('$lte' in ops && !((actual as number) <= (ops.$lte as number))) return false;
        continue;
      }
    }
    if (actual !== v) return false;
  }
  return true;
}

function createWorkflowMockDb(databaseName = 'astraai_workflow_test'): Db {
  const collections = new Map<string, MockDoc[]>();

  const getStore = (name: string): MockDoc[] => {
    let arr = collections.get(name);
    if (!arr) {
      arr = [];
      collections.set(name, arr);
    }
    return arr;
  };

  const mockDb = {
    databaseName,
    async command() {
      return { ok: 1 };
    },
    collection(name: string) {
      const store = getStore(name);
      return {
        async findOne(filter: MockDoc = {}) {
          const hit = store.find((d) => matchesFilter(d, filter));
          return hit ? { ...hit } : null;
        },
        find(filter: MockDoc = {}) {
          let results = store.filter((d) => matchesFilter(d, filter)).map((d) => ({ ...d }));
          return {
            sort(spec: Record<string, 1 | -1>) {
              const entries = Object.entries(spec);
              if (entries.length > 0) {
                const [field, dir] = entries[0];
                results = results.sort((a, b) => {
                  const av = a[field] instanceof Date ? (a[field] as Date).getTime() : String(a[field] ?? '');
                  const bv = b[field] instanceof Date ? (b[field] as Date).getTime() : String(b[field] ?? '');
                  if (av < bv) return dir === 1 ? -1 : 1;
                  if (av > bv) return dir === 1 ? 1 : -1;
                  return 0;
                });
              }
              return this;
            },
            skip(n: number) {
              results = results.slice(n);
              return this;
            },
            limit(n: number) {
              results = results.slice(0, n);
              return this;
            },
            async toArray() {
              return results;
            },
          };
        },
        async insertOne(doc: MockDoc) {
          if (name === 'system_locks' && doc._id !== undefined) {
            if (store.some((d) => d._id === doc._id)) {
              const err = new Error('E11000 duplicate key error') as Error & { code: number };
              err.code = 11000;
              throw err;
            }
          }
          if (name === COLLECTIONS.idempotencyKeys) {
            if (
              store.some(
                (d) =>
                  d.actorId === doc.actorId &&
                  d.command === doc.command &&
                  d.resourceKey === doc.resourceKey &&
                  d.key === doc.key,
              )
            ) {
              const err = new Error('E11000 duplicate idempotency key') as Error & { code: number };
              err.code = 11000;
              throw err;
            }
          }
          store.push({ ...doc });
          return { acknowledged: true, insertedId: doc._id ?? `id-${store.length}` };
        },
        async updateOne(
          filter: MockDoc,
          update: { $set?: MockDoc; $setOnInsert?: MockDoc },
          options?: { upsert?: boolean },
        ) {
          const idx = store.findIndex((d) => matchesFilter(d, filter));
          if (idx >= 0) {
            store[idx] = {
              ...store[idx],
              ...(update.$set ?? {}),
            };
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
          }
          if (options?.upsert) {
            store.push({
              ...filter,
              ...(update.$setOnInsert ?? {}),
              ...(update.$set ?? {}),
            });
            return { acknowledged: true, matchedCount: 0, upsertedCount: 1 };
          }
          return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
        },
        async findOneAndDelete(filter: MockDoc) {
          const idx = store.findIndex((d) => matchesFilter(d, filter));
          if (idx < 0) return null;
          const [removed] = store.splice(idx, 1);
          return { ...removed };
        },
        async countDocuments(filter: MockDoc = {}) {
          return store.filter((d) => matchesFilter(d, filter)).length;
        },
        async createIndex() {
          return 'ok';
        },
        aggregate() {
          return {
            async toArray() {
              return [];
            },
          };
        },
      };
    },
  };

  return mockDb as unknown as Db;
}

async function apiJson<T = Record<string, unknown>>(
  baseUrl: string,
  method: string,
  urlPath: string,
  token?: string | null,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<{ status: number; data: T; raw: Record<string, unknown> }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json()) as Record<string, unknown>;
  return {
    status: res.status,
    data: (json.data ?? json) as T,
    raw: json,
  };
}

interface ActorSession {
  userId: string;
  email: string;
  role: string;
  token: string;
}

async function setupWorkflowHarness() {
  const db = createWorkflowMockDb();
  const docDir = await fs.mkdtemp(path.join(os.tmpdir(), 'astra-docs-'));
  const webhookSecret = 'whsec_test_stripe_99';

  const { app } = await createAstraApp({
    nodeEnv: 'test',
    mountVite: false,
    sessionSecret: 'test-workflow-session-secret-32-chars-ok',
    dbOverride: db,
    adminBootstrapSecret: 'boot-workflow-99',
    documentStorageDir: docDir,
    allowDevDemoScanner: true,
    webhookSecrets: { stripe: webhookSecret, momo: 'whsec_momo_99' },
    verifyGoogleIdToken: async (idToken: string) => {
      if (idToken === 'kh-a') {
        return { uid: 'g-kha', email: 'kh.alpha@example.com', name: 'Khách A', emailVerified: true };
      }
      return { uid: 'g-khb', email: 'kh.beta@example.com', name: 'Khách B', emailVerified: true };
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Bootstrap Admin (AD)
    const adClaim = await apiJson<{ user: { userId: string; email: string }; token: string }>(
      baseUrl,
      'POST',
      '/api/auth/admin-claim',
      null,
      {
        name: 'Admin Chính',
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-workflow-99',
      },
    );
    assert.ok([200, 201].includes(adClaim.status), `admin-claim returned ${adClaim.status}: ${JSON.stringify(adClaim.raw)}`);
    const ad: ActorSession = {
      userId: (adClaim.raw.user as { userId: string }).userId,
      email: 'admin@lsstudio.com',
      role: 'AD',
      token: adClaim.raw.token as string,
    };

    // Helper to provision & activate staff via Stage 1 invite flow (CSPRNG + accept-invite)
    async function createStaff(
      name: string,
      email: string,
      role: 'CS' | 'KT' | 'ACC' | 'HR',
    ): Promise<ActorSession> {
      const prov = await apiJson<{
        account: { userId: string };
        onboardingCredential?: { temporaryPassword?: string; inviteToken?: string };
      }>(
        baseUrl,
        'POST',
        '/api/admin/staff-accounts',
        ad.token,
        { name, email, role },
      );
      assert.equal(prov.status, 201, `Failed provisioning ${email}: ${JSON.stringify(prov.raw)}`);
      const cred = prov.raw.onboardingCredential as
        | { temporaryPassword?: string; inviteToken?: string }
        | undefined;
      assert.ok(cred?.inviteToken && cred.inviteToken.length >= 16, 'Invite token must be issued once');
      const personalPassword = `Personal#${role}2026!`;
      const acceptRes = await apiJson<{ user: { userId: string }; token: string }>(
        baseUrl,
        'POST',
        '/api/auth/accept-invite',
        null,
        {
          email,
          inviteToken: cred.inviteToken,
          newPassword: personalPassword,
          confirmPassword: personalPassword,
        },
      );
      assert.equal(acceptRes.status, 200, `Failed accept-invite ${email}: ${JSON.stringify(acceptRes.raw)}`);
      return {
        userId: (acceptRes.raw.user as { userId: string }).userId,
        email,
        role,
        token: acceptRes.raw.token as string,
      };
    }

    // Verify Admin staff provisioning rejects 8-digit DOB passwords (Stage 1)
    const badDobProv = await apiJson(
      baseUrl,
      'POST',
      '/api/admin/staff-accounts',
      ad.token,
      {
        name: 'Phạm Văn Bình',
        email: 'binh.kt@lsstudio.com',
        role: 'KT',
        password: '03021990',
      },
    );
    assert.equal(badDobProv.status, 400);
    assert.equal((badDobProv.raw.error as { code?: string })?.code, 'DOB_PASSWORD_FORBIDDEN');

  async function signInCustomer(idToken: 'kh-a' | 'kh-b'): Promise<ActorSession> {
    const res = await apiJson(baseUrl, 'POST', '/api/auth/session', null, {
      provider: 'google',
      idToken,
      platform: 'website',
    });
    assert.equal(res.status, 200);
    const u = res.raw.user as { userId: string; email: string; role: string };
    return {
      userId: u.userId,
      email: u.email,
      role: u.role,
      token: res.raw.token as string,
    };
  }

  const cs = await createStaff('Trần Hoàng An', 'an.cs@lsstudio.com', 'CS');
  const kt1 = await createStaff('Nguyễn Hoàng Minh', 'minh.kt@lsstudio.com', 'KT');
  const kt2 = await createStaff('Phạm Gia Khánh', 'khanh.kt@lsstudio.com', 'KT');
  const acc = await createStaff('Lê Ngọc Lan', 'lan.acc@lsstudio.com', 'ACC');
  const hr = await createStaff('Vũ Phương Thảo', 'thao.hr@lsstudio.com', 'HR');
  const khA = await signInCustomer('kh-a');
  const khB = await signInCustomer('kh-b');

  // Seed dev policies via AD
  const seedPol = await apiJson(baseUrl, 'POST', '/api/policies/seed-demo', ad.token, {});
  assert.equal(seedPol.status, 200);

    return {
      baseUrl,
      db,
      docDir,
      webhookSecret,
      ad,
      cs,
      kt1,
      kt2,
      acc,
      hr,
      khA,
      khB,
      createStaff,
      async close() {
        await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
        await fs.rm(docDir, { recursive: true, force: true });
      },
    };
  } catch (err) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(docDir, { recursive: true, force: true });
    throw err;
  }
}

test('AT-01..AT-12 End-to-End Business Workflow, Security Isolation, Finance Ledger, Documents & HR Pipeline', async () => {
  const h = await setupWorkflowHarness();
  try {
    // =========================================================================
    // 1. Configurable Service Catalog + Customer Request Intake (UC-01, AT-01)
    // =========================================================================
    const catalogRes = await apiJson<{
      services: Array<{ code: string; group: string; baseCurrency: string; basePriceMinor: number; version: number }>;
    }>(h.baseUrl, 'GET', '/api/catalog/services');
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.data.services.length, 3);
    assert.equal(
      catalogRes.data.services.every((s) => s.baseCurrency === 'VND' && Number.isFinite(s.basePriceMinor) && s.basePriceMinor > 0),
      true,
    );

    const upsertCat = await apiJson<{ service: { code: string; version: number; basePriceMinor: number } }>(
      h.baseUrl,
      'POST',
      '/api/catalog/services',
      h.ad.token,
      {
        code: 'SRV-DESIGN-01',
        group: 'design_support',
        name: 'Hỗ trợ thiết kế sản phẩm & kiến trúc đồ án',
        description: 'Cập nhật gói thiết kế chuẩn v2.',
        baseCurrency: 'VND',
        basePriceMinor: 9_500_000,
        active: true,
      },
    );
    assert.equal(upsertCat.status, 201);
    assert.equal(upsertCat.data.service.version, 2);
    assert.equal(upsertCat.data.service.basePriceMinor, 9_500_000);

    const catalogAfterUpsert = await apiJson<{
      services: Array<{ code: string; version: number; basePriceMinor: number }>;
    }>(h.baseUrl, 'GET', '/api/catalog/services');
    assert.equal(catalogAfterUpsert.status, 200);
    assert.equal(catalogAfterUpsert.data.services.length, 3);
    assert.equal(catalogAfterUpsert.data.services.find((s) => s.code === 'SRV-DESIGN-01')?.basePriceMinor, 9_500_000);

    // Create draft & try incomplete submit -> stays DRAFT (422)
    const draftA = await apiJson<{ request: { requestId: string; status: string } }>(
      h.baseUrl,
      'POST',
      '/api/requests',
      h.khA.token,
      {
        serviceCode: 'SRV-DESIGN-01',
        title: 'Thiết kế hệ thống quản lý đồ án',
        description: 'Ngắn',
        scope: '',
        acceptedTerms: true,
      },
    );
    assert.equal(draftA.status, 201);
    assert.equal(draftA.data.request.status, 'DRAFT');
    const reqAId = draftA.data.request.requestId;

    const incompleteSubmit = await apiJson(h.baseUrl, 'POST', `/api/requests/${reqAId}/submit`, h.khA.token);
    assert.equal(incompleteSubmit.status, 422);

    // Complete fields and submit
    const patchDraft = await apiJson<{ request: { status: string } }>(
      h.baseUrl,
      'PATCH',
      `/api/requests/${reqAId}`,
      h.khA.token,
      {
        description: 'Thiết kế UI/UX, wireframe và kiến trúc phân hệ quản lý đồ án toàn diện.',
        scope: 'Gồm 12 màn hình dashboard, spec API và tài liệu kiến trúc.',
        dueAt: '2026-12-25T17:00:00.000Z',
        acceptedTerms: true,
      },
    );
    assert.equal(patchDraft.status, 200);

    const submitA = await apiJson<{ request: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/requests/${reqAId}/submit`,
      h.khA.token,
    );
    assert.equal(submitA.status, 200);
    assert.equal(submitA.data.request.status, 'SUBMITTED');

    // KH B creates separate request
    const reqBRes = await apiJson<{ request: { requestId: string } }>(
      h.baseUrl,
      'POST',
      '/api/requests',
      h.khB.token,
      {
        serviceCode: 'SRV-MGMT-01',
        title: 'Hỗ trợ quản lý tiến độ đồ án B',
        description: 'Theo dõi milestone và kiểm tra chất lượng cho đồ án nhóm B.',
        scope: 'Quản lý 3 milestone chính.',
        dueAt: '2026-12-28T17:00:00.000Z',
        acceptedTerms: true,
      },
    );
    const reqBId = reqBRes.data.request.requestId;

    // AT-01: KH A cannot inspect KH B's request; KH B cannot inspect KH A's request
    const khBReadReqA = await apiJson(h.baseUrl, 'GET', `/api/requests/${reqAId}`, h.khB.token);
    assert.equal(khBReadReqA.status, 403);
    const khAReadReqB = await apiJson(h.baseUrl, 'GET', `/api/requests/${reqBId}`, h.khA.token);
    assert.equal(khAReadReqB.status, 403);
    // Positive controls
    assert.equal((await apiJson(h.baseUrl, 'GET', `/api/requests/${reqAId}`, h.khA.token)).status, 200);
    assert.equal((await apiJson(h.baseUrl, 'GET', `/api/requests/${reqBId}`, h.khB.token)).status, 200);

    // AT-05: HR blocked from all customer/project endpoints (403)
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/requests', h.hr.token)).status, 403);
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/quotes', h.hr.token)).status, 403);
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/orders', h.hr.token)).status, 403);
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/projects', h.hr.token)).status, 403);
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/documents', h.hr.token)).status, 403);

    // =========================================================================
    // 2. CS Claim -> KT Technical Assessment -> Quote & Exception -> Order
    // =========================================================================
    const claimA = await apiJson<{ request: { status: string; csAssigneeId: string } }>(
      h.baseUrl,
      'POST',
      `/api/requests/${reqAId}/claim`,
      h.cs.token,
    );
    assert.equal(claimA.status, 200);
    assert.equal(claimA.data.request.status, 'UNDER_REVIEW');

    const assignKt = await apiJson<{ request: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/requests/${reqAId}/verify`,
      h.cs.token,
      { decision: 'SEND_TO_ASSESSMENT', engineerId: h.kt1.userId },
    );
    assert.equal(assignKt.status, 200);
    assert.equal(assignKt.data.request.status, 'ASSESSMENT_PENDING');

    // Unassigned KT2 cannot evaluate KT1's assessment (403)
    const kt2EvalBlocked = await apiJson(
      h.baseUrl,
      'POST',
      `/api/requests/${reqAId}/assessments`,
      h.kt2.token,
      {
        feasible: true,
        proposedScope: 'Blocked attempt',
        estimatedEffortHours: 20,
        plannedMilestones: [{ title: 'M1' }],
      },
    );
    assert.equal(kt2EvalBlocked.status, 403);

    // Assigned KT1 evaluates FEASIBLE
    const evalA = await apiJson<{ assessment: { assessmentId: string; status: string } }>(
      h.baseUrl,
      'POST',
      `/api/requests/${reqAId}/assessments`,
      h.kt1.token,
      {
        feasible: true,
        proposedScope: 'Wireframe Figma + Đặc tả API + 2 mốc bàn giao chuẩn.',
        estimatedEffortHours: 48,
        riskSummary: 'Rủi ro thấp nếu chốt dữ liệu sớm.',
        plannedMilestones: [
          { title: 'Mốc 1: Wireframe & Architecture' },
          { title: 'Mốc 2: Full Specification Package' },
        ],
      },
    );
    assert.equal(evalA.status, 200);
    assert.equal(evalA.data.assessment.status, 'FEASIBLE');
    const assessmentId = evalA.data.assessment.assessmentId;

    // Expired quote test (regression)
    const expiredQuote = await apiJson<{ quote: { quoteId: string } }>(
      h.baseUrl,
      'POST',
      '/api/quotes',
      h.cs.token,
      {
        requestId: reqAId,
        assessmentId,
        scope: 'Phạm vi cũ đã hết hạn',
        paymentTerms: 'Đặt cọc 50%',
        currency: 'VND',
        subtotalMinor: 10_000_000,
        discountMinor: 0,
        expiresAt: '2020-01-01T00:00:00.000Z',
        lineItems: [{ label: 'Thiết kế kiến trúc', amountMinor: 10_000_000 }],
      },
    );
    assert.equal(expiredQuote.status, 201);
    await apiJson(h.baseUrl, 'POST', `/api/quotes/${expiredQuote.data.quote.quoteId}/send`, h.cs.token);
    const acceptExpired = await apiJson(
      h.baseUrl,
      'POST',
      `/api/quotes/${expiredQuote.data.quote.quoteId}/accept`,
      h.khA.token,
    );
    assert.equal(acceptExpired.status, 409);

    // Create high-discount quote (> 10% threshold) -> requires AD exception approval
    const quoteRes = await apiJson<{
      quote: { quoteId: string; requiresExceptionApproval: boolean; amountMinor: number; depositRequiredMinor: number };
    }>(h.baseUrl, 'POST', '/api/quotes', h.cs.token, {
      requestId: reqAId,
      assessmentId,
      scope: 'Thiết kế kiến trúc + 12 màn hình + Tài liệu bảo mật',
      paymentTerms: 'Đặt cọc 50% trước khi khởi tạo dự án',
      currency: 'VND',
      subtotalMinor: 10_000_000,
      discountMinor: 2_000_000, // 20% > 10% policy threshold
      expiresAt: '2027-01-15T23:59:59.000Z',
      lineItems: [{ label: 'Gói Thiết kế Hệ thống', amountMinor: 10_000_000 }],
    });
    assert.equal(quoteRes.status, 201);
    assert.equal(quoteRes.data.quote.requiresExceptionApproval, true);
    assert.equal(quoteRes.data.quote.amountMinor, 8_000_000);
    assert.equal(quoteRes.data.quote.depositRequiredMinor, 4_000_000);
    const quoteId = quoteRes.data.quote.quoteId;

    // Cannot send before AD approves exception
    const sendBeforeApprove = await apiJson(h.baseUrl, 'POST', `/api/quotes/${quoteId}/send`, h.cs.token);
    assert.equal(sendBeforeApprove.status, 409);

    // CS requests exception approval -> AD approves
    const reqExc = await apiJson<{ exception: { approvalId: string } }>(
      h.baseUrl,
      'POST',
      '/api/exceptions',
      h.cs.token,
      { targetType: 'quote', targetId: quoteId, reason: 'Khách hàng ký gói dài hạn' },
    );
    assert.equal(reqExc.status, 201);
    const decideExc = await apiJson(
      h.baseUrl,
      'POST',
      `/api/exceptions/${reqExc.data.exception.approvalId}/decide`,
      h.ad.token,
      { decision: 'APPROVE', note: 'Đồng ý mức chiết khấu 20%' },
    );
    assert.equal(decideExc.status, 200);

    // Send quote to KH A
    const sendQuote = await apiJson<{ quote: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/quotes/${quoteId}/send`,
      h.cs.token,
    );
    assert.equal(sendQuote.status, 200);
    assert.equal(sendQuote.data.quote.status, 'SENT');

    // Concurrent quote accept with same quoteId -> single Order created!
    const [acc1, acc2] = await Promise.all([
      apiJson<{ order: { orderId: string; fundingGateMet: boolean } }>(
        h.baseUrl,
        'POST',
        `/api/quotes/${quoteId}/accept`,
        h.khA.token,
        {},
        { 'Idempotency-Key': 'accept-v2-same' },
      ),
      apiJson<{ order: { orderId: string } }>(
        h.baseUrl,
        'POST',
        `/api/quotes/${quoteId}/accept`,
        h.khA.token,
        {},
        { 'Idempotency-Key': 'accept-v2-same' },
      ),
    ]);
    assert.ok([200, 201].includes(acc1.status));
    assert.ok([200, 201].includes(acc2.status));
    assert.equal(acc1.data.order.orderId, acc2.data.order.orderId);
    const orderId = acc1.data.order.orderId;

    // =========================================================================
    // 3. AT-06 Funding Gate + AT-02 ACC Manual Reconcile + AT-03 Webhook
    // =========================================================================
    // AT-06: AD cannot open project while fundingGateMet is false (409)
    const projBeforePay = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
      orderId,
      leadId: h.kt1.userId,
      memberIds: [h.kt1.userId],
    });
    assert.equal(projBeforePay.status, 409);

    // KH A creates manual bank transfer intent (deposit 4,000,000 VND)
    const pay1Res = await apiJson<{ payment: { paymentId: string; amountMinor: number } }>(
      h.baseUrl,
      'POST',
      `/api/orders/${orderId}/payment-intents`,
      h.khA.token,
      { provider: 'manual_bank', amountMinor: 4_000_000, receiptUrl: 'https://files.example.com/receipt1.png' },
    );
    assert.equal(pay1Res.status, 201);
    const pay1Id = pay1Res.data.payment.paymentId;

    // AT-02: CS tries to verify manual payment -> 403
    const csReconcile = await apiJson(
      h.baseUrl,
      'POST',
      `/api/payments/${pay1Id}/reconcile`,
      h.cs.token,
      { providerTxnId: 'VCB-TXN-1001', bankStatementRef: 'STMT-20261127' },
    );
    assert.equal(csReconcile.status, 403);

    // AT-02: ACC tries to verify with receipt-only (missing bankStatementRef) -> 422
    const accReceiptOnly = await apiJson(
      h.baseUrl,
      'POST',
      `/api/payments/${pay1Id}/reconcile`,
      h.acc.token,
      { providerTxnId: 'VCB' },
    );
    assert.equal(accReceiptOnly.status, 422);

    // AT-02: ACC verifies with real bank txnId + statementRef -> 200 VERIFIED + ledger credit
    const accVerify = await apiJson<{
      payment: { status: string };
      order: { fundingGateMet: boolean; status: string; paidVerifiedMinor: number };
      ledgerEntry: { entryType: string; amountMinor: number };
    }>(h.baseUrl, 'POST', `/api/payments/${pay1Id}/reconcile`, h.acc.token, {
      providerTxnId: 'VCB-TXN-1001',
      bankStatementRef: 'STMT-20261127-01',
    });
    assert.equal(accVerify.status, 200);
    assert.equal(accVerify.data.payment.status, 'VERIFIED');
    assert.equal(accVerify.data.order.fundingGateMet, true);
    assert.equal(accVerify.data.order.status, 'FUNDED');
    assert.equal(accVerify.data.ledgerEntry.entryType, 'CREDIT_PAYMENT');

    // AT-03: Signed webhook for remaining 4,000,000 VND (concurrent duplicate webhooks -> 1 ledger entry; invalid sig -> 401; late FAILED -> no regression)
    const pay2Res = await apiJson<{ payment: { paymentId: string } }>(
      h.baseUrl,
      'POST',
      `/api/orders/${orderId}/payment-intents`,
      h.khA.token,
      { provider: 'stripe', amountMinor: 4_000_000 },
    );
    assert.equal(pay2Res.status, 201);
    const pay2Id = pay2Res.data.payment.paymentId;

    const badSig = await apiJson(
      h.baseUrl,
      'POST',
      '/api/payments/webhook/stripe',
      null,
      { eventId: 'evt-1', paymentId: pay2Id, providerTxnId: 'pi_stripe_999', amountMinor: 4_000_000, currency: 'VND' },
      { 'x-webhook-signature': '0000000000000000' },
    );
    assert.equal(badSig.status, 401);

    const webhookPayload = {
      eventId: 'evt-stripe-1',
      paymentId: pay2Id,
      providerTxnId: 'pi_stripe_999',
      amountMinor: 4_000_000,
      currency: 'VND',
      status: 'VERIFIED',
    };
    const validSig = crypto
      .createHmac('sha256', h.webhookSecret)
      .update(JSON.stringify(webhookPayload), 'utf8')
      .digest('hex');

    const [wh1, wh2] = await Promise.all([
      apiJson(h.baseUrl, 'POST', '/api/payments/webhook/stripe', null, webhookPayload, {
        'x-webhook-signature': validSig,
      }),
      apiJson(h.baseUrl, 'POST', '/api/payments/webhook/stripe', null, webhookPayload, {
        'x-webhook-signature': validSig,
      }),
    ]);
    assert.equal(wh1.status, 200);
    assert.equal(wh2.status, 200);

    // Late FAILED webhook must NOT regress VERIFIED payment
    const lateFailed = {
      eventId: 'evt-stripe-late-fail',
      paymentId: pay2Id,
      providerTxnId: 'pi_stripe_999_late',
      amountMinor: 4_000_000,
      currency: 'VND',
      status: 'FAILED',
    };
    const lateSig = crypto
      .createHmac('sha256', h.webhookSecret)
      .update(JSON.stringify(lateFailed), 'utf8')
      .digest('hex');
    await apiJson(h.baseUrl, 'POST', '/api/payments/webhook/stripe', null, lateFailed, {
      'x-webhook-signature': lateSig,
    });

    const ledgerCreditsForPay2 = await h.db
      .collection(COLLECTIONS.ledgerEntries)
      .countDocuments({ paymentId: pay2Id, entryType: 'CREDIT_PAYMENT' });
    assert.equal(ledgerCreditsForPay2, 1, 'Duplicate concurrent webhooks must create only 1 ledger entry');
    const pay2Doc = await h.db.collection(COLLECTIONS.payments).findOne<{ status: string }>({ paymentId: pay2Id });
    assert.equal(pay2Doc?.status, 'VERIFIED', 'Late failed webhook must not regress VERIFIED state');

    // GET /api/ledger: ACC and AD allowed (with optional ?orderId filter); KH/CS/KT/HR blocked 403
    const accLedgerRes = await apiJson<{ entries: Array<{ ledgerId: string; orderId: string; entryType: string; amountMinor: number }> }>(
      h.baseUrl,
      'GET',
      '/api/ledger',
      h.acc.token,
    );
    assert.equal(accLedgerRes.status, 200);
    assert.equal(accLedgerRes.data.entries.length >= 2, true);
    assert.equal(accLedgerRes.data.entries.some((e) => e.orderId === orderId && e.entryType === 'CREDIT_PAYMENT'), true);

    const adLedgerFiltered = await apiJson<{ entries: Array<{ orderId: string }> }>(
      h.baseUrl,
      'GET',
      `/api/ledger?orderId=${encodeURIComponent(orderId)}`,
      h.ad.token,
    );
    assert.equal(adLedgerFiltered.status, 200);
    assert.equal(adLedgerFiltered.data.entries.every((e) => e.orderId === orderId), true);

    const adLedgerEmpty = await apiJson<{ entries: Array<unknown> }>(
      h.baseUrl,
      'GET',
      '/api/ledger?orderId=ORD-NONEXISTENT',
      h.ad.token,
    );
    assert.equal(adLedgerEmpty.status, 200);
    assert.equal(adLedgerEmpty.data.entries.length, 0);

    for (const blockedActor of [h.khA, h.cs, h.kt1, h.hr]) {
      const deniedLedger = await apiJson(h.baseUrl, 'GET', '/api/ledger', blockedActor.token);
      assert.equal(deniedLedger.status, 403, `${blockedActor.role} must be blocked from GET /api/ledger`);
    }

    // Refund over-limit rejected 409
    const overRefund = await apiJson(h.baseUrl, 'POST', '/api/refunds', h.ad.token, {
      paymentId: pay2Id,
      amountMinor: 9_000_000,
      reason: 'Kiểm thử hoàn tiền vượt hạn mức',
    });
    assert.equal(overRefund.status, 409);

    // =========================================================================
    // 4. AT-11 Order Paid != Project Accepted/Handed Over + AT-08 Task Membership
    // =========================================================================
    // Order is FULFILLED (8,000,000 / 8,000,000 paid) -> create Project by AD
    const projCreate = await apiJson<{
      project: { projectId: string; status: string };
      milestones: Array<{ milestoneId: string }>;
    }>(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
      orderId,
      leadId: h.kt1.userId,
      memberIds: [h.kt1.userId],
      milestones: [{ title: 'Mốc 1: Wireframe & Architecture' }],
    });
    assert.equal(projCreate.status, 201);
    const projectId = projCreate.data.project.projectId;
    const milestoneId = projCreate.data.milestones[0].milestoneId;
    assert.equal(projCreate.data.project.status, 'ASSIGNED');

    // AT-11: Even though order is fully paid, project is NOT ACCEPTED and handover is blocked (409)
    const earlyHandover = await apiJson(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/handover`,
      h.kt1.token,
      { note: 'Thử bàn giao sớm khi chưa nghiệm thu' },
    );
    assert.equal(earlyHandover.status, 409);

    // KT1 creates task; AT-08: unassigned KT2 cannot update task even with forged projectId in body!
    const taskRes = await apiJson<{ task: { taskId: string } }>(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/tasks`,
      h.kt1.token,
      { milestoneId, title: 'Thiết kế luồng màn hình', assigneeId: h.kt1.userId },
    );
    assert.equal(taskRes.status, 201);
    const taskId = taskRes.data.task.taskId;

    const kt2TaskBlocked = await apiJson(
      h.baseUrl,
      'PATCH',
      `/api/tasks/${taskId}`,
      h.kt2.token,
      { status: 'DONE', projectId: 'FORGED_PRJ' },
    );
    assert.equal(kt2TaskBlocked.status, 403);

    const kt1TaskDone = await apiJson<{ task: { status: string } }>(
      h.baseUrl,
      'PATCH',
      `/api/tasks/${taskId}`,
      h.kt1.token,
      { status: 'IN_PROGRESS' },
    );
    assert.equal(kt1TaskDone.status, 200);
    assert.equal(kt1TaskDone.data.task.status, 'IN_PROGRESS');

    // =========================================================================
    // 5. AT-04 & AT-10 Document Security + Malware Scan + Grant/Revoke + Gateway
    // =========================================================================
    // Upload technical deliverable PDF by KT1
    const pdfBytes = Buffer.from('%PDF-1.4\n%AstraAI Deliverable v1\n', 'utf8');
    const initDeliverable = await apiJson<{ documentVersion: { versionId: string } }>(
      h.baseUrl,
      'POST',
      '/api/documents/upload-init',
      h.kt1.token,
      {
        parentType: 'project',
        parentId: projectId,
        category: 'deliverable',
        filename: 'architecture-spec-v1.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBytes.length,
      },
    );
    assert.equal(initDeliverable.status, 201);
    const delivVerId = initDeliverable.data.documentVersion.versionId;

    // Upload content without scanner SAFE verdict -> stays PENDING_SCAN
    const uploadPending = await apiJson<{ documentVersion: { scanStatus: string; checksumSha256: string } }>(
      h.baseUrl,
      'POST',
      `/api/documents/${delivVerId}/upload-content`,
      h.kt1.token,
      { contentBase64: pdfBytes.toString('base64') },
    );
    assert.equal(uploadPending.status, 200);
    assert.equal(uploadPending.data.documentVersion.scanStatus, 'PENDING_SCAN');

    // Grant KH A download access on delivVerId
    const grantRes = await apiJson<{ grant: { grantId: string } }>(
      h.baseUrl,
      'POST',
      `/api/documents/${delivVerId}/grants`,
      h.kt1.token,
      { granteeId: h.khA.userId, actions: ['view_metadata', 'download'], expiresAt: '2027-01-01T00:00:00.000Z' },
    );
    assert.equal(grantRes.status, 201);
    const grantId = grantRes.data.grant.grantId;

    // AT-10: Download fails with 403 while PENDING_SCAN
    const dlPending = await fetch(`${h.baseUrl}/api/documents/${delivVerId}/download`, {
      headers: { Authorization: `Bearer ${h.khA.token}` },
    });
    assert.equal(dlPending.status, 403);

    // Scanner marks deliverable SAFE
    const uploadSafe = await apiJson<{ documentVersion: { scanStatus: string; checksumSha256: string } }>(
      h.baseUrl,
      'POST',
      `/api/documents/${delivVerId}/upload-content`,
      h.kt1.token,
      { contentBase64: pdfBytes.toString('base64'), scannerVerdict: 'SAFE' },
    );
    assert.equal(uploadSafe.status, 200);
    assert.equal(uploadSafe.data.documentVersion.scanStatus, 'SAFE');
    const checksum = uploadSafe.data.documentVersion.checksumSha256;

    // AT-04: ACC is blocked (403) from technical/deliverable file list/download even if project exists!
    const accDocs = await apiJson<{ documents: Array<{ category: string }> }>(
      h.baseUrl,
      'GET',
      '/api/documents',
      h.acc.token,
    );
    assert.equal(accDocs.status, 200);
    assert.equal(
      accDocs.data.documents.some((d) => d.category !== 'financial_voucher'),
      false,
      'ACC must never list technical/deliverable documents',
    );
    const accDlDeliverable = await fetch(`${h.baseUrl}/api/documents/${delivVerId}/download`, {
      headers: { Authorization: `Bearer ${h.acc.token}` },
    });
    assert.equal(accDlDeliverable.status, 403);

    // Positive control: ACC CAN upload and download financial_voucher
    const initVoucher = await apiJson<{ documentVersion: { versionId: string } }>(
      h.baseUrl,
      'POST',
      '/api/documents/upload-init',
      h.acc.token,
      {
        parentType: 'order',
        parentId: orderId,
        category: 'financial_voucher',
        filename: 'vat-invoice-01.pdf',
        mimeType: 'application/pdf',
        sizeBytes: pdfBytes.length,
      },
    );
    assert.equal(initVoucher.status, 201);
    const voucherVerId = initVoucher.data.documentVersion.versionId;
    await apiJson(h.baseUrl, 'POST', `/api/documents/${voucherVerId}/upload-content`, h.acc.token, {
      contentBase64: pdfBytes.toString('base64'),
      scannerVerdict: 'SAFE',
    });
    const accDlVoucher = await fetch(`${h.baseUrl}/api/documents/${voucherVerId}/download`, {
      headers: { Authorization: `Bearer ${h.acc.token}` },
    });
    assert.equal(accDlVoucher.status, 200);

    // KH A CAN download granted SAFE deliverable
    const khDlOk = await fetch(`${h.baseUrl}/api/documents/${delivVerId}/download`, {
      headers: { Authorization: `Bearer ${h.khA.token}` },
    });
    assert.equal(khDlOk.status, 200);

    // Revoke grant -> AT-10: immediate 403 on download!
    const revokeRes = await apiJson(
      h.baseUrl,
      'POST',
      `/api/documents/grants/${grantId}/revoke`,
      h.kt1.token,
    );
    assert.equal(revokeRes.status, 200);
    const khDlRevoked = await fetch(`${h.baseUrl}/api/documents/${delivVerId}/download`, {
      headers: { Authorization: `Bearer ${h.khA.token}` },
    });
    assert.equal(khDlRevoked.status, 403);

    // Re-grant for delivery acceptance
    await apiJson(h.baseUrl, 'POST', `/api/documents/${delivVerId}/grants`, h.kt1.token, {
      granteeId: h.khA.userId,
      actions: ['view_metadata', 'download'],
    });

    // =========================================================================
    // 6. AT-09 Milestone Rework -> Resubmit -> Approve + AT-07 Change Request + AT-11 Handover & Close
    // =========================================================================
    const submitMls1 = await apiJson<{ milestone: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/milestones/${milestoneId}/submit`,
      h.kt1.token,
      { deliverableVersionId: delivVerId, checksumSha256: checksum },
    );
    assert.equal(submitMls1.status, 200);
    assert.equal(submitMls1.data.milestone.status, 'SUBMITTED');

    // AT-09: KH A rejects (REWORK) with comment
    const reworkMls1 = await apiJson<{ milestone: { status: string; reworkRound: number } }>(
      h.baseUrl,
      'POST',
      `/api/milestones/${milestoneId}/decision`,
      h.khA.token,
      { decision: 'REWORK', comment: 'Cần bổ sung sơ đồ phân quyền chi tiết ở trang 3.' },
    );
    assert.equal(reworkMls1.status, 200);
    assert.equal(reworkMls1.data.milestone.status, 'REWORK_REQUIRED');
    assert.equal(reworkMls1.data.milestone.reworkRound, 1);

    // KT1 resubmits -> KH A approves
    await apiJson(h.baseUrl, 'POST', `/api/milestones/${milestoneId}/submit`, h.kt1.token, {
      deliverableVersionId: delivVerId,
      checksumSha256: checksum,
    });
    const approveMls1 = await apiJson<{ milestone: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/milestones/${milestoneId}/decision`,
      h.khA.token,
      { decision: 'APPROVE', comment: 'Đạt đầy đủ tiêu chí nghiệm thu.' },
    );
    assert.equal(approveMls1.status, 200);
    assert.equal(approveMls1.data.milestone.status, 'APPROVED');

    // AT-07: Change request preserves accepted quote snapshot & creates scopeVersion + 1
    const crCreate = await apiJson<{ changeRequest: { changeId: string } }>(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/changes`,
      h.khA.token,
      {
        proposedScope: 'Bổ sung xuất báo cáo PDF nâng cao có chữ ký số.',
        impactCostMinor: 1_500_000,
        impactDays: 5,
      },
    );
    assert.equal(crCreate.status, 201);
    const crKhApprove = await apiJson(
      h.baseUrl,
      'POST',
      `/api/changes/${crCreate.data.changeRequest.changeId}/approve`,
      h.khA.token,
      {},
    );
    assert.equal(crKhApprove.status, 200);

    const crApprove = await apiJson<{
      scopeVersion: number;
      newQuoteVersion: { version: number; amountMinor: number };
    }>(h.baseUrl, 'POST', `/api/changes/${crCreate.data.changeRequest.changeId}/approve`, h.ad.token, {});
    assert.equal(crApprove.status, 200);
    assert.equal(crApprove.data.scopeVersion, 2);
    assert.equal(crApprove.data.newQuoteVersion.version, 3);

    // Verify original accepted v2 quote snapshot was NEVER overwritten (AT-07)
    const origQuote = await h.db
      .collection(COLLECTIONS.quotes)
      .findOne<{ acceptedSnapshot: { amountMinor: number; version: number } }>({ quoteId });
    assert.equal(origQuote?.acceptedSnapshot?.amountMinor, 8_000_000);
    assert.equal(origQuote?.acceptedSnapshot?.version, 2);

    // AT-11: ACC can read project metadata for settlement -> Settlement -> Handover -> Close now succeeds cleanly
    const accProjDetail = await apiJson<{ project: { projectId: string } }>(
      h.baseUrl,
      'GET',
      `/api/projects/${projectId}`,
      h.acc.token,
    );
    assert.equal(accProjDetail.status, 200);
    assert.equal(accProjDetail.data.project.projectId, projectId);

    const settleRes = await apiJson<{ order: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/settlement`,
      h.acc.token,
    );
    assert.equal(settleRes.status, 200);
    assert.equal(settleRes.data.order.status, 'FULFILLED');

    const handoverRes = await apiJson<{ project: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/handover`,
      h.kt1.token,
      { note: 'Đã bàn giao toàn bộ tài liệu v2.' },
    );
    assert.equal(handoverRes.status, 200);
    assert.equal(handoverRes.data.project.status, 'HANDED_OVER');

    const closeRes = await apiJson<{ project: { status: string } }>(
      h.baseUrl,
      'POST',
      `/api/projects/${projectId}/close`,
      h.cs.token,
    );
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.project.status, 'CLOSED');

    // =========================================================================
    // 7. CRM Tickets (Internal vs Public Isolation) + Public Contact Conversion
    // =========================================================================
    const ticketRes = await apiJson<{ ticket: { ticketId: string } }>(
      h.baseUrl,
      'POST',
      '/api/tickets',
      h.khA.token,
      { projectId, subject: 'Hỗ trợ kiểm tra bản in PDF', message: 'Nhờ kiểm tra lề trang tài liệu giúp mình.' },
    );
    assert.equal(ticketRes.status, 201);
    const ticketId = ticketRes.data.ticket.ticketId;

    // CS posts an internal note -> KH A must NOT see it; KH A cannot post internal notes (403)
    const csInternal = await apiJson(
      h.baseUrl,
      'POST',
      `/api/tickets/${ticketId}/messages`,
      h.cs.token,
      { visibility: 'internal', body: 'Ghi chú nội bộ: chuyển KT1 kiểm tra margin trang 4.' },
    );
    assert.equal(csInternal.status, 201);

    const khInternalBlocked = await apiJson(
      h.baseUrl,
      'POST',
      `/api/tickets/${ticketId}/messages`,
      h.khA.token,
      { visibility: 'internal', body: 'Thử gửi internal' },
    );
    assert.equal(khInternalBlocked.status, 403);

    const khReadTicket = await apiJson<{ messages: Array<{ visibility: string }> }>(
      h.baseUrl,
      'GET',
      `/api/tickets/${ticketId}`,
      h.khA.token,
    );
    assert.equal(khReadTicket.status, 200);
    assert.equal(
      khReadTicket.data.messages.some((m) => m.visibility === 'internal'),
      false,
      'KH must never see internal ticket notes',
    );

    // =========================================================================
    // 8. Isolated HR Recruitment + Interview Conflict + AT-12 Onboarding Approval
    // =========================================================================
    const jobRes = await apiJson<{ jobPost: { jobId: string } }>(
      h.baseUrl,
      'POST',
      '/api/hr/job-posts',
      h.hr.token,
      {
        title: 'Kỹ thuật viên UI/UX & Đặc tả',
        department: 'Design & Engineering',
        targetRole: 'KT',
        description: 'Tuyển kỹ thuật viên thiết kế kiến trúc đồ án và quản lý mốc bàn giao.',
      },
    );
    assert.equal(jobRes.status, 201);
    const jobId = jobRes.data.jobPost.jobId;
    await apiJson(h.baseUrl, 'POST', `/api/hr/job-posts/${jobId}/transition`, h.hr.token, {
      status: 'PENDING_APPROVAL',
    });
    await apiJson(h.baseUrl, 'POST', `/api/hr/job-posts/${jobId}/transition`, h.ad.token, {
      status: 'PUBLISHED',
    });

    // Public candidate applies
    const applyRes = await apiJson<{ application: { applicationId: string } }>(
      h.baseUrl,
      'POST',
      '/api/careers/apply',
      null,
      { jobId, candidateName: 'Lê Minh Tuấn', candidateEmail: 'tuan.candidate@example.com' },
    );
    assert.equal(applyRes.status, 201);
    const applicationId = applyRes.data.application.applicationId;

    // Schedule interview -> conflicting slot for same interviewer returns 409 INTERVIEW_CONFLICT
    const iv1 = await apiJson(h.baseUrl, 'POST', '/api/hr/interviews', h.hr.token, {
      applicationId,
      interviewerId: h.kt1.userId,
      scheduledStartAt: '2026-12-05T09:00:00.000Z',
      scheduledEndAt: '2026-12-05T10:00:00.000Z',
    });
    assert.equal(iv1.status, 201);

    const ivOverlap = await apiJson(h.baseUrl, 'POST', '/api/hr/interviews', h.hr.token, {
      applicationId,
      interviewerId: h.kt1.userId,
      scheduledStartAt: '2026-12-05T09:30:00.000Z',
      scheduledEndAt: '2026-12-05T10:30:00.000Z',
    });
    assert.equal(ivOverlap.status, 409);

    // HR proposes onboarding -> AT-12: AD approves -> staff_accounts created, ZERO project_members rows granted!
    const onbProp = await apiJson<{ onboardingApproval: { approvalId: string } }>(
      h.baseUrl,
      'POST',
      '/api/hr/onboarding-approvals',
      h.hr.token,
      {
        name: 'Lê Minh Tuấn',
        targetRole: 'KT',
        suggestedEmail: 'tuan.kt@lsstudio.com',
        applicationId,
        position: 'UI/UX Technical Specialist',
      },
    );
    assert.equal(onbProp.status, 201);
    const approvalId = onbProp.data.onboardingApproval.approvalId;

    // HR cannot self-approve onboarding (403)
    const hrApproveBlocked = await apiJson(
      h.baseUrl,
      'POST',
      `/api/hr/onboarding-approvals/${approvalId}/decide`,
      h.hr.token,
      { decision: 'APPROVED' },
    );
    assert.equal(hrApproveBlocked.status, 403);

    const adApproveOnb = await apiJson<{
      provisionedStaff: { userId: string; email: string; role: string };
      onboardingCredential?: { temporaryPassword: string; inviteToken: string };
    }>(h.baseUrl, 'POST', `/api/hr/onboarding-approvals/${approvalId}/decide`, h.ad.token, {
      decision: 'APPROVED',
    });
    assert.equal(adApproveOnb.status, 200);
    const newKtId = adApproveOnb.data.provisionedStaff.userId;
    const tempOnbPw = adApproveOnb.data.onboardingCredential?.temporaryPassword || '';
    assert.ok(tempOnbPw.length >= 12, 'CSPRNG temporary password must be returned once');

    // AT-12 invariant: new staff MUST have 0 rows in project_members!
    const memberCount = await h.db
      .collection(COLLECTIONS.projectMembers)
      .countDocuments({ userId: newKtId });
    assert.equal(memberCount, 0, 'HR onboarding must never auto-grant project access');

    // Verify new staff can sign in with issued temporary password, but is gated (403 PASSWORD_CHANGE_REQUIRED) until rotation
    const newKtLogin = await apiJson<{ token: string; user: { mustChangePassword?: boolean } }>(
      h.baseUrl,
      'POST',
      '/api/auth/staff-login',
      null,
      {
        email: 'tuan.kt@lsstudio.com',
        password: tempOnbPw,
        role: 'KT',
      },
    );
    assert.equal(newKtLogin.status, 200);
    assert.equal(newKtLogin.data.user.mustChangePassword, true);
    const newKtToken = newKtLogin.data.token;

    const gatedBeforeRotate = await apiJson(h.baseUrl, 'GET', '/api/projects', newKtToken);
    assert.equal(gatedBeforeRotate.status, 403);
    assert.equal((gatedBeforeRotate.raw.error as { code?: string })?.code, 'PASSWORD_CHANGE_REQUIRED');

    // Staff self-service password change: wrong current -> 401, weak/DOB new -> 400, valid -> 200
    const badCurrentPw = await apiJson(h.baseUrl, 'POST', '/api/auth/change-password', newKtToken, {
      currentPassword: 'WrongTempPassword1!',
      newPassword: 'TuanMoi2026!',
      confirmPassword: 'TuanMoi2026!',
    });
    assert.equal(badCurrentPw.status, 401);

    const weakNewPw = await apiJson(h.baseUrl, 'POST', '/api/auth/change-password', newKtToken, {
      currentPassword: tempOnbPw,
      newPassword: 'onlyletters',
      confirmPassword: 'onlyletters',
    });
    assert.equal(weakNewPw.status, 400);

    const dobNewPw = await apiJson(h.baseUrl, 'POST', '/api/auth/change-password', newKtToken, {
      currentPassword: tempOnbPw,
      newPassword: '03021990',
      confirmPassword: '03021990',
    });
    assert.equal(dobNewPw.status, 400);
    assert.equal((dobNewPw.raw.error as { code?: string })?.code, 'DOB_PASSWORD_FORBIDDEN');

    const selfChangeRes = await apiJson<{ ok: boolean; token: string; user: { mustChangePassword?: boolean } }>(
      h.baseUrl,
      'POST',
      '/api/auth/change-password',
      newKtToken,
      {
        currentPassword: tempOnbPw,
        newPassword: 'TuanMoi2026!',
        confirmPassword: 'TuanMoi2026!',
      },
    );
    assert.equal(selfChangeRes.status, 200);
    assert.equal(selfChangeRes.data.ok, true);
    assert.equal(selfChangeRes.data.user.mustChangePassword, false);

    // Old temp password no longer signs in; new personal password succeeds
    const oldPwLogin = await apiJson(h.baseUrl, 'POST', '/api/auth/staff-login', null, {
      email: 'tuan.kt@lsstudio.com',
      password: tempOnbPw,
      role: 'KT',
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await apiJson<{ token: string; user: { mustChangePassword?: boolean } }>(
      h.baseUrl,
      'POST',
      '/api/auth/staff-login',
      null,
      {
        email: 'tuan.kt@lsstudio.com',
        password: 'TuanMoi2026!',
        role: 'KT',
      },
    );
    assert.equal(newPwLogin.status, 200);
    assert.equal(newPwLogin.data.user.mustChangePassword, false);

    // Admin password reset rejects DOB/8-digit passwords & sets mustChangePassword on strong reset
    const badReset = await apiJson(
      h.baseUrl,
      'PATCH',
      `/api/admin/staff-accounts/${encodeURIComponent('tuan.kt@lsstudio.com')}`,
      h.ad.token,
      { password: '03021990' },
    );
    assert.equal(badReset.status, 400);
    assert.equal((badReset.raw.error as { code?: string })?.code, 'DOB_PASSWORD_FORBIDDEN');

    const goodReset = await apiJson(
      h.baseUrl,
      'PATCH',
      `/api/admin/staff-accounts/${encodeURIComponent('tuan.kt@lsstudio.com')}`,
      h.ad.token,
      { password: 'ResetStrong#2026' },
    );
    assert.equal(goodReset.status, 200);

    // =========================================================================
    // 9. Live MongoDB KPI Dashboard Summary Verification (F17)
    // =========================================================================
    const adSummary = await apiJson<{
      kpis: { requestsCount: number; ordersCount: number; projectsCount: number };
      adminOverview?: {
        customersCount: number;
        staffBreakdown: { active: number; byRole: Record<string, number> };
        pipeline: {
          requests: { total: number };
          orders: { total: number; funded: number };
          projects: { total: number };
        };
        finance: { verifiedPaymentsCount: number; verifiedVndMinor: number };
        recentAudits: Array<{ action: string }>;
      };
    }>(
      h.baseUrl,
      'GET',
      '/api/dashboard/summary',
      h.ad.token,
    );
    assert.equal(adSummary.status, 200);
    assert.equal(adSummary.data.kpis.requestsCount, 2);
    assert.equal(adSummary.data.kpis.ordersCount, 1);
    assert.equal(adSummary.data.kpis.projectsCount, 1);
    assert.ok(adSummary.data.adminOverview, 'AD summary must include adminOverview breakdown');
    assert.ok(adSummary.data.adminOverview.staffBreakdown.active >= 5);
    assert.equal(adSummary.data.adminOverview.pipeline.requests.total, 2);
    assert.equal(adSummary.data.adminOverview.pipeline.orders.total, 1);
    assert.equal(adSummary.data.adminOverview.pipeline.projects.total, 1);
    assert.ok(adSummary.data.adminOverview.finance.verifiedPaymentsCount >= 1);
    assert.ok(Array.isArray(adSummary.data.adminOverview.recentAudits));

    const hrSummary = await apiJson<{ kpis: Record<string, unknown>; adminOverview?: unknown }>(
      h.baseUrl,
      'GET',
      '/api/dashboard/summary',
      h.hr.token,
    );
    assert.equal(hrSummary.status, 200);
    assert.equal('ordersCount' in hrSummary.data.kpis, false, 'HR KPI summary must not expose order counts');
    assert.equal(hrSummary.data.adminOverview, undefined, 'HR summary must not expose AD adminOverview');
  } finally {
    await h.close();
  }
});

test('Stage 1 RBAC & ABAC Hardening: Ticket isolation, CS request/quote scoping, Project KT validation, HR boundary, KH isolation', async () => {
  const h = await setupWorkflowHarness();
  try {
    const csB = await h.createStaff('Đỗ Minh Châu', 'chau.cs@lsstudio.com', 'CS');
    const ktDisabled = await h.createStaff('Hoàng Bảo Nam', 'nam.kt@lsstudio.com', 'KT');
    const disableNam = await apiJson(
      h.baseUrl,
      'PATCH',
      `/api/admin/staff-accounts/${encodeURIComponent('nam.kt@lsstudio.com')}`,
      h.ad.token,
      { status: 'disabled' },
    );
    assert.equal(disableNam.status, 200);

    async function submitCustomerRequest(token: string, serviceCode: string, title: string): Promise<string> {
      const draftRes = await apiJson<{ request: { requestId: string } }>(
        h.baseUrl,
        'POST',
        '/api/requests',
        token,
        {
          serviceCode,
          title,
          description: 'Mô tả chi tiết phạm vi kiến trúc, bảo mật và mốc bàn giao đồ án.',
          scope: 'Thiết kế hệ thống, đặc tả API và tài liệu kiến trúc.',
          dueAt: '2027-01-20T17:00:00.000Z',
          acceptedTerms: true,
        },
      );
      assert.equal(draftRes.status, 201, `Draft create failed: ${JSON.stringify(draftRes.raw)}`);
      const requestId = draftRes.data.request.requestId;
      const subRes = await apiJson(h.baseUrl, 'POST', `/api/requests/${requestId}/submit`, token);
      assert.equal(subRes.status, 200, `Request submit failed: ${JSON.stringify(subRes.raw)}`);
      return requestId;
    }

    // KH A submits Request A1 (to be claimed by CS A) & Request A2 (unclaimed queue)
    const reqA1Id = await submitCustomerRequest(h.khA.token, 'SRV-DESIGN-01', 'Yêu cầu KH A đã nhận xử lý');
    const reqA2Id = await submitCustomerRequest(h.khA.token, 'SRV-MGMT-01', 'Yêu cầu KH A chờ tiếp nhận');

    // KH B submits Request B1
    const reqB1Id = await submitCustomerRequest(h.khB.token, 'SRV-SEC-01', 'Yêu cầu riêng tư của KH B');

    // Test 4: Unclaimed queue (SUBMITTED, csAssigneeId == null) is visible to both CS A & CS B
    const csAListBefore = await apiJson<{ requests: Array<{ requestId: string }> }>(
      h.baseUrl,
      'GET',
      '/api/requests',
      h.cs.token,
    );
    const csBListBefore = await apiJson<{ requests: Array<{ requestId: string }> }>(
      h.baseUrl,
      'GET',
      '/api/requests',
      csB.token,
    );
    assert.equal(csAListBefore.status, 200);
    assert.equal(csBListBefore.status, 200);
    assert.ok(csBListBefore.data.requests.some((r) => r.requestId === reqA1Id));
    assert.ok(csBListBefore.data.requests.some((r) => r.requestId === reqA2Id));

    // CS A claims Request A1 -> sends to KT1 -> KT1 assesses FEASIBLE -> CS A creates & sends Quote
    assert.equal(
      (await apiJson(h.baseUrl, 'POST', `/api/requests/${reqA1Id}/claim`, h.cs.token)).status,
      200,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/requests/${reqA1Id}/verify`, h.cs.token, {
          decision: 'SEND_TO_ASSESSMENT',
          engineerId: h.kt1.userId,
        })
      ).status,
      200,
    );
    const assessA1 = await apiJson<{ assessment: { assessmentId: string } }>(
      h.baseUrl,
      'POST',
      `/api/requests/${reqA1Id}/assessments`,
      h.kt1.token,
      {
        feasible: true,
        proposedScope: 'Kiến trúc dự án + mốc bàn giao chuẩn',
        estimatedEffortHours: 24,
        plannedMilestones: [{ title: 'Mốc 1: Bàn giao thiết kế' }],
      },
    );
    assert.equal(assessA1.status, 200);
    const quoteA1 = await apiJson<{ quote: { quoteId: string } }>(
      h.baseUrl,
      'POST',
      '/api/quotes',
      h.cs.token,
      {
        requestId: reqA1Id,
        assessmentId: assessA1.data.assessment.assessmentId,
        scope: 'Thiết kế kiến trúc chuẩn',
        paymentTerms: 'Thanh toán 100%',
        currency: 'VND',
        subtotalMinor: 5_000_000,
        discountMinor: 0,
        expiresAt: '2027-01-15T23:59:59.000Z',
        lineItems: [{ label: 'Gói thiết kế', amountMinor: 5_000_000 }],
      },
    );
    assert.equal(quoteA1.status, 201);
    const quoteA1Id = quoteA1.data.quote.quoteId;

    // Test 3: CS B is blocked (403) from CS A's claimed request, verify, quote create, send, and GET /requests & GET /quotes isolate CS A's items
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/requests/${reqA1Id}`, csB.token)).status,
      403,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/requests/${reqA1Id}/verify`, csB.token, {
          decision: 'REJECT',
          note: 'Cướp xử lý',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', '/api/quotes', csB.token, {
          requestId: reqA1Id,
          assessmentId: assessA1.data.assessment.assessmentId,
          scope: 'Quote trái phép',
          paymentTerms: '100%',
          currency: 'VND',
          subtotalMinor: 1_000_000,
          discountMinor: 0,
          expiresAt: '2027-01-15T23:59:59.000Z',
          lineItems: [{ label: 'X', amountMinor: 1_000_000 }],
        })
      ).status,
      403,
    );
    assert.equal(
      (await apiJson(h.baseUrl, 'POST', `/api/quotes/${quoteA1Id}/send`, csB.token)).status,
      403,
    );

    const csBListAfter = await apiJson<{ requests: Array<{ requestId: string }> }>(
      h.baseUrl,
      'GET',
      '/api/requests',
      csB.token,
    );
    assert.equal(csBListAfter.status, 200);
    assert.equal(
      csBListAfter.data.requests.some((r) => r.requestId === reqA1Id),
      false,
      'CS B must not list requests claimed by CS A',
    );
    assert.ok(
      csBListAfter.data.requests.some((r) => r.requestId === reqA2Id),
      'CS B still sees unclaimed SUBMITTED requests',
    );

    const csBQuotesAfter = await apiJson<{ quotes: Array<{ quoteId: string }> }>(
      h.baseUrl,
      'GET',
      '/api/quotes',
      csB.token,
    );
    assert.equal(csBQuotesAfter.status, 200);
    assert.equal(
      csBQuotesAfter.data.quotes.some((q) => q.quoteId === quoteA1Id),
      false,
      'CS B must not list quotes for requests claimed by CS A',
    );

    // CS A sends quote -> KH A accepts -> Order funded -> Test 5 & 6: AD project creation validates active KT only!
    assert.equal(
      (await apiJson(h.baseUrl, 'POST', `/api/quotes/${quoteA1Id}/send`, h.cs.token)).status,
      200,
    );
    const acceptA1 = await apiJson<{ order: { orderId: string } }>(
      h.baseUrl,
      'POST',
      `/api/quotes/${quoteA1Id}/accept`,
      h.khA.token,
    );
    assert.equal(acceptA1.status, 201);
    const orderId = acceptA1.data.order.orderId;
    const payInit = await apiJson<{ payment: { paymentId: string } }>(
      h.baseUrl,
      'POST',
      `/api/orders/${orderId}/payment-intents`,
      h.khA.token,
      { provider: 'stripe', amountMinor: 5_000_000 },
    );
    assert.equal(payInit.status, 201);
    const whPayload = {
      eventId: 'evt-stage1-proj',
      paymentId: payInit.data.payment.paymentId,
      providerTxnId: 'pi_stage1_proj',
      amountMinor: 5_000_000,
      currency: 'VND',
      status: 'VERIFIED',
    };
    const whSig = crypto
      .createHmac('sha256', h.webhookSecret)
      .update(JSON.stringify(whPayload), 'utf8')
      .digest('hex');
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', '/api/payments/webhook/stripe', null, whPayload, {
          'x-webhook-signature': whSig,
        })
      ).status,
      200,
    );

    // Test 5: AD assigning non-KT roles (KH/CS/ACC/HR/AD) or nonexistent ID as leadId/memberIds -> 422
    for (const badId of [h.khA.userId, h.cs.userId, h.acc.userId, h.hr.userId, h.ad.userId, 'usr_nonexistent']) {
      const badLeadRes = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
        orderId,
        leadId: badId,
        memberIds: [h.kt1.userId],
        milestones: [{ title: 'M1' }],
      });
      assert.equal(badLeadRes.status, 422, `Expected 422 for non-KT/nonexistent leadId=${badId}`);

      const badMemberRes = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
        orderId,
        leadId: h.kt1.userId,
        memberIds: [h.kt1.userId, badId],
        milestones: [{ title: 'M1' }],
      });
      assert.equal(badMemberRes.status, 422, `Expected 422 for non-KT/nonexistent memberId=${badId}`);
    }

    // Test 6: AD assigning disabled KT or duplicate memberIds -> 422
    const disabledLeadRes = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
      orderId,
      leadId: ktDisabled.userId,
      memberIds: [ktDisabled.userId],
      milestones: [{ title: 'M1' }],
    });
    assert.equal(disabledLeadRes.status, 422);

    const disabledMemberRes = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
      orderId,
      leadId: h.kt1.userId,
      memberIds: [h.kt1.userId, ktDisabled.userId],
      milestones: [{ title: 'M1' }],
    });
    assert.equal(disabledMemberRes.status, 422);

    const dupMemberRes = await apiJson(h.baseUrl, 'POST', '/api/projects', h.ad.token, {
      orderId,
      leadId: h.kt1.userId,
      memberIds: [h.kt1.userId, h.kt1.userId],
      milestones: [{ title: 'M1' }],
    });
    assert.equal(dupMemberRes.status, 422);

    // Valid KT1 project creation succeeds (201)
    const projRes = await apiJson<{ project: { projectId: string } }>(
      h.baseUrl,
      'POST',
      '/api/projects',
      h.ad.token,
      {
        orderId,
        leadId: h.kt1.userId,
        memberIds: [h.kt1.userId],
        milestones: [{ title: 'Mốc 1' }],
      },
    );
    assert.equal(projRes.status, 201);
    const projectId = projRes.data.project.projectId;

    // Create 2 tickets for KH A: one linked to projectId (assigned to KT1), one without projectId
    const ticketWithProjRes = await apiJson<{ ticket: { ticketId: string } }>(
      h.baseUrl,
      'POST',
      '/api/tickets',
      h.khA.token,
      { projectId, subject: 'Ticket gắn dự án', message: 'Cần KT1 hỗ trợ kỹ thuật.' },
    );
    assert.equal(ticketWithProjRes.status, 201);
    const ticketWithProjId = ticketWithProjRes.data.ticket.ticketId;

    const ticketNoProjRes = await apiJson<{ ticket: { ticketId: string } }>(
      h.baseUrl,
      'POST',
      '/api/tickets',
      h.khA.token,
      { subject: 'Ticket hỏi chung chưa gắn dự án', message: 'Cần CS tư vấn thêm.' },
    );
    assert.equal(ticketNoProjRes.status, 201);
    const ticketNoProjId = ticketNoProjRes.data.ticket.ticketId;

    // Test 1: Unrelated KT2 and ticket without projectId are blocked (403); project-assigned KT1 allowed (201)
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/tickets/${ticketWithProjId}/messages`, h.kt2.token, {
          visibility: 'internal',
          body: 'KT2 không thuộc dự án thử ghi chú',
        })
      ).status,
      403,
    );
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/tickets/${ticketWithProjId}`, h.kt2.token)).status,
      403,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/tickets/${ticketNoProjId}/messages`, h.kt1.token, {
          visibility: 'internal',
          body: 'Ticket không có projectId phải bị chặn',
        })
      ).status,
      403,
    );
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/tickets/${ticketNoProjId}`, h.kt1.token)).status,
      403,
    );

    const kt1NoteRes = await apiJson(
      h.baseUrl,
      'POST',
      `/api/tickets/${ticketWithProjId}/messages`,
      h.kt1.token,
      { visibility: 'internal', body: 'KT1 thuộc dự án ghi nhận xử lý kỹ thuật.' },
    );
    assert.equal(kt1NoteRes.status, 201);
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/tickets/${ticketWithProjId}`, h.kt1.token)).status,
      200,
    );

    // Test 2: ACC is completely blocked (403) from tickets (list, detail, message, status)
    assert.equal((await apiJson(h.baseUrl, 'GET', '/api/tickets', h.acc.token)).status, 403);
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/tickets/${ticketWithProjId}`, h.acc.token)).status,
      403,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/tickets/${ticketWithProjId}/messages`, h.acc.token, {
          visibility: 'internal',
          body: 'ACC thử ghi chú nội bộ',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'PATCH', `/api/tickets/${ticketWithProjId}/status`, h.acc.token, {
          status: 'RESOLVED',
        })
      ).status,
      403,
    );

    // Test 11: HR blocked (403 FORBIDDEN_HR_BOUNDARY) from requests/quotes/orders/payments/projects/documents/tickets
    for (const ep of [
      '/api/requests',
      `/api/requests/${reqA1Id}`,
      '/api/quotes',
      '/api/orders',
      '/api/payments',
      '/api/projects',
      `/api/projects/${projectId}`,
      '/api/documents',
      '/api/tickets',
      `/api/tickets/${ticketWithProjId}`,
    ]) {
      const hrBlocked = await apiJson(h.baseUrl, 'GET', ep, h.hr.token);
      assert.equal(hrBlocked.status, 403, `Expected HR blocked from ${ep}`);
      const hrCode = (hrBlocked.raw.error as { code?: string })?.code ?? '';
      assert.ok(
        ['FORBIDDEN_HR_BOUNDARY', 'FORBIDDEN'].includes(hrCode),
        `Expected HR boundary error code for ${ep}, got ${hrCode}`,
      );
    }

    // Test 12: KH A blocked (403) from KH B's request & KH B blocked from KH A's order/project/ticket
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/requests/${reqB1Id}`, h.khA.token)).status,
      403,
    );
    const khBOrders = await apiJson<{ orders: Array<{ orderId: string }> }>(
      h.baseUrl,
      'GET',
      '/api/orders',
      h.khB.token,
    );
    assert.equal(khBOrders.status, 200);
    assert.equal(
      khBOrders.data.orders.some((o) => o.orderId === orderId),
      false,
      'KH B must never see KH A orders in GET /api/orders',
    );
    assert.equal(
      (
        await apiJson(h.baseUrl, 'POST', `/api/orders/${orderId}/payment-intents`, h.khB.token, {
          provider: 'stripe',
          amountMinor: 100_000,
        })
      ).status,
      403,
    );
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/projects/${projectId}`, h.khB.token)).status,
      403,
    );
    assert.equal(
      (await apiJson(h.baseUrl, 'GET', `/api/tickets/${ticketWithProjId}`, h.khB.token)).status,
      403,
    );
  } finally {
    await h.close();
  }
});

