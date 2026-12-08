import type { AuthUser, StaffRoleCode, UserRoleCode } from '../utils/heroData';
import type { RoleRecord } from '../utils/dashboardData';
import type { StaffAccountRecord, StaffAccountStatus } from '../utils/staffProvisioning';
import {
  AdminDbDiagnostics,
  ClientPlatform,
  DualDbHealthReport,
  MongoHealthInfo,
  StorageSyncStatus,
  detectCurrentClientPlatform,
  resolveStorageEngine,
} from '../utils/storageRouting';
import { checkFirebaseConnection } from './firebaseClient';

// Keep server session Bearer token strictly in memory (HttpOnly cookie is primary across reloads)
let inMemorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }
  return headers;
}

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: unknown;
}

export function extractApiError(payload: unknown, fallback: string): { code: string; message: string } {
  if (!payload || typeof payload !== 'object') {
    return { code: 'UNKNOWN_ERROR', message: fallback };
  }
  const obj = payload as Record<string, unknown>;
  if (obj.error && typeof obj.error === 'object') {
    const errObj = obj.error as ApiErrorPayload;
    return {
      code: typeof errObj.code === 'string' ? errObj.code : 'API_ERROR',
      message:
        typeof errObj.message === 'string' && errObj.message.trim()
          ? errObj.message
          : typeof obj.message === 'string' && obj.message.trim()
            ? obj.message
            : fallback,
    };
  }
  if (typeof obj.error === 'string' && obj.error.trim()) {
    return { code: 'API_ERROR', message: obj.error };
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return { code: 'API_ERROR', message: obj.message };
  }
  return { code: 'UNKNOWN_ERROR', message: fallback };
}

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export interface AdminBootstrapStatus {
  envConfigured: boolean;
  bootstrapSecretConfigured: boolean;
  adminClaimed: boolean;
  adminEmail: string;
}

export interface StaffLoginResult {
  mfaRequired?: false;
  user: AuthUser;
  storageStatus: StorageSyncStatus;
}

export interface StaffMfaChallengeRequired {
  mfaRequired: true;
  challengeToken: string;
  user: AuthUser;
  platform: ClientPlatform;
  message: string;
}

export type StaffLoginResponse = StaffLoginResult | StaffMfaChallengeRequired;

export interface MfaStatusResponse {
  enabled: boolean;
  mfaVerified: boolean;
  enrolledAt: string | null;
  recoveryCodesRemaining: number;
  requiredForSensitiveActions: boolean;
}

export interface MfaEnrollResponse {
  otpauthUri: string;
  manualEntryKey: string;
  issuer: string;
  accountName: string;
}

export interface MfaVerifyEnrollResponse {
  enabled: boolean;
  mfaVerified: boolean;
  enrolledAt: string;
  recoveryCodes: string[];
  token: string;
  user: AuthUser;
}

export interface OnboardingCredentialHandoff {
  temporaryPassword: string;
  inviteToken: string;
  expiresAt: string;
  mustChangePassword: boolean;
  singleUse: boolean;
}

export interface DashboardSettingsState {
  displayName: string;
  emailAlerts: boolean;
  preferredLang: 'VN' | 'ENG';
}

export interface PersistedRoleRecord {
  recordId: string;
  moduleId: string;
  code: string;
  title: string;
  subtitle: string;
  owner: string;
  metricValue: string;
  status: RoleRecord['status'];
  actionLabel: string;
  completedLabel: string;
  assignedRole?: UserRoleCode;
  updatedAt?: string;
}

export interface DashboardStatePayload {
  configured: boolean;
  dbConnected: boolean;
  storageEngine: 'mongodb';
  profile: Record<string, unknown> | null;
  records: PersistedRoleRecord[];
  settings: DashboardSettingsState | null;
  notificationsReadIds: string[];
  completedScheduleIds: string[];
  error?: string;
}

