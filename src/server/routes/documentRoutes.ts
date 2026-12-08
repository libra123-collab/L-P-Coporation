import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { COLLECTIONS } from '../dbSchema';
import { appendAuditEntry, enqueueOutboxEvent } from '../idempotency';
import { getActivePolicy, MAX_DOCUMENT_BINARY_BYTES, PolicyNotConfiguredError } from '../policies';
import {
  createNotificationForRecipients,
  enforcePermission,
  sendSuccess,
  type AuthedWorkflowRequest,
  type DocumentBinaryStore,
  type WorkflowRouteDeps,
} from '../workflowShared';

function sanitizeBaseFilename(rawName: string): string {
  const base = path.basename(rawName.replace(/\\/g, '/'));
  return base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120) || 'document.bin';
}

function matchesMagicBytes(mimeType: string, buf: Buffer): boolean {
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'application/zip' || mimeType.includes('officedocument')) {
    return buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b;
  }
  if (mimeType === 'text/plain') {
    return !buf.includes(0x00);
  }
  return false;
}

function verifyScannerSecret(headerSecret: string, expectedSecret: string): boolean {
  const a = Buffer.from(headerSecret);
  const b = Buffer.from(expectedSecret);
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

class LocalPrivateDiskDocumentStore implements DocumentBinaryStore {
  backendName = 'local_private_disk' as const;
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(storageKey: string): string {
    const absTarget = path.resolve(this.rootDir, storageKey);
    if (!absTarget.startsWith(this.rootDir + path.sep)) {
      throw new Error('PATH_TRAVERSAL_BLOCKED');
    }
    return absTarget;
  }

  async saveBinary(storageKey: string, buffer: Buffer): Promise<void> {
    const absTarget = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(absTarget), { recursive: true });
    await fs.writeFile(absTarget, buffer);
  }

  async readBinary(storageKey: string): Promise<Buffer> {
    const absTarget = this.resolveSafePath(storageKey);
    return fs.readFile(absTarget);
  }
}

