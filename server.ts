import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';
import { MongoClient } from 'mongodb';
import type { Db } from 'mongodb';
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyTotpCode,
} from './src/server/mfa';
import { COLLECTIONS, ensureCanonicalIndexes, type SchemaIndexReport } from './src/server/dbSchema';
import type { DocumentBinaryStore, WorkflowRouteDeps } from './src/server/workflowShared';
import { createIntakeOrderRouter } from './src/server/routes/intakeOrderRoutes';
import { createFinanceProjectRouter } from './src/server/routes/financeProjectRoutes';
import { createDocumentRouter } from './src/server/routes/documentRoutes';
import { createHrCrmRouter } from './src/server/routes/hrCrmRoutes';
import {
  generateTemporaryStaffPassword,
  isPasswordDerivedFromBirthDate,
  validateStaffCredentialStrength,
} from './src/server/staffPasswordRule';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRootDir =
  path.basename(__dirname) === 'dist-server' ? path.resolve(__dirname, '..') : __dirname;

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'astraai_session';
const VALID_ROLES = new Set(['AD', 'ACC', 'CS', 'KT', 'HR', 'KH']);
const VALID_STAFF_ROLES = new Set(['AD', 'ACC', 'CS', 'KT', 'HR']);
const VALID_PLATFORMS = new Set(['website', 'mobile']);
const VALID_RECORD_STATUSES = new Set(['pending', 'in_progress', 'completed', 'alert']);
const VALID_AI_TONES = new Set(['Concise', 'Detailed', 'Executive']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.join(projectRootDir, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return (parsed.projectId || '').trim();
  } catch {
    return '';
  }
}

export interface SessionClaims {
  jti: string;
  userId: string;
  authKind: 'customer' | 'staff';
  email: string;
  name: string;
  role: string;
  platform: 'website' | 'mobile';
  provider: string;
  tokenVersion: number;
  rememberMe: boolean;
  mfaVerified: boolean;
  mfaMethod?: 'totp' | 'recovery_code' | null;
  exp: number;
}

interface MfaChallengeClaims {
  scope: 'mfa_challenge';
  userId: string;
  email: string;
  name: string;
  role: string;
  platform: 'website' | 'mobile';
  tokenVersion: number;
  rememberMe: boolean;
  exp: number;
}

interface AuthedRequest extends Request {
  requestId?: string;
  sessionUser?: SessionClaims;
  authMethod?: 'cookie' | 'bearer';
  staffAccount?: StaffAccountDoc;
}

class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const STAFF_INVITE_TTL_MS = 24 * 60 * 60 * 1000;

export interface StaffAccountDoc {
  userId?: string;
  code: string;
  name: string;
  email: string;
  role: string;
  salt: string;
  passwordHash: string;
  status: 'active' | 'disabled';
  tokenVersion: number;
  birthDate?: string | null;
  mustChangePassword?: boolean;
  inviteTokenHash?: string | null;
  inviteExpiresAt?: string | null;
  inviteStatus?: 'pending' | 'accepted' | 'revoked' | null;
  inviteCreatedAt?: string | null;
  legacyDobCredentialFlag?: boolean;
  passwordChangedAt?: string | null;
  departmentId?: string | null;
  managerId?: string | null;
  position?: string | null;
  approvalScope?: string[] | null;
  mfaEnabled?: boolean;
  mfaSecretEnc?: string | null;
  mfaPendingSecretEnc?: string | null;
  mfaEnrolledAt?: string | null;
  mfaRecoveryHashes?: string[];
  lastTotpStep?: number;
  createdAt: string;
  updatedAt: string;
  createdByEmail: string;
  isBootstrapAdmin?: boolean;
}

interface OAuthStateEntry {
  platform: 'website' | 'mobile';
  rememberMe: boolean;
  expiresAt: Date;
}

interface OAuthExchangeEntry {
  user: {
    name: string;
    email: string;
    role: 'KH';
    provider: 'github';
    platform: 'website' | 'mobile';
  };
  rememberMe: boolean;
  persistedInMongo: boolean;
  message: string;
  expiresAt: number | Date;
}

interface RateLimitBucket {
  timestamps: number[];
}

interface FailedLoginState {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

export interface VerifiedGoogleIdentity {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export interface GitHubUserProfile {
  name?: string;
  login?: string;
  email?: string;
  verifiedEmails: Array<{ email: string; primary: boolean; verified: boolean }>;
}

export interface AiPreviewGeneratorInput {
  templateId: string;
  prompt: string;
  tone: 'Concise' | 'Detailed' | 'Executive';
}

export interface AiPreviewResult {
  configured: boolean;
  mode: 'live_gemini' | 'demo_preview';
  model?: string;
  message?: string;
  output?: {
    heading: string;
    bullets: string[];
    nextStep: string;
  };
}

export interface CreateAppOptions {
  nodeEnv?: string;
  sessionSecret?: string;
  mfaEncryptionKey?: string;
  requireStaffMfa?: boolean;
  trustProxy?: boolean | number | string;
  adminEmail?: string;
  adminPasscode?: string;
  adminBootstrapSecret?: string;
  adminBootstrapExpiresAt?: string;
  adminRecoverySecret?: string;
  geminiApiKey?: string;
  githubClientId?: string;
  githubClientSecret?: string;
  appUrl?: string;
  allowedOrigins?: string[];
  mountVite?: boolean;
  dbOverride?: Db | null;
  verifyGoogleIdToken?: (idToken: string) => Promise<VerifiedGoogleIdentity>;
  exchangeGitHubCode?: (code: string) => Promise<GitHubUserProfile>;
  generateAiPreview?: (input: AiPreviewGeneratorInput) => Promise<AiPreviewResult>;
  webhookSecrets?: Record<string, string>;
  scannerWebhookSecret?: string;
  documentStorageDir?: string;
  documentBinaryStore?: DocumentBinaryStore;
  allowDevDemoScanner?: boolean;
}

let devEphemeralSecret: string | null = null;
let warnedEphemeralSecret = false;

function resolveSessionSecret(override?: string, nodeEnvOverride?: string): string {
  const configured = (override ?? process.env.SESSION_SECRET ?? '').trim();
  const nodeEnv = nodeEnvOverride ?? process.env.NODE_ENV ?? 'development';

  if (configured.length >= 32) {
    return configured;
  }

  if (nodeEnv === 'production') {
    throw new Error(
      'SESSION_SECRET (>= 32 characters) must be configured in production environment.',
    );
  }

  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  if (!warnedEphemeralSecret && nodeEnv !== 'test') {
    warnedEphemeralSecret = true;
    console.warn(
      '[AstraAI] SESSION_SECRET is missing or < 32 chars; using ephemeral dev secret for this process.',
    );
  }
  return devEphemeralSecret;
}

let cachedMongoClient: MongoClient | null = null;
let mongoConnectPromise: Promise<Db | null> | null = null;
const migratedDbNames = new Set<string>();
const schemaReportByDbName = new Map<
  string,
  SchemaIndexReport & { migrationApplied: boolean; migrationVersion: string; checkedAt: string }
>();

const MONGO_URI_ENV_KEYS = ['MONGODB_URI', 'MONGO_URI', 'MONGODB_URL'] as const;
const MONGO_URI_PLACEHOLDERS = new Set(['MY_MONGODB_URI', 'MY_MONGO_URI', 'MY_MONGODB_URL']);

export interface ResolvedMongoConfig {
  uri: string;
  dbName: string;
  configured: boolean;
  isPlaceholder: boolean;
  sourceKey: (typeof MONGO_URI_ENV_KEYS)[number] | null;
  error?: string;
}

export function resolveMongoConnectionConfig(
  env: Record<string, string | undefined> = process.env,
): ResolvedMongoConfig {
  const dbName = env.MONGODB_DB_NAME?.trim() || 'astraai';
  let sawPlaceholder = false;
  let placeholderKey: (typeof MONGO_URI_ENV_KEYS)[number] | null = null;

  for (const key of MONGO_URI_ENV_KEYS) {
    const raw = (env[key] ?? '').trim();
    if (!raw) continue;
    if (MONGO_URI_PLACEHOLDERS.has(raw) || /^<[^>]+>$/.test(raw)) {
      sawPlaceholder = true;
      placeholderKey = key;
      continue;
    }
    return {
      uri: raw,
      dbName,
      configured: true,
      isPlaceholder: false,
      sourceKey: key,
    };
  }

  return {
    uri: '',
    dbName,
    configured: false,
    isPlaceholder: sawPlaceholder,
    sourceKey: placeholderKey,
    error: sawPlaceholder
      ? 'MONGODB_URI đang giữ giá trị mẫu (MY_MONGODB_URI). Vui lòng nhập chuỗi kết nối MongoDB thật trong Secrets.'
      : 'MONGODB_URI is not configured in environment secrets.',
  };
}

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[redacted-mongo-uri]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[redacted-api-key]')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[redacted-token]')
    .slice(0, 220);
}

function validateStrongPassword(password: string): string | null {
  if (password.length < 8 || password.length > 128) {
    return 'Mật khẩu phải từ 8 đến 128 ký tự.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Mật khẩu phải bao gồm ít nhất 1 chữ cái và 1 chữ số.';
  }
  return null;
}

function hashPasswordWithSalt(password: string): { salt: string; passwordHash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, passwordHash };
}

