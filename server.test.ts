import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import nodeCrypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Db } from 'mongodb';
import { createAstraApp, resolveMongoConnectionConfig } from './server';
import { computeTotpCode, getTotpCounter } from './src/server/mfa';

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

function createMockDb(databaseName = 'astraai_test'): Db {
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
    async command(cmd: MockDoc) {
      if (cmd.ping === 1) return { ok: 1 };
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
              const [[field, dir]] = Object.entries(spec);
              results = results.sort((a, b) => {
                const av = a[field] instanceof Date ? (a[field] as Date).getTime() : String(a[field] ?? '');
                const bv = b[field] instanceof Date ? (b[field] as Date).getTime() : String(b[field] ?? '');
                if (av < bv) return dir === 1 ? -1 : 1;
                if (av > bv) return dir === 1 ? 1 : -1;
                return 0;
              });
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

async function startTestServer(options: Parameters<typeof createAstraApp>[0] = {}) {
  const { app } = await createAstraApp({
    nodeEnv: 'test',
    mountVite: false,
    sessionSecret: 'test-session-secret-minimum-32-chars-ok',
    ...options,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

function extractSessionCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/astraai_session=[^;]+/);
  return match ? match[0] : '';
}

test('Security headers, CSP frame-ancestors, and production CORS allowlist work as expected', async () => {
  const srv = await startTestServer({
    nodeEnv: 'production',
    mfaEncryptionKey: 'test-prod-mfa-encryption-key-32chars',
    allowedOrigins: ['https://astra.example.com'],
    dbOverride: null,
  });
  try {
    const allowedRes = await fetch(`${srv.baseUrl}/api/db/health`, {
      headers: { Origin: 'https://astra.example.com' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'https://astra.example.com');
    assert.equal(allowedRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(allowedRes.headers.get('content-security-policy') || '', /frame-ancestors/);

    const blockedRes = await fetch(`${srv.baseUrl}/api/db/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedRes.status, 403);
  } finally {
    await srv.close();
  }
});

test('Public /api/db/health is sanitized while /api/admin/db-diagnostics enforces AD role', async () => {
  const db = createMockDb('astra_prod_db');
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-secret-99',
    verifyGoogleIdToken: async () => ({
      uid: 'u-kh',
      email: 'customer@example.com',
      name: 'Customer',
      emailVerified: true,
    }),
  });
  try {
    const pubRes = await fetch(`${srv.baseUrl}/api/db/health`);
    const pubJson = (await pubRes.json()) as Record<string, unknown>;
    assert.equal(pubRes.status, 200);
    assert.equal((pubJson.mongodb as Record<string, unknown>).connected, true);
    assert.equal((pubJson.mongodb as Record<string, unknown>).databaseName, undefined);

    const unauthDiag = await fetch(`${srv.baseUrl}/api/admin/db-diagnostics`);
    assert.equal(unauthDiag.status, 401);

    const khRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok', platform: 'website' }),
    });
    const khJson = (await khRes.json()) as { token: string };
    const khDiag = await fetch(`${srv.baseUrl}/api/admin/db-diagnostics`, {
      headers: { Authorization: `Bearer ${khJson.token}` },
    });
    assert.equal(khDiag.status, 403);

    const adClaim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-secret-99',
      }),
    });
    const adJson = (await adClaim.json()) as { token: string };
    const adDiag = await fetch(`${srv.baseUrl}/api/admin/db-diagnostics`, {
      headers: { Authorization: `Bearer ${adJson.token}` },
    });
    const adDiagJson = (await adDiag.json()) as {
      connected: boolean;
      databaseName: string;
      staffCount: number;
    };
    assert.equal(adDiag.status, 200);
    assert.equal(adDiagJson.connected, true);
    assert.equal(adDiagJson.databaseName, 'astra_prod_db');
    assert.equal(adDiagJson.staffCount, 1);
  } finally {
    await srv.close();
  }
});

test('Admin bootstrap requires ADMIN_BOOTSTRAP_SECRET and prevents concurrent double claim', async () => {
  const noSecretSrv = await startTestServer({ dbOverride: createMockDb(), adminBootstrapSecret: '' });
  try {
    const res = await fetch(`${noSecretSrv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'anything',
      }),
    });
    assert.equal(res.status, 503);
  } finally {
    await noSecretSrv.close();
  }

  const srv = await startTestServer({
    dbOverride: createMockDb(),
    adminBootstrapSecret: 'one-time-secret-2026',
  });
  try {
    const badRes = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'wrong-secret',
      }),
    });
    assert.equal(badRes.status, 403);

    const [r1, r2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@lsstudio.com',
          password: 'AdminPass123',
          bootstrapSecret: 'one-time-secret-2026',
        }),
      }),
      fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@lsstudio.com',
          password: 'AdminPass123',
          bootstrapSecret: 'one-time-secret-2026',
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
  } finally {
    await srv.close();
  }
});