export async function fetchAdminBootstrapStatus(): Promise<AdminBootstrapStatus> {
  const res = await fetch('/api/auth/admin-bootstrap-status', {
    method: 'GET',
    credentials: 'include',
  });
  const payload = await parseJsonSafe(res);
  if (!res.ok) {
    const err = extractApiError(payload, 'Không thể kiểm tra trạng thái khởi tạo Admin.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload as AdminBootstrapStatus;
}

function buildUnifiedStorageStatus(
  platform: ClientPlatform,
  persistedInMongo: boolean,
  message: string,
): StorageSyncStatus {
  const engine = resolveStorageEngine(platform);
  return {
    platform,
    engine,
    synced: persistedInMongo,
    persistedMode: persistedInMongo ? 'mongodb_live' : 'session_fallback',
    message,
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchCurrentSession(): Promise<{
  authenticated: boolean;
  user: AuthUser | null;
  storageStatus: StorageSyncStatus | null;
}> {
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      return { authenticated: false, user: null, storageStatus: null };
    }
    const payload = (await parseJsonSafe(res)) as {
      authenticated?: boolean;
      user?: AuthUser;
    } | null;
    if (!payload?.authenticated || !payload.user) {
      return { authenticated: false, user: null, storageStatus: null };
    }
    const platform = payload.user.platform ?? detectCurrentClientPlatform();
    return {
      authenticated: true,
      user: { ...payload.user, platform },
      storageStatus: buildUnifiedStorageStatus(
        platform,
        true,
        'Phiên đăng nhập đã được xác thực với máy chủ.',
      ),
    };
  } catch {
    return { authenticated: false, user: null, storageStatus: null };
  }
}

export async function signOutSession(): Promise<void> {
  setMemorySessionToken(null);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
  } catch {
    // Ignore network error during sign-out cleanup
  }
}

export async function claimAdminFirstRunPasscode(input: {
  name?: string;
  email: string;
  password: string;
  bootstrapSecret: string;
  rememberMe?: boolean;
  platform?: ClientPlatform;
}): Promise<StaffLoginResult> {
  const platform = input.platform ?? detectCurrentClientPlatform();
  const res = await fetch('/api/auth/admin-claim', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name,
      email: input.email.trim().toLowerCase(),
      password: input.password,
      bootstrapSecret: input.bootstrapSecret.trim(),
      rememberMe: input.rememberMe !== false,
      platform,
    }),
  });
  const payload = (await parseJsonSafe(res)) as {
    user?: AuthUser;
    token?: string;
    persistedInMongo?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(payload, 'Không thể khởi tạo tài khoản Admin.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  setMemorySessionToken(payload.token);
  return {
    user: { ...payload.user, platform, provider: 'password' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đã khởi tạo tài khoản Admin (AD).',
    ),
  };
}

export async function signInStaffWithCredentials(input: {
  email: string;
  password: string;
  rememberMe?: boolean;
  platform?: ClientPlatform;
}): Promise<StaffLoginResponse> {
  const platform = input.platform ?? detectCurrentClientPlatform();
  const res = await fetch('/api/auth/staff-login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      rememberMe: input.rememberMe !== false,
      platform,
    }),
  });
  const payload = (await parseJsonSafe(res)) as {
    mfaRequired?: boolean;
    challengeToken?: string;
    user?: AuthUser;
    token?: string;
    persistedInMongo?: boolean;
    message?: string;
  } | null;

  if (res.ok && payload?.mfaRequired && payload.challengeToken && payload.user) {
    return {
      mfaRequired: true,
      challengeToken: payload.challengeToken,
      user: { ...payload.user, platform, provider: 'password' },
      platform,
      message: payload.message || 'Vui lòng nhập mã xác thực 2 bước (TOTP).',
    };
  }

  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(
      payload,
      'Email hoặc mật khẩu chưa đúng, hoặc tài khoản chưa được Admin cấp.',
    );
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  setMemorySessionToken(payload.token);
  return {
    mfaRequired: false,
    user: { ...payload.user, platform, provider: 'password' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đăng nhập thành công.',
    ),
  };
}