function verifyPasswordHash(password: string, salt: string, expectedHashHex: string): boolean {
  if (!salt || !expectedHashHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function verifySecretString(candidate: string, expected: string): boolean {
  const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

function extractLastNameEmailSlugServer(fullName: string): string {
  const tokens = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return '';
  return tokens[tokens.length - 1]
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function buildConstrainedStaffEmailServer(
  fullName: string,
  role: string,
  suffixNum?: number,
): string {
  const slug = extractLastNameEmailSlugServer(fullName);
  const upperRole = role.trim().toUpperCase();
  if (!slug || !VALID_STAFF_ROLES.has(upperRole)) return '';
  const suffix = suffixNum && suffixNum > 1 ? String(suffixNum) : '';
  return `${slug}${suffix}.${upperRole.toLowerCase()}@lsstudio.com`;
}

function isMatchingConstrainedStaffEmail(
  candidateEmail: string,
  fullName: string,
  role: string,
): boolean {
  const slug = extractLastNameEmailSlugServer(fullName);
  const upperRole = role.trim().toUpperCase();
  if (!slug || !VALID_STAFF_ROLES.has(upperRole)) return false;
  const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `^${escapedSlug}([2-9]|[1-9][0-9]+)?\\.${upperRole.toLowerCase()}@lsstudio\\.com$`,
  );
  return pattern.test(candidateEmail.trim().toLowerCase());
}

function generateStableUserId(prefix = 'USR'): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

function isValidDateInputServer(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function generateStaffInviteCredential(): {
  inviteToken: string;
  inviteTokenHash: string;
  inviteExpiresAt: string;
} {
  const inviteToken = crypto.randomBytes(32).toString('hex');
  const inviteTokenHash = crypto.createHash('sha256').update(inviteToken, 'utf8').digest('hex');
  const inviteExpiresAt = new Date(Date.now() + STAFF_INVITE_TTL_MS).toISOString();
  return { inviteToken, inviteTokenHash, inviteExpiresAt };
}

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

function toPublicStaffAccount(doc: StaffAccountDoc) {
  return {
    userId: doc.userId || doc.code,
    code: doc.code,
    name: doc.name,
    email: doc.email,
    role: doc.role,
    status: doc.status,
    mustChangePassword: Boolean(doc.mustChangePassword),
    inviteStatus: doc.inviteStatus ?? null,
    inviteExpiresAt: doc.inviteExpiresAt ?? null,
    passwordChangedAt: doc.passwordChangedAt ?? null,
    mfaEnabled: Boolean(doc.mfaEnabled),
    mfaEnrolledAt: doc.mfaEnrolledAt ?? null,
    departmentId: doc.departmentId ?? null,
    position: doc.position ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    isBootstrapAdmin: Boolean(doc.isBootstrapAdmin),
  };
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function escapeJsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function getRequestIp(req: Request): string {
  // Rely strictly on Express req.ip which respects app.set('trust proxy', ...),
  // preventing clients from spoofing arbitrary X-Forwarded-For headers.
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function redactSensitiveMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const redacted: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (/password|token|secret|apikey|authorization|cookie|birthDate|inviteToken|temporaryPassword|credential/i.test(k)) {
      redacted[k] = '[REDACTED]';
    } else if (typeof v === 'string') {
      redacted[k] = sanitizeErrorMessage(v);
    } else {
      redacted[k] = v;
    }
  }
  return redacted;
}

async function ensureMongoSchema(db: Db, options?: { strict?: boolean }): Promise<void> {
  const dbName = db.databaseName || 'astraai';
  if (migratedDbNames.has(dbName)) return;

  const strict = Boolean(options?.strict);
  const authFailures: Array<{ collection: string; index: string; error: string }> = [];
  const authDuplicates: Array<{ collection: string; index: string; sampleKey: unknown }> = [];
  let authVerified = 0;

  try {
    const migrations = db.collection<{ _id: string; appliedAt: Date }>('schema_migrations');

    // Migrate legacy single-field unique email index on `users` to compound (email, accountType)
    // so customer OAuth accounts and staff accounts with matching emails remain strictly isolated.
    try {
      const usersCol = db.collection('users');
      if (typeof usersCol.indexes === 'function' && typeof usersCol.dropIndex === 'function') {
        const existingIndexes = await usersCol.indexes();
        const legacyEmailIdx = existingIndexes.find(
          (idx) =>
            idx.unique &&
            idx.key &&
            Object.keys(idx.key).length === 1 &&
            idx.key.email === 1 &&
            idx.name,
        );
        if (legacyEmailIdx?.name) {
          await usersCol.dropIndex(legacyEmailIdx.name);
        }
      }
    } catch (err) {
      console.warn(
        '[AstraAI Schema] Legacy users index check warning:',
        err instanceof Error ? sanitizeErrorMessage(err.message) : 'warning',
      );
    }

    const createUniqueIfClean = async (
      collectionName: string,
      keySpec: Record<string, 1>,
      groupField: string | Record<string, string>,
    ) => {
      const indexLabel = Object.entries(keySpec)
        .map(([k, v]) => `${k}:${v}`)
        .join(',');
      try {
        const col = db.collection(collectionName);
        const dupes = await col
          .aggregate([
            { $group: { _id: groupField, count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $limit: 1 },
          ])
          .toArray();
        if (dupes.length === 0) {
          await col.createIndex(keySpec, { unique: true });
        } else {
          authDuplicates.push({
            collection: collectionName,
            index: indexLabel,
            sampleKey: dupes[0]?._id ?? null,
          });
          console.warn(
            `[AstraAI Schema] Duplicate rows in '${collectionName}' for (${indexLabel}); creating non-unique index.`,
          );
          await col.createIndex(keySpec);
        }
        authVerified += 1;
      } catch (err) {
        const msg = err instanceof Error ? sanitizeErrorMessage(err.message) : 'index failure';
        authFailures.push({ collection: collectionName, index: indexLabel, error: msg });
        console.warn(`[AstraAI Schema] Index failed on '${collectionName}' (${indexLabel}): ${msg}`);
      }
    };

    const ensureSimpleIndex = async (
      collectionName: string,
      keySpec: Record<string, 1 | -1>,
      indexOptions?: Record<string, unknown>,
    ) => {
      const indexLabel = Object.entries(keySpec)
        .map(([k, v]) => `${k}:${v}`)
        .join(',');
      try {
        if (indexOptions) {
          await db.collection(collectionName).createIndex(keySpec, indexOptions);
        } else {
          await db.collection(collectionName).createIndex(keySpec);
        }
        authVerified += 1;
      } catch (err) {
        const msg = err instanceof Error ? sanitizeErrorMessage(err.message) : 'index failure';
        authFailures.push({ collection: collectionName, index: indexLabel, error: msg });
        console.warn(`[AstraAI Schema] Index failed on '${collectionName}' (${indexLabel}): ${msg}`);
      }
    };

    await createUniqueIfClean('staff_accounts', { email: 1 }, '$email');
    await createUniqueIfClean(
      'users',
      { email: 1, accountType: 1 },
      { email: '$email', accountType: '$accountType' },
    );
    await createUniqueIfClean(
      'role_records',
      { ownerEmail: 1, recordId: 1 },
      { ownerEmail: '$ownerEmail', recordId: '$recordId' },
    );
    await createUniqueIfClean('contact_tickets', { ticketCode: 1 }, '$ticketCode');
    await createUniqueIfClean('workspace_requests', { workspaceId: 1 }, '$workspaceId');
    await ensureSimpleIndex('oauth_states', { expiresAt: 1 }, { expireAfterSeconds: 0 });
    await ensureSimpleIndex('revoked_sessions', { expiresAt: 1 }, { expireAfterSeconds: 0 });
    await ensureSimpleIndex('rate_limits', { expiresAt: 1 }, { expireAfterSeconds: 0 });
    await ensureSimpleIndex('audit_logs', { createdAt: -1 });

    const canonicalReport = await ensureCanonicalIndexes(db, {
      strict: false,
      logger: (msg) => console.warn(sanitizeErrorMessage(msg)),
    });

    const combinedFailures = [...authFailures, ...canonicalReport.failures];
    const combinedDuplicates = [...authDuplicates, ...canonicalReport.duplicateConflicts];
    const migrationClean = combinedFailures.length === 0;

    schemaReportByDbName.set(dbName, {
      verifiedCount: authVerified + canonicalReport.verifiedCount,
      createdCount: authVerified + canonicalReport.createdCount,
      duplicateConflicts: combinedDuplicates,
      failures: combinedFailures,
      migrationApplied: migrationClean,
      migrationVersion: 'v3_canonical_index_verification',
      checkedAt: new Date().toISOString(),
    });

    if (migrationClean) {
      await migrations.updateOne(
        { _id: 'v3_canonical_index_verification' },
        { $setOnInsert: { _id: 'v3_canonical_index_verification', appliedAt: new Date() } },
        { upsert: true },
      );
      migratedDbNames.add(dbName);
    } else if (strict) {
      throw new Error(
        `SCHEMA_INDEX_FAILED: ${combinedFailures.length} index verification failure(s) on '${dbName}'.`,
      );
    }
  } catch (err) {
    if (strict) {
      throw err;
    }
    console.warn(
      '[AstraAI] Non-fatal schema index check warning:',
      err instanceof Error ? sanitizeErrorMessage(err.message) : 'index warning',
    );
  }
}

export async function createAstraApp(options: CreateAppOptions = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const sessionSecret = resolveSessionSecret(options.sessionSecret, nodeEnv);
  const adminDefaultEmail = (
    options.adminEmail ??
    process.env.ADMIN_EMAIL ??
    'admin@lsstudio.com'
  )
    .trim()
    .toLowerCase();
  const firebaseProjectId = loadFirebaseProjectId();

  const resolveTrustProxy = (): boolean | number | string => {
    if (options.trustProxy !== undefined) return options.trustProxy;
    const raw = (process.env.TRUST_PROXY ?? '').trim();
    if (raw) {
      if (raw === 'true') return true;
      if (raw === 'false') return false;
      const num = Number(raw);
      if (!Number.isNaN(num) && num >= 0) return num;
      return raw;
    }
    return process.env.K_SERVICE ? 1 : false;
  };

  const resolveRequireStaffMfa = (): boolean => {
    if (nodeEnv === 'production') {
      if (
        options.requireStaffMfa === false ||
        (options.requireStaffMfa === undefined &&
          (process.env.REQUIRE_STAFF_MFA ?? '').trim().toLowerCase() === 'false')
      ) {
        throw new AppError(
          503,
          'MFA_POLICY_MISCONFIGURED',
          'MFA_POLICY_MISCONFIGURED: Chính sách bảo mật production bắt buộc bật MFA cho nhân sự (không được đặt REQUIRE_STAFF_MFA=false).',
        );
      }
      return true;
    }
    if (options.requireStaffMfa !== undefined) return options.requireStaffMfa;
    const raw = (process.env.REQUIRE_STAFF_MFA ?? '').trim().toLowerCase();
    return raw === 'true';
  };

  const resolveMfaEncryptionKey = (): string => {
    const configured = (options.mfaEncryptionKey ?? process.env.MFA_ENCRYPTION_KEY ?? '').trim();
    if (configured.length >= 16) {
      return configured;
    }
    if (nodeEnv === 'production') {
      throw new AppError(
        503,
        'MFA_KEY_NOT_CONFIGURED',
        'MFA_KEY_NOT_CONFIGURED: MFA_ENCRYPTION_KEY (>= 16 ký tự) chưa được cấu hình trên máy chủ production.',
      );
    }
    return crypto.createHash('sha256').update(`astraai-mfa:${sessionSecret}`).digest('hex');
  };

  // Fail-fast on production startup if MFA policy or MFA encryption key is misconfigured.
  if (nodeEnv === 'production') {
    resolveRequireStaffMfa();
    resolveMfaEncryptionKey();
  }

  const getEnvAdminPasscode = () => (options.adminPasscode ?? process.env.ADMIN_PASSCODE ?? '').trim();
  const getBootstrapSecret = () =>
    (options.adminBootstrapSecret ?? process.env.ADMIN_BOOTSTRAP_SECRET ?? '').trim();
  const getBootstrapExpiresAt = () =>
    (options.adminBootstrapExpiresAt ?? process.env.ADMIN_BOOTSTRAP_EXPIRES_AT ?? '').trim();
  const getAdminRecoverySecret = () =>
    (options.adminRecoverySecret ?? process.env.ADMIN_RECOVERY_SECRET ?? '').trim();

  const getAppBaseUrl = (): string => {
    const configured = (options.appUrl ?? process.env.APP_URL ?? '').trim();
    if (configured && configured !== 'MY_APP_URL') {
      return configured.replace(/\/+$/, '');
    }
    return `http://localhost:${PORT}`;
  };

  const getAllowedOriginsSet = (): Set<string> => {
    const set = new Set<string>();
    try {
      set.add(new URL(getAppBaseUrl()).origin);
    } catch {
      // Ignore invalid APP_URL
    }
    const envAllowed = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const o of [...(options.allowedOrigins ?? []), ...envAllowed]) {
      try {
        set.add(new URL(o).origin);
      } catch {
        set.add(o);
      }
    }
    return set;
  };

  const getMongoDatabase = async (): Promise<{
    db: Db | null;
    configured: boolean;
    databaseName: string;
    error?: string;
  }> => {
    if (options.dbOverride !== undefined) {
      if (options.dbOverride === null) {
        return {
          db: null,
          configured: false,
          databaseName: 'astraai',
          error: 'MONGODB_URI is not configured in environment secrets.',
        };
      }
      return {
        db: options.dbOverride,
        configured: true,
        databaseName: options.dbOverride.databaseName || 'astraai_test',
      };
    }

    const mongoConfig = resolveMongoConnectionConfig(process.env);
    const { uri, dbName } = mongoConfig;

    if (!mongoConfig.configured || !uri) {
      return {
        db: null,
        configured: false,
        databaseName: dbName,
        error: mongoConfig.error || 'MONGODB_URI is not configured in environment secrets.',
      };
    }

    try {
      if (cachedMongoClient) {
        const db = cachedMongoClient.db(dbName);
        await ensureMongoSchema(db, { strict: nodeEnv === 'production' });
        return { db, configured: true, databaseName: dbName };
      }
      if (!mongoConnectPromise) {
        const client = new MongoClient(uri, { serverSelectionTimeoutMS: 4500 });
        mongoConnectPromise = client
          .connect()
          .then(async (connectedClient) => {
            cachedMongoClient = connectedClient;
            const db = connectedClient.db(dbName);
            await ensureMongoSchema(db, { strict: nodeEnv === 'production' });
            return db;
          })
          .catch((err) => {
            mongoConnectPromise = null;
            cachedMongoClient = null;
            throw err;
          });
      }
      const db = await mongoConnectPromise;
      return { db, configured: true, databaseName: dbName };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to connect to MongoDB.';
      return { db: null, configured: true, databaseName: dbName, error: sanitizeErrorMessage(message) };
    }
  };

  const requireMongoDb = async (): Promise<{ db: Db; databaseName: string }> => {
    const mongo = await getMongoDatabase();
    if (!mongo.db) {
      throw new AppError(
        503,
        'DB_UNAVAILABLE',
        'Cơ sở dữ liệu MongoDB chưa sẵn sàng. Thao tác yêu cầu lưu trữ bền vững đã bị từ chối.',
      );
    }
    return { db: mongo.db, databaseName: mongo.databaseName };
  };

  function sendApiError(
    req: AuthedRequest,
    res: Response,
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    res.status(statusCode).json({
      data: null,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
      message,
      requestId: req.requestId || 'unknown',
    });
  }

  function asyncHandler(
    fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void> | void,
  ) {
    return (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req as AuthedRequest, res, next)).catch(next);
    };
  }

  // Per-app-instance volatile caches (rate-limit / lockout fallback when DB unavailable)
  const revokedJtis = new Map<string, number>();
  const inMemoryOAuthStates = new Map<string, OAuthStateEntry>();
  const rateLimitStore = new Map<string, RateLimitBucket>();
  const failedLoginStore = new Map<string, FailedLoginState>();
  let adminMutationLock: Promise<void> = Promise.resolve();

  const runWithAdminMutationMutex = async <T>(fn: () => Promise<T>): Promise<T> => {
    const previous = adminMutationLock;
    let release!: () => void;
    adminMutationLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const verifyGoogleIdTokenFn = async (idToken: string): Promise<VerifiedGoogleIdentity> => {
    if (options.verifyGoogleIdToken) {
      return options.verifyGoogleIdToken(idToken);
    }
    if (!firebaseProjectId) {
      throw new Error('Firebase projectId is not configured on the server.');
    }
    if (getAdminApps().length === 0) {
      initializeAdminApp({ projectId: firebaseProjectId });
    }
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      throw new Error('Google account email must be verified.');
    }
    return {
      uid: decoded.uid,
      email: decoded.email.trim().toLowerCase(),
      name: (typeof decoded.name === 'string' && decoded.name.trim()) || decoded.email.split('@')[0],
      emailVerified: true,
    };
  };

  const exchangeGitHubCodeFn = async (code: string): Promise<GitHubUserProfile> => {
    if (options.exchangeGitHubCode) {
      return options.exchangeGitHubCode(code);
    }
    const clientId = (options.githubClientId ?? process.env.GITHUB_CLIENT_ID ?? '').trim();
    const clientSecret = (options.githubClientSecret ?? process.env.GITHUB_CLIENT_SECRET ?? '').trim();
    if (!clientId || !clientSecret) {
      throw new Error('GitHub OAuth credentials are missing.');
    }

    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${getAppBaseUrl()}/auth/callback`,
      }),
    });
    const tokenJson = (await tokenResponse.json()) as { access_token?: string; error?: string };
    if (!tokenJson.access_token) {
      throw new Error(tokenJson.error || 'GitHub did not return an access token.');
    }

    const [ghUserRes, ghEmailsRes] = await Promise.all([
      fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          'User-Agent': 'AstraAI-App',
        },
      }),
      fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          'User-Agent': 'AstraAI-App',
        },
      }),
    ]);

    if (!ghUserRes.ok) {
      throw new Error('Failed to fetch GitHub user profile.');
    }
    const ghUser = (await ghUserRes.json()) as { name?: string; login?: string; email?: string };
    const ghEmails = ghEmailsRes.ok
      ? ((await ghEmailsRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>)
      : [];

    return {
      name: ghUser.name,
      login: ghUser.login,
      email: ghUser.email,
      verifiedEmails: ghEmails.filter((e) => Boolean(e?.verified && e?.email)),
    };
  };

  const generateAiPreviewFn = async (input: AiPreviewGeneratorInput): Promise<AiPreviewResult> => {
    if (options.generateAiPreview) {
      return options.generateAiPreview(input);
    }
    const apiKey = (options.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        configured: false,
        mode: 'demo_preview',
        message: 'GEMINI_API_KEY chưa được cấu hình trên máy chủ. Đang hiển thị Demo Preview tĩnh.',
      };
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const systemInstruction =
      'You are AstraAI Workbench Assistant. Return a concise JSON object matching the schema with heading, 3 actionable bullets, and nextStep.';
    const userPrompt = `Tone: ${input.tone}\nTemplate ID: ${input.templateId}\nInstruction: ${input.prompt}`;

    const timeoutMs = 20000;
    const callModelOnce = () =>
      Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                nextStep: { type: Type.STRING },
              },
            },
          },
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('AI request timed out after 20s.')), timeoutMs);
        }),
      ]);

    let result;
    try {
      result = await callModelOnce();
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : '';
      if (/503|UNAVAILABLE|high demand/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 800));
        result = await callModelOnce();
      } else {
        throw firstErr;
      }
    }

    const rawText = (result.text || '').trim();
    if (!rawText) {
      throw new Error('Gemini API returned an empty response.');
    }

    try {
      const parsed = JSON.parse(rawText) as {
        heading?: unknown;
        bullets?: unknown;
        nextStep?: unknown;
      };
      const heading =
        typeof parsed.heading === 'string' && parsed.heading.trim()
          ? parsed.heading.trim().slice(0, 140)
          : 'AstraAI Live Preview';
      const bullets = Array.isArray(parsed.bullets)
        ? parsed.bullets
            .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
            .slice(0, 5)
            .map((b) => b.trim().slice(0, 260))
        : [rawText.slice(0, 260)];
      const nextStep =
        typeof parsed.nextStep === 'string' && parsed.nextStep.trim()
          ? parsed.nextStep.trim().slice(0, 180)
          : 'Review output and export to your workspace.';
      return {
        configured: true,
        mode: 'live_gemini',
        model: 'gemini-4-hydrogen',
        output: {
          heading,
          bullets: bullets.length > 0 ? bullets : [rawText.slice(0, 260)],
          nextStep,
        },
      };
    } catch {
      const lines = rawText
        .split('\n')
        .map((l) => l.replace(/^[-*•\d.]+\s*/, '').trim())
        .filter(Boolean);
      return {
        configured: true,
        mode: 'live_gemini',
        model: 'gemini-4-hydrogen',
        output: {
          heading: lines[0]?.slice(0, 140) || 'AstraAI Live Output',
          bullets: (lines.slice(1, 4).length > 0 ? lines.slice(1, 4) : [rawText.slice(0, 260)]).map((s) =>
            s.slice(0, 260),
          ),
          nextStep: 'Review generated steps and save inside your workspace.',
        },
      };
    }
  };

  function signSessionToken(
    claims: Omit<SessionClaims, 'jti' | 'exp'>,
    ttlMs?: number,
  ): { token: string; claims: SessionClaims } {
    const lifetimeMs =
      ttlMs ?? (claims.rememberMe ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 12);
    const payload: SessionClaims = {
      ...claims,
      jti: crypto.randomUUID(),
      exp: Date.now() + lifetimeMs,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(encoded).digest('base64url');
    return { token: `${encoded}.${sig}`, claims: payload };
  }

  function verifySessionToken(token: string): SessionClaims | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', sessionSecret)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    try {
      const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionClaims;
      if (
        !decoded ||
        typeof decoded.email !== 'string' ||
        typeof decoded.jti !== 'string' ||
        typeof decoded.exp !== 'number' ||
        decoded.exp < Date.now()
      ) {
        return null;
      }
      if (decoded.authKind !== 'customer' && decoded.authKind !== 'staff') {
        return null;
      }
      return decoded;
    } catch {
      return null;
    }
  }

  function signMfaChallengeToken(claims: Omit<MfaChallengeClaims, 'scope' | 'exp'>): string {
    const payload: MfaChallengeClaims = {
      ...claims,
      scope: 'mfa_challenge',
      exp: Date.now() + 5 * 60 * 1000,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(`mfa:${encoded}`).digest('base64url');
    return `${encoded}.${sig}`;
  }

  function verifyMfaChallengeToken(token: string): MfaChallengeClaims | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', sessionSecret)
      .update(`mfa:${encoded}`)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    try {
      const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as MfaChallengeClaims;
      if (
        !decoded ||
        decoded.scope !== 'mfa_challenge' ||
        typeof decoded.email !== 'string' ||
        typeof decoded.exp !== 'number' ||
        decoded.exp < Date.now()
      ) {
        return null;
      }
      return decoded;
    } catch {
      return null;
    }
  }

  function isLoopbackRemote(req: Request): boolean {
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }

  function isRequestHttps(req: Request): boolean {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (req.secure || forwardedProto === 'https') return true;
    if (Boolean(req.app.get('trust proxy')) || isLoopbackRemote(req)) {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
      const referer = typeof req.headers.referer === 'string' ? req.headers.referer : '';
      if (origin.startsWith('https://') || referer.startsWith('https://')) {
        return true;
      }
    }
    return false;
  }

  function getTrustedRequestOrigins(req: Request): string[] {
    const origins = new Set<string>();
    const https = isRequestHttps(req);
    const directHost = req.get('host');
    if (directHost) {
      origins.add(`${req.protocol}://${directHost}`);
      if (https) origins.add(`https://${directHost}`);
    }
    if (Boolean(req.app.get('trust proxy')) || isLoopbackRemote(req)) {
      const rawForwardedHost = String(req.headers['x-forwarded-host'] || '')
        .split(',')[0]
        .trim();
      if (rawForwardedHost && /^[a-z0-9.-]+(:\d+)?$/i.test(rawForwardedHost)) {
        origins.add(`${req.protocol}://${rawForwardedHost}`);
        if (https) origins.add(`https://${rawForwardedHost}`);
      }
    }
    return Array.from(origins);
  }

  function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean) {
    const isHttps = isRequestHttps(req);
    const cookieParts: string[] = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
    ];
    if (rememberMe) {
      cookieParts.push(`Max-Age=${60 * 60 * 24 * 7}`);
    }
    if (isHttps) {
      cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
    } else {
      cookieParts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', cookieParts.join('; '));
  }

  function clearSessionCookie(req: Request, res: Response) {
    const isHttps = isRequestHttps(req);
    const cookieParts: string[] = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'Max-Age=0',
    ];
    if (isHttps) {
      cookieParts.push('SameSite=None', 'Secure', 'Partitioned');
    } else {
      cookieParts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', cookieParts.join('; '));
  }

  async function revokeSessionJti(jti: string, exp: number) {
    revokedJtis.set(jti, exp);
    const mongo = await getMongoDatabase();
    if (mongo.db) {
      await mongo.db.collection('revoked_sessions').updateOne(
        { jti },
        { $set: { jti, expiresAt: new Date(exp) } },
        { upsert: true },
      );
    }
  }

  async function isJtiRevoked(jti: string): Promise<boolean> {
    const memExp = revokedJtis.get(jti);
    if (memExp !== undefined) {
      if (memExp < Date.now()) {
        revokedJtis.delete(jti);
        return false;
      }
      return true;
    }
    const mongo = await getMongoDatabase();
    if (mongo.db) {
      const hit = await mongo.db.collection('revoked_sessions').findOne({ jti });
      if (hit) {
        revokedJtis.set(jti, Date.now() + 1000 * 60 * 60);
        return true;
      }
    }
    return false;
  }

  async function recordAuditEvent(
    req: AuthedRequest,
    event: {
      eventType: string;
      actorEmail?: string;
      actorId?: string;
      targetEmail?: string;
      resourceType?: string;
      resourceId?: string;
      outcome: 'success' | 'failure' | 'blocked';
      detail?: Record<string, unknown>;
    },
  ) {
    const safeEvent = {
      eventType: event.eventType,
      actorEmail: event.actorEmail || null,
      actorId: event.actorId || null,
      targetEmail: event.targetEmail || null,
      resourceType: event.resourceType || null,
      resourceId: event.resourceId || null,
      requestId: req.requestId || null,
      ip: getRequestIp(req),
      outcome: event.outcome,
      detail: event.detail ? redactSensitiveMeta(event.detail) : {},
      createdAt: new Date(),
    };
    if (nodeEnv !== 'test') {
      console.log('[AstraAI Audit]', JSON.stringify(safeEvent));
    }
    try {
      const mongo = await getMongoDatabase();
      if (mongo.db) {
        await mongo.db.collection('audit_logs').insertOne(safeEvent);
      }
    } catch {
      // Never crash request due to audit write failure
    }
  }

  function createRateLimiter(bucketName: string, windowMs: number, maxRequests: number) {
    return asyncHandler(async (req: AuthedRequest, res: Response, next: NextFunction) => {
      const ip = getRequestIp(req);
      const keys = [`${bucketName}:ip:${ip}`];
      if (req.sessionUser?.userId) {
        keys.push(`${bucketName}:user:${req.sessionUser.userId}`);
      }
      const now = Date.now();
      const mongo = await getMongoDatabase().catch(() => ({ db: null as Db | null }));

      for (const key of keys) {
        if (mongo.db) {
          try {
            const col = mongo.db.collection<{
              key: string;
              timestamps: number[];
              expiresAt: Date;
            }>('rate_limits');
            const existing = await col.findOne({ key });
            const recent = (existing?.timestamps ?? []).filter((ts) => now - ts < windowMs);
            if (recent.length >= maxRequests) {
              const oldest = recent[0] || now;
              const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
              res.setHeader('Retry-After', String(retryAfterSec));
              sendApiError(
                req,
                res,
                429,
                'RATE_LIMITED',
                `Quá nhiều yêu cầu. Vui lòng thử lại sau ${retryAfterSec} giây.`,
                { retryAfterSec },
              );
              return;
            }
            recent.push(now);
            await col.updateOne(
              { key },
              { $set: { key, timestamps: recent, expiresAt: new Date(now + windowMs) } },
              { upsert: true },
            );
            continue;
          } catch {
            // Fall through to memory limiter if rate_limits collection fails
          }
        }

        const bucket = rateLimitStore.get(key) ?? { timestamps: [] };
        bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
        if (bucket.timestamps.length >= maxRequests) {
          const oldest = bucket.timestamps[0] || now;
          const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
          res.setHeader('Retry-After', String(retryAfterSec));
          sendApiError(
            req,
            res,
            429,
            'RATE_LIMITED',
            `Quá nhiều yêu cầu. Vui lòng thử lại sau ${retryAfterSec} giây.`,
            { retryAfterSec },
          );
          return;
        }
        bucket.timestamps.push(now);
        rateLimitStore.set(key, bucket);
      }
      next();
    });
  }

  async function checkLoginLockout(
    ip: string,
    email: string,
  ): Promise<{ locked: boolean; retryAfterSec: number }> {
    const now = Date.now();
    const keys = [`ip:${ip}`, `acct:${email}`];
    const mongo = await getMongoDatabase().catch(() => ({ db: null as Db | null }));

    if (mongo.db) {
      try {
        const col = mongo.db.collection<FailedLoginState & { key: string }>('login_lockouts');
        for (const key of keys) {
          const entry = await col.findOne({ key });
          if (entry && entry.lockedUntil > now) {
            return {
              locked: true,
              retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
            };
          }
        }
        return { locked: false, retryAfterSec: 0 };
      } catch {
        // Fall back to in-memory check
      }
    }

    for (const key of keys) {
      const entry = failedLoginStore.get(key);
      if (entry && entry.lockedUntil > now) {
        return {
          locked: true,
          retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
        };
      }
    }
    return { locked: false, retryAfterSec: 0 };
  }

  async function recordFailedLoginAttempt(ip: string, email: string) {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const maxAttempts = 5;
    const mongo = await getMongoDatabase().catch(() => ({ db: null as Db | null }));

    for (const [key, threshold] of [
      [`acct:${email}`, maxAttempts],
      [`ip:${ip}`, maxAttempts * 3],
    ] as const) {
      if (mongo.db) {
        try {
          const col = mongo.db.collection<FailedLoginState & { key: string }>('login_lockouts');
          const existing = await col.findOne({ key });
          const reset = !existing || now - existing.lastAttemptAt > windowMs;
          const count = reset ? 1 : existing.count + 1;
          const lockedUntil = count >= threshold ? now + windowMs : 0;
          await col.updateOne(
            { key },
            { $set: { key, count, lockedUntil, lastAttemptAt: now } },
            { upsert: true },
          );
          continue;
        } catch {
          // Fall back to memory
        }
      }

      const existing = failedLoginStore.get(key);
      const reset = !existing || now - existing.lastAttemptAt > windowMs;
      const count = reset ? 1 : existing.count + 1;
      const lockedUntil = count >= threshold ? now + windowMs : 0;
      failedLoginStore.set(key, { count, lockedUntil, lastAttemptAt: now });
    }
  }

  async function clearFailedLoginAttempts(ip: string, email: string) {
    failedLoginStore.delete(`acct:${email}`);
    failedLoginStore.delete(`ip:${ip}`);
    const mongo = await getMongoDatabase().catch(() => ({ db: null as Db | null }));
    if (mongo.db) {
      try {
        const col = mongo.db.collection('login_lockouts');
        await col.findOneAndDelete({ key: `acct:${email}` });
        await col.findOneAndDelete({ key: `ip:${ip}` });
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  async function listStaffAccountsFromStore(): Promise<StaffAccountDoc[]> {
    const { db } = await requireMongoDb();
    return db
      .collection<StaffAccountDoc>('staff_accounts')
      .find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
  }

  async function findStaffAccountByEmail(email: string): Promise<StaffAccountDoc | null> {
    const normalized = email.trim().toLowerCase();
    const { db } = await requireMongoDb();
    return db.collection<StaffAccountDoc>('staff_accounts').findOne({ email: normalized });
  }

  async function saveStaffAccountToStore(doc: StaffAccountDoc): Promise<{ persistedInMongo: true }> {
    const { db } = await requireMongoDb();
    const normalized = doc.email.trim().toLowerCase();
    const nextDoc: StaffAccountDoc = {
      ...doc,
      userId: doc.userId || doc.code || generateStableUserId('STF'),
      email: normalized,
      tokenVersion: doc.tokenVersion ?? 1,
    };
    await db.collection<StaffAccountDoc>('staff_accounts').updateOne(
      { email: normalized },
      { $set: nextDoc },
      { upsert: true },
    );
    return { persistedInMongo: true };
  }

  async function countActiveAdminsInDb(db: Db, excludeEmail?: string): Promise<number> {
    const filter: Record<string, unknown> = { role: 'AD', status: 'active' };
    if (excludeEmail) {
      filter.email = { $ne: excludeEmail.trim().toLowerCase() };
    }
    return db.collection<StaffAccountDoc>('staff_accounts').countDocuments(filter);
  }

  async function hasAnyAdminAccount(): Promise<boolean> {
    const mongo = await getMongoDatabase();
    if (!mongo.db) return false;
    const [existingAdmin, existingLock] = await Promise.all([
      mongo.db.collection<StaffAccountDoc>('staff_accounts').findOne({ role: 'AD', status: 'active' }),
      mongo.db.collection('system_locks').findOne({ _id: 'bootstrap_admin' as unknown as never }),
    ]);
    return Boolean(existingAdmin || existingLock);
  }

  async function upsertUnifiedUserInMongo(input: {
    name: string;
    email: string;
    accountType: 'customer' | 'staff';
    role: string;
    provider: string;
    platform: 'website' | 'mobile';
    userId?: string;
    firebaseUid?: string;
  }): Promise<{
    persisted: true;
    message: string;
    userId: string;
    tokenVersion: number;
    status: 'active' | 'disabled';
  }> {
    const { db, databaseName } = await requireMongoDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const enforcedRole = input.accountType === 'customer' ? 'KH' : input.role;
    const now = new Date();
    const usersCollection = db.collection('users');
    const existingUser = await usersCollection.findOne<{
      userId?: string;
      status?: 'active' | 'disabled';
      tokenVersion?: number;
    }>({ email: normalizedEmail, accountType: input.accountType });

    const currentStatus = existingUser?.status === 'disabled' ? 'disabled' : 'active';
    const currentVersion = existingUser?.tokenVersion ?? 1;
    const stableUserId =
      existingUser?.userId ||
      input.userId ||
      generateStableUserId(input.accountType === 'customer' ? 'KH' : 'STF');

    await usersCollection.updateOne(
      { email: normalizedEmail, accountType: input.accountType },
      {
        $set: {
          userId: stableUserId,
          accountType: input.accountType,
          name: input.name,
          email: normalizedEmail,
          role: enforcedRole,
          provider: input.provider,
          ...(input.firebaseUid ? { firebaseUid: input.firebaseUid } : {}),
          lastChannel: input.platform,
          platform: input.platform,
          storageEngine: 'mongodb',
          lastLoginAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          status: 'active',
          tokenVersion: 1,
          createdAt: now,
        },
      },
      { upsert: true },
    );

    return {
      persisted: true,
      message: `Saved ${input.accountType} user (${normalizedEmail}) to unified MongoDB (${databaseName}.users).`,
      userId: stableUserId,
      tokenVersion: currentVersion,
      status: currentStatus,
    };
  }

  const requireSession = asyncHandler(
    async (req: AuthedRequest, res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const cookies = parseCookies(req);
      const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
      const token = bearerToken || cookieToken;
      const authMethod: 'cookie' | 'bearer' = bearerToken ? 'bearer' : 'cookie';

      if (!token) {
        sendApiError(req, res, 401, 'UNAUTHORIZED', 'Phiên đăng nhập không tồn tại hoặc đã hết hạn.');
        return;
      }

      // CSRF protection for cookie-authenticated mutations
      const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
      if (authMethod === 'cookie' && isMutating) {
        const origin = req.headers.origin;
        if (origin) {
          const allowed = getAllowedOriginsSet();
          for (const hostOrigin of getTrustedRequestOrigins(req)) {
            allowed.add(hostOrigin);
          }
          if (!allowed.has(origin)) {
            sendApiError(req, res, 403, 'CSRF_ORIGIN_FAILED', 'CSRF origin check failed.');
            return;
          }
        }
      }

      const claims = verifySessionToken(token);
      if (!claims) {
        sendApiError(req, res, 401, 'INVALID_TOKEN', 'Token phiên không hợp lệ hoặc đã hết hạn.');
        return;
      }

      if (await isJtiRevoked(claims.jti)) {
        sendApiError(
          req,
          res,
          401,
          'SESSION_REVOKED',
          'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
        );
        return;
      }

      const { db } = await requireMongoDb();

      // Strict identity separation: customer OAuth sessions NEVER resolve to staff_accounts
      if (claims.authKind === 'customer') {
        const customerDoc = await db.collection<{
          userId?: string;
          status?: 'active' | 'disabled';
          tokenVersion?: number;
          name?: string;
        }>('users').findOne({ email: claims.email, accountType: 'customer' });

        if (!customerDoc) {
          sendApiError(
            req,
            res,
            401,
            'USER_NOT_FOUND',
            'Không tìm thấy hồ sơ khách hàng hợp lệ.',
          );
          return;
        }
        if (customerDoc.status === 'disabled') {
          sendApiError(req, res, 403, 'ACCOUNT_DISABLED', 'Tài khoản khách hàng này đã bị vô hiệu hóa.');
          return;
        }
        if ((customerDoc.tokenVersion ?? 1) !== (claims.tokenVersion ?? 1)) {
          sendApiError(
            req,
            res,
            401,
            'SESSION_REVOKED',
            'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
          );
          return;
        }

        claims.role = 'KH';
        claims.userId = customerDoc.userId || claims.userId;
        if (customerDoc.name) claims.name = customerDoc.name;
        req.sessionUser = claims;
        req.authMethod = authMethod;
        next();
        return;
      }

      // Staff session: strictly validated against staff_accounts
      const staffAccount = await db
        .collection<StaffAccountDoc>('staff_accounts')
        .findOne({ email: claims.email });
      if (!staffAccount) {
        sendApiError(
          req,
          res,
          401,
          'STAFF_ACCOUNT_NOT_FOUND',
          'Tài khoản nhân sự không tồn tại hoặc đã bị thu hồi.',
        );
        return;
      }
      if (staffAccount.status !== 'active') {
        sendApiError(req, res, 403, 'ACCOUNT_DISABLED', 'Tài khoản này đã bị vô hiệu hóa.');
        return;
      }
      if ((staffAccount.tokenVersion ?? 1) !== (claims.tokenVersion ?? 1)) {
        sendApiError(
          req,
          res,
          401,
          'TOKEN_VERSION_MISMATCH',
          'Quyền hoặc thông tin tài khoản đã thay đổi. Vui lòng đăng nhập lại.',
        );
        return;
      }
      if (!VALID_STAFF_ROLES.has(staffAccount.role)) {
        sendApiError(req, res, 403, 'INVALID_STAFF_ROLE', 'Vai trò tài khoản nhân sự không hợp lệ.');
        return;
      }

      const normalizedReqPath = (req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '');
      const PASSWORD_ROTATION_ALLOWED_PATHS = new Set([
        '/api/auth/me',
        '/api/auth/logout',
        '/api/auth/change-password',
        '/api/auth/mfa/status',
      ]);
      if (
        staffAccount.mustChangePassword === true &&
        !PASSWORD_ROTATION_ALLOWED_PATHS.has(normalizedReqPath)
      ) {
        sendApiError(
          req,
          res,
          403,
          'PASSWORD_CHANGE_REQUIRED',
          'Tài khoản đang dùng mật khẩu tạm thời. Vui lòng đổi mật khẩu cá nhân trước khi thực hiện thao tác khác.',
        );
        return;
      }

      claims.role = staffAccount.role;
      claims.name = staffAccount.name;
      claims.userId = staffAccount.userId || staffAccount.code;
      req.staffAccount = staffAccount;
      req.sessionUser = claims;
      req.authMethod = authMethod;
      next();
    },
  );

  function requireAdminSession(req: AuthedRequest, res: Response, next: NextFunction) {
    if (!req.sessionUser || req.sessionUser.authKind !== 'staff' || req.sessionUser.role !== 'AD') {
      sendApiError(req, res, 403, 'FORBIDDEN_ADMIN_ONLY', 'Chỉ Admin (AD) mới có quyền thực hiện thao tác này.');
      return;
    }
    next();
  }

  function requireStaffMfaVerified(req: AuthedRequest, res: Response, next: NextFunction) {
    if (!req.sessionUser || req.sessionUser.authKind !== 'staff' || !req.staffAccount) {
      sendApiError(req, res, 403, 'FORBIDDEN_STAFF_ONLY', 'Chỉ tài khoản nhân sự hợp lệ mới được phép truy cập.');
      return;
    }
    if (req.staffAccount.mfaEnabled && !req.sessionUser.mfaVerified) {
      sendApiError(
        req,
        res,
        403,
        'MFA_REQUIRED',
        'Phiên đăng nhập chưa hoàn tất xác thực 2 bước (MFA).',
      );
      return;
    }
    if (resolveRequireStaffMfa() && (!req.staffAccount.mfaEnabled || !req.sessionUser.mfaVerified)) {
      sendApiError(
        req,
        res,
        403,
        'MFA_ENROLLMENT_REQUIRED',
        'Chính sách bảo mật yêu cầu bật và xác thực MFA trước khi thực hiện thao tác quản trị.',
      );
      return;
    }
    next();
  }

  const app = express();
  app.set('trust proxy', resolveTrustProxy());
  app.disable('x-powered-by');
  app.use((req: AuthedRequest, res: Response, next: NextFunction) => {
    const incomingId =
      typeof req.headers['x-request-id'] === 'string' &&
      /^[A-Za-z0-9\-_.]{8,64}$/.test(req.headers['x-request-id'])
        ? req.headers['x-request-id']
        : crypto.randomUUID();
    req.requestId = incomingId;
    res.setHeader('X-Request-Id', incomingId);
    next();
  });
  app.use('/api/documents', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '64kb' }));

  // E2. Security headers & CSP (preserves AI Studio iframe embedding & Google/GitHub popups)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    if (nodeEnv === 'production' || req.path.startsWith('/api/')) {
      const csp = [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: https: blob:",
        "media-src 'self' https://res.cloudinary.com blob:",
        "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://api.github.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://github.com",
        "frame-ancestors 'self' https://*.google.com https://aistudio.google.com https://*.run.app",
      ].join('; ');
      res.setHeader('Content-Security-Policy', csp);
    }

    next();
  });

  // E2. Strict CORS allowlist for API endpoints
  app.use('/api', (req: AuthedRequest, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (!origin) {
      next();
      return;
    }

    const allowedOrigins = getAllowedOriginsSet();
    for (const hostOrigin of getTrustedRequestOrigins(req)) {
      allowedOrigins.add(hostOrigin);
    }

    const isLocalDevOrigin =
      nodeEnv !== 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

    if (allowedOrigins.has(origin) || isLocalDevOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,Idempotency-Key');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
      return;
    }

    if (nodeEnv === 'production') {
      sendApiError(req, res, 403, 'CORS_ORIGIN_DENIED', 'Origin not permitted by CORS policy.');
      return;
    }
    next();
  });

  const authRateLimiter = createRateLimiter('auth', 15 * 60 * 1000, 30);
  const aiRateLimiter = createRateLimiter('ai', 60 * 1000, 15);
  const publicFormRateLimiter = createRateLimiter('forms', 10 * 60 * 1000, 15);

  // 1a. Sanitized Public Database Health Probe (E2)
  app.get(
    '/api/db/health',
    asyncHandler(async (_req: AuthedRequest, res: Response) => {
      const startedAt = Date.now();
      const mongo = await getMongoDatabase();

      if (!mongo.configured) {
        res.json({
          mongodb: {
            configured: false,
            connected: false,
            status: 'not_configured',
            latencyMs: null,
            message:
              mongo.error && mongo.error.includes('MY_MONGODB_URI')
                ? 'MONGODB_URI đang giữ giá trị mẫu MY_MONGODB_URI. Vui lòng cập nhật chuỗi kết nối trong Secrets.'
                : 'MONGODB_URI chưa được cấu hình trên máy chủ.',
          },
        });
        return;
      }

      if (!mongo.db) {
        res.json({
          mongodb: {
            configured: true,
            connected: false,
            status: 'error',
            latencyMs: Date.now() - startedAt,
            message: 'Không thể kết nối MongoDB. Kiểm tra cấu hình kết nối trên máy chủ.',
          },
        });
        return;
      }

      try {
        await mongo.db.command({ ping: 1 });
        const latencyMs = Math.max(1, Date.now() - startedAt);
        res.json({
          mongodb: {
            configured: true,
            connected: true,
            status: 'connected',
            latencyMs,
            message: `Connected in ${latencyMs}ms.`,
          },
        });
      } catch {
        res.json({
          mongodb: {
            configured: true,
            connected: false,
            status: 'error',
            latencyMs: Date.now() - startedAt,
            message: 'MongoDB health check failed.',
          },
        });
      }
    }),
  );

  // 1b. Authenticated Admin-only Database Diagnostics (F-13 Canonical Counts + Index/Migration Health)
  app.get(
    '/api/admin/db-diagnostics',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (_req: AuthedRequest, res: Response) => {
      const { db, databaseName } = await requireMongoDb();
      const canonicalCollections = [
        COLLECTIONS.users,
        COLLECTIONS.staffAccounts,
        COLLECTIONS.serviceRequests,
        COLLECTIONS.quotes,
        COLLECTIONS.orders,
        COLLECTIONS.projects,
        COLLECTIONS.payments,
        COLLECTIONS.ledgerEntries,
        COLLECTIONS.documents,
        COLLECTIONS.documentVersions,
        COLLECTIONS.auditLogs,
        COLLECTIONS.idempotencyKeys,
        COLLECTIONS.schemaMigrations,
      ] as const;

      const [
        recordsCount,
        migrationV3,
        migrationV2,
        ...collectionCounts
      ] = await Promise.all([
        db.collection('role_records').countDocuments(),
        db.collection<{ _id: string; appliedAt?: Date }>(COLLECTIONS.schemaMigrations).findOne({
          _id: 'v3_canonical_index_verification',
        }),
        db.collection<{ _id: string; appliedAt?: Date }>(COLLECTIONS.schemaMigrations).findOne({
          _id: 'v2_phase1_indexes',
        }),
        ...canonicalCollections.map((col) => db.collection(col).countDocuments()),
      ]);

      const collections: Record<string, number> = {};
      canonicalCollections.forEach((colName, idx) => {
        collections[colName] = collectionCounts[idx] ?? 0;
      });

      const schemaReport = schemaReportByDbName.get(databaseName);
      const activeMigration = migrationV3 ?? migrationV2;
      const migrationApplied = Boolean(activeMigration);

      const indexHealth = schemaReport
        ? {
            status: schemaReport.failures.length > 0 ? 'degraded' : 'healthy',
            verifiedCount: schemaReport.verifiedCount,
            createdCount: schemaReport.createdCount,
            duplicateConflictsCount: schemaReport.duplicateConflicts.length,
            failuresCount: schemaReport.failures.length,
          }
        : {
            status: migrationApplied ? 'healthy' : 'unknown',
            verifiedCount: 0,
            createdCount: 0,
            duplicateConflictsCount: 0,
            failuresCount: 0,
          };

      res.json({
        configured: true,
        connected: true,
        databaseName,
        usersCount: collections[COLLECTIONS.users] ?? 0,
        recordsCount,
        staffCount: collections[COLLECTIONS.staffAccounts] ?? 0,
        collections,
        indexHealth,
        migrationStatus: {
          version: migrationV3 ? 'v3_canonical_index_verification' : migrationV2 ? 'v2_phase1_indexes' : 'pending',
          applied: migrationApplied,
          appliedAt: activeMigration?.appliedAt
            ? new Date(activeMigration.appliedAt).toISOString()
            : null,
        },
      });
    }),
  );

  // 2a. Admin Bootstrap Status & Guarded One-Time First-Run Claim (SEC-02 & SEC-03)
  app.get(
    '/api/auth/admin-bootstrap-status',
    asyncHandler(async (_req: AuthedRequest, res: Response) => {
      const envConfigured = Boolean(getEnvAdminPasscode());
      const bootstrapSecretRaw = getBootstrapSecret();
      const expiresAtRaw = getBootstrapExpiresAt();
      const isExpired = expiresAtRaw ? Date.now() > Date.parse(expiresAtRaw) : false;
      const bootstrapSecretConfigured = Boolean(
        bootstrapSecretRaw && bootstrapSecretRaw !== 'change-me-to-one-time-bootstrap-secret' && !isExpired,
      );
      const mongo = await getMongoDatabase();
      const adminClaimed = envConfigured ? true : mongo.db ? await hasAnyAdminAccount() : false;

      res.json({
        envConfigured,
        bootstrapSecretConfigured,
        dbConnected: Boolean(mongo.db),
        adminClaimed,
        adminEmail: adminDefaultEmail,
      });
    }),
  );

  app.post(
    '/api/auth/admin-claim',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const ip = getRequestIp(req);
      const body = req.body as Record<string, unknown>;
      const rawEmail =
        typeof body?.email === 'string' && body.email.trim()
          ? body.email.trim().toLowerCase()
          : adminDefaultEmail;

      const lockout = await checkLoginLockout(ip, `bootstrap:${rawEmail}`);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retryAfterSec));
        sendApiError(
          req,
          res,
          429,
          'RATE_LIMITED',
          `Tạm khóa khởi tạo do nhập sai nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterSec} giây.`,
        );
        return;
      }

      if (getEnvAdminPasscode()) {
        sendApiError(
          req,
          res,
          403,
          'BOOTSTRAP_DISABLED',
          'ADMIN_PASSCODE đã được cấu hình trong Secrets. Vui lòng đăng nhập trực tiếp.',
        );
        return;
      }

      const configuredBootstrapSecret = getBootstrapSecret();
      if (
        !configuredBootstrapSecret ||
        configuredBootstrapSecret === 'change-me-to-one-time-bootstrap-secret'
      ) {
        sendApiError(
          req,
          res,
          503,
          'BOOTSTRAP_SECRET_MISSING',
          'ADMIN_BOOTSTRAP_SECRET chưa được cấu hình trên máy chủ. Không thể khởi tạo Admin qua web công khai.',
        );
        return;
      }

      const expiresAtRaw = getBootstrapExpiresAt();
      if (expiresAtRaw) {
        const expiresMs = Date.parse(expiresAtRaw);
        if (Number.isNaN(expiresMs) || Date.now() > expiresMs) {
          sendApiError(req, res, 403, 'BOOTSTRAP_EXPIRED', 'Bootstrap secret đã hết hạn sử dụng.');
          return;
        }
      }

      const candidateSecret = typeof body?.bootstrapSecret === 'string' ? body.bootstrapSecret.trim() : '';
      if (!candidateSecret || !verifySecretString(candidateSecret, configuredBootstrapSecret)) {
        await recordFailedLoginAttempt(ip, `bootstrap:${rawEmail}`);
        await recordAuditEvent(req, {
          eventType: 'admin_claim',
          targetEmail: rawEmail,
          outcome: 'blocked',
          detail: { reason: 'invalid_bootstrap_secret' },
        });
        sendApiError(
          req,
          res,
          403,
          'INVALID_BOOTSTRAP_SECRET',
          'Mã xác thực khởi tạo Admin (Bootstrap Secret) không hợp lệ.',
        );
        return;
      }

      const rawName =
        typeof body?.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 100)
          : 'Quản trị viên AstraAI';
      const rawPassword = typeof body?.password === 'string' ? body.password : '';
      const rawPlatform = typeof body?.platform === 'string' ? body.platform.trim() : 'website';
      const rememberMe = body?.rememberMe !== false;

      if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 160) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Vui lòng nhập email Admin hợp lệ.');
        return;
      }
      const passwordErr = validateStrongPassword(rawPassword);
      if (passwordErr) {
        sendApiError(req, res, 400, 'WEAK_PASSWORD', passwordErr);
        return;
      }
      if (!VALID_PLATFORMS.has(rawPlatform)) {
        sendApiError(req, res, 400, 'INVALID_PLATFORM', 'Invalid client platform.');
        return;
      }

      const { db } = await requireMongoDb();

      const result = await runWithAdminMutationMutex(async () => {
        if (await hasAnyAdminAccount()) {
          return { conflict: true as const };
        }

        const nowIso = new Date().toISOString();
        try {
          await db.collection('system_locks').insertOne({
            _id: 'bootstrap_admin' as unknown as never,
            claimedBy: rawEmail,
            claimedAt: nowIso,
          });
        } catch (err) {
          const mongoErr = err as { code?: number };
          if (mongoErr?.code === 11000) {
            return { conflict: true as const };
          }
          throw err;
        }

        const userId = generateStableUserId('AD');
        const { salt, passwordHash } = hashPasswordWithSalt(rawPassword);
        const adminDoc: StaffAccountDoc = {
          userId,
          code: 'AD-001',
          name: rawName,
          email: rawEmail,
          role: 'AD',
          salt,
          passwordHash,
          status: 'active',
          tokenVersion: 1,
          mustChangePassword: false,
          passwordChangedAt: nowIso,
          inviteStatus: null,
          mfaEnabled: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdByEmail: rawEmail,
          isBootstrapAdmin: true,
        };

        await saveStaffAccountToStore(adminDoc);
        const platform = rawPlatform as 'website' | 'mobile';
        const { token } = signSessionToken({
          userId,
          authKind: 'staff',
          email: adminDoc.email,
          name: adminDoc.name,
          role: 'AD',
          platform,
          provider: 'password',
          tokenVersion: adminDoc.tokenVersion,
          rememberMe,
          mfaVerified: false,
        });
        const mongoResult = await upsertUnifiedUserInMongo({
          userId,
          accountType: 'staff',
          name: adminDoc.name,
          email: adminDoc.email,
          role: 'AD',
          provider: 'password',
          platform,
        });

        return {
          conflict: false as const,
          adminDoc,
          token,
          platform,
          rememberMe,
          mongoResult,
        };
      });

      if (result.conflict) {
        sendApiError(
          req,
          res,
          409,
          'ADMIN_ALREADY_CLAIMED',
          'Tài khoản Quản trị viên (AD) đã được khởi tạo trước đó. Vui lòng đăng nhập.',
        );
        return;
      }

      await clearFailedLoginAttempts(ip, `bootstrap:${rawEmail}`);
      setSessionCookie(req, res, result.token, result.rememberMe);
      await recordAuditEvent(req, {
        eventType: 'admin_claim',
        actorEmail: result.adminDoc.email,
        actorId: result.adminDoc.userId,
        targetEmail: result.adminDoc.email,
        outcome: 'success',
      });

      res.status(201).json({
        user: {
          userId: result.adminDoc.userId,
          name: result.adminDoc.name,
          email: result.adminDoc.email,
          role: 'AD',
          provider: 'password',
          platform: result.platform,
          mfaEnabled: false,
          mfaVerified: false,
          mustChangePassword: false,
        },
        token: result.token,
        platform: result.platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: result.mongoResult.message,
      });
    }),
  );

  // Guarded Emergency Admin Recovery (only succeeds when ZERO active AD accounts exist)
  app.post(
    '/api/auth/admin-recovery',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const configuredRecovery = getAdminRecoverySecret();
      if (!configuredRecovery || configuredRecovery === 'change-me-to-admin-recovery-secret') {
        sendApiError(
          req,
          res,
          503,
          'RECOVERY_NOT_CONFIGURED',
          'ADMIN_RECOVERY_SECRET chưa được cấu hình trên máy chủ.',
        );
        return;
      }

      const ip = getRequestIp(req);
      const body = req.body as Record<string, unknown>;
      const rawEmail =
        typeof body?.email === 'string' && body.email.trim()
          ? body.email.trim().toLowerCase()
          : adminDefaultEmail;

      const lockout = await checkLoginLockout(ip, `recovery:${rawEmail}`);
      if (lockout.locked) {
        sendApiError(
          req,
          res,
          429,
          'RATE_LIMITED',
          `Tạm khóa khôi phục do thử sai nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterSec} giây.`,
        );
        return;
      }

      const candidateSecret = typeof body?.recoverySecret === 'string' ? body.recoverySecret.trim() : '';
      if (!candidateSecret || !verifySecretString(candidateSecret, configuredRecovery)) {
        await recordFailedLoginAttempt(ip, `recovery:${rawEmail}`);
        await recordAuditEvent(req, {
          eventType: 'admin_recovery',
          targetEmail: rawEmail,
          outcome: 'blocked',
          detail: { reason: 'invalid_recovery_secret' },
        });
        sendApiError(req, res, 403, 'INVALID_RECOVERY_SECRET', 'Mã khôi phục Admin không hợp lệ.');
        return;
      }

      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      const pwErr = validateStrongPassword(newPassword);
      if (pwErr) {
        sendApiError(req, res, 400, 'WEAK_PASSWORD', pwErr);
        return;
      }

      const { db } = await requireMongoDb();
      const recoveryResult = await runWithAdminMutationMutex(async () => {
        const activeAdminCount = await countActiveAdminsInDb(db);
        if (activeAdminCount > 0) {
          return { conflict: true as const };
        }

        const existing = await findStaffAccountByEmail(rawEmail);
        const nowIso = new Date().toISOString();
        const { salt, passwordHash } = hashPasswordWithSalt(newPassword);
        const userId = existing?.userId || generateStableUserId('AD');

        const nextDoc: StaffAccountDoc = {
          userId,
          code: existing?.code || 'AD-REC',
          name: existing?.name || 'Quản trị viên Khôi phục',
          email: rawEmail,
          role: 'AD',
          salt,
          passwordHash,
          status: 'active',
          tokenVersion: (existing?.tokenVersion ?? 1) + 1,
          mustChangePassword: false,
          passwordChangedAt: nowIso,
          inviteTokenHash: null,
          inviteExpiresAt: null,
          inviteStatus: null,
          mfaEnabled: false,
          mfaSecretEnc: null,
          mfaPendingSecretEnc: null,
          mfaEnrolledAt: null,
          mfaRecoveryHashes: [],
          lastTotpStep: undefined,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
          createdByEmail: rawEmail,
        };
        await saveStaffAccountToStore(nextDoc);
        return { conflict: false as const, account: nextDoc };
      });

      if (recoveryResult.conflict) {
        sendApiError(
          req,
          res,
          409,
          'ADMIN_ALREADY_ACTIVE',
          'Hệ thống vẫn còn tài khoản Admin đang hoạt động; không được phép khôi phục khẩn cấp.',
        );
        return;
      }

      await clearFailedLoginAttempts(ip, `recovery:${rawEmail}`);
      await recordAuditEvent(req, {
        eventType: 'admin_recovery',
        actorEmail: rawEmail,
        targetEmail: rawEmail,
        outcome: 'success',
      });
      res.status(200).json({
        account: toPublicStaffAccount(recoveryResult.account),
        message: `Đã khôi phục quyền Admin (AD) cho ${rawEmail}. Vui lòng đăng nhập và thiết lập lại MFA.`,
      });
    }),
  );

  // 2b. Staff Login (Email + Password + TOTP MFA challenge when enrolled; Rate-limited + Lockout)
  app.post(
    '/api/auth/staff-login',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const ip = getRequestIp(req);
      const body = req.body as Record<string, unknown>;
      const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const rawPassword = typeof body?.password === 'string' ? body.password : '';
      const rawPlatform = typeof body?.platform === 'string' ? body.platform.trim() : 'website';
      const rememberMe = body?.rememberMe !== false;

      if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 160) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Vui lòng nhập địa chỉ email hợp lệ.');
        return;
      }

      const lockout = await checkLoginLockout(ip, rawEmail);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retryAfterSec));
        sendApiError(
          req,
          res,
          429,
          'LOGIN_LOCKED',
          `Tài khoản tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterSec} giây.`,
        );
        return;
      }

      if (!rawPassword || rawPassword.length < 6) {
        sendApiError(req, res, 400, 'MISSING_PASSWORD', 'Vui lòng nhập mật khẩu.');
        return;
      }
      if (!VALID_PLATFORMS.has(rawPlatform)) {
        sendApiError(req, res, 400, 'INVALID_PLATFORM', 'Invalid client platform.');
        return;
      }

      await requireMongoDb();
      const platform = rawPlatform as 'website' | 'mobile';
      const envPasscode = getEnvAdminPasscode();

      let account = await findStaffAccountByEmail(rawEmail);

      // Optional env-configured Admin login (strictly matched against configured ADMIN_EMAIL and synced to staff_accounts)
      if (envPasscode && rawEmail === adminDefaultEmail && verifySecretString(rawPassword, envPasscode)) {
        const nowIso = new Date().toISOString();
        if (!account) {
          const { salt, passwordHash } = hashPasswordWithSalt(rawPassword);
          account = {
            userId: generateStableUserId('AD'),
            code: 'AD-ENV',
            name: 'Quản trị viên AstraAI',
            email: rawEmail,
            role: 'AD',
            salt,
            passwordHash,
            status: 'active',
            tokenVersion: 1,
            mfaEnabled: false,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdByEmail: rawEmail,
            isBootstrapAdmin: true,
          };
          await saveStaffAccountToStore(account);
        } else if (account.status === 'disabled') {
          sendApiError(
            req,
            res,
            403,
            'ACCOUNT_DISABLED',
            'Tài khoản Admin này đang bị tạm khóa.',
          );
          return;
        }
      } else {
        if (!account) {
          await recordFailedLoginAttempt(ip, rawEmail);
          await recordAuditEvent(req, {
            eventType: 'staff_login',
            targetEmail: rawEmail,
            outcome: 'failure',
            detail: { reason: 'not_found' },
          });
          sendApiError(
            req,
            res,
            401,
            'INVALID_CREDENTIALS',
            'Tài khoản chưa được Admin cấp phát hoặc email chưa đúng.',
          );
          return;
        }
        if (account.status === 'disabled') {
          await recordAuditEvent(req, {
            eventType: 'staff_login',
            targetEmail: rawEmail,
            outcome: 'blocked',
            detail: { reason: 'disabled' },
          });
          sendApiError(
            req,
            res,
            403,
            'ACCOUNT_DISABLED',
            'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Admin.',
          );
          return;
        }
        if (!verifyPasswordHash(rawPassword, account.salt, account.passwordHash)) {
          await recordFailedLoginAttempt(ip, rawEmail);
          await recordAuditEvent(req, {
            eventType: 'staff_login',
            targetEmail: rawEmail,
            outcome: 'failure',
            detail: { reason: 'invalid_password' },
          });
          sendApiError(
            req,
            res,
            401,
            'INVALID_CREDENTIALS',
            'Mật khẩu không chính xác. Vui lòng kiểm tra lại thông tin đã cấp.',
          );
          return;
        }

        const isLegacyUnrotatedAccount =
          !account.passwordChangedAt &&
          account.mustChangePassword === undefined &&
          Boolean(account.legacyDobCredentialFlag || account.birthDate);
        const submittedMatchesBirthDate = isPasswordDerivedFromBirthDate(
          rawPassword,
          account.birthDate,
        );
        if (isLegacyUnrotatedAccount && (nodeEnv === 'production' || submittedMatchesBirthDate)) {
          await recordAuditEvent(req, {
            eventType: 'staff_login',
            actorEmail: account.email,
            actorId: account.userId || account.code,
            outcome: 'blocked',
            detail: { reason: 'legacy_dob_credential_expired' },
          });
          sendApiError(
            req,
            res,
            403,
            'LEGACY_CREDENTIAL_EXPIRED',
            'Tài khoản đang sử dụng mật khẩu ngày sinh cũ không còn được phép. Vui lòng liên hệ Quản trị viên (AD) để cấp lại mã mời 1 lần.',
          );
          return;
        }
      }

      if (!VALID_STAFF_ROLES.has(account.role)) {
        sendApiError(req, res, 403, 'INVALID_STAFF_ROLE', 'Vai trò tài khoản không hợp lệ.');
        return;
      }

      const staffUserId = account.userId || account.code;
      const mustChangePassword = Boolean(account.mustChangePassword);

      // Require second factor challenge BEFORE issuing full session if MFA is enrolled
      if (account.mfaEnabled && account.mfaSecretEnc) {
        const challengeToken = signMfaChallengeToken({
          userId: staffUserId,
          email: account.email,
          name: account.name,
          role: account.role,
          platform,
          tokenVersion: account.tokenVersion ?? 1,
          rememberMe,
        });
        await clearFailedLoginAttempts(ip, rawEmail);
        await recordAuditEvent(req, {
          eventType: 'staff_login_mfa_challenge',
          actorEmail: account.email,
          actorId: staffUserId,
          outcome: 'success',
          detail: { role: account.role, platform },
        });
        res.json({
          mfaRequired: true,
          challengeToken,
          user: {
            userId: staffUserId,
            name: account.name,
            email: account.email,
            role: account.role,
            provider: 'password',
            platform,
            mfaEnabled: true,
            mfaVerified: false,
            mustChangePassword,
          },
          platform,
          message: 'Vui lòng nhập mã xác thực 2 bước (TOTP) hoặc mã khôi phục.',
        });
        return;
      }

      await clearFailedLoginAttempts(ip, rawEmail);
      const { token } = signSessionToken({
        userId: staffUserId,
        authKind: 'staff',
        email: account.email,
        name: account.name,
        role: account.role,
        platform,
        provider: 'password',
        tokenVersion: account.tokenVersion ?? 1,
        rememberMe,
        mfaVerified: false,
      });
      const mongoResult = await upsertUnifiedUserInMongo({
        userId: staffUserId,
        accountType: 'staff',
        name: account.name,
        email: account.email,
        role: account.role,
        provider: 'password',
        platform,
      });

      setSessionCookie(req, res, token, rememberMe);
      await recordAuditEvent(req, {
        eventType: 'staff_login',
        actorEmail: account.email,
        actorId: staffUserId,
        outcome: 'success',
        detail: { role: account.role, platform, mfaVerified: false, mustChangePassword },
      });

      res.json({
        mfaRequired: false,
        user: {
          userId: staffUserId,
          name: account.name,
          email: account.email,
          role: account.role,
          provider: 'password',
          platform,
          mfaEnabled: false,
          mfaVerified: false,
          mustChangePassword,
        },
        token,
        platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: mongoResult.message,
      });
    }),
  );

  // 2b-ii. Staff MFA Enrollment, Challenge Verification & Recovery (F09)
  app.get(
    '/api/auth/mfa/status',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      if (claims.authKind !== 'staff' || !req.staffAccount) {
        sendApiError(req, res, 403, 'MFA_STAFF_ONLY', 'Chỉ nhân sự/Admin mới sử dụng TOTP MFA tại máy chủ.');
        return;
      }
      res.json({
        enabled: Boolean(req.staffAccount.mfaEnabled),
        mfaVerified: Boolean(claims.mfaVerified),
        enrolledAt: req.staffAccount.mfaEnrolledAt ?? null,
        recoveryCodesRemaining: Array.isArray(req.staffAccount.mfaRecoveryHashes)
          ? req.staffAccount.mfaRecoveryHashes.length
          : 0,
        requiredForSensitiveActions: resolveRequireStaffMfa(),
      });
    }),
  );

  app.post(
    '/api/auth/mfa/enroll',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      if (claims.authKind !== 'staff' || !req.staffAccount) {
        sendApiError(req, res, 403, 'MFA_STAFF_ONLY', 'Chỉ nhân sự/Admin mới có thể đăng ký MFA.');
        return;
      }
      const key = resolveMfaEncryptionKey();
      const secret = generateTotpSecret();
      const pendingEnc = encryptMfaSecret(secret, key);
      const { db } = await requireMongoDb();
      await db.collection<StaffAccountDoc>('staff_accounts').updateOne(
        { email: req.staffAccount.email },
        {
          $set: {
            mfaPendingSecretEnc: pendingEnc,
            updatedAt: new Date().toISOString(),
          },
        },
      );
      await recordAuditEvent(req, {
        eventType: 'mfa_enroll_started',
        actorEmail: claims.email,
        actorId: claims.userId,
        outcome: 'success',
      });

      const otpauthUri = buildOtpAuthUri({
        issuer: 'AstraAI',
        accountEmail: req.staffAccount.email,
        secret,
      });
      res.json({
        otpauthUri,
        manualEntryKey: secret,
        issuer: 'AstraAI',
        accountName: req.staffAccount.email,
      });
    }),
  );

  app.post(
    '/api/auth/mfa/verify-enroll',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      if (claims.authKind !== 'staff' || !req.staffAccount) {
        sendApiError(req, res, 403, 'MFA_STAFF_ONLY', 'Chỉ nhân sự/Admin mới có thể kích hoạt MFA.');
        return;
      }
      const body = req.body as Record<string, unknown>;
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      if (!req.staffAccount.mfaPendingSecretEnc) {
        sendApiError(req, res, 400, 'MFA_NOT_PENDING', 'Chưa khởi tạo mã thiết lập MFA. Vui lòng tạo mã mới.');
        return;
      }

      const key = resolveMfaEncryptionKey();
      const secret = decryptMfaSecret(req.staffAccount.mfaPendingSecretEnc, key);
      const check = verifyTotpCode(secret, code);
      if (!check.valid || check.step === undefined) {
        await recordAuditEvent(req, {
          eventType: 'mfa_enroll_verify',
          actorEmail: claims.email,
          actorId: claims.userId,
          outcome: 'failure',
        });
        sendApiError(req, res, 401, 'MFA_INVALID_CODE', 'Mã xác thực TOTP không chính xác hoặc đã hết hạn.');
        return;
      }

      const { plainCodes, hashedCodes } = generateRecoveryCodes(8);
      const nowIso = new Date().toISOString();
      const { db } = await requireMongoDb();
      await db.collection<StaffAccountDoc>('staff_accounts').updateOne(
        { email: req.staffAccount.email },
        {
          $set: {
            mfaEnabled: true,
            mfaSecretEnc: req.staffAccount.mfaPendingSecretEnc,
            mfaPendingSecretEnc: null,
            mfaEnrolledAt: nowIso,
            mfaRecoveryHashes: hashedCodes,
            lastTotpStep: check.step,
            updatedAt: nowIso,
          },
        },
      );

      const { token } = signSessionToken({
        userId: claims.userId,
        authKind: 'staff',
        email: claims.email,
        name: claims.name,
        role: claims.role,
        platform: claims.platform,
        provider: claims.provider,
        tokenVersion: claims.tokenVersion,
        rememberMe: claims.rememberMe,
        mfaVerified: true,
        mfaMethod: 'totp',
      });
      setSessionCookie(req, res, token, claims.rememberMe);
      await recordAuditEvent(req, {
        eventType: 'mfa_enrolled',
        actorEmail: claims.email,
        actorId: claims.userId,
        outcome: 'success',
      });

      res.json({
        enabled: true,
        mfaVerified: true,
        enrolledAt: nowIso,
        recoveryCodes: plainCodes,
        token,
        user: {
          userId: claims.userId,
          name: claims.name,
          email: claims.email,
          role: claims.role,
          provider: claims.provider,
          platform: claims.platform,
          mfaEnabled: true,
          mfaVerified: true,
          mustChangePassword: Boolean(req.staffAccount.mustChangePassword),
        },
      });
    }),
  );

  app.post(
    '/api/auth/mfa/challenge',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const ip = getRequestIp(req);
      const body = req.body as Record<string, unknown>;
      const challengeToken = typeof body?.challengeToken === 'string' ? body.challengeToken.trim() : '';
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const recoveryCode = typeof body?.recoveryCode === 'string' ? body.recoveryCode.trim() : '';

      const challenge = verifyMfaChallengeToken(challengeToken);
      if (!challenge) {
        sendApiError(req, res, 401, 'INVALID_MFA_CHALLENGE', 'Phiên xác thực MFA không hợp lệ hoặc đã hết hạn.');
        return;
      }

      const lockout = await checkLoginLockout(ip, `mfa:${challenge.email}`);
      if (lockout.locked) {
        sendApiError(
          req,
          res,
          429,
          'MFA_LOCKED',
          `Thử sai MFA quá nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterSec} giây.`,
        );
        return;
      }

      const { db } = await requireMongoDb();
      const account = await findStaffAccountByEmail(challenge.email);
      if (!account || account.status !== 'active' || (account.tokenVersion ?? 1) !== challenge.tokenVersion) {
        sendApiError(req, res, 401, 'STAFF_SESSION_INVALID', 'Tài khoản không còn hợp lệ để xác thực MFA.');
        return;
      }
      if (!account.mfaEnabled || !account.mfaSecretEnc) {
        sendApiError(req, res, 400, 'MFA_NOT_ENABLED', 'Tài khoản chưa bật MFA.');
        return;
      }

      let method: 'totp' | 'recovery_code' = 'totp';
      if (recoveryCode) {
        const consumed = consumeRecoveryCode(recoveryCode, account.mfaRecoveryHashes ?? []);
        if (!consumed.matched) {
          await recordFailedLoginAttempt(ip, `mfa:${challenge.email}`);
          await recordAuditEvent(req, {
            eventType: 'mfa_challenge_failed',
            actorEmail: account.email,
            outcome: 'failure',
            detail: { method: 'recovery_code' },
          });
          sendApiError(req, res, 401, 'MFA_INVALID_RECOVERY', 'Mã khôi phục MFA không hợp lệ hoặc đã được sử dụng.');
          return;
        }
        method = 'recovery_code';
        await db.collection<StaffAccountDoc>('staff_accounts').updateOne(
          { email: account.email },
          {
            $set: {
              mfaRecoveryHashes: consumed.remainingHashes,
              updatedAt: new Date().toISOString(),
            },
          },
        );
      } else if (code) {
        const key = resolveMfaEncryptionKey();
        const secret = decryptMfaSecret(account.mfaSecretEnc, key);
        const check = verifyTotpCode(secret, code, { lastUsedStep: account.lastTotpStep });
        if (!check.valid || check.step === undefined) {
          await recordFailedLoginAttempt(ip, `mfa:${challenge.email}`);
          await recordAuditEvent(req, {
            eventType: 'mfa_challenge_failed',
            actorEmail: account.email,
            outcome: 'failure',
            detail: { method: 'totp' },
          });
          sendApiError(
            req,
            res,
            401,
            'MFA_INVALID_CODE',
            'Mã TOTP không đúng, đã hết hạn hoặc đã được sử dụng trước đó.',
          );
          return;
        }
        await db.collection<StaffAccountDoc>('staff_accounts').updateOne(
          { email: account.email },
          {
            $set: {
              lastTotpStep: check.step,
              updatedAt: new Date().toISOString(),
            },
          },
        );
      } else {
        sendApiError(req, res, 400, 'MFA_CODE_REQUIRED', 'Vui lòng nhập mã TOTP hoặc mã khôi phục.');
        return;
      }

      await clearFailedLoginAttempts(ip, `mfa:${challenge.email}`);
      const staffUserId = account.userId || account.code;
      const { token } = signSessionToken({
        userId: staffUserId,
        authKind: 'staff',
        email: account.email,
        name: account.name,
        role: account.role,
        platform: challenge.platform,
        provider: 'password',
        tokenVersion: account.tokenVersion ?? 1,
        rememberMe: challenge.rememberMe,
        mfaVerified: true,
        mfaMethod: method,
      });
      const mongoResult = await upsertUnifiedUserInMongo({
        userId: staffUserId,
        accountType: 'staff',
        name: account.name,
        email: account.email,
        role: account.role,
        provider: 'password',
        platform: challenge.platform,
      });

      setSessionCookie(req, res, token, challenge.rememberMe);
      await recordAuditEvent(req, {
        eventType: 'mfa_challenge_success',
        actorEmail: account.email,
        actorId: staffUserId,
        outcome: 'success',
        detail: { method, platform: challenge.platform },
      });

      res.json({
        user: {
          userId: staffUserId,
          name: account.name,
          email: account.email,
          role: account.role,
          provider: 'password',
          platform: challenge.platform,
          mfaEnabled: true,
          mfaVerified: true,
          mustChangePassword: Boolean(account.mustChangePassword),
        },
        token,
        platform: challenge.platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: mongoResult.message,
      });
    }),
  );

  // 2c. Session Verification & Logout (AUTH-01 & AUTH-03)
  app.get(
    '/api/auth/me',
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const cookies = parseCookies(req);
      const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
      if (!bearerToken && !cookieToken) {
        res.json({
          authenticated: false,
          user: null,
          storageEngine: 'mongodb',
        });
        return;
      }
      requireSession(req, res, next);
    },
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      res.json({
        authenticated: true,
        user: {
          userId: claims.userId,
          name: claims.name,
          email: claims.email,
          role: claims.role,
          provider: claims.provider,
          platform: claims.platform,
          mfaEnabled: Boolean(req.staffAccount?.mfaEnabled),
          mfaVerified: Boolean(claims.mfaVerified),
          mustChangePassword: Boolean(req.staffAccount?.mustChangePassword),
        },
        storageEngine: 'mongodb',
      });
    }),
  );

  app.post(
    '/api/auth/logout',
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const cookies = parseCookies(req);
      const token = bearerToken || cookies[SESSION_COOKIE_NAME] || '';
      if (token) {
        const claims = verifySessionToken(token);
        if (claims) {
          await revokeSessionJti(claims.jti, claims.exp);
          await recordAuditEvent(req, {
            eventType: 'logout',
            actorEmail: claims.email,
            actorId: claims.userId,
            outcome: 'success',
          });
        }
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    }),
  );

  // 2c-ii. Staff Self-Service Password Change (rotates one-time temporary password to personal strong password)
  app.post(
    '/api/auth/change-password',
    authRateLimiter,
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const existing = req.staffAccount;
      if (claims.authKind !== 'staff' || !existing) {
        sendApiError(
          req,
          res,
          403,
          'STAFF_ONLY',
          'Chỉ tài khoản nhân sự/quản trị nội bộ mới sử dụng chức năng tự đổi mật khẩu này.',
        );
        return;
      }

      const envPasscode = getEnvAdminPasscode();
      if (envPasscode && claims.email === adminDefaultEmail) {
        sendApiError(
          req,
          res,
          400,
          'ENV_ADMIN_PASSCODE_MANAGED',
          'Mật khẩu Admin gốc đang được cấu hình qua biến môi trường hệ thống (ADMIN_PASSCODE).',
        );
        return;
      }

      const body = req.body as Record<string, unknown>;
      const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      const confirmPassword =
        typeof body?.confirmPassword === 'string' ? body.confirmPassword : undefined;

      if (!currentPassword || currentPassword.length < 6) {
        sendApiError(
          req,
          res,
          400,
          'CURRENT_PASSWORD_REQUIRED',
          'Vui lòng nhập mật khẩu hiện tại.',
        );
        return;
      }

      if (!verifyPasswordHash(currentPassword, existing.salt, existing.passwordHash)) {
        await recordAuditEvent(req, {
          eventType: 'staff_password_change',
          actorEmail: claims.email,
          actorId: claims.userId,
          outcome: 'failure',
          detail: { reason: 'invalid_current_password' },
        });
        sendApiError(
          req,
          res,
          401,
          'INVALID_CURRENT_PASSWORD',
          'Mật khẩu hiện tại không chính xác.',
        );
        return;
      }

      const strengthCheck = validateStaffCredentialStrength(newPassword, {
        birthDate: existing.birthDate,
        email: claims.email,
      });
      if (!strengthCheck.valid) {
        sendApiError(
          req,
          res,
          400,
          strengthCheck.code || 'WEAK_PASSWORD',
          strengthCheck.error || 'Mật khẩu mới chưa đủ mạnh hoặc không được dùng ngày sinh.',
        );
        return;
      }

      if (newPassword === currentPassword) {
        sendApiError(
          req,
          res,
          400,
          'SAME_PASSWORD',
          'Mật khẩu mới phải khác mật khẩu hiện tại.',
        );
        return;
      }

      if (confirmPassword !== undefined && confirmPassword !== newPassword) {
        sendApiError(
          req,
          res,
          400,
          'PASSWORD_CONFIRM_MISMATCH',
          'Xác nhận mật khẩu mới chưa khớp.',
        );
        return;
      }

      await requireMongoDb();
      const { salt, passwordHash } = hashPasswordWithSalt(newPassword);
      const nowIso = new Date().toISOString();
      const nextTokenVersion = (existing.tokenVersion ?? 1) + 1;
      const updatedDoc: StaffAccountDoc = {
        ...existing,
        userId: existing.userId || existing.code,
        salt,
        passwordHash,
        tokenVersion: nextTokenVersion,
        mustChangePassword: false,
        inviteTokenHash: null,
        inviteExpiresAt: null,
        inviteStatus:
          existing.inviteStatus === 'pending' ? 'accepted' : (existing.inviteStatus ?? null),
        legacyDobCredentialFlag: false,
        passwordChangedAt: nowIso,
        updatedAt: nowIso,
      };
      await saveStaffAccountToStore(updatedDoc);

      const { token } = signSessionToken({
        userId: claims.userId,
        authKind: 'staff',
        email: claims.email,
        name: updatedDoc.name,
        role: updatedDoc.role,
        platform: claims.platform,
        provider: claims.provider,
        tokenVersion: nextTokenVersion,
        rememberMe: claims.rememberMe,
        mfaVerified: claims.mfaVerified,
        mfaMethod: claims.mfaMethod ?? null,
      });
      setSessionCookie(req, res, token, claims.rememberMe);

      await recordAuditEvent(req, {
        eventType: 'staff_password_change',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail: claims.email,
        resourceType: 'staff_account',
        resourceId: updatedDoc.userId || updatedDoc.code,
        outcome: 'success',
        detail: { tokenVersion: nextTokenVersion },
      });

      res.json({
        ok: true,
        token,
        passwordChangedAt: nowIso,
        user: {
          userId: claims.userId,
          name: updatedDoc.name,
          email: claims.email,
          role: updatedDoc.role,
          provider: claims.provider,
          platform: claims.platform,
          mfaEnabled: Boolean(updatedDoc.mfaEnabled),
          mfaVerified: Boolean(claims.mfaVerified),
          mustChangePassword: false,
        },
        message: 'Đã đổi mật khẩu thành công. Bạn có thể dùng mật khẩu mới cho các lần đăng nhập tiếp theo.',
      });
    }),
  );

  // 2c-iii. Single-Use Time-Limited Staff Invite Activation
  app.post(
    '/api/auth/accept-invite',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const ip = getRequestIp(req);
      const body = req.body as Record<string, unknown>;
      const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const rawInviteToken =
        typeof body?.inviteToken === 'string' ? body.inviteToken.trim() : '';
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      const confirmPassword =
        typeof body?.confirmPassword === 'string' ? body.confirmPassword : undefined;
      const rawPlatform = typeof body?.platform === 'string' ? body.platform.trim() : 'website';
      const rememberMe = body?.rememberMe !== false;

      if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 160) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Vui lòng nhập email tài khoản hợp lệ.');
        return;
      }

      const lockout = await checkLoginLockout(ip, `invite:${rawEmail}`);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retryAfterSec));
        sendApiError(
          req,
          res,
          429,
          'RATE_LIMITED',
          `Thử kích hoạt mã mời sai quá nhiều lần. Vui lòng thử lại sau ${lockout.retryAfterSec} giây.`,
        );
        return;
      }

      if (!rawInviteToken || rawInviteToken.length < 16) {
        sendApiError(req, res, 400, 'INVALID_INVITE_TOKEN', 'Mã mời kích hoạt không hợp lệ.');
        return;
      }
      if (!VALID_PLATFORMS.has(rawPlatform)) {
        sendApiError(req, res, 400, 'INVALID_PLATFORM', 'Invalid client platform.');
        return;
      }

      await requireMongoDb();
      const account = await findStaffAccountByEmail(rawEmail);
      if (!account) {
        await recordFailedLoginAttempt(ip, `invite:${rawEmail}`);
        sendApiError(
          req,
          res,
          401,
          'INVALID_INVITE_TOKEN',
          'Email hoặc mã mời kích hoạt không hợp lệ.',
        );
        return;
      }
      if (account.status !== 'active') {
        sendApiError(req, res, 403, 'ACCOUNT_DISABLED', 'Tài khoản này đang bị tạm khóa.');
        return;
      }
      if (account.inviteStatus !== 'pending' || !account.inviteTokenHash) {
        await recordFailedLoginAttempt(ip, `invite:${rawEmail}`);
        sendApiError(
          req,
          res,
          401,
          'INVITE_REVOKED_OR_USED',
          'Mã mời đã được sử dụng hoặc đã bị Admin thu hồi. Vui lòng yêu cầu cấp lại.',
        );
        return;
      }
      if (!account.inviteExpiresAt || Date.now() > Date.parse(account.inviteExpiresAt)) {
        sendApiError(
          req,
          res,
          410,
          'INVITE_EXPIRED',
          'Mã mời kích hoạt đã hết hạn. Vui lòng liên hệ Quản trị viên (AD) để cấp lại.',
        );
        return;
      }

      const candidateHash = hashInviteToken(rawInviteToken);
      const aBuf = Buffer.from(candidateHash, 'utf8');
      const bBuf = Buffer.from(account.inviteTokenHash, 'utf8');
      if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
        await recordFailedLoginAttempt(ip, `invite:${rawEmail}`);
        await recordAuditEvent(req, {
          eventType: 'staff_invite_accept',
          targetEmail: rawEmail,
          outcome: 'failure',
          detail: { reason: 'token_mismatch' },
        });
        sendApiError(req, res, 401, 'INVALID_INVITE_TOKEN', 'Mã mời kích hoạt không chính xác.');
        return;
      }

      const strengthCheck = validateStaffCredentialStrength(newPassword, {
        birthDate: account.birthDate,
        email: account.email,
      });
      if (!strengthCheck.valid) {
        sendApiError(
          req,
          res,
          400,
          strengthCheck.code || 'WEAK_PASSWORD',
          strengthCheck.error || 'Mật khẩu mới không đạt yêu cầu bảo mật.',
        );
        return;
      }
      if (confirmPassword !== undefined && confirmPassword !== newPassword) {
        sendApiError(
          req,
          res,
          400,
          'PASSWORD_CONFIRM_MISMATCH',
          'Xác nhận mật khẩu mới chưa khớp.',
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const { salt, passwordHash } = hashPasswordWithSalt(newPassword);
      const nextTokenVersion = (account.tokenVersion ?? 1) + 1;
      const updatedDoc: StaffAccountDoc = {
        ...account,
        userId: account.userId || account.code,
        salt,
        passwordHash,
        tokenVersion: nextTokenVersion,
        mustChangePassword: false,
        inviteTokenHash: null,
        inviteExpiresAt: null,
        inviteStatus: 'accepted',
        legacyDobCredentialFlag: false,
        passwordChangedAt: nowIso,
        updatedAt: nowIso,
      };
      await saveStaffAccountToStore(updatedDoc);
      await clearFailedLoginAttempts(ip, `invite:${rawEmail}`);

      const platform = rawPlatform as 'website' | 'mobile';
      const staffUserId = updatedDoc.userId || updatedDoc.code;

      if (updatedDoc.mfaEnabled && updatedDoc.mfaSecretEnc) {
        const challengeToken = signMfaChallengeToken({
          userId: staffUserId,
          email: updatedDoc.email,
          name: updatedDoc.name,
          role: updatedDoc.role,
          platform,
          tokenVersion: nextTokenVersion,
          rememberMe,
        });
        await recordAuditEvent(req, {
          eventType: 'staff_invite_accept',
          actorEmail: updatedDoc.email,
          actorId: staffUserId,
          targetEmail: updatedDoc.email,
          outcome: 'success',
          detail: { mfaRequired: true },
        });
        res.json({
          ok: true,
          mfaRequired: true,
          challengeToken,
          user: {
            userId: staffUserId,
            name: updatedDoc.name,
            email: updatedDoc.email,
            role: updatedDoc.role,
            provider: 'password',
            platform,
            mfaEnabled: true,
            mfaVerified: false,
            mustChangePassword: false,
          },
          platform,
          message: 'Đã kích hoạt tài khoản và đặt mật khẩu mới. Vui lòng hoàn tất xác thực TOTP MFA.',
        });
        return;
      }

      const { token } = signSessionToken({
        userId: staffUserId,
        authKind: 'staff',
        email: updatedDoc.email,
        name: updatedDoc.name,
        role: updatedDoc.role,
        platform,
        provider: 'password',
        tokenVersion: nextTokenVersion,
        rememberMe,
        mfaVerified: false,
      });
      await upsertUnifiedUserInMongo({
        userId: staffUserId,
        accountType: 'staff',
        name: updatedDoc.name,
        email: updatedDoc.email,
        role: updatedDoc.role,
        provider: 'password',
        platform,
      });
      setSessionCookie(req, res, token, rememberMe);

      await recordAuditEvent(req, {
        eventType: 'staff_invite_accept',
        actorEmail: updatedDoc.email,
        actorId: staffUserId,
        targetEmail: updatedDoc.email,
        resourceType: 'staff_account',
        resourceId: staffUserId,
        outcome: 'success',
        detail: { tokenVersion: nextTokenVersion },
      });

      res.json({
        ok: true,
        mfaRequired: false,
        user: {
          userId: staffUserId,
          name: updatedDoc.name,
          email: updatedDoc.email,
          role: updatedDoc.role,
          provider: 'password',
          platform,
          mfaEnabled: false,
          mfaVerified: false,
          mustChangePassword: false,
        },
        token,
        platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: 'Đã kích hoạt tài khoản thành công với mật khẩu cá nhân mới.',
      });
    }),
  );

  // 2d. Admin-Only Staff Account Provisioning Endpoints (MFA-gated & Last-Admin protected)
  app.get(
    '/api/admin/staff-accounts',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (_req: AuthedRequest, res: Response) => {
      const docs = await listStaffAccountsFromStore();
      res.json({ accounts: docs.map(toPublicStaffAccount) });
    }),
  );

  app.post(
    '/api/admin/staff-accounts',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const body = req.body as Record<string, unknown>;
      const rawName = typeof body?.name === 'string' ? body.name.trim() : '';
      const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const rawBirthDate = typeof body?.birthDate === 'string' ? body.birthDate.trim() : '';
      const suppliedTempPassword =
        typeof body?.temporaryPassword === 'string' && body.temporaryPassword.trim()
          ? body.temporaryPassword.trim()
          : typeof body?.password === 'string' && body.password.trim()
            ? body.password.trim()
            : '';
      const rawRole = typeof body?.role === 'string' ? body.role.trim().toUpperCase() : '';
      const rawCreatedDate =
        typeof body?.createdDate === 'string' ? body.createdDate.trim() : '';
      const departmentId =
        typeof body?.departmentId === 'string' && body.departmentId.trim()
          ? body.departmentId.trim().slice(0, 64)
          : null;
      const managerId =
        typeof body?.managerId === 'string' && body.managerId.trim()
          ? body.managerId.trim().slice(0, 64)
          : null;
      const position =
        typeof body?.position === 'string' && body.position.trim()
          ? body.position.trim().slice(0, 80)
          : null;

      if (rawName.length < 2 || rawName.length > 100) {
        sendApiError(req, res, 400, 'INVALID_NAME', 'Họ tên nhân viên phải từ 2 đến 100 ký tự.');
        return;
      }
      if (!VALID_STAFF_ROLES.has(rawRole)) {
        sendApiError(
          req,
          res,
          400,
          'INVALID_STAFF_ROLE',
          'Chỉ được cấp tài khoản cho các vai trò nghiệp vụ (AD, ACC, CS, KT, HR).',
        );
        return;
      }
      if (rawCreatedDate && !isValidDateInputServer(rawCreatedDate)) {
        sendApiError(req, res, 400, 'INVALID_DATE', 'Ngày tạo tài khoản không hợp lệ.');
        return;
      }

      const expectedBaseEmail = buildConstrainedStaffEmailServer(rawName, rawRole);
      if (!expectedBaseEmail) {
        sendApiError(
          req,
          res,
          400,
          'INVALID_NAME_SLUG',
          'Tên cuối của nhân viên phải chứa chữ cái hoặc số hợp lệ để tạo email.',
        );
        return;
      }
      if (
        !EMAIL_REGEX.test(rawEmail) ||
        rawEmail.length > 160 ||
        !isMatchingConstrainedStaffEmail(rawEmail, rawName, rawRole)
      ) {
        sendApiError(
          req,
          res,
          400,
          'INVALID_CONSTRAINED_EMAIL',
          `Email đăng nhập phải theo đúng định dạng ${expectedBaseEmail} (hoặc thêm số thứ tự nếu trùng tên).`,
        );
        return;
      }

      let temporaryPassword = '';
      if (suppliedTempPassword) {
        const pwCheck = validateStaffCredentialStrength(suppliedTempPassword, {
          birthDate: rawBirthDate,
          email: rawEmail,
        });
        if (!pwCheck.valid) {
          sendApiError(
            req,
            res,
            400,
            pwCheck.code || 'WEAK_PASSWORD',
            pwCheck.error || 'Mật khẩu tạm không đạt yêu cầu bảo mật hoặc bị cấm dùng ngày sinh.',
          );
          return;
        }
        temporaryPassword = suppliedTempPassword;
      } else {
        temporaryPassword = generateTemporaryStaffPassword(14);
      }

      await requireMongoDb();
      const existing = await findStaffAccountByEmail(rawEmail);
      if (existing) {
        sendApiError(req, res, 409, 'EMAIL_EXISTS', `Email ${rawEmail} đã được cấp tài khoản trước đó.`);
        return;
      }

      const userId = generateStableUserId('STF');
      const shortCodeSuffix = userId.slice(-4);
      const { salt, passwordHash } = hashPasswordWithSalt(temporaryPassword);
      const { inviteToken, inviteTokenHash, inviteExpiresAt } = generateStaffInviteCredential();
      const nowIso = new Date().toISOString();
      const createdAtIso = rawCreatedDate
        ? rawCreatedDate === nowIso.slice(0, 10)
          ? nowIso
          : `${rawCreatedDate}T09:00:00.000Z`
        : nowIso;

      const newDoc: StaffAccountDoc = {
        userId,
        code: `${rawRole}-${shortCodeSuffix}`,
        name: rawName,
        email: rawEmail,
        role: rawRole,
        birthDate: null,
        salt,
        passwordHash,
        status: 'active',
        tokenVersion: 1,
        mustChangePassword: true,
        passwordChangedAt: null,
        inviteTokenHash,
        inviteExpiresAt,
        inviteStatus: 'pending',
        inviteCreatedAt: nowIso,
        legacyDobCredentialFlag: false,
        departmentId,
        managerId,
        position,
        mfaEnabled: false,
        createdAt: createdAtIso,
        updatedAt: nowIso,
        createdByEmail: claims.email,
      };

      await saveStaffAccountToStore(newDoc);
      await recordAuditEvent(req, {
        eventType: 'staff_provision',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail: rawEmail,
        resourceType: 'staff_account',
        resourceId: userId,
        outcome: 'success',
        detail: { role: rawRole, mustChangePassword: true, inviteExpiresAt },
      });
      res.status(201).json({
        account: toPublicStaffAccount(newDoc),
        onboardingCredential: {
          temporaryPassword,
          inviteToken,
          expiresAt: inviteExpiresAt,
          mustChangePassword: true,
          singleUse: true,
        },
        persistedInMongo: true,
        message: `Đã cấp tài khoản ${newDoc.code} (${rawRole}) cho ${rawEmail}. Mật khẩu tạm & mã mời 1 lần hết hạn lúc ${inviteExpiresAt}.`,
      });
    }),
  );

  app.patch(
    '/api/admin/staff-accounts/:email',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
      if (!EMAIL_REGEX.test(targetEmail)) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Email tài khoản không hợp lệ.');
        return;
      }

      const { db } = await requireMongoDb();
      const body = req.body as Record<string, unknown>;
      const suppliedTempPassword =
        typeof body?.temporaryPassword === 'string' && body.temporaryPassword.trim()
          ? body.temporaryPassword.trim()
          : typeof body?.password === 'string' && body.password.trim()
            ? body.password.trim()
            : '';
      const requestAutoReset = body?.resetPassword === true;

      const mutationResult = await runWithAdminMutationMutex(async () => {
        const existing = await findStaffAccountByEmail(targetEmail);
        if (!existing) {
          return { kind: 'not_found' as const };
        }

        let issuedTempPassword: string | null = null;
        if (suppliedTempPassword) {
          const pwCheck = validateStaffCredentialStrength(suppliedTempPassword, {
            birthDate: existing.birthDate,
            email: targetEmail,
          });
          if (!pwCheck.valid) {
            return {
              kind: 'invalid_password' as const,
              code: pwCheck.code || 'WEAK_PASSWORD',
              message:
                pwCheck.error ||
                'Mật khẩu cấp lại không đạt yêu cầu bảo mật hoặc bị cấm dùng ngày sinh.',
            };
          }
          issuedTempPassword = suppliedTempPassword;
        } else if (requestAutoReset) {
          issuedTempPassword = generateTemporaryStaffPassword(14);
        }

        const nextRole =
          typeof body?.role === 'string' && VALID_STAFF_ROLES.has(body.role.trim().toUpperCase())
            ? body.role.trim().toUpperCase()
            : existing.role;
        const nextStatus =
          body?.status === 'active' || body?.status === 'disabled' ? body.status : existing.status;

        if (targetEmail === claims.email && nextStatus === 'disabled') {
          return { kind: 'self_disable' as const };
        }

        const wasActiveAdmin = existing.role === 'AD' && existing.status === 'active';
        const willBeActiveAdmin = nextRole === 'AD' && nextStatus === 'active';
        if (wasActiveAdmin && !willBeActiveAdmin) {
          const otherActiveAdmins = await countActiveAdminsInDb(db, targetEmail);
          if (otherActiveAdmins < 1) {
            return { kind: 'last_admin' as const };
          }
        }

        const nowIso = new Date().toISOString();
        const creds = issuedTempPassword
          ? hashPasswordWithSalt(issuedTempPassword)
          : { salt: existing.salt, passwordHash: existing.passwordHash };

        const inviteCredential = issuedTempPassword ? generateStaffInviteCredential() : null;
        const shouldBumpVersion =
          nextRole !== existing.role || nextStatus !== existing.status || Boolean(issuedTempPassword);

        const updatedDoc: StaffAccountDoc = {
          ...existing,
          userId: existing.userId || existing.code,
          role: nextRole,
          status: nextStatus,
          salt: creds.salt,
          passwordHash: creds.passwordHash,
          mustChangePassword: issuedTempPassword ? true : existing.mustChangePassword,
          inviteTokenHash: inviteCredential
            ? inviteCredential.inviteTokenHash
            : (existing.inviteTokenHash ?? null),
          inviteExpiresAt: inviteCredential
            ? inviteCredential.inviteExpiresAt
            : (existing.inviteExpiresAt ?? null),
          inviteStatus: inviteCredential ? 'pending' : (existing.inviteStatus ?? null),
          inviteCreatedAt: inviteCredential ? nowIso : (existing.inviteCreatedAt ?? null),
          legacyDobCredentialFlag: issuedTempPassword ? false : existing.legacyDobCredentialFlag,
          tokenVersion: (existing.tokenVersion ?? 1) + (shouldBumpVersion ? 1 : 0),
          updatedAt: nowIso,
        };

        await saveStaffAccountToStore(updatedDoc);
        return {
          kind: 'updated' as const,
          updatedDoc,
          nextRole,
          nextStatus,
          issuedTempPassword,
          inviteCredential,
        };
      });

      if (mutationResult.kind === 'not_found') {
        sendApiError(req, res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy tài khoản cần cập nhật.');
        return;
      }
      if (mutationResult.kind === 'invalid_password') {
        sendApiError(req, res, 400, mutationResult.code, mutationResult.message);
        return;
      }
      if (mutationResult.kind === 'self_disable') {
        sendApiError(
          req,
          res,
          400,
          'SELF_DISABLE_FORBIDDEN',
          'Không thể tự khóa tài khoản Admin đang đăng nhập.',
        );
        return;
      }
      if (mutationResult.kind === 'last_admin') {
        await recordAuditEvent(req, {
          eventType: 'staff_update',
          actorEmail: claims.email,
          targetEmail,
          outcome: 'blocked',
          detail: { reason: 'last_active_admin_protected' },
        });
        sendApiError(
          req,
          res,
          409,
          'LAST_ACTIVE_ADMIN_PROTECTED',
          'Không thể khóa hoặc hạ quyền Quản trị viên (AD) đang hoạt động cuối cùng trong hệ thống.',
        );
        return;
      }

      const { updatedDoc, nextRole, nextStatus, issuedTempPassword, inviteCredential } = mutationResult;
      await recordAuditEvent(req, {
        eventType: 'staff_update',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail: updatedDoc.email,
        resourceType: 'staff_account',
        resourceId: updatedDoc.userId || updatedDoc.code,
        outcome: 'success',
        detail: {
          nextRole,
          nextStatus,
          passwordReset: Boolean(issuedTempPassword),
          tokenVersion: updatedDoc.tokenVersion,
        },
      });
      res.json({
        account: toPublicStaffAccount(updatedDoc),
        ...(issuedTempPassword && inviteCredential
          ? {
              onboardingCredential: {
                temporaryPassword: issuedTempPassword,
                inviteToken: inviteCredential.inviteToken,
                expiresAt: inviteCredential.inviteExpiresAt,
                mustChangePassword: true,
                singleUse: true,
              },
            }
          : {}),
        persistedInMongo: true,
        message: `Đã cập nhật tài khoản ${updatedDoc.email} (${updatedDoc.role}).`,
      });
    }),
  );

  app.post(
    '/api/admin/staff-accounts/:email/reissue-invite',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
      if (!EMAIL_REGEX.test(targetEmail)) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Email tài khoản không hợp lệ.');
        return;
      }
      const existing = await findStaffAccountByEmail(targetEmail);
      if (!existing) {
        sendApiError(req, res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy tài khoản nhân sự.');
        return;
      }
      if (existing.status !== 'active') {
        sendApiError(
          req,
          res,
          400,
          'ACCOUNT_DISABLED',
          'Không thể cấp lại lời mời cho tài khoản đang bị vô hiệu hóa.',
        );
        return;
      }

      const temporaryPassword = generateTemporaryStaffPassword(14);
      const { salt, passwordHash } = hashPasswordWithSalt(temporaryPassword);
      const { inviteToken, inviteTokenHash, inviteExpiresAt } = generateStaffInviteCredential();
      const nowIso = new Date().toISOString();
      const nextTokenVersion = (existing.tokenVersion ?? 1) + 1;

      const updatedDoc: StaffAccountDoc = {
        ...existing,
        userId: existing.userId || existing.code,
        salt,
        passwordHash,
        tokenVersion: nextTokenVersion,
        mustChangePassword: true,
        inviteTokenHash,
        inviteExpiresAt,
        inviteStatus: 'pending',
        inviteCreatedAt: nowIso,
        legacyDobCredentialFlag: false,
        updatedAt: nowIso,
      };
      await saveStaffAccountToStore(updatedDoc);
      await recordAuditEvent(req, {
        eventType: 'staff_invite_reissued',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail,
        resourceType: 'staff_account',
        resourceId: updatedDoc.userId || updatedDoc.code,
        outcome: 'success',
        detail: { inviteExpiresAt, tokenVersion: nextTokenVersion },
      });

      res.json({
        account: toPublicStaffAccount(updatedDoc),
        onboardingCredential: {
          temporaryPassword,
          inviteToken,
          expiresAt: inviteExpiresAt,
          mustChangePassword: true,
          singleUse: true,
        },
        message: `Đã cấp lại mật khẩu tạm & mã mời 1 lần cho ${targetEmail} (hết hạn ${inviteExpiresAt}).`,
      });
    }),
  );

  app.post(
    '/api/admin/staff-accounts/:email/revoke-invite',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
      const existing = await findStaffAccountByEmail(targetEmail);
      if (!existing) {
        sendApiError(req, res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy tài khoản nhân sự.');
        return;
      }

      const nowIso = new Date().toISOString();
      const nextTokenVersion = (existing.tokenVersion ?? 1) + 1;
      const updatedDoc: StaffAccountDoc = {
        ...existing,
        userId: existing.userId || existing.code,
        inviteTokenHash: null,
        inviteExpiresAt: null,
        inviteStatus: 'revoked',
        tokenVersion: nextTokenVersion,
        updatedAt: nowIso,
      };
      await saveStaffAccountToStore(updatedDoc);
      await recordAuditEvent(req, {
        eventType: 'staff_invite_revoked',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail,
        resourceType: 'staff_account',
        resourceId: updatedDoc.userId || updatedDoc.code,
        outcome: 'success',
        detail: { tokenVersion: nextTokenVersion },
      });

      res.json({
        account: toPublicStaffAccount(updatedDoc),
        message: `Đã thu hồi mã mời kích hoạt và phiên cũ của ${targetEmail}.`,
      });
    }),
  );

  app.post(
    '/api/admin/staff-accounts/:email/mfa-reset',
    requireSession,
    requireAdminSession,
    requireStaffMfaVerified,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
      const existing = await findStaffAccountByEmail(targetEmail);
      if (!existing) {
        sendApiError(req, res, 404, 'STAFF_NOT_FOUND', 'Không tìm thấy tài khoản nhân sự.');
        return;
      }

      const updatedDoc: StaffAccountDoc = {
        ...existing,
        mfaEnabled: false,
        mfaSecretEnc: null,
        mfaPendingSecretEnc: null,
        mfaEnrolledAt: null,
        mfaRecoveryHashes: [],
        lastTotpStep: undefined,
        tokenVersion: (existing.tokenVersion ?? 1) + 1,
        updatedAt: new Date().toISOString(),
      };
      await saveStaffAccountToStore(updatedDoc);
      await recordAuditEvent(req, {
        eventType: 'admin_mfa_reset',
        actorEmail: claims.email,
        actorId: claims.userId,
        targetEmail,
        outcome: 'success',
      });
      res.json({
        account: toPublicStaffAccount(updatedDoc),
        message: `Đã đặt lại MFA và thu hồi phiên cũ cho ${targetEmail}.`,
      });
    }),
  );

  // 2e. Verified Customer Google ID Token Session Exchange (SEC-01 & F08 identity isolation)
  app.post(
    '/api/auth/session',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const rawProvider = typeof body?.provider === 'string' ? body.provider.trim() : '';
      const rawPlatform = typeof body?.platform === 'string' ? body.platform.trim() : 'website';
      const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
      const rememberMe = body?.rememberMe !== false;

      if (rawProvider !== 'google') {
        sendApiError(
          req,
          res,
          403,
          'GOOGLE_PROVIDER_REQUIRED',
          'Google ID Token là bắt buộc cho /api/auth/session. GitHub sử dụng /api/auth/github/exchange và nhân sự sử dụng /api/auth/staff-login.',
        );
        return;
      }
      if (!idToken) {
        sendApiError(req, res, 401, 'MISSING_ID_TOKEN', 'Thiếu Firebase ID Token hợp lệ từ Google.');
        return;
      }
      if (!VALID_PLATFORMS.has(rawPlatform)) {
        sendApiError(req, res, 400, 'INVALID_PLATFORM', 'Invalid client platform.');
        return;
      }

      let verified: VerifiedGoogleIdentity;
      try {
        verified = await verifyGoogleIdTokenFn(idToken);
      } catch {
        await recordAuditEvent(req, {
          eventType: 'google_session',
          outcome: 'blocked',
          detail: { reason: 'invalid_id_token' },
        });
        sendApiError(
          req,
          res,
          401,
          'INVALID_ID_TOKEN',
          'Firebase ID Token không hợp lệ, hết hạn hoặc email chưa xác minh.',
        );
        return;
      }

      if (!verified.emailVerified || !EMAIL_REGEX.test(verified.email)) {
        sendApiError(req, res, 401, 'UNVERIFIED_EMAIL', 'Tài khoản Google chưa xác minh địa chỉ email.');
        return;
      }

      const { db } = await requireMongoDb();
      const normalizedEmail = verified.email.trim().toLowerCase().slice(0, 160);
      const staffCollision = await db
        .collection<StaffAccountDoc>('staff_accounts')
        .findOne({ email: normalizedEmail });
      if (staffCollision) {
        await recordAuditEvent(req, {
          eventType: 'oauth_staff_email_collision',
          actorEmail: normalizedEmail,
          outcome: 'success',
          detail: {
            provider: 'google',
            enforcedRole: 'KH',
            isolatedFromStaffRole: staffCollision.role,
          },
        });
      }

      const platform = rawPlatform as 'website' | 'mobile';
      const customerRole = 'KH';

      const mongoResult = await upsertUnifiedUserInMongo({
        accountType: 'customer',
        name: verified.name.slice(0, 100),
        email: normalizedEmail,
        role: customerRole,
        provider: 'google',
        firebaseUid: verified.uid,
        platform,
      });

      if (mongoResult.status === 'disabled') {
        sendApiError(req, res, 403, 'ACCOUNT_DISABLED', 'Tài khoản khách hàng này đang bị khóa.');
        return;
      }

      const { token } = signSessionToken({
        userId: mongoResult.userId,
        authKind: 'customer',
        email: normalizedEmail,
        name: verified.name.slice(0, 100),
        role: customerRole,
        platform,
        provider: 'google',
        tokenVersion: mongoResult.tokenVersion,
        rememberMe,
        mfaVerified: false,
      });

      setSessionCookie(req, res, token, rememberMe);
      await recordAuditEvent(req, {
        eventType: 'google_session',
        actorEmail: normalizedEmail,
        actorId: mongoResult.userId,
        outcome: 'success',
        detail: { platform },
      });

      res.json({
        user: {
          userId: mongoResult.userId,
          name: verified.name.slice(0, 100),
          email: normalizedEmail,
          role: customerRole,
          provider: 'google',
          platform,
        },
        token,
        platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: mongoResult.message,
      });
    }),
  );

  // 3. Unified Dashboard State, Records, Settings, Notifications, Schedule (DB-01, DB-02, D4, D5)
  app.get(
    '/api/dashboard/state',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const { db } = await requireMongoDb();
      const accountType = claims.authKind === 'customer' ? 'customer' : 'staff';

      const [profile, records, settingsDoc, notifDoc, scheduleDoc] = await Promise.all([
        db.collection('users').findOne({ email: claims.email, accountType }),
        db
          .collection('role_records')
          .find({ ownerEmail: claims.email, ownerRole: claims.role })
          .sort({ updatedAt: -1 })
          .limit(100)
          .toArray(),
        db.collection('user_settings').findOne({ email: claims.email }),
        db.collection('notification_states').findOne({ email: claims.email }),
        db.collection('schedule_states').findOne({ email: claims.email, role: claims.role }),
      ]);

      res.json({
        configured: true,
        dbConnected: true,
        storageEngine: 'mongodb',
        profile,
        records,
        settings: settingsDoc
          ? {
              displayName: settingsDoc.displayName ?? claims.name,
              emailAlerts: Boolean(settingsDoc.emailAlerts ?? true),
              preferredLang: settingsDoc.preferredLang === 'ENG' ? 'ENG' : 'VN',
            }
          : null,
        notificationsReadIds: Array.isArray(notifDoc?.readIds) ? notifDoc.readIds : [],
        completedScheduleIds: Array.isArray(scheduleDoc?.completedIds) ? scheduleDoc.completedIds : [],
      });
    }),
  );

  app.post(
    '/api/users/records',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const body = req.body as Record<string, unknown>;

      if (body?.isSample === true) {
        sendApiError(req, res, 400, 'SAMPLE_WRITE_FORBIDDEN', 'Không được ghi dữ liệu mẫu (Sample) vào cơ sở dữ liệu thực.');
        return;
      }
      const forbiddenCreateKeys = ['ownerEmail', 'ownerRole', 'verifiedBy', 'approvedBy', 'role', 'createdAt', 'updatedAt'];
      const foundForbidden = forbiddenCreateKeys.filter((k) => k in body);
      if (foundForbidden.length > 0) {
        sendApiError(
          req,
          res,
          422,
          'FORBIDDEN_FIELDS',
          `Không được phép tự đặt các trường hệ thống: ${foundForbidden.join(', ')}.`,
          { forbiddenFields: foundForbidden },
        );
        return;
      }
      if ('assignedRole' in body && claims.role !== 'AD') {
        sendApiError(req, res, 403, 'FORBIDDEN_ASSIGNED_ROLE', 'Chỉ Admin mới được phép chỉ định assignedRole.');
        return;
      }

      const recordId = typeof body?.recordId === 'string' ? body.recordId.trim().slice(0, 64) : '';
      const moduleId = typeof body?.moduleId === 'string' ? body.moduleId.trim().slice(0, 40) : '';
      const code = typeof body?.code === 'string' ? body.code.trim().slice(0, 24) : '';
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
      const subtitle = typeof body?.subtitle === 'string' ? body.subtitle.trim().slice(0, 300) : '';
      const metricValue =
        typeof body?.metricValue === 'string' ? body.metricValue.trim().slice(0, 64) : 'Active';
      const actionLabel =
        typeof body?.actionLabel === 'string' ? body.actionLabel.trim().slice(0, 40) : 'Process';
      const completedLabel =
        typeof body?.completedLabel === 'string'
          ? body.completedLabel.trim().slice(0, 40)
          : 'Completed';
      const status = typeof body?.status === 'string' ? body.status.trim() : 'pending';
      const assignedRole =
        claims.role === 'AD' && typeof body?.assignedRole === 'string' && VALID_ROLES.has(body.assignedRole)
          ? body.assignedRole
          : undefined;

      if (recordId.startsWith('sample-')) {
        sendApiError(req, res, 400, 'SAMPLE_WRITE_FORBIDDEN', 'Mã bản ghi mẫu (sample-*) không thể ghi vào DB thực.');
        return;
      }
      if (
        !recordId ||
        !/^[a-z0-9_-]{2,40}$/i.test(moduleId) ||
        moduleId === 'all' ||
        moduleId === 'sample' ||
        !title ||
        !VALID_RECORD_STATUSES.has(status)
      ) {
        sendApiError(req, res, 400, 'INVALID_RECORD_PAYLOAD', 'Dữ liệu bản ghi không hợp lệ.');
        return;
      }

      const { db } = await requireMongoDb();
      const now = new Date();
      const recordDoc = {
        ownerEmail: claims.email,
        ownerRole: claims.role,
        ownerUserId: claims.userId,
        recordId,
        moduleId,
        code,
        title,
        subtitle,
        owner: claims.name,
        metricValue,
        status,
        actionLabel,
        completedLabel,
        ...(assignedRole ? { assignedRole } : {}),
        channel: claims.platform,
        storageEngine: 'mongodb',
        version: 1,
        updatedAt: now,
      };

      await db.collection('role_records').updateOne(
        { ownerEmail: claims.email, recordId },
        {
          $set: recordDoc,
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );

      res.status(201).json({
        persistedInMongo: true,
        storageEngine: 'mongodb',
        record: { ...recordDoc, createdAt: now },
        message: `Đã lưu ${code || recordId} vào MongoDB.`,
      });
    }),
  );

  app.patch(
    '/api/users/records/:recordId',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const recordId = decodeURIComponent(req.params.recordId || '').trim().slice(0, 64);
      if (!recordId) {
        sendApiError(req, res, 400, 'INVALID_RECORD_ID', 'Mã bản ghi không hợp lệ.');
        return;
      }
      if (recordId.startsWith('sample-')) {
        sendApiError(req, res, 400, 'SAMPLE_WRITE_FORBIDDEN', 'Không thể cập nhật dữ liệu mẫu (Sample) vào DB thực.');
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      if (body?.isSample === true) {
        sendApiError(req, res, 400, 'SAMPLE_WRITE_FORBIDDEN', 'Không được gửi dữ liệu mẫu vào API live.');
        return;
      }

      const allowedPatchKeys = new Set([
        'status',
        'metricValue',
        'subtitle',
        'title',
        'assignedRole',
        'expectedVersion',
      ]);
      const unknownKeys = Object.keys(body).filter((k) => !allowedPatchKeys.has(k));
      if (unknownKeys.length > 0) {
        sendApiError(
          req,
          res,
          422,
          'FORBIDDEN_FIELDS',
          `Trường không hợp lệ hoặc không được phép sửa: ${unknownKeys.join(', ')}.`,
          { unknownKeys },
        );
        return;
      }

      const hasUpdatableField = ['status', 'metricValue', 'subtitle', 'title', 'assignedRole'].some(
        (k) => body[k] !== undefined,
      );
      if (!hasUpdatableField) {
        sendApiError(req, res, 422, 'EMPTY_PATCH_BODY', 'Cần cung cấp ít nhất một trường hợp lệ để cập nhật.');
        return;
      }

      if ('assignedRole' in body && claims.role !== 'AD') {
        sendApiError(req, res, 403, 'FORBIDDEN_ASSIGNED_ROLE', 'Chỉ Admin mới được phép thay đổi assignedRole.');
        return;
      }

      const updateFields: Record<string, unknown> = {
        updatedAt: new Date(),
      };

      if (body.status !== undefined) {
        if (typeof body.status !== 'string' || !VALID_RECORD_STATUSES.has(body.status.trim())) {
          sendApiError(req, res, 422, 'INVALID_STATUS', 'Trạng thái bản ghi không hợp lệ.');
          return;
        }
        updateFields.status = body.status.trim();
      }
      if (body.metricValue !== undefined) {
        if (typeof body.metricValue !== 'string') {
          sendApiError(req, res, 422, 'INVALID_TYPE', 'metricValue phải là chuỗi.');
          return;
        }
        updateFields.metricValue = body.metricValue.trim().slice(0, 64);
      }
      if (body.subtitle !== undefined) {
        if (typeof body.subtitle !== 'string') {
          sendApiError(req, res, 422, 'INVALID_TYPE', 'subtitle phải là chuỗi.');
          return;
        }
        updateFields.subtitle = body.subtitle.trim().slice(0, 300);
      }
      if (body.title !== undefined) {
        if (typeof body.title !== 'string' || !body.title.trim()) {
          sendApiError(req, res, 422, 'INVALID_TYPE', 'title phải là chuỗi không rỗng.');
          return;
        }
        updateFields.title = body.title.trim().slice(0, 160);
      }
      if (body.assignedRole !== undefined) {
        if (typeof body.assignedRole !== 'string' || !VALID_ROLES.has(body.assignedRole)) {
          sendApiError(req, res, 422, 'INVALID_ROLE', 'assignedRole không hợp lệ.');
          return;
        }
        updateFields.assignedRole = body.assignedRole;
      }

      const { db } = await requireMongoDb();
      const col = db.collection('role_records');
      const existing = await col.findOne<{ version?: number }>({
        ownerEmail: claims.email,
        ownerRole: claims.role,
        recordId,
      });

      if (!existing) {
        sendApiError(
          req,
          res,
          404,
          'RECORD_NOT_FOUND',
          `Không tìm thấy bản ghi ${recordId} thuộc phạm vi tài khoản hiện tại.`,
        );
        return;
      }

      const nextVersion = (typeof existing.version === 'number' ? existing.version : 1) + 1;
      const filter: Record<string, unknown> = {
        ownerEmail: claims.email,
        ownerRole: claims.role,
        recordId,
      };
      if (typeof body.expectedVersion === 'number') {
        filter.version = body.expectedVersion;
      }

      const result = await col.updateOne(filter, {
        $set: {
          ...updateFields,
          version: nextVersion,
        },
      });
      if (result.matchedCount === 0) {
        sendApiError(
          req,
          res,
          409,
          'VERSION_CONFLICT',
          'Bản ghi đã được cập nhật bởi thao tác khác. Vui lòng tải lại dữ liệu.',
        );
        return;
      }

      res.json({
        persistedInMongo: true,
        storageEngine: 'mongodb',
        version: nextVersion,
        message: `Đã cập nhật trạng thái bản ghi ${recordId}.`,
      });
    }),
  );

  app.put(
    '/api/users/settings',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const body = req.body as Record<string, unknown>;
      const displayName =
        typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 100) : '';
      const emailAlerts =
        typeof body?.emailAlerts === 'boolean' ? body.emailAlerts : true;
      const preferredLang = body?.preferredLang === 'ENG' ? 'ENG' : 'VN';

      if (displayName.length < 2) {
        sendApiError(req, res, 400, 'INVALID_DISPLAY_NAME', 'Tên hiển thị phải có ít nhất 2 ký tự.');
        return;
      }

      const { db } = await requireMongoDb();
      const now = new Date();
      const accountType = claims.authKind === 'customer' ? 'customer' : 'staff';

      await Promise.all([
        db.collection('user_settings').updateOne(
          { email: claims.email },
          {
            $set: {
              email: claims.email,
              displayName,
              emailAlerts,
              preferredLang,
              updatedAt: now,
            },
            $setOnInsert: { createdAt: now },
          },
          { upsert: true },
        ),
        db.collection('users').updateOne(
          { email: claims.email, accountType },
          { $set: { name: displayName, updatedAt: now } },
        ),
      ]);

      if (claims.authKind === 'staff') {
        const staffDoc = await findStaffAccountByEmail(claims.email);
        if (staffDoc) {
          await saveStaffAccountToStore({
            ...staffDoc,
            name: displayName,
            updatedAt: now.toISOString(),
          });
        }
      }

      res.json({
        saved: true,
        settings: { displayName, emailAlerts, preferredLang },
        message: 'Đã lưu cài đặt vào cơ sở dữ liệu.',
      });
    }),
  );

  app.patch(
    '/api/users/notifications/read',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const body = req.body as Record<string, unknown>;
      const readIds = Array.isArray(body?.readIds)
        ? body.readIds.filter((id): id is string => typeof id === 'string').slice(0, 100)
        : [];

      const { db } = await requireMongoDb();
      await db.collection('notification_states').updateOne(
        { email: claims.email },
        { $set: { email: claims.email, readIds, updatedAt: new Date() } },
        { upsert: true },
      );

      res.json({ saved: true, readIds });
    }),
  );

  app.put(
    '/api/users/schedule/:slotId',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const slotId = decodeURIComponent(req.params.slotId || '').trim().slice(0, 64);
      const body = req.body as Record<string, unknown>;
      const completed = Boolean(body?.completed);

      if (!slotId) {
        sendApiError(req, res, 400, 'INVALID_SLOT_ID', 'Mã lịch trình không hợp lệ.');
        return;
      }

      const { db } = await requireMongoDb();
      const col = db.collection<{ email: string; role: string; completedIds: string[] }>(
        'schedule_states',
      );
      const existing = await col.findOne({ email: claims.email, role: claims.role });
      const prevIds = Array.isArray(existing?.completedIds) ? existing.completedIds : [];
      const nextIds = completed
        ? Array.from(new Set([...prevIds, slotId]))
        : prevIds.filter((id) => id !== slotId);

      await col.updateOne(
        { email: claims.email, role: claims.role },
        {
          $set: {
            email: claims.email,
            role: claims.role,
            completedIds: nextIds,
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );

      res.json({ saved: true, completedIds: nextIds });
    }),
  );

  app.get(
    '/api/users/profile',
    requireSession,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const claims = req.sessionUser!;
      const { db } = await requireMongoDb();
      const accountType = claims.authKind === 'customer' ? 'customer' : 'staff';

      const [profile, records] = await Promise.all([
        db.collection('users').findOne({ email: claims.email, accountType }),
        db
          .collection('role_records')
          .find({ ownerEmail: claims.email, ownerRole: claims.role })
          .sort({ updatedAt: -1 })
          .limit(50)
          .toArray(),
      ]);

      res.json({ configured: true, profile, records });
    }),
  );

  // 4. Third-Party GitHub OAuth Flow with Stateful Validation & Code Exchange (SEC-04 & F08)
  app.get(
    '/api/auth/github/url',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const clientId = (options.githubClientId ?? process.env.GITHUB_CLIENT_ID ?? '').trim();
      const clientSecret = (options.githubClientSecret ?? process.env.GITHUB_CLIENT_SECRET ?? '').trim();
      const platformParam: 'website' | 'mobile' = req.query.platform === 'mobile' ? 'mobile' : 'website';
      const rememberMe = req.query.rememberMe !== 'false';
      const callbackUrl = `${getAppBaseUrl()}/auth/callback`;

      if (!clientId || !clientSecret) {
        res.json({
          configured: false,
          callbackUrl,
          message:
            'GitHub OAuth credentials (GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET) chưa được cấu hình trong Secrets.',
        });
        return;
      }

      const state = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      const entry: OAuthStateEntry = { platform: platformParam, rememberMe, expiresAt };
      inMemoryOAuthStates.set(state, entry);

      const mongo = await getMongoDatabase();
      if (mongo.db) {
        await mongo.db.collection('oauth_states').insertOne({ state, ...entry });
      }

      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: callbackUrl,
        scope: 'read:user user:email',
        state,
      });

      res.json({
        configured: true,
        callbackUrl,
        url: `https://github.com/login/oauth/authorize?${params.toString()}`,
      });
    }),
  );

  const consumeOAuthState = async (state: string): Promise<OAuthStateEntry | null> => {
    if (!state) return null;
    const mongo = await getMongoDatabase();
    if (mongo.db) {
      const consumed = await mongo.db
        .collection<OAuthStateEntry & { state: string }>('oauth_states')
        .findOneAndDelete({ state });
      inMemoryOAuthStates.delete(state);
      if (!consumed) return null;
      if (new Date(consumed.expiresAt).getTime() < Date.now()) return null;
      return {
        platform: consumed.platform === 'mobile' ? 'mobile' : 'website',
        rememberMe: consumed.rememberMe !== false,
        expiresAt: new Date(consumed.expiresAt),
      };
    }

    const entry = inMemoryOAuthStates.get(state);
    inMemoryOAuthStates.delete(state);
    if (!entry || entry.expiresAt.getTime() < Date.now()) return null;
    return entry;
  };

  const handleGitHubCallback = asyncHandler(async (req: AuthedRequest, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const trustedOrigin = (() => {
      try {
        return new URL(getAppBaseUrl()).origin;
      } catch {
        return `http://localhost:${PORT}`;
      }
    })();

    const stateEntry = await consumeOAuthState(state);
    if (!stateEntry) {
      await recordAuditEvent(req, {
        eventType: 'github_callback',
        outcome: 'blocked',
        detail: { reason: 'invalid_or_replayed_state' },
      });
      const safeErr = escapeJsonForInlineScript({
        type: 'OAUTH_AUTH_ERROR',
        provider: 'github',
        error: 'OAuth state không hợp lệ hoặc đã hết hạn.',
      });
      res.status(400).send(`
        <!doctype html>
        <html>
          <body style="font-family:sans-serif;background:#050b18;color:#fff;padding:24px;">
            <script>
              if (window.opener) {
                window.opener.postMessage(${safeErr}, ${escapeJsonForInlineScript(trustedOrigin)});
                window.close();
              }
            </script>
            <p>GitHub OAuth state is invalid or expired.</p>
          </body>
        </html>
      `);
      return;
    }

    if (!code) {
      res.status(400).send(`
        <!doctype html>
        <html>
          <body style="font-family:sans-serif;background:#050b18;color:#fff;padding:24px;">
            <p>GitHub authorization code is missing.</p>
          </body>
        </html>
      `);
      return;
    }

    try {
      const ghProfile = await exchangeGitHubCodeFn(code);
      const primaryVerified =
        ghProfile.verifiedEmails.find((e) => e.primary && e.verified)?.email ||
        ghProfile.verifiedEmails.find((e) => e.verified)?.email;

      if (!primaryVerified || !EMAIL_REGEX.test(primaryVerified)) {
        throw new Error('Tài khoản GitHub chưa có email đã xác minh.');
      }

      const displayName = (ghProfile.name || ghProfile.login || 'GitHub Creator')
        .trim()
        .slice(0, 100);
      const safeEmail = primaryVerified.trim().toLowerCase().slice(0, 160);

      const { db } = await requireMongoDb();
      const staffCollision = await db
        .collection<StaffAccountDoc>('staff_accounts')
        .findOne({ email: safeEmail });
      if (staffCollision) {
        await recordAuditEvent(req, {
          eventType: 'oauth_staff_email_collision',
          actorEmail: safeEmail,
          outcome: 'success',
          detail: {
            provider: 'github',
            enforcedRole: 'KH',
            isolatedFromStaffRole: staffCollision.role,
          },
        });
      }

      const mongoSync = await upsertUnifiedUserInMongo({
        accountType: 'customer',
        name: displayName,
        email: safeEmail,
        role: 'KH',
        provider: 'github',
        platform: stateEntry.platform,
      });

      if (mongoSync.status === 'disabled') {
        throw new Error('Tài khoản khách hàng này đang bị khóa.');
      }

      const exchangeCode = crypto.randomBytes(24).toString('hex');
      const codeHash = crypto.createHash('sha256').update(exchangeCode).digest('hex');
      await db.collection(COLLECTIONS.oauthExchangeCodes).insertOne({
        codeHash,
        user: {
          name: displayName,
          email: safeEmail,
          role: 'KH',
          provider: 'github',
          platform: stateEntry.platform,
        },
        rememberMe: stateEntry.rememberMe,
        persistedInMongo: true,
        message: mongoSync.message,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 1000),
      });

      const payloadJson = escapeJsonForInlineScript({
        type: 'OAUTH_AUTH_CODE',
        provider: 'github',
        code: exchangeCode,
      });

      res.send(`
        <!doctype html>
        <html>
          <body style="font-family:sans-serif;background:#050b18;color:#fff;padding:24px;">
            <script>
              (function () {
                var payload = ${payloadJson};
                var targetOrigin = ${escapeJsonForInlineScript(trustedOrigin)};
                if (window.opener) {
                  window.opener.postMessage(payload, targetOrigin);
                  window.close();
                } else {
                  window.location.href = '/';
                }
              })();
            </script>
            <p>GitHub authentication verified. Completing sign-in...</p>
          </body>
        </html>
      `);
    } catch (error) {
      const safeErr = escapeJsonForInlineScript({
        type: 'OAUTH_AUTH_ERROR',
        provider: 'github',
        error: error instanceof Error ? sanitizeErrorMessage(error.message) : 'GitHub sign-in failed.',
      });
      res.status(400).send(`
        <!doctype html>
        <html>
          <body style="font-family:sans-serif;background:#050b18;color:#fff;padding:24px;">
            <script>
              if (window.opener) {
                window.opener.postMessage(${safeErr}, ${escapeJsonForInlineScript(trustedOrigin)});
                window.close();
              }
            </script>
            <p>GitHub authentication could not be completed. Please close this window.</p>
          </body>
        </html>
      `);
    }
  });

  app.get(['/auth/callback', '/auth/callback/'], handleGitHubCallback);

  app.post(
    '/api/auth/github/exchange',
    authRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const { db } = await requireMongoDb();
      const codeHash = code ? crypto.createHash('sha256').update(code).digest('hex') : '';
      const entry = codeHash
        ? await db
            .collection<OAuthExchangeEntry & { codeHash: string; expiresAt: Date | number }>(
              COLLECTIONS.oauthExchangeCodes,
            )
            .findOneAndDelete({ codeHash })
        : null;

      const expiresAtMs =
        entry?.expiresAt instanceof Date
          ? entry.expiresAt.getTime()
          : typeof entry?.expiresAt === 'number'
            ? entry.expiresAt
            : 0;

      if (!entry || expiresAtMs < Date.now()) {
        sendApiError(
          req,
          res,
          401,
          'INVALID_EXCHANGE_CODE',
          'Mã trao đổi GitHub OAuth không hợp lệ hoặc đã hết hạn.',
        );
        return;
      }

      const mongoResult = await upsertUnifiedUserInMongo({
        accountType: 'customer',
        name: entry.user.name,
        email: entry.user.email,
        role: 'KH',
        provider: 'github',
        platform: entry.user.platform,
      });

      const { token } = signSessionToken({
        userId: mongoResult.userId,
        authKind: 'customer',
        email: entry.user.email,
        name: entry.user.name,
        role: 'KH',
        platform: entry.user.platform,
        provider: 'github',
        tokenVersion: mongoResult.tokenVersion,
        rememberMe: entry.rememberMe,
        mfaVerified: false,
      });

      setSessionCookie(req, res, token, entry.rememberMe);
      await recordAuditEvent(req, {
        eventType: 'github_exchange',
        actorEmail: entry.user.email,
        actorId: mongoResult.userId,
        outcome: 'success',
        detail: { platform: entry.user.platform },
      });

      res.json({
        user: {
          ...entry.user,
          userId: mongoResult.userId,
        },
        token,
        platform: entry.user.platform,
        storageEngine: 'mongodb',
        persistedInMongo: true,
        message: mongoResult.message,
      });
    }),
  );

  // 5. ExplorePage AI Preview, Workspace Activation & Contact Form (D1, D2, D3)
  app.post(
    '/api/ai/preview',
    aiRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const templateId =
        typeof body?.templateId === 'string' ? body.templateId.trim().slice(0, 64) : 'custom';
      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      const toneRaw = typeof body?.tone === 'string' ? body.tone.trim() : 'Concise';

      if (prompt.length < 4 || prompt.length > 2000) {
        sendApiError(req, res, 400, 'INVALID_PROMPT', 'Nội dung prompt phải từ 4 đến 2000 ký tự.');
        return;
      }
      if (!VALID_AI_TONES.has(toneRaw)) {
        sendApiError(req, res, 400, 'INVALID_TONE', 'Tone không hợp lệ.');
        return;
      }

      try {
        const result = await generateAiPreviewFn({
          templateId,
          prompt,
          tone: toneRaw as 'Concise' | 'Detailed' | 'Executive',
        });
        res.json(result);
      } catch (error) {
        const rawMsg = error instanceof Error ? error.message : 'AI preview failed.';
        let friendlyMsg = sanitizeErrorMessage(rawMsg);
        let status = 502;
        if (rawMsg.toLowerCase().includes('timed out')) {
          status = 504;
          friendlyMsg = 'Yêu cầu Gemini AI hết thời gian chờ (20s). Vui lòng thử lại.';
        } else if (/503|UNAVAILABLE|high demand/i.test(rawMsg)) {
          status = 503;
          friendlyMsg = 'Dịch vụ Gemini AI đang tạm thời quá tải (503). Vui lòng thử lại sau ít giây.';
        } else if (/429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
          status = 429;
          friendlyMsg = 'Đã chạm giới hạn hạn mức Gemini AI (429). Vui lòng thử lại sau.';
        } else if (/400|403|API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
          status = 502;
          friendlyMsg = 'GEMINI_API_KEY không hợp lệ hoặc thiếu quyền truy cập. Kiểm tra Settings > Secrets.';
        }
        sendApiError(req, res, status, 'AI_PREVIEW_ERROR', friendlyMsg);
      }
    }),
  );

  app.post(
    '/api/workspaces',
    publicFormRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const templateId =
        typeof body?.templateId === 'string' ? body.templateId.trim().slice(0, 64) : 'exec-brief';
      const category =
        typeof body?.category === 'string' ? body.category.trim().slice(0, 40) : 'productivity';

      if (!EMAIL_REGEX.test(email) || email.length > 160) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Vui lòng nhập email hợp lệ.');
        return;
      }

      const { db } = await requireMongoDb();
      const workspaceId = `WSP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await db.collection('workspace_requests').insertOne({
        workspaceId,
        email,
        templateId,
        category,
        status: 'requested',
        createdAt: new Date(),
      });

      res.status(201).json({
        ok: true,
        workspaceId,
        email,
        savedInDb: true,
        message: `Đã lưu yêu cầu kích hoạt Workspace (${workspaceId}) cho ${email}.`,
      });
    }),
  );

  app.post(
    '/api/contact',
    publicFormRateLimiter,
    asyncHandler(async (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, unknown>;
      if (typeof body?.website === 'string' && body.website.trim().length > 0) {
        sendApiError(req, res, 400, 'HONEYPOT_TRIGGERED', 'Yêu cầu không hợp lệ.');
        return;
      }

      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const topic = typeof body?.topic === 'string' ? body.topic.trim().slice(0, 80) : 'General Inquiry';
      const message = typeof body?.message === 'string' ? body.message.trim() : '';

      if (name.length < 2 || name.length > 100) {
        sendApiError(req, res, 400, 'INVALID_NAME', 'Họ và tên phải từ 2 đến 100 ký tự.');
        return;
      }
      if (!EMAIL_REGEX.test(email) || email.length > 160) {
        sendApiError(req, res, 400, 'INVALID_EMAIL', 'Địa chỉ email không hợp lệ.');
        return;
      }
      if (message.length < 10 || message.length > 3000) {
        sendApiError(req, res, 400, 'INVALID_MESSAGE', 'Nội dung liên hệ phải từ 10 đến 3000 ký tự.');
        return;
      }

      const { db } = await requireMongoDb();
      const ticketCode = `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await db.collection('contact_tickets').insertOne({
        ticketCode,
        name,
        email,
        topic,
        message,
        status: 'open',
        ip: getRequestIp(req),
        createdAt: new Date(),
      });

      res.status(201).json({
        ok: true,
        ticketCode,
        savedInDb: true,
        emailSent: false,
        message: `Đã lưu yêu cầu liên hệ với mã ticket ${ticketCode}. (Hệ thống chưa cấu hình dịch vụ gửi email phản hồi tự động.)`,
      });
    }),
  );

  // 5b. Canonical Workflow Routers (Phases 3–7: Intake/Orders, Finance/Projects, Documents, HR/CRM/KPI)
  const workflowDeps: WorkflowRouteDeps = {
    nodeEnv,
    requireMongoDb,
    requireSession: requireSession as unknown as WorkflowRouteDeps['requireSession'],
    requireStaffMfaVerified: requireStaffMfaVerified as unknown as WorkflowRouteDeps['requireStaffMfaVerified'],
    sendApiError: sendApiError as unknown as WorkflowRouteDeps['sendApiError'],
    asyncHandler: asyncHandler as unknown as WorkflowRouteDeps['asyncHandler'],
    webhookSecrets: options.webhookSecrets,
    scannerWebhookSecret: options.scannerWebhookSecret,
    documentStorageDir: options.documentStorageDir,
    documentBinaryStore: options.documentBinaryStore,
    allowDevDemoScanner: options.allowDevDemoScanner,
    provisionStaffAccount: async (input) => {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 160) {
        throw new AppError(400, 'INVALID_EMAIL', 'Email nhân sự không hợp lệ.');
      }
      if (!isMatchingConstrainedStaffEmail(normalizedEmail, input.name, input.role)) {
        const expected = buildConstrainedStaffEmailServer(input.name, input.role);
        throw new AppError(
          400,
          'INVALID_CONSTRAINED_EMAIL',
          `Email đăng nhập phải theo định dạng ${expected || '<ten>.<role>@lsstudio.com'}.`,
        );
      }

      let temporaryPassword = '';
      if (input.temporaryPassword && input.temporaryPassword.trim()) {
        const pwCheck = validateStaffCredentialStrength(input.temporaryPassword.trim(), {
          email: normalizedEmail,
        });
        if (!pwCheck.valid) {
          throw new AppError(
            400,
            pwCheck.code || 'WEAK_PASSWORD',
            pwCheck.error || 'Mật khẩu tạm không đạt yêu cầu bảo mật hoặc bị cấm dùng ngày sinh.',
          );
        }
        temporaryPassword = input.temporaryPassword.trim();
      } else {
        temporaryPassword = generateTemporaryStaffPassword(14);
      }

      await requireMongoDb();
      const existing = await findStaffAccountByEmail(normalizedEmail);
      if (existing) {
        throw new AppError(409, 'EMAIL_EXISTS', `Email ${normalizedEmail} đã tồn tại.`);
      }
      const userId = generateStableUserId('STF');
      const code = `${input.role}-${userId.slice(-4)}`;
      const { salt, passwordHash } = hashPasswordWithSalt(temporaryPassword);
      const { inviteToken, inviteTokenHash, inviteExpiresAt } = generateStaffInviteCredential();
      const nowIso = new Date().toISOString();
      await saveStaffAccountToStore({
        userId,
        code,
        name: input.name,
        email: normalizedEmail,
        role: input.role,
        birthDate: null,
        salt,
        passwordHash,
        status: 'active',
        tokenVersion: 1,
        mustChangePassword: true,
        passwordChangedAt: null,
        inviteTokenHash,
        inviteExpiresAt,
        inviteStatus: 'pending',
        inviteCreatedAt: nowIso,
        legacyDobCredentialFlag: false,
        departmentId: input.departmentId ?? null,
        position: input.position ?? null,
        mfaEnabled: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdByEmail: input.createdByEmail,
      });
      return {
        userId,
        code,
        email: normalizedEmail,
        role: input.role,
        onboardingCredential: {
          temporaryPassword,
          inviteToken,
          expiresAt: inviteExpiresAt,
          mustChangePassword: true,
          singleUse: true,
        },
      };
    },
  };

  app.use('/api', createIntakeOrderRouter(workflowDeps));
  app.use('/api', createFinanceProjectRouter(workflowDeps));
  app.use('/api', createDocumentRouter(workflowDeps));
  app.use('/api', createHrCrmRouter(workflowDeps));

  // Unknown API routes return structured 404 JSON
  app.use('/api', (req: AuthedRequest, res: Response) => {
    sendApiError(req, res, 404, 'API_NOT_FOUND', `Endpoint ${req.method} ${req.originalUrl} không tồn tại.`);
  });

  // Centralized error handling middleware (F13)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const authedReq = req as AuthedRequest;
    if (res.headersSent) return;

    if (err instanceof AppError) {
      sendApiError(authedReq, res, err.statusCode, err.code, err.message, err.details);
      return;
    }

    const bodyErr = err as { type?: string; status?: number };
    if (err instanceof SyntaxError && (bodyErr?.type === 'entity.parse.failed' || bodyErr?.status === 400)) {
      sendApiError(authedReq, res, 400, 'INVALID_JSON', 'Dữ liệu JSON gửi lên không hợp lệ.');
      return;
    }

    const rawMsg = err instanceof Error ? err.message : 'Internal server error';
    if (nodeEnv !== 'test') {
      console.error('[AstraAI Error]', authedReq.requestId, sanitizeErrorMessage(rawMsg));
    }
    sendApiError(
      authedReq,
      res,
      500,
      'INTERNAL_ERROR',
      'Đã xảy ra lỗi hệ thống có kiểm soát. Vui lòng thử lại sau.',
    );
  });

  // 6. Vite Dev Middleware OR Static Production Assets (skip when mountVite === false in tests)
  if (options.mountVite !== false) {
    if (nodeEnv !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(projectRootDir, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Build output not found. Run npm run build first.');
        }
      });
    }
  }

  return { app };
}