test('Staff RBAC, constrained email, session revocation, tokenVersion bump, lockout, and CSRF', async () => {
  const srv = await startTestServer({
    dbOverride: createMockDb(),
    adminBootstrapSecret: 'boot-rbac-secret',
    allowedOrigins: ['https://trusted.astra.test'],
  });
  try {
    const unauth = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`);
    assert.equal(unauth.status, 401);

    const claim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-rbac-secret',
      }),
    });
    const adminToken = ((await claim.json()) as { token: string }).token;

    const badEmail = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Nguyễn Văn An',
        email: 'wrong@lsstudio.com',
        role: 'KT',
      }),
    });
    assert.equal(badEmail.status, 400);

    const badDobPass = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Nguyễn Văn An',
        email: 'an.kt@lsstudio.com',
        password: '03021990',
        role: 'KT',
      }),
    });
    assert.equal(badDobPass.status, 400);
    const badDobJson = (await badDobPass.json()) as { error: { code: string } };
    assert.equal(badDobJson.error.code, 'DOB_PASSWORD_FORBIDDEN');

    const createStaff = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Nguyễn Văn An',
        email: 'an.kt@lsstudio.com',
        password: 'AnTemp#2026A',
        role: 'KT',
        createdDate: '2026-11-26',
      }),
    });
    assert.equal(createStaff.status, 201);

    // 5 failed logins trigger lockout 429
    for (let i = 0; i < 5; i += 1) {
      const fail = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'an.kt@lsstudio.com', password: 'WrongPassword9' }),
      });
      assert.equal(fail.status, 401);
    }
    const locked = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'an.kt@lsstudio.com', password: 'AnTemp#2026A' }),
    });
    assert.equal(locked.status, 429);

    // Provision a second staff member via single-use invite token to test login + tokenVersion invalidation + CSRF + logout
    const createChau = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Trần Minh Châu',
        email: 'chau.acc@lsstudio.com',
        role: 'ACC',
      }),
    });
    assert.equal(createChau.status, 201);
    const chauJson = (await createChau.json()) as {
      onboardingCredential: { temporaryPassword: string; inviteToken: string };
    };
    assert.ok(chauJson.onboardingCredential.temporaryPassword.length >= 12);
    assert.ok(chauJson.onboardingCredential.inviteToken.length >= 16);

    const activateChau = await fetch(`${srv.baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'chau.acc@lsstudio.com',
        inviteToken: chauJson.onboardingCredential.inviteToken,
        newPassword: 'ChauPersonal#2026',
        confirmPassword: 'ChauPersonal#2026',
      }),
    });
    assert.equal(activateChau.status, 200);

    const staffLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'chau.acc@lsstudio.com', password: 'ChauPersonal#2026' }),
    });
    assert.equal(staffLogin.status, 200);
    const staffCookie = extractSessionCookie(staffLogin);
    const staffToken = ((await staffLogin.json()) as { token: string }).token;
    assert.ok(staffCookie.startsWith('astraai_session='));

    // Cookie CSRF origin check blocks evil origin
    const csrfRes = await fetch(`${srv.baseUrl}/api/users/records`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: staffCookie,
        Origin: 'https://evil-csrf.example.com',
      },
      body: JSON.stringify({
        recordId: 'r1',
        moduleId: 'overview',
        code: 'ACC-1',
        title: 'Test',
        status: 'pending',
      }),
    });
    assert.equal(csrfRes.status, 403);

    // Admin updates role -> bumps tokenVersion -> old staffToken invalidated
    const patchStaff = await fetch(
      `${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('chau.acc@lsstudio.com')}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ role: 'CS' }),
      },
    );
    assert.equal(patchStaff.status, 200);

    const staleMe = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(staleMe.status, 401);

    // Logout revokes JTI
    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(logoutRes.status, 200);

    const revokedAdminMe = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revokedAdminMe.status, 401);
  } finally {
    await srv.close();
  }
});

test('Verified Google ID token and stateful GitHub OAuth flow enforce KH customer role', async () => {
  const srv = await startTestServer({
    dbOverride: createMockDb(),
    githubClientId: 'gh-client-id',
    githubClientSecret: 'gh-client-secret',
    verifyGoogleIdToken: async (token) => {
      if (token !== 'valid-firebase-token') {
        throw new Error('Invalid token');
      }
      return {
        uid: 'uid-1',
        email: 'verified.customer@gmail.com',
        name: 'Verified Customer',
        emailVerified: true,
      };
    },
    exchangeGitHubCode: async (code) => {
      if (code !== 'gh-code-123') throw new Error('Bad code');
      return {
        name: 'GitHub User',
        login: 'ghuser',
        verifiedEmails: [{ email: 'gh.customer@example.com', primary: true, verified: true }],
      };
    },
  });
  try {
    const forgedGoogle = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        email: 'admin@lsstudio.com',
        role: 'AD',
        idToken: 'forged-token',
      }),
    });
    assert.equal(forgedGoogle.status, 401);

    const validGoogle = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        idToken: 'valid-firebase-token',
        platform: 'mobile',
      }),
    });
    const validGoogleJson = (await validGoogle.json()) as {
      user: { role: string; email: string; platform: string };
    };
    assert.equal(validGoogle.status, 200);
    assert.equal(validGoogleJson.user.role, 'KH');
    assert.equal(validGoogleJson.user.email, 'verified.customer@gmail.com');

    // GitHub state -> callback -> one-time exchange
    const urlRes = await fetch(`${srv.baseUrl}/api/auth/github/url?platform=website`);
    const urlJson = (await urlRes.json()) as { configured: boolean; url: string };
    assert.equal(urlJson.configured, true);
    const state = new URL(urlJson.url).searchParams.get('state') || '';
    assert.ok(state.length >= 20);

    const cbRes = await fetch(
      `${srv.baseUrl}/auth/callback?code=gh-code-123&state=${encodeURIComponent(state)}`,
    );
    assert.equal(cbRes.status, 200);
    const cbHtml = await cbRes.text();
    const codeMatch = cbHtml.match(/"code":"([a-f0-9]+)"/);
    assert.ok(codeMatch && codeMatch[1]);

    // Replaying same state fails
    const replayStateRes = await fetch(
      `${srv.baseUrl}/auth/callback?code=gh-code-123&state=${encodeURIComponent(state)}`,
    );
    assert.equal(replayStateRes.status, 400);

    const exchangeRes = await fetch(`${srv.baseUrl}/api/auth/github/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codeMatch[1] }),
    });
    const exchangeJson = (await exchangeRes.json()) as { user: { role: string; email: string } };
    assert.equal(exchangeRes.status, 200);
    assert.equal(exchangeJson.user.role, 'KH');
    assert.equal(exchangeJson.user.email, 'gh.customer@example.com');

    // Replaying same one-time exchange code fails
    const replayCodeRes = await fetch(`${srv.baseUrl}/api/auth/github/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codeMatch[1] }),
    });
    assert.equal(replayCodeRes.status, 401);
  } finally {
    await srv.close();
  }
});

test('Unified persistence fail-closes 503 without DB, handles mid-session DB throws cleanly (500 + X-Request-Id), syncs across channels with DB, and checks AI preview & contact honeypot', async () => {
  const noDbSrv = await startTestServer({
    dbOverride: null,
    adminBootstrapSecret: 'boot-nodb-secret',
    geminiApiKey: '',
    verifyGoogleIdToken: async () => ({
      uid: 'u1',
      email: 'user@example.com',
      name: 'User',
      emailVerified: true,
    }),
  });
  try {
    // F12: Auth & bootstrap routes MUST fail closed (503 DB_UNAVAILABLE) when MongoDB is unavailable
    const auth503 = await fetch(`${noDbSrv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok' }),
    });
    assert.equal(auth503.status, 503);
    const auth503Json = (await auth503.json()) as { error: { code: string } };
    assert.equal(auth503Json.error.code, 'DB_UNAVAILABLE');

    const claim503 = await fetch(`${noDbSrv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-nodb-secret',
      }),
    });
    assert.equal(claim503.status, 503);

    const staffLogin503 = await fetch(`${noDbSrv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staff.kt@lsstudio.com', password: 'StaffPass123' }),
    });
    assert.equal(staffLogin503.status, 503);

    const wsp503 = await fetch(`${noDbSrv.baseUrl}/api/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', templateId: 't1', category: 'productivity' }),
    });
    assert.equal(wsp503.status, 503);

    const contact503 = await fetch(`${noDbSrv.baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@example.com',
        topic: 'General Inquiry',
        message: 'Hello team, testing DB fail-closed behavior.',
      }),
    });
    assert.equal(contact503.status, 503);

    // Malformed JSON -> controlled 400 INVALID_JSON with X-Request-Id (F13)
    const badJsonRes = await fetch(`${noDbSrv.baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-badjson-123' },
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);
    assert.equal(badJsonRes.headers.get('x-request-id'), 'req-badjson-123');
    const badJsonBody = (await badJsonRes.json()) as { error: { code: string }; requestId: string };
    assert.equal(badJsonBody.error.code, 'INVALID_JSON');
    assert.equal(badJsonBody.requestId, 'req-badjson-123');

    // AI preview without key gracefully returns demo_preview
    const aiDemoRes = await fetch(`${noDbSrv.baseUrl}/api/ai/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: 't1', prompt: 'Summarize weekly roadmap', tone: 'Concise' }),
    });
    const aiDemoJson = (await aiDemoRes.json()) as { configured: boolean; mode: string };
    assert.equal(aiDemoRes.status, 200);
    assert.equal(aiDemoJson.configured, false);
    assert.equal(aiDemoJson.mode, 'demo_preview');
  } finally {
    await noDbSrv.close();
  }

  // F13: Mid-session DB error throws inside async route -> controlled 500 INTERNAL_ERROR without crashing/hanging
  let failReads = false;
  const innerDb = createMockDb();
  const flakyDb = new Proxy(innerDb, {
    get(target, prop, receiver) {
      if (prop === 'collection') {
        return (name: string) => {
          const col = (target as unknown as { collection: (n: string) => Record<string, unknown> }).collection(name);
          if (failReads && name === 'role_records') {
            return {
              ...col,
              find: () => ({
                sort: () => ({
                  limit: () => ({
                    toArray: async () => {
                      throw new Error('mongodb+srv://secret:pw@cluster/db ECONNRESET');
                    },
                  }),
                }),
              }),
            };
          }
          return col;
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  const flakySrv = await startTestServer({
    dbOverride: flakyDb,
    verifyGoogleIdToken: async () => ({
      uid: 'u-flaky',
      email: 'flaky@example.com',
      name: 'Flaky User',
      emailVerified: true,
    }),
  });
  try {
    const loginRes = await fetch(`${flakySrv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = (await loginRes.json()) as { token: string };

    failReads = true;
    const crashRes = await fetch(`${flakySrv.baseUrl}/api/dashboard/state`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(crashRes.status, 500);
    const crashJson = (await crashRes.json()) as {
      error: { code: string; message: string };
      requestId: string;
    };
    assert.equal(crashJson.error.code, 'INTERNAL_ERROR');
    assert.ok(!crashJson.error.message.includes('secret:pw'));
    assert.ok(crashJson.requestId.length >= 8);
  } finally {
    await flakySrv.close();
  }

  const db = createMockDb();
  const dbSrv = await startTestServer({
    dbOverride: db,
    verifyGoogleIdToken: async () => ({
      uid: 'u-cross',
      email: 'cross@example.com',
      name: 'Cross User',
      emailVerified: true,
    }),
    generateAiPreview: async (input) => ({
      configured: true,
      mode: 'live_gemini',
      model: 'gemini-4-hydrogen',
      output: {
        heading: `Live: ${input.prompt}`,
        bullets: ['Step 1', 'Step 2', 'Step 3'],
        nextStep: 'Export workflow',
      },
    }),
  });
  try {
    // Website login writes record, settings, notifications, schedule
    const webLogin = await fetch(`${dbSrv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok', platform: 'website' }),
    });
    const webToken = ((await webLogin.json()) as { token: string }).token;

    const addRec = await fetch(`${dbSrv.baseUrl}/api/users/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${webToken}` },
      body: JSON.stringify({
        recordId: 'kh-live-1',
        moduleId: 'requests',
        code: 'KH-999',
        title: 'Cross-channel Sync Check',
        subtitle: 'Created on website',
        metricValue: 'Active',
        status: 'pending',
      }),
    });
    assert.equal(addRec.status, 201);

    const saveSettings = await fetch(`${dbSrv.baseUrl}/api/users/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${webToken}` },
      body: JSON.stringify({ displayName: 'Cross Updated', emailAlerts: false, preferredLang: 'ENG' }),
    });
    assert.equal(saveSettings.status, 200);

    await fetch(`${dbSrv.baseUrl}/api/users/notifications/read`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${webToken}` },
      body: JSON.stringify({ readIds: ['n1', 'n2'] }),
    });

    await fetch(`${dbSrv.baseUrl}/api/users/schedule/s1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${webToken}` },
      body: JSON.stringify({ completed: true }),
    });

    // Mobile login reads exact same unified MongoDB state
    const mobileLogin = await fetch(`${dbSrv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok', platform: 'mobile' }),
    });
    const mobileToken = ((await mobileLogin.json()) as { token: string }).token;

    const stateRes = await fetch(`${dbSrv.baseUrl}/api/dashboard/state`, {
      headers: { Authorization: `Bearer ${mobileToken}` },
    });
    const stateJson = (await stateRes.json()) as {
      dbConnected: boolean;
      records: Array<{ recordId: string; title: string }>;
      settings: { displayName: string; emailAlerts: boolean; preferredLang: string };
      notificationsReadIds: string[];
      completedScheduleIds: string[];
    };
    assert.equal(stateRes.status, 200);
    assert.equal(stateJson.dbConnected, true);
    assert.equal(stateJson.records[0]?.recordId, 'kh-live-1');
    assert.equal(stateJson.settings.displayName, 'Cross Updated');
    assert.equal(stateJson.settings.emailAlerts, false);
    assert.equal(stateJson.settings.preferredLang, 'ENG');
    assert.deepEqual(stateJson.notificationsReadIds, ['n1', 'n2']);
    assert.deepEqual(stateJson.completedScheduleIds, ['s1']);

    // Live AI preview
    const aiLiveRes = await fetch(`${dbSrv.baseUrl}/api/ai/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templateId: 't1', prompt: 'Draft executive brief', tone: 'Executive' }),
    });
    const aiLiveJson = (await aiLiveRes.json()) as {
      mode: string;
      output: { heading: string };
    };
    assert.equal(aiLiveRes.status, 200);
    assert.equal(aiLiveJson.mode, 'live_gemini');
    assert.equal(aiLiveJson.output.heading, 'Live: Draft executive brief');

    // Contact honeypot rejected, real contact saved with ticketCode & emailSent: false
    const botRes = await fetch(`${dbSrv.baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Spam Bot',
        email: 'bot@spam.example',
        topic: 'General Inquiry',
        message: 'Buy cheap traffic right now!',
        website: 'http://spam.example',
      }),
    });
    assert.equal(botRes.status, 400);

    const ticketRes = await fetch(`${dbSrv.baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@example.com',
        topic: 'Enterprise Deployment',
        message: 'Interested in private AstraAI deployment for 50 users.',
      }),
    });
    const ticketJson = (await ticketRes.json()) as {
      ok: boolean;
      ticketCode: string;
      savedInDb: boolean;
      emailSent: boolean;
    };
    assert.equal(ticketRes.status, 201);
    assert.equal(ticketJson.ok, true);
    assert.equal(ticketJson.savedInDb, true);
    assert.equal(ticketJson.emailSent, false);
    assert.match(ticketJson.ticketCode, /^TKT-[A-F0-9]{6}$/);
  } finally {
    await dbSrv.close();
  }
});

test('F05/F07/F10: PATCH rejects nonexistent records without upsert, blocks empty/forbidden fields, blocks sample writes, and detects version conflict', async () => {
  const db = createMockDb();
  const srv = await startTestServer({
    dbOverride: db,
    verifyGoogleIdToken: async () => ({
      uid: 'u-patch',
      email: 'patch@example.com',
      name: 'Patch User',
      emailVerified: true,
    }),
  });
  try {
    const login = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok' }),
    });
    const { token } = (await login.json()) as { token: string };

    // F07: PATCH nonexistent record MUST return 404 and MUST NOT create a document
    const missingPatch = await fetch(`${srv.baseUrl}/api/users/records/missing-id-999`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(missingPatch.status, 404);
    assert.equal(await db.collection('role_records').countDocuments({ recordId: 'missing-id-999' }), 0);

    // F10: Sample records rejected on POST and PATCH
    const samplePost = await fetch(`${srv.baseUrl}/api/users/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        recordId: 'sample-101',
        moduleId: 'requests',
        code: 'SMP-1',
        title: 'Sample Item',
        status: 'pending',
        isSample: true,
      }),
    });
    assert.equal(samplePost.status, 400);

    const samplePatch = await fetch(`${srv.baseUrl}/api/users/records/sample-101`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(samplePatch.status, 400);

    // F05: Forbidden fields rejected on POST
    const forbiddenPost = await fetch(`${srv.baseUrl}/api/users/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        recordId: 'rec-ok-1',
        moduleId: 'requests',
        code: 'REQ-1',
        title: 'Valid',
        status: 'pending',
        ownerEmail: 'victim@example.com',
        verifiedBy: 'forged-acc',
      }),
    });
    assert.equal(forbiddenPost.status, 422);

    // Valid create
    const validPost = await fetch(`${srv.baseUrl}/api/users/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        recordId: 'rec-real-1',
        moduleId: 'requests',
        code: 'REQ-1',
        title: 'Real Record',
        status: 'pending',
      }),
    });
    assert.equal(validPost.status, 201);

    // Empty PATCH body -> 422
    const emptyPatch = await fetch(`${srv.baseUrl}/api/users/records/rec-real-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 422);

    // Disallowed PATCH key (role / verifiedBy) -> 422
    const forbiddenPatch = await fetch(`${srv.baseUrl}/api/users/records/rec-real-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'completed', verifiedBy: 'admin' }),
    });
    assert.equal(forbiddenPatch.status, 422);

    // Version conflict -> 409
    const goodPatch = await fetch(`${srv.baseUrl}/api/users/records/rec-real-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'in_progress', expectedVersion: 1 }),
    });
    assert.equal(goodPatch.status, 200);

    const stalePatch = await fetch(`${srv.baseUrl}/api/users/records/rec-real-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'completed', expectedVersion: 1 }),
    });
    assert.equal(stalePatch.status, 409);
  } finally {
    await srv.close();
  }
});

