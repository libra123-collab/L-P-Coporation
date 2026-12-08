import type { UserRoleCode } from './heroData';
import blueprint from '../../firebase-blueprint.json';

export type ClientPlatform = 'website' | 'mobile';
export type StorageEngine = 'mongodb' | 'firebase';
export type AuthProviderId = 'google' | 'github' | 'password';

export interface PlatformDetectionInput {
  userAgent: string;
  viewportWidth: number;
  maxTouchPoints?: number;
}

export interface StorageSyncStatus {
  platform: ClientPlatform;
  engine: StorageEngine;
  synced: boolean;
  persistedMode: 'mongodb_live' | 'firebase_live' | 'session_fallback';
  message: string;
  updatedAt: string;
}

export interface MongoHealthInfo {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'not_configured' | 'error';
  databaseName?: string;
  latencyMs: number | null;
  usersCount?: number | null;
  recordsCount?: number | null;
  message: string;
}

export interface AdminDbDiagnostics {
  configured: boolean;
  connected: boolean;
  databaseName: string;
  usersCount: number | null;
  recordsCount: number | null;
  staffCount: number;
  collections?: Record<string, number>;
  indexHealth?: {
    status: 'healthy' | 'degraded' | 'unknown';
    verifiedCount: number;
    createdCount: number;
    duplicateConflictsCount: number;
    failuresCount: number;
  };
  migrationStatus?: {
    version: string;
    applied: boolean;
    appliedAt: string | null;
  };
}

export interface FirebaseHealthInfo {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'offline' | 'error';
  projectId: string;
  databaseId: string;
  latencyMs: number | null;
  signedInEmail: string | null;
  message: string;
}

export interface DualDbHealthReport {
  checkedAt: string;
  platform: ClientPlatform;
  targetEngine: StorageEngine;
  mongodb: MongoHealthInfo;
  firebase: FirebaseHealthInfo;
}

// Validation Synchronicity constants parsed directly from firebase-blueprint.json
const userProfileProps = blueprint.entities.UserProfile.properties;
const workspaceRecordProps = blueprint.entities.WorkspaceRecord.properties;

export const FIREBASE_ID_PATTERN = new RegExp(userProfileProps.uid.pattern);
export const FIREBASE_NAME_MAX_LEN = userProfileProps.name.maxLength;
export const FIREBASE_EMAIL_MAX_LEN = userProfileProps.email.maxLength;
export const FIREBASE_UID_MAX_LEN = userProfileProps.uid.maxLength;
export const FIREBASE_RECORD_TITLE_MAX_LEN = workspaceRecordProps.title.maxLength;
export const FIREBASE_RECORD_SUBTITLE_MAX_LEN = workspaceRecordProps.subtitle.maxLength;
export const FIREBASE_RECORD_METRIC_MAX_LEN = workspaceRecordProps.metricValue.maxLength;
export const FIREBASE_RECORD_CODE_MAX_LEN = workspaceRecordProps.code.maxLength;
export const FIREBASE_MODULE_ID_MAX_LEN = workspaceRecordProps.moduleId.maxLength;

const MOBILE_UA_REGEX =
  /android|webos|iphone|ipod|blackberry|iemobile|opera mini|windows phone|mobile/i;

export function detectClientPlatform(input: PlatformDetectionInput): ClientPlatform {
  const ua = (input.userAgent || '').trim();
  const touchPoints = input.maxTouchPoints ?? 0;

  if (MOBILE_UA_REGEX.test(ua)) {
    return 'mobile';
  }
  if (input.viewportWidth > 0 && input.viewportWidth <= 640) {
    return 'mobile';
  }
  if (input.viewportWidth > 0 && input.viewportWidth <= 767 && touchPoints > 0) {
    return 'mobile';
  }
  return 'website';
}

export function detectCurrentClientPlatform(): ClientPlatform {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'website';
  }
  return detectClientPlatform({
    userAgent: navigator.userAgent || '',
    viewportWidth: window.innerWidth || 1440,
    maxTouchPoints: navigator.maxTouchPoints || 0,
  });
}

// DB-02: Operational data source is unified across desktop & mobile channels.
// Channel detection ('website' | 'mobile') only labels access channel metadata.
export function resolveStorageEngine(_platform: ClientPlatform): StorageEngine {
  return 'mongodb';
}

export function formatStorageTargetLabel(
  platform: ClientPlatform,
  lang: 'ENG' | 'VN' = 'ENG',
): string {
  if (lang === 'VN') {
    return platform === 'mobile'
      ? 'Điện thoại → MongoDB hợp nhất'
      : 'Website (Máy tính) → MongoDB hợp nhất';
  }
  return platform === 'mobile'
    ? 'Mobile Phone → Unified MongoDB'
    : 'Website (Desktop) → Unified MongoDB';
}

export function sanitizeFirebaseDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, FIREBASE_UID_MAX_LEN);
  return cleaned || 'user_default';
}

export interface SanitizedMobileUserPayload {
  uid: string;
  name: string;
  email: string;
  role: UserRoleCode;
  provider: AuthProviderId;
  platform: ClientPlatform;
  storageEngine: StorageEngine;
}

export function buildValidatedMobileUserPayload(input: {
  uid: string;
  name: string;
  email: string;
  role: UserRoleCode;
  provider: AuthProviderId;
  platform: ClientPlatform;
}): SanitizedMobileUserPayload {
  const safeUid = sanitizeFirebaseDocId(input.uid);
  if (!FIREBASE_ID_PATTERN.test(safeUid)) {
    throw new Error('Invalid Firebase user ID format.');
  }
  const safeName = (input.name.trim() || 'Astra Creator').slice(0, FIREBASE_NAME_MAX_LEN);
  const safeEmail = input.email.trim().toLowerCase().slice(0, FIREBASE_EMAIL_MAX_LEN);

  return {
    uid: safeUid,
    name: safeName,
    email: safeEmail,
    role: input.role,
    provider: input.provider,
    platform: input.platform,
    storageEngine: resolveStorageEngine(input.platform),
  };
}

export function buildValidatedMobileRecordPayload(input: {
  ownerId: string;
  moduleId: string;
  code: string;
  title: string;
  subtitle: string;
  metricValue: string;
  status: 'pending' | 'in_progress' | 'completed' | 'alert';
  assignedRole?: UserRoleCode;
  platform: ClientPlatform;
}) {
  const ownerId = sanitizeFirebaseDocId(input.ownerId);
  const moduleId = sanitizeFirebaseDocId(input.moduleId).slice(0, FIREBASE_MODULE_ID_MAX_LEN);
  const code = (input.code.trim() || 'REC-001').slice(0, FIREBASE_RECORD_CODE_MAX_LEN);
  const title = (input.title.trim() || 'Untitled Workflow').slice(0, FIREBASE_RECORD_TITLE_MAX_LEN);
  const subtitle = input.subtitle.trim().slice(0, FIREBASE_RECORD_SUBTITLE_MAX_LEN);
  const metricValue = (input.metricValue.trim() || 'Active').slice(0, FIREBASE_RECORD_METRIC_MAX_LEN);

  return {
    ownerId,
    moduleId,
    code,
    title,
    subtitle,
    metricValue,
    status: input.status,
    ...(input.assignedRole ? { assignedRole: input.assignedRole } : {}),
    platform: input.platform,
  };
}

export function normalizeStaffEmailHint(email: string): string {
  return email.trim().toLowerCase();
}