async function startServer() {
  const { app } = await createAstraApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AstraAI server listening on http://0.0.0.0:${PORT}`);
  });
}

async function runStartupSmokeCheck() {
  const { app } = await createAstraApp({
    nodeEnv: 'production',
    mountVite: false,
    sessionSecret: process.env.SESSION_SECRET || 'astraai-ci-smoke-check-secret-min-32-chars',
    mfaEncryptionKey:
      process.env.MFA_ENCRYPTION_KEY || 'astraai-ci-smoke-check-mfa-key-min-32-chars',
    dbOverride: null,
  });
  const srv = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  try {
    const addr = srv.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Smoke check failed to bind local ephemeral port.');
    }
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/db/health`);
    if (!res.ok) {
      throw new Error(`Smoke check /api/db/health returned HTTP ${res.status}`);
    }
    const payload = (await res.json()) as { mongodb?: { status?: string } };
    console.log('[AstraAI Smoke Check] OK:', JSON.stringify(payload.mongodb ?? {}));
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectEntry && process.env.ASTRA_SMOKE_CHECK === '1') {
  runStartupSmokeCheck()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[AstraAI Smoke Check] Failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
} else if (isDirectEntry && process.env.ASTRA_NO_AUTO_START !== '1') {
  void startServer();
}