test('F08: Customer Google/GitHub login matching existing staff email stays strictly KH and cannot access staff/admin APIs', async () => {
  const db = createMockDb();
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-f08-secret',
    githubClientId: 'gh-f08',
    githubClientSecret: 'gh-f08-sec',
    verifyGoogleIdToken: async () => ({
      uid: 'u-collision',
      email: 'hoa.cs@lsstudio.com',
      name: 'Collision Customer',
      emailVerified: true,
    }),
    exchangeGitHubCode: async () => ({
      name: 'Collision GH',
      login: 'collisiongh',
      verifiedEmails: [{ email: 'hoa.cs@lsstudio.com', primary: true, verified: true }],
    }),
  });
  try {
    const adClaim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-f08-secret',
      }),
    });
    const adminToken = ((await adClaim.json()) as { token: string }).token;

    const provisionCs = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Lê Thị Hoa',
        email: 'hoa.cs@lsstudio.com',
        password: 'HoaTemp#2026A',
        role: 'CS',
      }),
    });
    assert.equal(provisionCs.status, 201);

    // Google customer logs in with same email as staff account hoa.cs@lsstudio.com
    const googleSession = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'valid-token' }),
    });
    assert.equal(googleSession.status, 200);
    const googleJson = (await googleSession.json()) as { user: { role: string }; token: string };
    assert.equal(googleJson.user.role, 'KH');

    const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${googleJson.token}` },
    });
    const meJson = (await meRes.json()) as { user: { role: string } };
    assert.equal(meJson.user.role, 'KH');

    const adminAttempt = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${googleJson.token}` },
    });
    assert.equal(adminAttempt.status, 403);

    // Staff account must remain completely untouched (still active CS)
    const staffLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'hoa.cs@lsstudio.com', password: 'HoaTemp#2026A' }),
    });
    assert.equal(staffLogin.status, 200);
    const staffJson = (await staffLogin.json()) as { user: { role: string } };
    assert.equal(staffJson.user.role, 'CS');
  } finally {
    await srv.close();
  }
});

