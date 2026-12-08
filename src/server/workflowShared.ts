import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Db } from 'mongodb';
import { COLLECTIONS, type FixedRoleCode } from './dbSchema';
import { authorizeAction, type AuthActor, type PermissionAction, type ResourceAccessContext } from './permissions';

export interface SessionClaimsShape {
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

export interface AuthedWorkflowRequest extends Request {
  requestId?: string;
  sessionUser?: SessionClaimsShape;
  authMethod?: 'cookie' | 'bearer';
  staffAccount?: {
    userId?: string;
    email: string;
    role: string;
    approvalScope?: string[] | null;
    mfaEnabled?: boolean;
  };
}

export interface DocumentBinaryStore {
  backendName: 'local_private_disk' | 'object_store';
  saveBinary: (storageKey: string, buffer: Buffer) => Promise<void>;
  readBinary: (storageKey: string) => Promise<Buffer>;
}

export interface WorkflowRouteDeps {
  nodeEnv: string;
  requireMongoDb: () => Promise<{ db: Db; databaseName: string }>;
  requireSession: (req: Request, res: Response, next: NextFunction) => void;
  requireStaffMfaVerified: (req: Request, res: Response, next: NextFunction) => void;
  sendApiError: (
    req: AuthedWorkflowRequest,
    res: Response,
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) => void;
  asyncHandler: (
    fn: (req: AuthedWorkflowRequest, res: Response, next: NextFunction) => Promise<void> | void,
  ) => (req: Request, res: Response, next: NextFunction) => void;
  provisionStaffAccount?: (input: {
    name: string;
    email: string;
    role: 'AD' | 'ACC' | 'CS' | 'KT' | 'HR';
    temporaryPassword?: string;
    departmentId?: string | null;
    position?: string | null;
    createdByEmail: string;
  }) => Promise<{
    userId: string;
    code: string;
    email: string;
    role: string;
    onboardingCredential: {
      temporaryPassword: string;
      inviteToken: string;
      expiresAt: string;
      mustChangePassword: boolean;
      singleUse: boolean;
    };
  }>;
  webhookSecrets?: Record<string, string>;
  scannerWebhookSecret?: string;
  documentStorageDir?: string;
  documentBinaryStore?: DocumentBinaryStore;
  allowDevDemoScanner?: boolean;
}

export function toAuthActor(req: AuthedWorkflowRequest): AuthActor {
  const s = req.sessionUser!;
  return {
    userId: s.userId,
    email: s.email,
    role: s.role as FixedRoleCode,
    authKind: s.authKind,
    mfaVerified: Boolean(s.mfaVerified),
    approvalScope: req.staffAccount?.approvalScope ?? undefined,
  };
}

export function enforcePermission(
  req: AuthedWorkflowRequest,
  res: Response,
  deps: WorkflowRouteDeps,
  action: PermissionAction,
  ctx: ResourceAccessContext = {},
): boolean {
  const actor = toAuthActor(req);
  const decision = authorizeAction(actor, action, ctx);
  if (!decision.allowed) {
    deps.sendApiError(req, res, decision.statusCode, decision.code, decision.reason);
    return false;
  }
  return true;
}

export function parsePagination(req: Request): { page: number; limit: number; skip: number } {
  const rawPage = Number(req.query.page ?? 1);
  const rawLimit = Number(req.query.limit ?? 20);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : 20;
  return { page, limit, skip: (page - 1) * limit };
}

export async function createNotificationForRecipients(
  db: Db,
  input: {
    recipientIds: string[];
    eventId: string;
    title: string;
    body: string;
    resourceType: string;
    resourceId: string;
  },
): Promise<void> {
  const nowIso = new Date().toISOString();
  const uniqueRecipients = Array.from(new Set(input.recipientIds.filter(Boolean)));
  for (const recipientId of uniqueRecipients) {
    await db.collection(COLLECTIONS.notifications).insertOne({
      notificationId: `NTF-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
      recipientId,
      eventId: input.eventId,
      title: input.title,
      body: input.body,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      channel: 'in_app',
      readAt: null,
      createdAt: nowIso,
    });
  }
}

export function sendSuccess<T>(
  req: AuthedWorkflowRequest,
  res: Response,
  data: T,
  statusCode = 200,
  meta: Record<string, unknown> = {},
) {
  res.status(statusCode).json({
    data,
    meta,
    error: null,
    requestId: req.requestId || 'unknown',
  });
}