export function createDocumentRouter(deps: WorkflowRouteDeps): Router {
  const router = Router();
  const allowDemoFallback = deps.nodeEnv !== 'production';
  const storageRoot = path.resolve(deps.documentStorageDir || path.join(process.cwd(), 'storage', 'private-docs'));
  const binaryStore: DocumentBinaryStore =
    deps.documentBinaryStore ?? new LocalPrivateDiskDocumentStore(storageRoot);

  async function resolveDocumentContext(db: Awaited<ReturnType<WorkflowRouteDeps['requireMongoDb']>>['db'], versionId: string, actorId: string) {
    const version = await db.collection<{
      versionId: string;
      documentId: string;
      parentType: string;
      parentId: string;
      category: 'technical' | 'customer_input' | 'deliverable' | 'financial_voucher' | 'hr_candidate';
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string | null;
      storageKey: string;
      storageBackend?: string;
      scanStatus: 'PENDING_SCAN' | 'SAFE' | 'REJECTED' | 'INFECTED' | 'FAILED';
      scanProvider?: string | null;
      scanAttempts?: number;
      version: number;
      createdBy: string;
    }>(COLLECTIONS.documentVersions).findOne({ versionId });
    if (!version) return null;

    let customerId: string | undefined;
    let assessmentEngineerId: string | null = null;
    let projectLeadId: string | null = null;
    let activeProjectMemberIds: string[] = [];

    if (version.parentType === 'service_request') {
      const reqDoc = await db
        .collection<{ customerId: string }>(COLLECTIONS.serviceRequests)
        .findOne({ requestId: version.parentId });
      customerId = reqDoc?.customerId;
      const ass = await db
        .collection<{ engineerId: string }>(COLLECTIONS.technicalAssessments)
        .findOne({ requestId: version.parentId, engineerId: actorId });
      assessmentEngineerId = ass?.engineerId ?? null;
    } else if (version.parentType === 'project') {
      const prj = await db
        .collection<{ customerId: string; leadId: string }>(COLLECTIONS.projects)
        .findOne({ projectId: version.parentId });
      customerId = prj?.customerId;
      projectLeadId = prj?.leadId ?? null;
      const members = await db
        .collection<{ userId: string }>(COLLECTIONS.projectMembers)
        .find({ projectId: version.parentId, active: true })
        .limit(100)
        .toArray();
      activeProjectMemberIds = members.map((m) => m.userId);
    } else if (version.parentType === 'order') {
      const ord = await db
        .collection<{ customerId: string }>(COLLECTIONS.orders)
        .findOne({ orderId: version.parentId });
      customerId = ord?.customerId;
    }

    const activeGrant = await db.collection<{
      grantId: string;
      granteeId: string;
      actions: string[];
      expiresAt: string | null;
      revokedAt: string | null;
    }>(COLLECTIONS.documentAccessGrants).findOne({
      documentVersionId: versionId,
      granteeId: actorId,
      revokedAt: null,
    });

    return {
      version,
      customerId,
      assessmentEngineerId,
      projectLeadId,
      activeProjectMemberIds,
      activeGrant,
    };
  }

  // 1. Initialize Private Document Upload
  router.post(
    '/documents/upload-init',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN_HR_BOUNDARY', 'HR không được phép tải lên tài liệu nghiệp vụ khách hàng.');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const parentType = typeof body?.parentType === 'string' ? body.parentType.trim() : '';
      const parentId = typeof body?.parentId === 'string' ? body.parentId.trim() : '';
      const category = (body?.category || 'technical') as
        | 'technical'
        | 'customer_input'
        | 'deliverable'
        | 'financial_voucher';
      const rawFilename = typeof body?.filename === 'string' ? body.filename.trim() : '';
      const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const sizeBytes = Number(body?.sizeBytes ?? 0);

      if (!parentType || !parentId || !rawFilename || !mimeType || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
        deps.sendApiError(req, res, 422, 'INVALID_UPLOAD_METADATA', 'Thiếu metadata tệp hợp lệ.');
        return;
      }

      // Reject path traversal sequences immediately
      if (rawFilename.includes('..') || rawFilename.includes('\0')) {
        deps.sendApiError(req, res, 400, 'INVALID_FILENAME', 'Tên tệp chứa ký tự không an toàn.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      let policy;
      try {
        policy = await getActivePolicy(db, 'document_security_policy', {
          nodeEnv: deps.nodeEnv,
          allowDemoSeedFallback: allowDemoFallback,
        });
      } catch (err) {
        if (err instanceof PolicyNotConfiguredError) {
          deps.sendApiError(req, res, 409, err.code, err.message);
          return;
        }
        throw err;
      }

      const policyMaxBytes = Number(policy.values.maxFileSizeBytes ?? MAX_DOCUMENT_BINARY_BYTES);
      const maxBytes = Math.min(policyMaxBytes, MAX_DOCUMENT_BINARY_BYTES);
      const allowedMimes = Array.isArray(policy.values.allowedMimeTypes)
        ? (policy.values.allowedMimeTypes as string[])
        : ['application/pdf'];
      if (sizeBytes > maxBytes) {
        deps.sendApiError(req, res, 422, 'FILE_TOO_LARGE', `Kích thước tệp vượt giới hạn tối đa ${maxBytes} bytes (${Math.round(maxBytes / (1024 * 1024))} MB).`);
        return;
      }
      if (!allowedMimes.includes(mimeType)) {
        deps.sendApiError(req, res, 422, 'UNSUPPORTED_MIME_TYPE', `Loại tệp '${mimeType}' không nằm trong danh sách cho phép.`);
        return;
      }

      let customerId: string | undefined;
      let assessmentEngineerId: string | null = null;
      let activeProjectMemberIds: string[] = [];
      if (parentType === 'service_request') {
        const sr = await db.collection<{ customerId: string }>(COLLECTIONS.serviceRequests).findOne({ requestId: parentId });
        if (!sr) {
          deps.sendApiError(req, res, 404, 'PARENT_NOT_FOUND', 'Không tìm thấy hồ sơ yêu cầu.');
          return;
        }
        customerId = sr.customerId;
        const ass = await db
          .collection<{ engineerId: string }>(COLLECTIONS.technicalAssessments)
          .findOne({ requestId: parentId, engineerId: actor.userId });
        assessmentEngineerId = ass?.engineerId ?? null;
      } else if (parentType === 'project') {
        const prj = await db.collection<{ customerId: string }>(COLLECTIONS.projects).findOne({ projectId: parentId });
        if (!prj) {
          deps.sendApiError(req, res, 404, 'PARENT_NOT_FOUND', 'Không tìm thấy dự án.');
          return;
        }
        customerId = prj.customerId;
        const members = await db
          .collection<{ userId: string }>(COLLECTIONS.projectMembers)
          .find({ projectId: parentId, active: true })
          .limit(100)
          .toArray();
        activeProjectMemberIds = members.map((m) => m.userId);
      } else if (parentType === 'order') {
        const ord = await db.collection<{ customerId: string }>(COLLECTIONS.orders).findOne({ orderId: parentId });
        if (!ord) {
          deps.sendApiError(req, res, 404, 'PARENT_NOT_FOUND', 'Không tìm thấy đơn hàng.');
          return;
        }
        customerId = ord.customerId;
      }

      if (
        !enforcePermission(req, res, deps, 'document:upload', {
          customerId,
          assessmentEngineerId,
          activeProjectMemberIds,
          documentCategory: category,
        })
      ) {
        return;
      }

      const safeName = sanitizeBaseFilename(rawFilename);
      const documentId =
        typeof body?.documentId === 'string' && body.documentId.trim()
          ? body.documentId.trim()
          : `DOC-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;

      const latestVersions = await db
        .collection<{ version: number }>(COLLECTIONS.documentVersions)
        .find({ documentId })
        .sort({ version: -1 })
        .limit(1)
        .toArray();
      const nextVersion = (latestVersions[0]?.version ?? 0) + 1;
      const versionId = `DOCV-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const storageKey = `${parentType}/${parentId}/${documentId}/v${nextVersion}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
      const nowIso = new Date().toISOString();

      await db.collection(COLLECTIONS.documents).updateOne(
        { documentId },
        {
          $setOnInsert: {
            documentId,
            parentType,
            parentId,
            category,
            createdBy: actor.userId,
            createdAt: nowIso,
          },
          $set: { latestVersionId: versionId, latestVersion: nextVersion, updatedAt: nowIso },
        },
        { upsert: true },
      );

      const versionDoc = {
        versionId,
        documentId,
        parentType,
        parentId,
        category,
        originalName: safeName,
        mimeType,
        sizeBytes,
        checksumSha256: null as string | null,
        storageKey,
        scanStatus: 'PENDING_SCAN' as const,
        version: nextVersion,
        createdBy: actor.userId,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.documentVersions).insertOne(versionDoc);

      await appendAuditEntry(db, {
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'document_upload_init',
        resourceType: 'document_version',
        resourceId: versionId,
        result: 'success',
        afterState: 'PENDING_SCAN',
        version: nextVersion,
        requestId: req.requestId,
      });

      sendSuccess(req, res, { documentVersion: versionDoc }, 201);
    }),
  );

  // 2. Upload & Scan Binary Content (Private Disk Storage + SHA-256 + Malware Gate)
  router.post(
    '/documents/:versionId/upload-content',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const versionId = decodeURIComponent(req.params.versionId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await resolveDocumentContext(db, versionId, req.sessionUser!.userId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'DOCUMENT_NOT_FOUND', 'Không tìm thấy phiên bản tài liệu.');
        return;
      }
      if (ctx.version.createdBy !== req.sessionUser!.userId && req.sessionUser!.role !== 'AD') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Chỉ người khởi tạo tải lên mới được nạp nội dung tệp.');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const contentBase64 = typeof body?.contentBase64 === 'string' ? body.contentBase64.trim() : '';
      if (!contentBase64) {
        deps.sendApiError(req, res, 422, 'MISSING_FILE_CONTENT', 'Thiếu nội dung tệp mã hóa base64.');
        return;
      }

      const fileBuf = Buffer.from(contentBase64, 'base64');
      if (fileBuf.length === 0 || fileBuf.length > MAX_DOCUMENT_BINARY_BYTES) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_FILE_SIZE',
          `Kích thước dữ liệu tải lên không hợp lệ (tối đa ${MAX_DOCUMENT_BINARY_BYTES} bytes).`,
        );
        return;
      }

      const magicValid = matchesMagicBytes(ctx.version.mimeType, fileBuf);
      const checksumSha256 = crypto.createHash('sha256').update(fileBuf).digest('hex');

      // Scanner gate: never blindly mark SAFE in production when scanner isn't configured!
      const scannerFlag = typeof body?.scannerVerdict === 'string' ? body.scannerVerdict.trim().toUpperCase() : '';
      let scanStatus: 'PENDING_SCAN' | 'SAFE' | 'REJECTED' | 'INFECTED' | 'FAILED' = 'PENDING_SCAN';
      let scanProvider: string | null = null;
      if (!magicValid) {
        scanStatus = 'REJECTED';
        scanProvider = 'magic_bytes_gate';
      } else if ((deps.nodeEnv !== 'production' || deps.allowDevDemoScanner) && (scannerFlag === 'SAFE' || scannerFlag === 'REJECTED')) {
        scanStatus = scannerFlag;
        scanProvider = 'dev_demo_scanner';
      }

      try {
        await binaryStore.saveBinary(ctx.version.storageKey, fileBuf);
      } catch (err) {
        if (err instanceof Error && err.message === 'PATH_TRAVERSAL_BLOCKED') {
          deps.sendApiError(req, res, 400, 'PATH_TRAVERSAL_BLOCKED', 'Đường dẫn lưu trữ không hợp lệ.');
          return;
        }
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.documentVersions).updateOne(
        { versionId },
        {
          $set: {
            checksumSha256,
            sizeBytes: fileBuf.length,
            storageBackend: binaryStore.backendName,
            scanStatus,
            scanProvider,
            scanAttempts: scanStatus === 'PENDING_SCAN' ? 0 : 1,
            scannedAt: scanStatus === 'PENDING_SCAN' ? null : nowIso,
            updatedAt: nowIso,
          },
        },
      );

      if (scanStatus === 'PENDING_SCAN') {
        await enqueueOutboxEvent(db, {
          eventType: 'DocumentScanRequested',
          aggregateType: 'document_version',
          aggregateId: versionId,
          recipientIds: [],
          payload: {
            versionId,
            storageKey: ctx.version.storageKey,
            storageBackend: binaryStore.backendName,
            checksumSha256,
            mimeType: ctx.version.mimeType,
            sizeBytes: fileBuf.length,
          },
        });
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'document_upload_finalized',
        resourceType: 'document_version',
        resourceId: versionId,
        result: scanStatus === 'REJECTED' ? 'blocked' : 'success',
        afterState: scanStatus,
        meta: { checksumSha256, magicValid, storageBackend: binaryStore.backendName },
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.documentVersions).findOne({ versionId });
      sendSuccess(req, res, { documentVersion: updated });
    }),
  );

  // 2b. Authenticated Internal Malware Scanner Callback (F-06 Production AV Gate)
  router.post(
    '/documents/:versionId/scan-result',
    deps.asyncHandler(async (req, res) => {
      const expectedSecret = (deps.scannerWebhookSecret ?? process.env.DOCUMENT_SCANNER_SECRET ?? '').trim();
      if (!expectedSecret) {
        deps.sendApiError(
          req,
          res,
          503,
          'SCANNER_SECRET_NOT_CONFIGURED',
          'Dịch vụ callback quét mã độc (DOCUMENT_SCANNER_SECRET) chưa được cấu hình.',
        );
        return;
      }

      const providedSecret = String(req.headers['x-scanner-secret'] || '').trim();
      if (!verifyScannerSecret(providedSecret, expectedSecret)) {
        deps.sendApiError(req, res, 401, 'INVALID_SCANNER_SECRET', 'Xác thực scanner không hợp lệ.');
        return;
      }

      const versionId = decodeURIComponent(req.params.versionId || '').trim();
      const body = req.body as Record<string, unknown>;
      const rawVerdict = typeof body?.verdict === 'string' ? body.verdict.trim().toUpperCase() : '';
      const allowedVerdicts = new Set(['SAFE', 'INFECTED', 'REJECTED', 'FAILED']);
      if (!allowedVerdicts.has(rawVerdict)) {
        deps.sendApiError(req, res, 422, 'INVALID_SCAN_VERDICT', 'Kết quả quét phải là SAFE, INFECTED, REJECTED hoặc FAILED.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const version = await db.collection<{
        versionId: string;
        checksumSha256: string | null;
        scanStatus: string;
        scanAttempts?: number;
        createdBy: string;
        originalName: string;
      }>(COLLECTIONS.documentVersions).findOne({ versionId });
      if (!version) {
        deps.sendApiError(req, res, 404, 'DOCUMENT_NOT_FOUND', 'Không tìm thấy phiên bản tài liệu.');
        return;
      }

      const reportedChecksum = typeof body?.checksumSha256 === 'string' ? body.checksumSha256.trim().toLowerCase() : '';
      if (reportedChecksum && version.checksumSha256 && reportedChecksum !== version.checksumSha256.toLowerCase()) {
        deps.sendApiError(req, res, 409, 'CHECKSUM_MISMATCH', 'Checksum SHA-256 báo cáo không khớp phiên bản tài liệu.');
        return;
      }

      const nowIso = new Date().toISOString();
      const scanProvider = typeof body?.scannerName === 'string' && body.scannerName.trim()
        ? body.scannerName.trim().slice(0, 64)
        : 'external_av_worker';
      const scanDetail = typeof body?.detail === 'string' ? body.detail.trim().slice(0, 240) : null;
      const nextAttempts = (version.scanAttempts ?? 0) + 1;

      await db.collection(COLLECTIONS.documentVersions).updateOne(
        { versionId },
        {
          $set: {
            scanStatus: rawVerdict,
            scanProvider,
            scanDetail,
            scanAttempts: nextAttempts,
            scannedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      );

      await appendAuditEntry(db, {
        actorId: `scanner:${scanProvider}`,
        actorRole: 'SYSTEM',
        action: 'document_malware_scan_completed',
        resourceType: 'document_version',
        resourceId: versionId,
        result: rawVerdict === 'SAFE' ? 'success' : 'blocked',
        beforeState: version.scanStatus,
        afterState: rawVerdict,
        meta: { scanProvider, scanDetail, attempts: nextAttempts },
        requestId: req.requestId,
      });

      if (rawVerdict === 'INFECTED' || rawVerdict === 'REJECTED') {
        await createNotificationForRecipients(db, {
          recipientIds: [version.createdBy],
          eventId: 'DocumentScanBlocked',
          title: `Tài liệu ${version.originalName} bị chặn do quét an toàn (${rawVerdict})`,
          body: scanDetail || 'Tệp không đạt kiểm tra an toàn và đã bị khóa tải xuống.',
          resourceType: 'document_version',
          resourceId: versionId,
        });
      }

      const updated = await db.collection(COLLECTIONS.documentVersions).findOne({ versionId });
      sendSuccess(req, res, { documentVersion: updated });
    }),
  );

  // 3. List Documents (Strictly filtered by actor scope & category)
  router.get(
    '/documents',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN_HR_BOUNDARY', 'HR không được phép xem tài liệu khách hàng/dự án.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const allVersions = await db
        .collection<{
          versionId: string;
          category: 'technical' | 'customer_input' | 'deliverable' | 'financial_voucher';
        }>(COLLECTIONS.documentVersions)
        .find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();

      const visible = [];
      for (const v of allVersions) {
        const ctx = await resolveDocumentContext(db, v.versionId, actor.userId);
        if (!ctx) continue;
        if (actor.role === 'ACC' && v.category !== 'financial_voucher') continue;
        if (actor.role === 'KH' && ctx.customerId !== actor.userId) continue;
        if (
          actor.role === 'KT' &&
          ctx.assessmentEngineerId !== actor.userId &&
          !ctx.activeProjectMemberIds.includes(actor.userId) &&
          !ctx.activeGrant
        ) {
          continue;
        }
        visible.push(ctx.version);
      }

      sendSuccess(req, res, { documents: visible });
    }),
  );

  // 4. Grant & Revoke Scoped Access (UC-13)
  router.post(
    '/documents/:versionId/grants',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      const versionId = decodeURIComponent(req.params.versionId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await resolveDocumentContext(db, versionId, req.sessionUser!.userId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'DOCUMENT_NOT_FOUND', 'Không tìm thấy phiên bản tài liệu.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'document:grant_manage', {
          customerId: ctx.customerId,
          projectLeadId: ctx.projectLeadId,
          activeProjectMemberIds: ctx.activeProjectMemberIds,
        })
      ) {
        return;
      }

      const body = req.body as Record<string, unknown>;
      const granteeId = typeof body?.granteeId === 'string' ? body.granteeId.trim() : '';
      const actions = Array.isArray(body?.actions)
        ? body.actions.filter((a): a is string => a === 'view_metadata' || a === 'download')
        : [];
      const expiresAt = typeof body?.expiresAt === 'string' ? body.expiresAt.trim() : null;
      if (!granteeId || actions.length === 0) {
        deps.sendApiError(req, res, 422, 'INVALID_GRANT_PAYLOAD', 'Cần granteeId và ít nhất một action (view_metadata hoặc download).');
        return;
      }

      const grantDoc = {
        grantId: `GRT-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        documentVersionId: versionId,
        documentId: ctx.version.documentId,
        granteeId,
        actions,
        expiresAt,
        revokedAt: null as string | null,
        grantedBy: req.sessionUser!.userId,
        createdAt: new Date().toISOString(),
      };
      await db.collection(COLLECTIONS.documentAccessGrants).insertOne(grantDoc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'document_grant_created',
        resourceType: 'document_access_grant',
        resourceId: grantDoc.grantId,
        result: 'success',
        afterState: 'ACTIVE',
        meta: { versionId, granteeId, actions, expiresAt },
        requestId: req.requestId,
      });

      sendSuccess(req, res, { grant: grantDoc }, 201);
    }),
  );

  router.post(
    '/documents/grants/:grantId/revoke',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      const grantId = decodeURIComponent(req.params.grantId || '').trim();
      const { db } = await deps.requireMongoDb();
      const grant = await db.collection<{
        grantId: string;
        documentVersionId: string;
        granteeId: string;
        revokedAt: string | null;
      }>(COLLECTIONS.documentAccessGrants).findOne({ grantId });
      if (!grant) {
        deps.sendApiError(req, res, 404, 'GRANT_NOT_FOUND', 'Không tìm thấy quyền truy cập.');
        return;
      }
      const ctx = await resolveDocumentContext(db, grant.documentVersionId, req.sessionUser!.userId);
      if (
        !enforcePermission(req, res, deps, 'document:grant_manage', {
          customerId: ctx?.customerId,
          projectLeadId: ctx?.projectLeadId,
          activeProjectMemberIds: ctx?.activeProjectMemberIds,
        })
      ) {
        return;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.documentAccessGrants).updateOne(
        { grantId },
        { $set: { revokedAt: nowIso, revokedBy: req.sessionUser!.userId } },
      );

      await enqueueOutboxEvent(db, {
        eventType: 'AccessGrantRevoked',
        aggregateType: 'document_access_grant',
        aggregateId: grantId,
        recipientIds: [grant.granteeId],
        payload: { versionId: grant.documentVersionId },
      });
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'document_grant_revoked',
        resourceType: 'document_access_grant',
        resourceId: grantId,
        result: 'success',
        beforeState: 'ACTIVE',
        afterState: 'REVOKED',
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.documentAccessGrants).findOne({ grantId });
      sendSuccess(req, res, { grant: updated });
    }),
  );

  // 5. Controlled Gateway Download (UC-14, AT-01, AT-04, AT-10)
  router.get(
    '/documents/:versionId/download',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const versionId = decodeURIComponent(req.params.versionId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await resolveDocumentContext(db, versionId, req.sessionUser!.userId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'DOCUMENT_NOT_FOUND', 'Không tìm thấy phiên bản tài liệu.');
        return;
      }

      if (
        !enforcePermission(req, res, deps, 'document:download', {
          customerId: ctx.customerId,
          assessmentEngineerId: ctx.assessmentEngineerId,
          projectLeadId: ctx.projectLeadId,
          activeProjectMemberIds: ctx.activeProjectMemberIds,
          documentCategory: ctx.version.category,
          documentScanStatus: ctx.version.scanStatus,
          grant: ctx.activeGrant,
        })
      ) {
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'document_download_denied',
          resourceType: 'document_version',
          resourceId: versionId,
          result: 'blocked',
          reason: 'permission_or_grant_denied',
          requestId: req.requestId,
        });
        return;
      }

      if (ctx.version.scanStatus !== 'SAFE') {
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'document_download_blocked_scan',
          resourceType: 'document_version',
          resourceId: versionId,
          result: 'blocked',
          reason: `scan_status_${ctx.version.scanStatus}`,
          requestId: req.requestId,
        });
        deps.sendApiError(
          req,
          res,
          403,
          'DOCUMENT_NOT_SAFE',
          `Tài liệu đang ở trạng thái kiểm tra an toàn '${ctx.version.scanStatus}', chưa được phép tải xuống.`,
        );
        return;
      }

      let fileBuf: Buffer;
      try {
        fileBuf = await binaryStore.readBinary(ctx.version.storageKey);
      } catch {
        deps.sendApiError(req, res, 404, 'DOCUMENT_BINARY_MISSING', 'Không tìm thấy nội dung tệp trong kho lưu trữ riêng tư.');
        return;
      }

      await db.collection(COLLECTIONS.documentDownloadEvents).insertOne({
        downloadId: `DL-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        versionId,
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        checksumSha256: ctx.version.checksumSha256,
        servedAt: new Date().toISOString(),
      });
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'document_download_served',
        resourceType: 'document_version',
        resourceId: versionId,
        result: 'success',
        requestId: req.requestId,
      });

      res.setHeader('Content-Type', ctx.version.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${ctx.version.originalName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(fileBuf);
    }),
  );

  return router;
}