test('F09: Staff TOTP MFA enrollment, login challenge, replay protection, recovery code single-use, requireStaffMfa enforcement, and admin MFA reset', async () => {
  const db = createMockDb();
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-mfa-secret',
    requireStaffMfa: true,
    mfaEncryptionKey: 'test-mfa-aes256-encryption-key-2026',
  });
  try {
    const claim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-mfa-secret',
      }),
    });
    assert.equal(claim.status, 201);
    const initialAdminToken = ((await claim.json()) as { token: string }).token;

    // requireStaffMfa: true blocks admin endpoints until MFA is enrolled & verified
    const blockedBeforeMfa = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${initialAdminToken}` },
    });
    assert.equal(blockedBeforeMfa.status, 403);
    const blockedJson = (await blockedBeforeMfa.json()) as { error: { code: string } };
    assert.equal(blockedJson.error.code, 'MFA_ENROLLMENT_REQUIRED');

    // Start MFA enrollment
    const enrollRes = await fetch(`${srv.baseUrl}/api/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${initialAdminToken}` },
    });
    assert.equal(enrollRes.status, 200);
    const enrollJson = (await enrollRes.json()) as { manualEntryKey: string; otpauthUri: string };
    assert.ok(enrollJson.manualEntryKey.length >= 16);
    assert.ok(enrollJson.otpauthUri.startsWith('otpauth://totp/'));

    // Wrong code fails verification
    const badVerify = await fetch(`${srv.baseUrl}/api/auth/mfa/verify-enroll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${initialAdminToken}`,
      },
      body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(badVerify.status, 401);

    // Valid TOTP code completes enrollment and returns verified token + 8 recovery codes
    const baseCounter = getTotpCounter(Date.now());
    const enrollCode = computeTotpCode(enrollJson.manualEntryKey, baseCounter);
    const verifyRes = await fetch(`${srv.baseUrl}/api/auth/mfa/verify-enroll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${initialAdminToken}`,
      },
      body: JSON.stringify({ code: enrollCode }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as {
      enabled: boolean;
      mfaVerified: boolean;
      token: string;
      recoveryCodes: string[];
    };
    assert.equal(verifyJson.enabled, true);
    assert.equal(verifyJson.mfaVerified, true);
    assert.equal(verifyJson.recoveryCodes.length, 8);

    // Now admin endpoints succeed with verified token
    const allowedAfterMfa = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${verifyJson.token}` },
    });
    assert.equal(allowedAfterMfa.status, 200);

    // Subsequent staff-login MUST require MFA challenge without issuing cookie/session token
    const loginChallengeRes = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@lsstudio.com', password: 'AdminPass123' }),
    });
    assert.equal(loginChallengeRes.status, 200);
    assert.equal(extractSessionCookie(loginChallengeRes), '');
    const challengeJson = (await loginChallengeRes.json()) as {
      mfaRequired: boolean;
      challengeToken: string;
      token?: string;
    };
    assert.equal(challengeJson.mfaRequired, true);
    assert.equal(challengeJson.token, undefined);

    // Replay of same step TOTP code from enroll step MUST be rejected (401)
    const replayRes = await fetch(`${srv.baseUrl}/api/auth/mfa/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken: challengeJson.challengeToken, code: enrollCode }),
    });
    assert.equal(replayRes.status, 401);

    // Recovery code works once, then fails on second attempt
    const oneRecoveryCode = verifyJson.recoveryCodes[0];
    const recoveryOk = await fetch(`${srv.baseUrl}/api/auth/mfa/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: challengeJson.challengeToken,
        recoveryCode: oneRecoveryCode,
      }),
    });
    assert.equal(recoveryOk.status, 200);
    const recoveryOkJson = (await recoveryOk.json()) as { token: string; user: { mfaVerified: boolean } };
    assert.equal(recoveryOkJson.user.mfaVerified, true);

    const recoveryReuse = await fetch(`${srv.baseUrl}/api/auth/mfa/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeToken: challengeJson.challengeToken,
        recoveryCode: oneRecoveryCode,
      }),
    });
    assert.equal(recoveryReuse.status, 401);

    // Provision a staff member & admin resets their MFA -> bumps tokenVersion
    const createBinh = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${recoveryOkJson.token}` },
      body: JSON.stringify({
        name: 'Phạm Văn Bình',
        email: 'binh.kt@lsstudio.com',
        password: 'BinhTemp#2026A',
        role: 'KT',
      }),
    });
    assert.equal(createBinh.status, 201);
    const binhLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'binh.kt@lsstudio.com', password: 'BinhTemp#2026A' }),
    });
    assert.equal(binhLogin.status, 200);
    const binhToken = ((await binhLogin.json()) as { token: string }).token;

    const resetRes = await fetch(
      `${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('binh.kt@lsstudio.com')}/mfa-reset`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${recoveryOkJson.token}` },
      },
    );
    assert.equal(resetRes.status, 200);

    const staleBinhMe = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${binhToken}` },
    });
    assert.equal(staleBinhMe.status, 401);
  } finally {
    await srv.close();
  }
});