export async function submitMfaChallenge(input: {
  challengeToken: string;
  code?: string;
  recoveryCode?: string;
  platform?: ClientPlatform;
}): Promise<StaffLoginResult> {
  const platform = input.platform ?? detectCurrentClientPlatform();
  const res = await fetch('/api/auth/mfa/challenge', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeToken: input.challengeToken,
      ...(input.code ? { code: input.code.trim() } : {}),
      ...(input.recoveryCode ? { recoveryCode: input.recoveryCode.trim() } : {}),
    }),
  });
  const payload = (await parseJsonSafe(res)) as {
    user?: AuthUser;
    token?: string;
    persistedInMongo?: boolean;
    message?: string;
  } | null;

  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(payload, 'Mã xác thực 2 bước (MFA) không đúng hoặc đã hết hạn.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  setMemorySessionToken(payload.token);
  return {
    mfaRequired: false,
    user: { ...payload.user, platform, provider: 'password' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đã xác thực MFA thành công.',
    ),
  };
}

export async function fetchMfaStatus(): Promise<MfaStatusResponse> {
  const res = await fetch('/api/auth/mfa/status', {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const payload = await parseJsonSafe(res);
  if (!res.ok) {
    const err = extractApiError(payload, 'Không thể kiểm tra trạng thái MFA.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload as MfaStatusResponse;
}

export async function enrollMfaTotp(): Promise<MfaEnrollResponse> {
  const res = await fetch('/api/auth/mfa/enroll', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({}),
  });
  const payload = await parseJsonSafe(res);
  if (!res.ok) {
    const err = extractApiError(payload, 'Không thể khởi tạo khóa MFA TOTP.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload as MfaEnrollResponse;
}

export async function verifyMfaEnrollment(code: string): Promise<MfaVerifyEnrollResponse> {
  const res = await fetch('/api/auth/mfa/verify-enroll', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ code: code.trim() }),
  });
  const payload = (await parseJsonSafe(res)) as MfaVerifyEnrollResponse | null;
  if (!res.ok || !payload?.token) {
    const err = extractApiError(payload, 'Mã TOTP chưa khớp. Vui lòng thử lại.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  setMemorySessionToken(payload.token);
  return payload;
}

export async function adminResetStaffMfa(
  email: string,
): Promise<{ account: StaffAccountRecord; message: string }> {
  const res = await fetch(`/api/admin/staff-accounts/${encodeURIComponent(email)}/mfa-reset`, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({}),
  });
  const payload = (await parseJsonSafe(res)) as {
    account?: StaffAccountRecord;
    message?: string;
  } | null;
  if (!res.ok || !payload?.account) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể đặt lại MFA cho tài khoản');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message || 'Không thể đặt lại MFA cho tài khoản.',
    );
  }
  return {
    account: payload.account,
    message: payload.message || 'Đã đặt lại MFA thành công.',
  };
}

export async function syncGoogleUserSession(input: {
  idToken: string;
  rememberMe?: boolean;
  platform?: ClientPlatform;
}): Promise<StaffLoginResult> {
  const platform = input.platform ?? detectCurrentClientPlatform();
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'google',
      idToken: input.idToken,
      rememberMe: input.rememberMe !== false,
      platform,
    }),
  });
  const payload = (await parseJsonSafe(res)) as {
    user?: AuthUser;
    token?: string;
    persistedInMongo?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(payload, 'Không thể xác thực phiên Google với máy chủ.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  setMemorySessionToken(payload.token);
  return {
    user: { ...payload.user, platform, provider: 'google' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đã xác thực phiên Google.',
    ),
  };
}

export async function exchangeGitHubOAuthCode(code: string): Promise<StaffLoginResult> {
  const res = await fetch('/api/auth/github/exchange', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const payload = (await parseJsonSafe(res)) as {
    user?: AuthUser;
    token?: string;
    platform?: ClientPlatform;
    persistedInMongo?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(payload, 'Không thể hoàn tất đăng nhập GitHub.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  const platform = payload.platform ?? detectCurrentClientPlatform();
  setMemorySessionToken(payload.token);
  return {
    user: { ...payload.user, platform, provider: 'github' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đã xác thực phiên GitHub.',
    ),
  };
}

async function diagnoseStaffForbiddenError(fallback: string): Promise<ApiRequestError> {
  try {
    const mfa = await fetchMfaStatus();
    if (mfa.requiredForSensitiveActions && (!mfa.enabled || !mfa.mfaVerified)) {
      return new ApiRequestError(
        403,
        mfa.enabled ? 'MFA_REQUIRED' : 'MFA_ENROLLMENT_REQUIRED',
        mfa.enabled
          ? 'Phiên đăng nhập chưa hoàn tất xác thực 2 bước (TOTP MFA). Vui lòng đăng nhập lại bằng mã MFA.'
          : 'Chính sách bảo mật đang bật yêu cầu Quản trị viên (AD) kích hoạt TOTP MFA trong mục Cài đặt trước khi quản lý tài khoản.',
      );
    }
  } catch {
    // Ignore probe failure and fall back to status-aware message
  }
  return new ApiRequestError(
    403,
    'FORBIDDEN',
    `${fallback} (HTTP 403 — Kiểm tra quyền Quản trị viên AD hoặc xác thực TOTP MFA).`,
  );
}

export async function fetchAdminStaffAccounts(): Promise<StaffAccountRecord[]> {
  const res = await fetch('/api/admin/staff-accounts', {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const payload = (await parseJsonSafe(res)) as {
    accounts?: StaffAccountRecord[];
  } | null;
  if (res.status === 401) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể tải danh sách tài khoản nhân sự');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message ||
        (res.status >= 500
          ? `Không thể tải danh sách tài khoản nhân sự (Máy chủ tạm gián đoạn HTTP ${res.status}).`
          : 'Không thể tải danh sách tài khoản nhân sự.'),
    );
  }
  return payload?.accounts ?? [];
}

export async function provisionStaffAccountAsAdmin(input: {
  name: string;
  email: string;
  role: StaffRoleCode;
  temporaryPassword?: string;
  createdDate?: string;
}): Promise<{
  account: StaffAccountRecord;
  onboardingCredential?: OnboardingCredentialHandoff;
  persistedInMongo: boolean;
  message: string;
}> {
  const res = await fetch('/api/admin/staff-accounts', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    account?: StaffAccountRecord;
    onboardingCredential?: OnboardingCredentialHandoff;
    persistedInMongo?: boolean;
    message?: string;
  } | null;
  if (res.status === 401) {
    throw new Error('Phiên đăng nhập Admin đã hết hạn. Vui lòng đăng nhập lại để cấp tài khoản.');
  }
  if (!res.ok || !payload?.account) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể cấp tài khoản mới');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message ||
        (res.status >= 500
          ? `Không thể cấp tài khoản mới (Máy chủ tạm gián đoạn HTTP ${res.status}).`
          : 'Không thể cấp tài khoản mới.'),
    );
  }
  return {
    account: payload.account,
    onboardingCredential: payload.onboardingCredential,
    persistedInMongo: Boolean(payload.persistedInMongo),
    message: payload.message || 'Đã cấp tài khoản thành công.',
  };
}

export async function updateStaffAccountAsAdmin(
  email: string,
  patch: {
    role?: StaffRoleCode;
    status?: StaffAccountStatus;
    temporaryPassword?: string;
    resetPassword?: boolean;
  },
): Promise<{
  account: StaffAccountRecord;
  onboardingCredential?: OnboardingCredentialHandoff;
  message: string;
}> {
  const res = await fetch(`/api/admin/staff-accounts/${encodeURIComponent(email)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const payload = (await parseJsonSafe(res)) as {
    account?: StaffAccountRecord;
    onboardingCredential?: OnboardingCredentialHandoff;
    message?: string;
  } | null;
  if (res.status === 401) {
    throw new Error('Phiên đăng nhập Admin đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (!res.ok || !payload?.account) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể cập nhật tài khoản');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message || 'Không thể cập nhật tài khoản.',
    );
  }
  return {
    account: payload.account,
    onboardingCredential: payload.onboardingCredential,
    message: payload.message || 'Đã cập nhật tài khoản.',
  };
}

export async function reissueStaffInviteAsAdmin(email: string): Promise<{
  account: StaffAccountRecord;
  onboardingCredential?: OnboardingCredentialHandoff;
  message: string;
}> {
  const res = await fetch(
    `/api/admin/staff-accounts/${encodeURIComponent(email)}/reissue-invite`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    },
  );
  const payload = (await parseJsonSafe(res)) as {
    account?: StaffAccountRecord;
    onboardingCredential?: OnboardingCredentialHandoff;
    message?: string;
  } | null;
  if (!res.ok || !payload?.account) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể cấp lại lời mời cho tài khoản');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message || 'Không thể cấp lại lời mời.',
    );
  }
  return {
    account: payload.account,
    onboardingCredential: payload.onboardingCredential,
    message: payload.message || 'Đã cấp lại mật khẩu tạm & mã mời 1 lần.',
  };
}

export async function revokeStaffInviteAsAdmin(email: string): Promise<{
  account: StaffAccountRecord;
  message: string;
}> {
  const res = await fetch(
    `/api/admin/staff-accounts/${encodeURIComponent(email)}/revoke-invite`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    },
  );
  const payload = (await parseJsonSafe(res)) as {
    account?: StaffAccountRecord;
    message?: string;
  } | null;
  if (!res.ok || !payload?.account) {
    const err = extractApiError(payload, '');
    if (res.status === 403 && !err.message) {
      throw await diagnoseStaffForbiddenError('Không thể thu hồi mã mời');
    }
    throw new ApiRequestError(
      res.status,
      err.code,
      err.message || 'Không thể thu hồi mã mời.',
    );
  }
  return {
    account: payload.account,
    message: payload.message || 'Đã thu hồi mã mời.',
  };
}

export async function acceptStaffInvite(input: {
  email: string;
  inviteToken: string;
  newPassword: string;
  confirmPassword: string;
  rememberMe?: boolean;
  platform?: ClientPlatform;
}): Promise<StaffLoginResponse> {
  const platform = input.platform ?? detectCurrentClientPlatform();
  const res = await fetch('/api/auth/accept-invite', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      inviteToken: input.inviteToken.trim(),
      newPassword: input.newPassword,
      confirmPassword: input.confirmPassword,
      rememberMe: input.rememberMe !== false,
      platform,
    }),
  });
  const payload = (await parseJsonSafe(res)) as {
    mfaRequired?: boolean;
    challengeToken?: string;
    user?: AuthUser;
    token?: string;
    persistedInMongo?: boolean;
    message?: string;
  } | null;

  if (res.ok && payload?.mfaRequired && payload.challengeToken && payload.user) {
    return {
      mfaRequired: true,
      challengeToken: payload.challengeToken,
      user: { ...payload.user, platform, provider: 'password' },
      platform,
      message: payload.message || 'Vui lòng hoàn tất xác thực TOTP MFA.',
    };
  }

  if (!res.ok || !payload?.user || !payload.token) {
    const err = extractApiError(
      payload,
      'Mã mời không hợp lệ, đã hết hạn hoặc đã bị thu hồi.',
    );
    throw new ApiRequestError(res.status, err.code, err.message);
  }

  setMemorySessionToken(payload.token);
  return {
    mfaRequired: false,
    user: { ...payload.user, platform, provider: 'password' },
    storageStatus: buildUnifiedStorageStatus(
      platform,
      Boolean(payload.persistedInMongo),
      payload.message || 'Đã kích hoạt tài khoản thành công.',
    ),
  };
}

export async function changeStaffPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; passwordChangedAt?: string; user?: AuthUser; message: string }> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    ok?: boolean;
    token?: string;
    passwordChangedAt?: string;
    user?: AuthUser;
    message?: string;
  } | null;
  if (res.status === 401) {
    const err = extractApiError(payload, 'Mật khẩu hiện tại không chính xác hoặc phiên đăng nhập đã hết hạn.');
    throw new ApiRequestError(401, err.code, err.message);
  }
  if (!res.ok || !payload?.ok) {
    const err = extractApiError(payload, 'Không thể đổi mật khẩu tài khoản.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  if (payload.token) {
    setMemorySessionToken(payload.token);
  }
  return {
    ok: true,
    passwordChangedAt: payload.passwordChangedAt,
    user: payload.user,
    message: payload.message || 'Đã đổi mật khẩu thành công.',
  };
}

export async function fetchMongoHealth(): Promise<MongoHealthInfo> {
  try {
    const response = await fetch('/api/db/health', {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as {
      mongodb: MongoHealthInfo;
    };
    return data.mongodb;
  } catch (error) {
    return {
      configured: false,
      connected: false,
      status: 'error',
      latencyMs: null,
      message:
        error instanceof Error
          ? `MongoDB health endpoint unreachable: ${error.message}`
          : 'Unable to reach MongoDB health endpoint.',
    };
  }
}

export async function fetchAdminDbDiagnostics(): Promise<AdminDbDiagnostics | null> {
  try {
    const res = await fetch('/api/admin/db-diagnostics', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as AdminDbDiagnostics;
  } catch {
    return null;
  }
}

export async function runDualDatabaseHealthCheck(
  platformOverride?: ClientPlatform,
): Promise<DualDbHealthReport> {
  const platform = platformOverride ?? detectCurrentClientPlatform();
  const [mongodb, firebase] = await Promise.all([fetchMongoHealth(), checkFirebaseConnection()]);

  return {
    checkedAt: new Date().toISOString(),
    platform,
    targetEngine: resolveStorageEngine(platform),
    mongodb,
    firebase,
  };
}

export async function fetchDashboardState(): Promise<DashboardStatePayload> {
  const res = await fetch('/api/dashboard/state', {
    method: 'GET',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const payload = await parseJsonSafe(res);
  if (!res.ok) {
    const err = extractApiError(
      payload,
      `Không thể tải dữ liệu bảng điều khiển (HTTP ${res.status}).`,
    );
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload as DashboardStatePayload;
}

export async function syncWorkspaceRecordToTargetDb(input: {
  recordId: string;
  moduleId: string;
  code: string;
  title: string;
  subtitle: string;
  metricValue: string;
  status: 'pending' | 'in_progress' | 'completed' | 'alert';
  actionLabel?: string;
  completedLabel?: string;
  assignedRole?: UserRoleCode;
}): Promise<{ synced: boolean; engine: 'mongodb'; message: string }> {
  const res = await fetch('/api/users/records', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    persistedInMongo?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.persistedInMongo) {
    const err = extractApiError(
      payload,
      `Không thể lưu bản ghi vào cơ sở dữ liệu (HTTP ${res.status}).`,
    );
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return {
    synced: true,
    engine: 'mongodb',
    message: payload.message || 'Đã lưu bản ghi vào MongoDB.',
  };
}

export async function updateWorkspaceRecordStatus(
  recordId: string,
  patch: {
    status: 'pending' | 'in_progress' | 'completed' | 'alert';
    metricValue?: string;
    subtitle?: string;
    title?: string;
    assignedRole?: UserRoleCode;
    expectedVersion?: number;
  },
): Promise<{ synced: boolean; message: string; version?: number }> {
  const res = await fetch(`/api/users/records/${encodeURIComponent(recordId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const payload = (await parseJsonSafe(res)) as {
    persistedInMongo?: boolean;
    message?: string;
    version?: number;
  } | null;
  if (!res.ok || !payload?.persistedInMongo) {
    const err = extractApiError(payload, 'Không thể cập nhật trạng thái bản ghi trong cơ sở dữ liệu.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return {
    synced: true,
    version: payload.version,
    message: payload.message || 'Đã cập nhật bản ghi.',
  };
}

export async function saveDashboardSettings(
  input: DashboardSettingsState,
): Promise<{ saved: boolean; settings: DashboardSettingsState; message: string }> {
  const res = await fetch('/api/users/settings', {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    saved?: boolean;
    settings?: DashboardSettingsState;
    message?: string;
  } | null;
  if (!res.ok || !payload?.saved || !payload.settings) {
    const err = extractApiError(payload, 'Không thể lưu cài đặt vào cơ sở dữ liệu.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return {
    saved: true,
    settings: payload.settings,
    message: payload.message || 'Đã lưu cài đặt.',
  };
}

export async function markDashboardNotificationsRead(readIds: string[]): Promise<string[]> {
  const res = await fetch('/api/users/notifications/read', {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ readIds }),
  });
  const payload = (await parseJsonSafe(res)) as {
    saved?: boolean;
    readIds?: string[];
  } | null;
  if (!res.ok || !payload?.saved) {
    const err = extractApiError(payload, 'Không thể lưu trạng thái đã đọc thông báo.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload.readIds ?? readIds;
}

export async function toggleScheduleSlotState(
  slotId: string,
  completed: boolean,
): Promise<string[]> {
  const res = await fetch(`/api/users/schedule/${encodeURIComponent(slotId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ completed }),
  });
  const payload = (await parseJsonSafe(res)) as {
    saved?: boolean;
    completedIds?: string[];
  } | null;
  if (!res.ok || !payload?.saved || !Array.isArray(payload.completedIds)) {
    const err = extractApiError(payload, 'Không thể lưu trạng thái lịch trình vào cơ sở dữ liệu.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload.completedIds;
}

export interface AiPreviewApiResponse {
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

export async function runAiPreviewApi(input: {
  templateId: string;
  prompt: string;
  tone: 'Concise' | 'Detailed' | 'Executive';
}): Promise<AiPreviewApiResponse> {
  const res = await fetch('/api/ai/preview', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonSafe(res);
  if (!res.ok) {
    const err = extractApiError(payload, `Không thể chạy AI Preview (HTTP ${res.status}).`);
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return payload as AiPreviewApiResponse;
}

export async function submitWorkspaceRequestApi(input: {
  email: string;
  templateId: string;
  category: string;
}): Promise<{ ok: boolean; workspaceId: string; email: string; message: string }> {
  const res = await fetch('/api/workspaces', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    ok?: boolean;
    workspaceId?: string;
    email?: string;
    savedInDb?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.ok || !payload.savedInDb || !payload.workspaceId) {
    const err = extractApiError(payload, 'Không thể lưu yêu cầu kích hoạt Workspace.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return {
    ok: true,
    workspaceId: payload.workspaceId,
    email: payload.email || input.email,
    message: payload.message || 'Đã lưu yêu cầu kích hoạt Workspace.',
  };
}

export async function submitContactTicketApi(input: {
  name: string;
  email: string;
  topic: string;
  message: string;
  website?: string;
}): Promise<{ ok: boolean; ticketCode: string; emailSent: boolean; message: string }> {
  const res = await fetch('/api/contact', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = (await parseJsonSafe(res)) as {
    ok?: boolean;
    ticketCode?: string;
    savedInDb?: boolean;
    emailSent?: boolean;
    message?: string;
  } | null;
  if (!res.ok || !payload?.ok || !payload.savedInDb || !payload.ticketCode) {
    const err = extractApiError(payload, 'Không thể gửi yêu cầu liên hệ.');
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  return {
    ok: true,
    ticketCode: payload.ticketCode,
    emailSent: Boolean(payload.emailSent),
    message: payload.message || 'Đã lưu yêu cầu liên hệ.',
  };
}