test('F14: Last active Admin (AD) protection blocks single and concurrent demotions, and admin-recovery recovers only when zero active AD exist', async () => {
  const db = createMockDb();
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-f14-secret',
    adminRecoverySecret: 'emergency-recovery-2026',
  });
  try {
    const claim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-f14-secret',
      }),
    });
    const ad1Token = ((await claim.json()) as { token: string }).token;

    // Single admin cannot demote themselves or disable themselves
    const demoteOnly = await fetch(
      `${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('admin@lsstudio.com')}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ad1Token}` },
        body: JSON.stringify({ role: 'CS' }),
      },
    );
    assert.equal(demoteOnly.status, 409);

    // Recovery fails while an active AD exists
    const recBlocked = await fetch(`${srv.baseUrl}/api/auth/admin-recovery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        recoverySecret: 'emergency-recovery-2026',
        newPassword: 'RecoveredPass123',
      }),
    });
    assert.equal(recBlocked.status, 409);

    // Create a second active AD, then run 2 concurrent demotions -> exactly one succeeds (200) and one is blocked (409)
    const createAd2 = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ad1Token}` },
      body: JSON.stringify({
        name: 'Nguyễn Quản Trị',
        email: 'tri.ad@lsstudio.com',
        password: 'TriTemp#2026A',
        role: 'AD',
      }),
    });
    assert.equal(createAd2.status, 201);

    const ad2InitLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'tri.ad@lsstudio.com', password: 'TriTemp#2026A' }),
    });
    assert.equal(ad2InitLogin.status, 200);
    const ad2InitToken = ((await ad2InitLogin.json()) as { token: string }).token;
    const ad2Rotate = await fetch(`${srv.baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ad2InitToken}`,
      },
      body: JSON.stringify({
        currentPassword: 'TriTemp#2026A',
        newPassword: 'TriPersonal#2026B',
        confirmPassword: 'TriPersonal#2026B',
      }),
    });
    assert.equal(ad2Rotate.status, 200);
    const ad2Token = ((await ad2Rotate.json()) as { token: string }).token;

    const [demote1, demote2] = await Promise.all([
      fetch(`${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('admin@lsstudio.com')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ad1Token}` },
        body: JSON.stringify({ role: 'CS' }),
      }),
      fetch(`${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('tri.ad@lsstudio.com')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ad2Token}` },
        body: JSON.stringify({ role: 'CS' }),
      }),
    ]);
    const sortedStatuses = [demote1.status, demote2.status].sort();
    assert.deepEqual(sortedStatuses, [200, 409]);

    const remainingActiveAds = await db
      .collection('staff_accounts')
      .countDocuments({ role: 'AD', status: 'active' });
    assert.equal(remainingActiveAds, 1);

    // Simulate all ADs disabled/lost -> emergency recovery restores active AD
    await db
      .collection('staff_accounts')
      .updateOne({ role: 'AD' }, { $set: { status: 'disabled' } });
    const recSuccess = await fetch(`${srv.baseUrl}/api/auth/admin-recovery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        recoverySecret: 'emergency-recovery-2026',
        newPassword: 'RecoveredPass123',
      }),
    });
    assert.equal(recSuccess.status, 200);
  } finally {
    await srv.close();
  }
});

test('F15: Spoofed X-Forwarded-For header cannot bypass lockout or rate limiting when trustProxy is false', async () => {
  const srv = await startTestServer({
    dbOverride: createMockDb(),
    trustProxy: false,
    adminBootstrapSecret: 'boot-f15-secret',
  });
  try {
    await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-f15-secret',
      }),
    });

    // Send 5 failed logins each claiming a different spoofed X-Forwarded-For IP
    for (let i = 0; i < 5; i += 1) {
      const res = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `203.0.113.${i + 1}`,
        },
        body: JSON.stringify({ email: 'admin@lsstudio.com', password: 'WrongPassword9' }),
      });
      assert.equal(res.status, 401);
    }

    // 6th attempt with another spoofed X-Forwarded-For MUST still be locked out (429)
    const lockedRes = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.77',
      },
      body: JSON.stringify({ email: 'admin@lsstudio.com', password: 'AdminPass123' }),
    });
    assert.equal(lockedRes.status, 429);
  } finally {
    await srv.close();
  }
});

test('F-08: GitHub OAuth exchange codes persist hashed in MongoDB and work across separate server instances (single-use)', async () => {
  const sharedDb = createMockDb('astra_oauth_multi_instance');
  const srvA = await startTestServer({
    dbOverride: sharedDb,
    githubClientId: 'gh-id',
    githubClientSecret: 'gh-secret',
    exchangeGitHubCode: async () => ({
      name: 'GitHub Customer',
      login: 'ghcust',
      email: 'gh.customer@example.com',
      verifiedEmails: [{ email: 'gh.customer@example.com', primary: true, verified: true }],
    }),
  });
  const srvB = await startTestServer({
    dbOverride: sharedDb,
    githubClientId: 'gh-id',
    githubClientSecret: 'gh-secret',
  });

  try {
    const startRes = await fetch(`${srvA.baseUrl}/api/auth/github/url?platform=website`);
    assert.equal(startRes.status, 200);
    const startJson = (await startRes.json()) as { url: string };
    const state = new URL(startJson.url).searchParams.get('state');
    assert.ok(state);

    const cbRes = await fetch(
      `${srvA.baseUrl}/auth/callback?code=gh-auth-code-1&state=${encodeURIComponent(state!)}`,
    );
    assert.equal(cbRes.status, 200);
    const cbHtml = await cbRes.text();
    const codeMatch = cbHtml.match(/"code":"([a-f0-9]+)"/);
    assert.ok(codeMatch && codeMatch[1]);
    const exchangeCode = codeMatch[1];

    // Stored hashed in MongoDB (never plaintext)
    const storedDocs = await sharedDb.collection('oauth_exchange_codes').find({}).toArray();
    assert.equal(storedDocs.length, 1);
    assert.notEqual(storedDocs[0].codeHash, exchangeCode);

    // Instance B (separate server process sharing MongoDB) redeems the code once
    const exRes = await fetch(`${srvB.baseUrl}/api/auth/github/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: exchangeCode }),
    });
    assert.equal(exRes.status, 200);
    const exJson = (await exRes.json()) as { user: { email: string; role: string } };
    assert.equal(exJson.user.email, 'gh.customer@example.com');
    assert.equal(exJson.user.role, 'KH');

    // Replay attempt fails with 401
    const replayRes = await fetch(`${srvA.baseUrl}/api/auth/github/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: exchangeCode }),
    });
    assert.equal(replayRes.status, 401);
  } finally {
    await srvA.close();
    await srvB.close();
  }
});

test('F-06, F-07, F-13: Document scanner callback gate, pluggable binary store, and canonical admin diagnostics', async () => {
  const db = createMockDb('astra_doc_and_diag');
  const inMemoryBinaries = new Map<string, Buffer>();
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-doc-secret',
    scannerWebhookSecret: 'scanner-hmac-secret-01',
    documentBinaryStore: {
      backendName: 'object_store',
      async saveBinary(storageKey, buffer) {
        inMemoryBinaries.set(storageKey, Buffer.from(buffer));
      },
      async readBinary(storageKey) {
        const buf = inMemoryBinaries.get(storageKey);
        if (!buf) throw new Error('ENOENT');
        return buf;
      },
    },
    verifyGoogleIdToken: async () => ({
      uid: 'u-kh-doc',
      email: 'doc.owner@example.com',
      name: 'Doc Owner',
      emailVerified: true,
    }),
  });

  try {
    // 1. Seed policy & authenticate KH and AD
    await db.collection('policies').insertOne({
      policyKey: 'document_security_policy',
      version: 1,
      active: true,
      isDemoSeed: false,
      values: {
        maxFileSizeBytes: 10 * 1024 * 1024,
        allowedMimeTypes: ['application/pdf'],
        signedUrlTtlSec: 120,
        requireSafeScanBeforeDownload: true,
      },
    });
    await db.collection('policies').insertOne({
      policyKey: 'academic_integrity_and_ip_terms',
      version: 1,
      active: true,
      isDemoSeed: false,
      values: { requireClientAcceptanceOfTerms: false },
    });

    const khRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', idToken: 'ok', platform: 'website' }),
    });
    const khJson = (await khRes.json()) as { token: string; user: { userId: string } };

    // Create parent service_request
    await db.collection('service_requests').insertOne({
      requestId: 'SREQ-DOC-1',
      requestCode: 'SR-DOC-1',
      customerId: khJson.user.userId,
      status: 'SUBMITTED',
    });

    // 2. Upload PDF via pluggable DocumentBinaryStore (lands PENDING_SCAN)
    const initRes = await fetch(`${srv.baseUrl}/api/documents/upload-init`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${khJson.token}`,
      },
      body: JSON.stringify({
        parentType: 'service_request',
        parentId: 'SREQ-DOC-1',
        category: 'customer_input',
        filename: 'spec.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 16,
      }),
    });
    assert.equal(initRes.status, 201);
    const initJson = (await initRes.json()) as { data: { documentVersion: { versionId: string; storageKey: string } } };
    const versionId = initJson.data.documentVersion.versionId;

    const pdfBytes = Buffer.from('%PDF-1.4\n%test\n');
    const upRes = await fetch(`${srv.baseUrl}/api/documents/${encodeURIComponent(versionId)}/upload-content`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${khJson.token}`,
      },
      body: JSON.stringify({ contentBase64: pdfBytes.toString('base64') }),
    });
    assert.equal(upRes.status, 200);
    const upJson = (await upRes.json()) as {
      data: { documentVersion: { scanStatus: string; storageBackend: string; checksumSha256: string } };
    };
    assert.equal(upJson.data.documentVersion.scanStatus, 'PENDING_SCAN');
    assert.equal(upJson.data.documentVersion.storageBackend, 'object_store');
    assert.equal(inMemoryBinaries.has(initJson.data.documentVersion.storageKey), true);

    // Download blocked while PENDING_SCAN
    const blockedDl = await fetch(`${srv.baseUrl}/api/documents/${encodeURIComponent(versionId)}/download`, {
      headers: { Authorization: `Bearer ${khJson.token}` },
    });
    assert.equal(blockedDl.status, 403);

    // Scanner callback without valid secret -> 401
    const badScan = await fetch(`${srv.baseUrl}/api/documents/${encodeURIComponent(versionId)}/scan-result`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Scanner-Secret': 'wrong-secret',
      },
      body: JSON.stringify({ verdict: 'SAFE' }),
    });
    assert.equal(badScan.status, 401);

    // Valid authenticated scanner callback -> SAFE -> download succeeds
    const goodScan = await fetch(`${srv.baseUrl}/api/documents/${encodeURIComponent(versionId)}/scan-result`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Scanner-Secret': 'scanner-hmac-secret-01',
      },
      body: JSON.stringify({
        verdict: 'SAFE',
        scannerName: 'clamav-worker',
        checksumSha256: upJson.data.documentVersion.checksumSha256,
      }),
    });
    assert.equal(goodScan.status, 200);

    const allowedDl = await fetch(`${srv.baseUrl}/api/documents/${encodeURIComponent(versionId)}/download`, {
      headers: { Authorization: `Bearer ${khJson.token}` },
    });
    assert.equal(allowedDl.status, 200);
    assert.equal(Buffer.from(await allowedDl.arrayBuffer()).toString('utf8'), '%PDF-1.4\n%test\n');

    // 3. Canonical admin diagnostics includes all workflow collections
    const adClaim = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-doc-secret',
      }),
    });
    const adJson = (await adClaim.json()) as { token: string };
    const diagRes = await fetch(`${srv.baseUrl}/api/admin/db-diagnostics`, {
      headers: { Authorization: `Bearer ${adJson.token}` },
    });
    assert.equal(diagRes.status, 200);
    const diagJson = (await diagRes.json()) as {
      collections: Record<string, number>;
      indexHealth: { status: string };
      migrationStatus: { version: string };
    };
    assert.equal(diagJson.collections.service_requests, 1);
    assert.equal(diagJson.collections.document_versions, 1);
    assert.ok('orders' in diagJson.collections);
    assert.ok('payments' in diagJson.collections);
    assert.ok('ledger_entries' in diagJson.collections);
    assert.ok(diagJson.indexHealth);
    assert.ok(diagJson.migrationStatus);
  } finally {
    await srv.close();
  }
});

test('resolveMongoConnectionConfig ignores AI Studio template placeholders and supports MONGO_URI fallback', () => {
  const unconfigured = resolveMongoConnectionConfig({});
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.isPlaceholder, false);
  assert.equal(unconfigured.dbName, 'astraai');

  const placeholderOnly = resolveMongoConnectionConfig({
    MONGODB_URI: 'MY_MONGODB_URI',
  });
  assert.equal(placeholderOnly.configured, false);
  assert.equal(placeholderOnly.isPlaceholder, true);
  assert.equal(placeholderOnly.uri, '');

  const fallbackAlias = resolveMongoConnectionConfig({
    MONGODB_URI: 'MY_MONGODB_URI',
    MONGO_URI: 'mongodb+srv://user:pass@cluster.example.mongodb.net/?retryWrites=true',
    MONGODB_DB_NAME: 'astraai_custom',
  });
  assert.equal(fallbackAlias.configured, true);
  assert.equal(fallbackAlias.isPlaceholder, false);
  assert.equal(fallbackAlias.sourceKey, 'MONGO_URI');
  assert.equal(fallbackAlias.dbName, 'astraai_custom');

  const primary = resolveMongoConnectionConfig({
    MONGODB_URI: 'mongodb+srv://primary:pass@cluster.example.mongodb.net/',
    MONGO_URI: 'mongodb+srv://fallback:pass@cluster.example.mongodb.net/',
  });
  assert.equal(primary.configured, true);
  assert.equal(primary.sourceKey, 'MONGODB_URI');
});

test('Stage 1 Production MFA Fail-Fast, Always-On Production MFA, and Forced Password Rotation work end-to-end', async () => {
  const prevRequireMfa = process.env.REQUIRE_STAFF_MFA;
  const prevMfaKey = process.env.MFA_ENCRYPTION_KEY;
  delete process.env.REQUIRE_STAFF_MFA;
  delete process.env.MFA_ENCRYPTION_KEY;

  // Test 8a: Production MUST fail fast without MFA_ENCRYPTION_KEY (>= 16 chars)
  await assert.rejects(
    () =>
      createAstraApp({
        nodeEnv: 'production',
        mountVite: false,
        sessionSecret: 'prod-test-session-secret-with-at-least-32-chars',
        dbOverride: createMockDb('astra_fail_no_key'),
      }),
    (err: unknown) => err instanceof Error && err.message.includes('MFA_ENCRYPTION_KEY'),
  );

  // Test 8b: Production MUST fail fast if REQUIRE_STAFF_MFA=false or requireStaffMfa: false
  await assert.rejects(
    () =>
      createAstraApp({
        nodeEnv: 'production',
        mountVite: false,
        sessionSecret: 'prod-test-session-secret-with-at-least-32-chars',
        mfaEncryptionKey: 'prod-test-mfa-encryption-key-32-chars',
        requireStaffMfa: false,
        dbOverride: createMockDb('astra_fail_mfa_disabled'),
      }),
    (err: unknown) => err instanceof Error && err.message.includes('REQUIRE_STAFF_MFA'),
  );

  const db = createMockDb('astra_prod_provision');
  const srv = await startTestServer({
    dbOverride: db,
    nodeEnv: 'production',
    sessionSecret: 'prod-test-session-secret-with-at-least-32-chars',
    mfaEncryptionKey: 'prod-test-mfa-encryption-key-32-chars',
    adminBootstrapSecret: 'boot-prod-secret',
  });

  try {
    const claimRes = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-prod-secret',
      }),
    });
    assert.equal(claimRes.status, 201);
    const { token: initialAdminToken } = (await claimRes.json()) as { token: string };

    // In production, un-enrolled AD MUST enroll & verify TOTP before accessing /api/admin/staff-accounts
    const blockedBeforeMfa = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${initialAdminToken}` },
    });
    assert.equal(blockedBeforeMfa.status, 403);
    assert.equal(((await blockedBeforeMfa.json()) as { error: { code: string } }).error.code, 'MFA_ENROLLMENT_REQUIRED');

    const enrollRes = await fetch(`${srv.baseUrl}/api/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${initialAdminToken}` },
    });
    assert.equal(enrollRes.status, 200);
    const enrollJson = (await enrollRes.json()) as { manualEntryKey: string };
    const verifyRes = await fetch(`${srv.baseUrl}/api/auth/mfa/verify-enroll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${initialAdminToken}`,
      },
      body: JSON.stringify({ code: computeTotpCode(enrollJson.manualEntryKey, getTotpCounter(Date.now())) }),
    });
    assert.equal(verifyRes.status, 200);
    const adminToken = ((await verifyRes.json()) as { token: string }).token;

    const listRes = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);

    // Provision phuc.hr@lsstudio.com via server-generated CSPRNG temporary password & single-use invite token
    const provisionRes = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Nguyễn Trần Gia Phúc',
        role: 'HR',
        createdDate: '2026-11-28',
        email: 'phuc.hr@lsstudio.com',
      }),
    });
    assert.equal(provisionRes.status, 201);
    const provJson = (await provisionRes.json()) as {
      account: { email: string; role: string; name: string; birthDate?: unknown; mustChangePassword?: boolean };
      onboardingCredential: { temporaryPassword: string; inviteToken: string };
      persistedInMongo: boolean;
    };
    assert.equal(provJson.account.email, 'phuc.hr@lsstudio.com');
    assert.equal(provJson.account.role, 'HR');
    assert.equal(provJson.account.birthDate, undefined);
    assert.equal(provJson.account.mustChangePassword, true);
    assert.equal(provJson.persistedInMongo, true);

    const tempPw = provJson.onboardingCredential.temporaryPassword;
    assert.ok(tempPw.length >= 12);

    const staffLoginRes = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phuc.hr@lsstudio.com',
        password: tempPw,
        platform: 'website',
      }),
    });
    assert.equal(staffLoginRes.status, 200);
    const staffLoginJson = (await staffLoginRes.json()) as {
      token: string;
      user: { role: string; email: string; mustChangePassword?: boolean };
    };
    assert.equal(staffLoginJson.user.email, 'phuc.hr@lsstudio.com');
    assert.equal(staffLoginJson.user.role, 'HR');
    assert.equal(staffLoginJson.user.mustChangePassword, true);

    // Test 9: Gated from operational endpoints until rotating temporary password
    const blockedBeforeRotate = await fetch(`${srv.baseUrl}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${staffLoginJson.token}` },
    });
    assert.equal(blockedBeforeRotate.status, 403);
    assert.equal(((await blockedBeforeRotate.json()) as { error: { code: string } }).error.code, 'PASSWORD_CHANGE_REQUIRED');

    // Employee self-changes temporary password to personal strong password
    const selfChangeRes = await fetch(`${srv.baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffLoginJson.token}`,
      },
      body: JSON.stringify({
        currentPassword: tempPw,
        newPassword: 'PhucPersonal#2026',
        confirmPassword: 'PhucPersonal#2026',
      }),
    });
    assert.equal(selfChangeRes.status, 200);
    const rotatedJson = (await selfChangeRes.json()) as { token: string; user: { mustChangePassword: boolean } };
    assert.equal(rotatedJson.user.mustChangePassword, false);

    // Operational access (before MFA enrollment, /api/dashboard/summary works; sensitive routes need MFA)
    const afterRotateRes = await fetch(`${srv.baseUrl}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${rotatedJson.token}` },
    });
    assert.equal(afterRotateRes.status, 200);

    const oldTempLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phuc.hr@lsstudio.com',
        password: tempPw,
        platform: 'website',
      }),
    });
    assert.equal(oldTempLogin.status, 401);

    const newPersonalLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phuc.hr@lsstudio.com',
        password: 'PhucPersonal#2026',
        platform: 'website',
      }),
    });
    assert.equal(newPersonalLogin.status, 200);
  } finally {
    if (prevRequireMfa !== undefined) process.env.REQUIRE_STAFF_MFA = prevRequireMfa;
    if (prevMfaKey !== undefined) process.env.MFA_ENCRYPTION_KEY = prevMfaKey;
    await srv.close();
  }
});

test('Cookie auth behind loopback proxy (nginx X-Forwarded-Host + HTTPS Origin) sets SameSite=None; Secure; Partitioned and passes CSRF while blocking evil Origin', async () => {
  const db = createMockDb('astra_proxy_cookie_csrf');
  const srv = await startTestServer({
    dbOverride: db,
    nodeEnv: 'production',
    trustProxy: false,
    sessionSecret: 'proxy-test-session-secret-with-at-least-32-chars',
    mfaEncryptionKey: 'proxy-test-mfa-encryption-key-32-chars',
    adminBootstrapSecret: 'boot-proxy-secret',
  });

  try {
    const claimRes = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-proxy-secret',
      }),
    });
    const initToken = ((await claimRes.json()) as { token: string }).token;
    const enrollRes = await fetch(`${srv.baseUrl}/api/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${initToken}` },
    });
    const { manualEntryKey } = (await enrollRes.json()) as { manualEntryKey: string };
    // Enroll using previous TOTP step counter so subsequent login step works immediately without replay conflict
    const verifyRes = await fetch(`${srv.baseUrl}/api/auth/mfa/verify-enroll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${initToken}`,
      },
      body: JSON.stringify({ code: computeTotpCode(manualEntryKey, getTotpCounter(Date.now()) - 1) }),
    });
    assert.equal(verifyRes.status, 200);

    const proxyOrigin = 'https://ais-dev-test.run.app';
    const loginRes = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: proxyOrigin,
        'X-Forwarded-Host': 'ais-dev-test.run.app',
      },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        platform: 'website',
      }),
    });
    assert.equal(loginRes.status, 200);
    const challengePayload = (await loginRes.json()) as { mfaRequired: boolean; challengeToken: string };
    assert.equal(challengePayload.mfaRequired, true);

    const mfaRes = await fetch(`${srv.baseUrl}/api/auth/mfa/challenge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: proxyOrigin,
        'X-Forwarded-Host': 'ais-dev-test.run.app',
      },
      body: JSON.stringify({
        challengeToken: challengePayload.challengeToken,
        code: computeTotpCode(manualEntryKey, getTotpCounter(Date.now())),
      }),
    });
    assert.equal(mfaRes.status, 200);

    const setCookieHeader = mfaRes.headers.get('set-cookie') || '';
    assert.match(setCookieHeader, /SameSite=None/);
    assert.match(setCookieHeader, /Secure/);
    assert.match(setCookieHeader, /Partitioned/);
    const sessionCookie = setCookieHeader.split(';')[0];
    assert.ok(sessionCookie.startsWith('astraai_session='));

    // Cookie-only mutation with matching X-Forwarded-Host Origin succeeds
    const okProvision = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
        Origin: proxyOrigin,
        'X-Forwarded-Host': 'ais-dev-test.run.app',
      },
      body: JSON.stringify({
        name: 'Nguyễn Trần Gia Phúc',
        role: 'HR',
        createdDate: '2026-11-28',
        email: 'phuc.hr@lsstudio.com',
      }),
    });
    assert.equal(okProvision.status, 201);

    // Cookie-only mutation with mismatched cross-site Origin fails CORS/CSRF with 403
    const evilProvision = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
        Origin: 'https://evil-csrf.example.com',
        'X-Forwarded-Host': 'ais-dev-test.run.app',
      },
      body: JSON.stringify({
        name: 'Kẻ Tấn Công',
        role: 'HR',
        createdDate: '2026-11-28',
        email: 'tan.hr@lsstudio.com',
      }),
    });
    assert.equal(evilProvision.status, 403);
  } finally {
    await srv.close();
  }
});

test('Stage 1 Security Tests 7 & 10: Sensitive MFA gate, single-use invite lifecycle, legacy DOB block, and zero secret/birthDate leakage', async () => {
  const db = createMockDb('astra_stage1_sec');
  const srv = await startTestServer({
    dbOverride: db,
    adminBootstrapSecret: 'boot-stage1-sec',
    requireStaffMfa: true,
    mfaEncryptionKey: 'stage1-mfa-encryption-key-32-chars',
  });

  try {
    // Claim Admin and enroll + verify TOTP
    const claimRes = await fetch(`${srv.baseUrl}/api/auth/admin-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@lsstudio.com',
        password: 'AdminPass123',
        bootstrapSecret: 'boot-stage1-sec',
      }),
    });
    const initAdToken = ((await claimRes.json()) as { token: string }).token;
    const enrollAd = await fetch(`${srv.baseUrl}/api/auth/mfa/enroll`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${initAdToken}` },
    });
    const { manualEntryKey: adSecret } = (await enrollAd.json()) as { manualEntryKey: string };
    const verifyAd = await fetch(`${srv.baseUrl}/api/auth/mfa/verify-enroll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${initAdToken}`,
      },
      body: JSON.stringify({ code: computeTotpCode(adSecret, getTotpCounter(Date.now())) }),
    });
    const adToken = ((await verifyAd.json()) as { token: string }).token;

    // Seed an unverified AD (or KT/ACC without MFA) token directly to test Test 7 sensitive route MFA gate
    const provAcc = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adToken}`,
      },
      body: JSON.stringify({ name: 'Lê Kế Toán', email: 'toan.acc@lsstudio.com', role: 'ACC' }),
    });
    assert.equal(provAcc.status, 201);
    const provAccJson = (await provAcc.json()) as {
      account: Record<string, unknown>;
      onboardingCredential: { temporaryPassword: string; inviteToken: string };
    };
    const accActivate = await fetch(`${srv.baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'toan.acc@lsstudio.com',
        inviteToken: provAccJson.onboardingCredential.inviteToken,
        newPassword: 'ToanPersonal#2026',
        confirmPassword: 'ToanPersonal#2026',
      }),
    });
    assert.equal(accActivate.status, 200);
    const accNoMfaToken = ((await accActivate.json()) as { token: string }).token;

    // Single-use invite: second use of same inviteToken MUST fail (401/410)
    const reuseInvite = await fetch(`${srv.baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'toan.acc@lsstudio.com',
        inviteToken: provAccJson.onboardingCredential.inviteToken,
        newPassword: 'ToanPersonal2#2026',
        confirmPassword: 'ToanPersonal2#2026',
      }),
    });
    assert.ok([401, 410].includes(reuseInvite.status));

    // Test 7: Unverified MFA staff blocked (403 MFA_ENROLLMENT_REQUIRED / MFA_REQUIRED) from ALL sensitive actions!
    const sensitiveChecks = [
      await fetch(`${srv.baseUrl}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initAdToken}` },
        body: JSON.stringify({ orderId: 'ORD-1', leadId: 'usr-1' }),
      }),
      await fetch(`${srv.baseUrl}/api/refunds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accNoMfaToken}` },
        body: JSON.stringify({ paymentId: 'PAY-1', amountMinor: 1000, reason: 'Test' }),
      }),
      await fetch(`${srv.baseUrl}/api/payments/PAY-1/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accNoMfaToken}` },
        body: JSON.stringify({ providerTxnId: 'TXN-1', bankStatementRef: 'REF-1', confirmedAmountMinor: 1000 }),
      }),
      await fetch(`${srv.baseUrl}/api/projects/PRJ-1/settlement`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accNoMfaToken}` },
      }),
      await fetch(`${srv.baseUrl}/api/documents/VER-1/grants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initAdToken}` },
        body: JSON.stringify({ granteeId: 'usr-1', actions: ['download'] }),
      }),
      await fetch(`${srv.baseUrl}/api/documents/grants/GR-1/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${initAdToken}` },
      }),
      await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initAdToken}` },
        body: JSON.stringify({ name: 'Test Staff', email: 'staff.kt@lsstudio.com', role: 'KT' }),
      }),
      await fetch(`${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('toan.acc@lsstudio.com')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initAdToken}` },
        body: JSON.stringify({ status: 'disabled' }),
      }),
    ];
    for (const res of sensitiveChecks) {
      assert.equal(res.status, 403, `Expected 403 MFA gate on ${res.url}, got ${res.status}`);
      const errBody = (await res.json()) as { error: { code: string } };
      assert.ok(
        ['MFA_ENROLLMENT_REQUIRED', 'MFA_REQUIRED'].includes(errBody.error.code),
        `Unexpected MFA error code: ${errBody.error.code}`,
      );
    }

    // Reissue & Revoke invite lifecycle
    const reissueRes = await fetch(
      `${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('toan.acc@lsstudio.com')}/reissue-invite`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${adToken}` },
      },
    );
    assert.equal(reissueRes.status, 200);
    const reissueJson = (await reissueRes.json()) as {
      onboardingCredential: { temporaryPassword: string; inviteToken: string };
    };
    assert.ok(reissueJson.onboardingCredential.inviteToken.length >= 16);

    const revokeRes = await fetch(
      `${srv.baseUrl}/api/admin/staff-accounts/${encodeURIComponent('toan.acc@lsstudio.com')}/revoke-invite`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${adToken}` },
      },
    );
    assert.equal(revokeRes.status, 200);

    const useRevokedInvite = await fetch(`${srv.baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'toan.acc@lsstudio.com',
        inviteToken: reissueJson.onboardingCredential.inviteToken,
        newPassword: 'ToanPersonal3#2026',
        confirmPassword: 'ToanPersonal3#2026',
      }),
    });
    assert.equal(useRevokedInvite.status, 401);
    assert.equal(
      ((await useRevokedInvite.json()) as { error: { code: string } }).error.code,
      'INVITE_REVOKED_OR_USED',
    );

    // Test 10: Legacy unrotated DOB password rejected (403 LEGACY_CREDENTIAL_EXPIRED)
    const legacyHash = nodeCrypto
      .createHash('sha256')
      .update('03021990')
      .digest('hex');
    // Match server scrypt hash format via manual insert using scryptSync
    const salt = '00112233445566778899aabbccddeeff';
    const derived = nodeCrypto.scryptSync('03021990', salt, 64).toString('hex');
    assert.ok(legacyHash.length > 0);
    await db.collection('staff_accounts').insertOne({
      userId: 'usr_legacy_kt',
      code: 'STF-LEGACY',
      name: 'Nhân viên Legacy',
      email: 'legacy.kt@lsstudio.com',
      role: 'KT',
      status: 'active',
      birthDate: '1990-02-03',
      salt,
      passwordHash: derived,
      passwordChangedAt: null,
      tokenVersion: 1,
      failedLoginAttempts: 0,
      createdAt: new Date().toISOString(),
    });
    const legacyLogin = await fetch(`${srv.baseUrl}/api/auth/staff-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'legacy.kt@lsstudio.com', password: '03021990' }),
    });
    assert.equal(legacyLogin.status, 403);
    assert.equal(((await legacyLogin.json()) as { error: { code: string } }).error.code, 'LEGACY_CREDENTIAL_EXPIRED');

    // Verify GET /api/admin/staff-accounts & audit_logs never leak birthDate, passwordHash, or raw invite tokens
    const listStaff = await fetch(`${srv.baseUrl}/api/admin/staff-accounts`, {
      headers: { Authorization: `Bearer ${adToken}` },
    });
    assert.equal(listStaff.status, 200);
    const listJson = (await listStaff.json()) as { accounts: Array<Record<string, unknown>> };
    for (const acc of listJson.accounts) {
      assert.equal('birthDate' in acc, false, 'birthDate must never be exposed in GET /api/admin/staff-accounts');
      assert.equal('passwordHash' in acc, false);
      assert.equal('inviteToken' in acc, false);
      assert.equal('inviteTokenHash' in acc, false);
    }

    const audits = await db.collection('audit_logs').find({}).toArray();
    const auditSerialized = JSON.stringify(audits);
    assert.equal(
      auditSerialized.includes(provAccJson.onboardingCredential.inviteToken),
      false,
      'Raw invite token must never be logged in audit_logs',
    );
    assert.equal(
      auditSerialized.includes(provAccJson.onboardingCredential.temporaryPassword),
      false,
      'Temporary password must never be logged in audit_logs',
    );
    assert.equal(
      auditSerialized.includes(reissueJson.onboardingCredential.inviteToken),
      false,
      'Reissued invite token must never be logged in audit_logs',
    );
  } finally {
    await srv.close();
  }
});


