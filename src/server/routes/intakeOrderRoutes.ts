import crypto from 'node:crypto';
import { Router } from 'express';
import {
  COLLECTIONS,
  assertValidMinorMoney,
  type CurrencyCode,
} from '../dbSchema';
import {
  appendAuditEntry,
  enqueueOutboxEvent,
  executeIdempotentCommand,
  IdempotencyConflictError,
} from '../idempotency';
import {
  DEMO_SEED_POLICIES,
  getActivePolicy,
  PolicyNotConfiguredError,
  seedDemoPoliciesIfEmpty,
  type PolicyKey,
} from '../policies';
import {
  assertTransition,
  InvalidStateTransitionError,
  type QuoteState,
  type ServiceRequestState,
} from '../stateMachines';
import {
  createNotificationForRecipients,
  enforcePermission,
  parsePagination,
  sendSuccess,
  type AuthedWorkflowRequest,
  type WorkflowRouteDeps,
} from '../workflowShared';

export interface ServiceCatalogItemDoc {
  code: string;
  group: 'design_support' | 'management_support' | 'document_security';
  name: string;
  description: string;
  baseCurrency: 'VND' | 'USD';
  basePriceMinor: number;
  defaultMilestones?: Array<{ title: string }>;
  requiredFields: string[];
  checklist: string[];
  active: boolean;
  version: number;
  updatedAt: string;
}

const DEFAULT_PRICE_BY_GROUP: Record<ServiceCatalogItemDoc['group'], number> = {
  design_support: 8_000_000,
  management_support: 12_000_000,
  document_security: 6_000_000,
};

const DEFAULT_CATALOG_ITEMS: ServiceCatalogItemDoc[] = [
  {
    code: 'SRV-DESIGN-01',
    group: 'design_support',
    name: 'Hỗ trợ thiết kế sản phẩm & kiến trúc đồ án',
    description:
      'Tư vấn phân tích yêu cầu, thiết kế wireframe/UI-UX, kiến trúc kỹ thuật và hồ sơ đặc tả trong phạm vi hợp đồng.',
    baseCurrency: 'VND',
    basePriceMinor: 8_000_000,
    defaultMilestones: [
      { title: 'Phân tích yêu cầu & cấu trúc nghiệp vụ' },
      { title: 'Thiết kế giao diện & luồng màn hình chính' },
      { title: 'Hoàn thiện tài liệu kiến trúc & bàn giao' },
    ],
    requiredFields: ['goal', 'scope', 'deliverableFormat'],
    checklist: ['Mục tiêu thiết kế rõ ràng', 'Phạm vi chức năng/màn hình', 'Thời hạn mong muốn'],
    active: true,
    version: 1,
    updatedAt: '2026-11-26T00:00:00.000Z',
  },
  {
    code: 'SRV-MGMT-01',
    group: 'management_support',
    name: 'Hỗ trợ quản lý tiến độ, mốc & nghiệm thu dự án',
    description:
      'Tổ chức kế hoạch mốc (milestone), phân công nhân sự kỹ thuật, theo dõi Kanban/QA, quản lý thay đổi và nghiệm thu.',
    baseCurrency: 'VND',
    basePriceMinor: 12_000_000,
    defaultMilestones: [
      { title: 'Lập kế hoạch mốc & phân công nhân sự KT' },
      { title: 'Kiểm soát tiến độ, QA & thay đổi phạm vi' },
      { title: 'Tổng hợp nghiệm thu & bàn giao cuối kỳ' },
    ],
    requiredFields: ['goal', 'scope', 'targetMilestones'],
    checklist: ['Danh mục hạng mục quản lý', 'Lịch mốc dự kiến', 'Tiêu chí nghiệm thu'],
    active: true,
    version: 1,
    updatedAt: '2026-11-26T00:00:00.000Z',
  },
  {
    code: 'SRV-SEC-01',
    group: 'document_security',
    name: 'Bảo mật tài liệu & kiểm soát truy cập theo phiên bản',
    description:
      'Lưu trữ riêng tư tài liệu đồ án/dự án, kiểm tra an toàn tệp, quản lý checksum phiên bản và cấp/thu hồi quyền tải.',
    baseCurrency: 'VND',
    basePriceMinor: 6_000_000,
    defaultMilestones: [
      { title: 'Thiết lập kho tài liệu riêng tư & phân quyền' },
      { title: 'Kiểm tra an toàn tệp & xác thực checksum' },
      { title: 'Bàn giao & kiểm toán nhật ký truy cập' },
    ],
    requiredFields: ['goal', 'scope', 'sensitivityLevel'],
    checklist: ['Phân loại tài liệu', 'Danh sách người nhận quyền', 'Thời hạn hiệu lực grant'],
    active: true,
    version: 1,
    updatedAt: '2026-11-26T00:00:00.000Z',
  },
];

export function createIntakeOrderRouter(deps: WorkflowRouteDeps): Router {
  const router = Router();
  const allowDemoFallback = deps.nodeEnv !== 'production';

  function handleDomainError(req: AuthedWorkflowRequest, res: unknown, err: unknown): boolean {
    const r = res as Parameters<WorkflowRouteDeps['sendApiError']>[1];
    if (err instanceof InvalidStateTransitionError) {
      deps.sendApiError(req, r, 409, err.code, err.message, {
        entity: err.entity,
        fromState: err.fromState,
        toState: err.toState,
      });
      return true;
    }
    if (err instanceof PolicyNotConfiguredError) {
      deps.sendApiError(req, r, 409, err.code, err.message, { policyKey: err.policyKey });
      return true;
    }
    if (err instanceof IdempotencyConflictError) {
      deps.sendApiError(req, r, 409, err.code, err.message);
      return true;
    }
    return false;
  }

  // 1. Configurable Service Catalog (3 grounded service groups)
  router.get(
    '/catalog/services',
    deps.asyncHandler(async (req, res) => {
      const { db } = await deps.requireMongoDb();
      let items: ServiceCatalogItemDoc[] = await db
        .collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog)
        .find({ active: true })
        .sort({ code: 1, version: -1 })
        .limit(100)
        .toArray();

      if (items.length === 0) {
        for (const item of DEFAULT_CATALOG_ITEMS) {
          await db.collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog).updateOne(
            { code: item.code, version: item.version },
            { $setOnInsert: item },
            { upsert: true },
          );
        }
        items = DEFAULT_CATALOG_ITEMS;
      } else {
        // Deduplicate by code keeping latest version and backfill missing pricing on legacy seeded documents
        const deduped = new Map<string, ServiceCatalogItemDoc>();
        for (const rawItem of items) {
          const fallbackPrice = DEFAULT_PRICE_BY_GROUP[rawItem.group] ?? 8_000_000;
          const validCurrency: 'VND' | 'USD' = rawItem.baseCurrency === 'USD' ? 'USD' : 'VND';
          const hasValidPrice =
            typeof rawItem.basePriceMinor === 'number' &&
            Number.isFinite(rawItem.basePriceMinor) &&
            rawItem.basePriceMinor >= 0;
          const normalizedItem: ServiceCatalogItemDoc = {
            ...rawItem,
            baseCurrency: validCurrency,
            basePriceMinor: hasValidPrice ? rawItem.basePriceMinor : fallbackPrice,
          };
          if (!hasValidPrice || !rawItem.baseCurrency) {
            await db
              .collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog)
              .updateOne(
                { code: rawItem.code, version: rawItem.version },
                {
                  $set: {
                    baseCurrency: normalizedItem.baseCurrency,
                    basePriceMinor: normalizedItem.basePriceMinor,
                  },
                },
              );
          }
          if (!deduped.has(normalizedItem.code)) {
            deduped.set(normalizedItem.code, normalizedItem);
          }
        }
        items = Array.from(deduped.values());
      }

      sendSuccess(req, res, { services: items });
    }),
  );

  router.post(
    '/catalog/services',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:policy_manage')) return;
      const body = req.body as Record<string, unknown>;
      const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase().slice(0, 32) : '';
      const group = body?.group;
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 140) : '';
      const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const baseCurrency: 'VND' | 'USD' = body?.baseCurrency === 'USD' ? 'USD' : 'VND';
      const rawPrice = Number(body?.basePriceMinor);
      if (
        !code ||
        (group !== 'design_support' && group !== 'management_support' && group !== 'document_security') ||
        name.length < 3 ||
        !Number.isFinite(rawPrice) ||
        rawPrice < 0
      ) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_CATALOG_SERVICE',
          'Dịch vụ phải thuộc 1 trong 3 nhóm (design_support, management_support, document_security) với mã, tên và giá tham chiếu hợp lệ (>= 0).',
        );
        return;
      }

      const basePriceMinor = assertValidMinorMoney(Math.round(rawPrice), baseCurrency).amountMinor;

      const { db } = await deps.requireMongoDb();
      const latest = await db
        .collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog)
        .find({ code })
        .sort({ version: -1 })
        .limit(1)
        .toArray();
      const nextVersion = (latest[0]?.version ?? 0) + 1;
      const nowIso = new Date().toISOString();

      await db
        .collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog)
        .updateOne({ code, active: true }, { $set: { active: false } });

      const defaultMilestones = Array.isArray(body?.defaultMilestones)
        ? body.defaultMilestones
            .filter(
              (m): m is { title: string } =>
                Boolean(m) && typeof (m as { title?: unknown }).title === 'string' && (m as { title: string }).title.trim().length > 0,
            )
            .map((m) => ({ title: m.title.trim().slice(0, 120) }))
            .slice(0, 10)
        : latest[0]?.defaultMilestones;

      const doc: ServiceCatalogItemDoc = {
        code,
        group,
        name,
        description,
        baseCurrency,
        basePriceMinor,
        defaultMilestones,
        requiredFields: Array.isArray(body?.requiredFields)
          ? body.requiredFields.filter((f): f is string => typeof f === 'string').slice(0, 20)
          : latest[0]?.requiredFields ?? ['goal', 'scope'],
        checklist: Array.isArray(body?.checklist)
          ? body.checklist.filter((f): f is string => typeof f === 'string').slice(0, 20)
          : latest[0]?.checklist ?? [],
        active: body?.active !== false,
        version: nextVersion,
        updatedAt: nowIso,
      };
      await db.collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog).insertOne(doc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorEmail: req.sessionUser!.email,
        actorRole: req.sessionUser!.role,
        action: 'catalog_service_upsert',
        resourceType: 'service_catalog',
        resourceId: `${code}:v${nextVersion}`,
        result: 'success',
        version: nextVersion,
        requestId: req.requestId,
      });

      sendSuccess(req, res, { service: doc }, 201);
    }),
  );

  // 2. Versioned Policy Config & Dev/Test Seed (Section J)
  router.get(
    '/policies',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:policy_manage')) return;
      const { db } = await deps.requireMongoDb();
      const rows = await db
        .collection(COLLECTIONS.policies)
        .find({ active: true })
        .sort({ policyKey: 1 })
        .limit(50)
        .toArray();
      sendSuccess(req, res, {
        policies: rows,
        availableKeys: Object.keys(DEMO_SEED_POLICIES),
        defaults: DEMO_SEED_POLICIES,
        nodeEnv: deps.nodeEnv,
      });
    }),
  );

  router.put(
    '/policies/:policyKey',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:policy_manage')) return;
      const policyKey = decodeURIComponent(req.params.policyKey || '') as PolicyKey;
      if (!(policyKey in DEMO_SEED_POLICIES)) {
        deps.sendApiError(req, res, 422, 'INVALID_POLICY_KEY', 'Mã chính sách không hợp lệ.');
        return;
      }
      const body = req.body as Record<string, unknown>;
      const values = body?.values && typeof body.values === 'object' ? (body.values as Record<string, unknown>) : null;
      if (!values) {
        deps.sendApiError(req, res, 422, 'INVALID_POLICY_VALUES', 'Cần cung cấp object values cho chính sách.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const latest = await db
        .collection<{ version: number }>(COLLECTIONS.policies)
        .find({ policyKey })
        .sort({ version: -1 })
        .limit(1)
        .toArray();
      const nextVersion = (latest[0]?.version ?? 0) + 1;
      const nowIso = new Date().toISOString();

      await db
        .collection(COLLECTIONS.policies)
        .updateOne({ policyKey, active: true }, { $set: { active: false } });

      const nextDoc = {
        policyKey,
        version: nextVersion,
        active: true,
        isDemoSeed: false,
        values,
        approvedBy: req.sessionUser!.userId,
        approvedAt: nowIso,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.policies).insertOne(nextDoc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorEmail: req.sessionUser!.email,
        actorRole: req.sessionUser!.role,
        action: 'policy_update',
        resourceType: 'policy',
        resourceId: `${policyKey}:v${nextVersion}`,
        result: 'success',
        version: nextVersion,
        requestId: req.requestId,
      });

      sendSuccess(req, res, { policy: nextDoc });
    }),
  );

  router.post(
    '/policies/seed-demo',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:policy_manage')) return;
      if (deps.nodeEnv === 'production') {
        deps.sendApiError(
          req,
          res,
          403,
          'DEMO_SEED_FORBIDDEN_PROD',
          'Không được seed chính sách demo trên môi trường production.',
        );
        return;
      }
      const { db } = await deps.requireMongoDb();
      const inserted = await seedDemoPoliciesIfEmpty(db);
      sendSuccess(req, res, { inserted, isDemoSeed: true });
    }),
  );

  // 3. Service Requests (UC-01 & UC-02)
  router.get(
    '/requests',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        deps.sendApiError(
          req,
          res,
          403,
          'FORBIDDEN_HR_BOUNDARY',
          'Nhân sự (HR) không được phép truy cập danh sách yêu cầu khách hàng.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      const { page, limit } = parsePagination(req);
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const serviceFilter = typeof req.query.serviceCode === 'string' ? req.query.serviceCode.trim() : '';

      const filter: Record<string, unknown> = {};
      if (actor.role === 'KH') {
        filter.customerId = actor.userId;
      } else if (actor.role === 'CS') {
        filter.$or = [
          { csAssigneeId: null },
          { csAssigneeId: { $exists: false } },
          { csAssigneeId: actor.userId },
          { delegatedCsIds: actor.userId },
        ];
      } else if (actor.role === 'KT') {
        const assignedAssessments = await db
          .collection<{ requestId: string }>(COLLECTIONS.technicalAssessments)
          .find({ engineerId: actor.userId })
          .limit(200)
          .toArray();
        const requestIds = Array.from(new Set(assignedAssessments.map((a) => a.requestId)));
        filter.requestId = { $in: requestIds };
      } else if (actor.role === 'ACC') {
        deps.sendApiError(
          req,
          res,
          403,
          'FORBIDDEN_ACC_REQUESTS',
          'Kế toán (ACC) truy cập theo đơn hàng, thanh toán và sổ cái tài chính.',
        );
        return;
      }

      if (statusFilter) filter.status = statusFilter;
      if (serviceFilter) filter.serviceCode = serviceFilter;

      const all = await db
        .collection(COLLECTIONS.serviceRequests)
        .find(filter)
        .sort({ updatedAt: -1 })
        .limit(500)
        .toArray();
      const items = all.slice((page - 1) * limit, page * limit);

      sendSuccess(req, res, { requests: items }, 200, {
        page,
        limit,
        total: all.length,
      });
    }),
  );

  router.get(
    '/requests/:requestId',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const doc = await db.collection<{
        requestId: string;
        customerId: string;
        csAssigneeId?: string | null;
        delegatedCsIds?: string[];
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });

      if (!doc) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu dịch vụ.');
        return;
      }

      let assessmentEngineerId: string | null = null;
      if (req.sessionUser!.role === 'KT') {
        const ass = await db
          .collection<{ engineerId: string }>(COLLECTIONS.technicalAssessments)
          .findOne({ requestId, engineerId: req.sessionUser!.userId });
        assessmentEngineerId = ass?.engineerId ?? null;
      }

      if (
        !enforcePermission(req, res, deps, 'service_request:read', {
          customerId: doc.customerId,
          csAssigneeId: doc.csAssigneeId ?? null,
          delegatedCsIds: doc.delegatedCsIds,
          assessmentEngineerId,
        })
      ) {
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'service_request_read_denied',
          resourceType: 'service_request',
          resourceId: requestId,
          result: 'blocked',
          requestId: req.requestId,
        });
        return;
      }

      const [assessments, quotes] = await Promise.all([
        db
          .collection(COLLECTIONS.technicalAssessments)
          .find({ requestId })
          .sort({ version: -1 })
          .limit(20)
          .toArray(),
        db.collection(COLLECTIONS.quotes).find({ requestId }).sort({ version: -1 }).limit(20).toArray(),
      ]);

      sendSuccess(req, res, { request: doc, assessments, quotes });
    }),
  );

  router.post(
    '/requests',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'service_request:create')) return;
      const body = req.body as Record<string, unknown>;
      const serviceCode = typeof body?.serviceCode === 'string' ? body.serviceCode.trim() : '';
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
      const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 3000) : '';
      const scope = typeof body?.scope === 'string' ? body.scope.trim().slice(0, 2000) : '';
      const dueAt = typeof body?.dueAt === 'string' ? body.dueAt.trim() : '';
      const acceptedTerms = body?.acceptedTerms === true;

      if (!serviceCode || !title) {
        deps.sendApiError(req, res, 422, 'INVALID_REQUEST_DRAFT', 'Cần chọn dịch vụ và nhập tiêu đề yêu cầu.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const catalog = await db
        .collection<ServiceCatalogItemDoc>(COLLECTIONS.serviceCatalog)
        .findOne({ code: serviceCode, active: true });
      const effectiveCatalog =
        catalog ?? DEFAULT_CATALOG_ITEMS.find((item) => item.code === serviceCode && item.active);
      if (!effectiveCatalog) {
        deps.sendApiError(req, res, 422, 'UNKNOWN_SERVICE_CODE', 'Dịch vụ được chọn không tồn tại hoặc đã ngừng.');
        return;
      }

      const nowIso = new Date().toISOString();
      const requestId = `SREQ-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const doc = {
        requestId,
        requestCode: `REQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        customerId: req.sessionUser!.userId,
        customerEmail: req.sessionUser!.email,
        customerName: req.sessionUser!.name,
        serviceCode: effectiveCatalog.code,
        serviceGroup: effectiveCatalog.group,
        serviceName: effectiveCatalog.name,
        title,
        description,
        scope,
        dueAt: dueAt || null,
        acceptedTerms,
        attachmentVersionIds: Array.isArray(body?.attachmentVersionIds)
          ? body.attachmentVersionIds.filter((id): id is string => typeof id === 'string').slice(0, 20)
          : [],
        csAssigneeId: null as string | null,
        infoRequestNote: null as string | null,
        infoRequestDueAt: null as string | null,
        rejectionReason: null as string | null,
        status: 'DRAFT' as ServiceRequestState,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await db.collection(COLLECTIONS.serviceRequests).insertOne(doc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorEmail: req.sessionUser!.email,
        actorRole: req.sessionUser!.role,
        action: 'service_request_draft_create',
        resourceType: 'service_request',
        resourceId: requestId,
        result: 'success',
        afterState: 'DRAFT',
        version: 1,
        requestId: req.requestId,
      });

      sendSuccess(req, res, { request: doc }, 201);
    }),
  );

  router.patch(
    '/requests/:requestId',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const existing = await db.collection<{
        requestId: string;
        customerId: string;
        status: ServiceRequestState;
        version: number;
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });
      if (!existing) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'service_request:update_draft', {
          customerId: existing.customerId,
        })
      ) {
        return;
      }
      if (existing.status !== 'DRAFT' && existing.status !== 'NEEDS_INFO') {
        deps.sendApiError(
          req,
          res,
          409,
          'REQUEST_NOT_EDITABLE',
          `Không thể chỉnh sửa nội dung khi yêu cầu đang ở trạng thái ${existing.status}.`,
        );
        return;
      }

      const body = req.body as Record<string, unknown>;
      const updates: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
        version: existing.version + 1,
      };
      if (typeof body?.title === 'string' && body.title.trim()) updates.title = body.title.trim().slice(0, 160);
      if (typeof body?.description === 'string') updates.description = body.description.trim().slice(0, 3000);
      if (typeof body?.scope === 'string') updates.scope = body.scope.trim().slice(0, 2000);
      if (typeof body?.dueAt === 'string') updates.dueAt = body.dueAt.trim() || null;
      if (typeof body?.acceptedTerms === 'boolean') updates.acceptedTerms = body.acceptedTerms;

      if (existing.status === 'NEEDS_INFO') {
        assertTransition('service_request', 'NEEDS_INFO', 'UNDER_REVIEW');
        updates.status = 'UNDER_REVIEW';
      }

      await db.collection(COLLECTIONS.serviceRequests).updateOne(
        { requestId, version: existing.version },
        { $set: updates },
      );
      const updated = await db.collection(COLLECTIONS.serviceRequests).findOne({ requestId });
      sendSuccess(req, res, { request: updated });
    }),
  );

  router.post(
    '/requests/:requestId/submit',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const existing = await db.collection<{
        requestId: string;
        requestCode: string;
        customerId: string;
        title: string;
        description: string;
        scope: string;
        dueAt: string | null;
        acceptedTerms: boolean;
        status: ServiceRequestState;
        version: number;
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });

      if (!existing) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'service_request:submit', {
          customerId: existing.customerId,
        })
      ) {
        return;
      }

      try {
        await getActivePolicy(db, 'academic_integrity_and_ip_terms', {
          nodeEnv: deps.nodeEnv,
          allowDemoSeedFallback: allowDemoFallback,
        });
        assertTransition('service_request', existing.status, 'SUBMITTED');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      // UC-01 missing mandatory fields keeps DRAFT
      if (!existing.description || existing.description.length < 10 || !existing.scope || !existing.dueAt || !existing.acceptedTerms) {
        deps.sendApiError(
          req,
          res,
          422,
          'INCOMPLETE_REQUEST_FIELDS',
          'Thiếu mô tả (>=10 ký tự), phạm vi, thời hạn hoặc xác nhận điều khoản dịch vụ. Yêu cầu vẫn giữ ở DRAFT.',
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const resUpdate = await db.collection(COLLECTIONS.serviceRequests).updateOne(
        { requestId, status: existing.status, version: existing.version },
        {
          $set: {
            status: 'SUBMITTED',
            submittedAt: nowIso,
            updatedAt: nowIso,
            version: existing.version + 1,
          },
        },
      );
      if (resUpdate.matchedCount === 0) {
        deps.sendApiError(req, res, 409, 'VERSION_CONFLICT', 'Yêu cầu đã được cập nhật đồng thời.');
        return;
      }

      const csStaff = await db
        .collection<{ userId?: string; code: string }>(COLLECTIONS.staffAccounts)
        .find({ role: 'CS', status: 'active' })
        .limit(50)
        .toArray();
      const recipientIds = csStaff.map((s) => s.userId || s.code);

      const eventId = await enqueueOutboxEvent(db, {
        eventType: 'RequestSubmitted',
        aggregateType: 'service_request',
        aggregateId: requestId,
        recipientIds,
        payload: { requestCode: existing.requestCode, title: existing.title },
      });
      await createNotificationForRecipients(db, {
        recipientIds,
        eventId,
        title: `Yêu cầu mới ${existing.requestCode}`,
        body: `Khách hàng vừa gửi yêu cầu "${existing.title}" vào hàng đợi CS.`,
        resourceType: 'service_request',
        resourceId: requestId,
      });
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'service_request_submit',
        resourceType: 'service_request',
        resourceId: requestId,
        result: 'success',
        beforeState: existing.status,
        afterState: 'SUBMITTED',
        version: existing.version + 1,
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.serviceRequests).findOne({ requestId });
      sendSuccess(req, res, { request: updated });
    }),
  );

  // UC-02 Atomic CS Queue Claim
  router.post(
    '/requests/:requestId/claim',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'service_request:claim')) return;
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const existing = await db.collection<{
        requestId: string;
        status: ServiceRequestState;
        csAssigneeId: string | null;
        version: number;
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });
      if (!existing) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu.');
        return;
      }

      if (existing.csAssigneeId && existing.csAssigneeId !== req.sessionUser!.userId) {
        deps.sendApiError(
          req,
          res,
          409,
          'REQUEST_ALREADY_CLAIMED',
          'Yêu cầu đã được nhân viên CS khác tiếp nhận xử lý.',
        );
        return;
      }

      try {
        assertTransition('service_request', existing.status, 'UNDER_REVIEW');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      const claimRes = await db.collection(COLLECTIONS.serviceRequests).updateOne(
        { requestId, status: 'SUBMITTED', csAssigneeId: null, version: existing.version },
        {
          $set: {
            csAssigneeId: req.sessionUser!.userId,
            status: 'UNDER_REVIEW',
            claimedAt: nowIso,
            updatedAt: nowIso,
            version: existing.version + 1,
          },
        },
      );
      if (claimRes.matchedCount === 0) {
        deps.sendApiError(req, res, 409, 'REQUEST_CLAIM_CONFLICT', 'Yêu cầu đã được tiếp nhận bởi người khác.');
        return;
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'service_request_claim',
        resourceType: 'service_request',
        resourceId: requestId,
        result: 'success',
        beforeState: 'SUBMITTED',
        afterState: 'UNDER_REVIEW',
        version: existing.version + 1,
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.serviceRequests).findOne({ requestId });
      sendSuccess(req, res, { request: updated });
    }),
  );

  // UC-02 CS Verify / Request Info / Assign Assessment to KT / Reject
  router.post(
    '/requests/:requestId/verify',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const existing = await db.collection<{
        requestId: string;
        requestCode: string;
        customerId: string;
        csAssigneeId: string | null;
        delegatedCsIds?: string[];
        status: ServiceRequestState;
        version: number;
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });
      if (!existing) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'service_request:verify', {
          customerId: existing.customerId,
          csAssigneeId: existing.csAssigneeId,
          delegatedCsIds: existing.delegatedCsIds,
        })
      ) {
        return;
      }

      const body = req.body as Record<string, unknown>;
      const decision = typeof body?.decision === 'string' ? body.decision.trim().toUpperCase() : '';
      const nowIso = new Date().toISOString();

      if (decision === 'NEEDS_INFO') {
        const note = typeof body?.note === 'string' ? body.note.trim() : '';
        if (note.length < 5) {
          deps.sendApiError(req, res, 422, 'MISSING_INFO_NOTE', 'Cần ghi rõ thông tin cần khách hàng bổ sung.');
          return;
        }
        try {
          assertTransition('service_request', existing.status, 'NEEDS_INFO');
        } catch (err) {
          if (handleDomainError(req, res, err)) return;
          throw err;
        }
        await db.collection(COLLECTIONS.serviceRequests).updateOne(
          { requestId, version: existing.version },
          {
            $set: {
              status: 'NEEDS_INFO',
              infoRequestNote: note,
              infoRequestDueAt: typeof body?.infoDueAt === 'string' ? body.infoDueAt : null,
              updatedAt: nowIso,
              version: existing.version + 1,
            },
          },
        );
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'service_request_needs_info',
          resourceType: 'service_request',
          resourceId: requestId,
          result: 'success',
          beforeState: existing.status,
          afterState: 'NEEDS_INFO',
          reason: note,
          requestId: req.requestId,
        });
      } else if (decision === 'REJECT') {
        const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
        if (reason.length < 5) {
          deps.sendApiError(req, res, 422, 'MISSING_REJECTION_REASON', 'Từ chối yêu cầu bắt buộc phải có lý do.');
          return;
        }
        try {
          assertTransition('service_request', existing.status, 'REJECTED');
        } catch (err) {
          if (handleDomainError(req, res, err)) return;
          throw err;
        }
        await db.collection(COLLECTIONS.serviceRequests).updateOne(
          { requestId, version: existing.version },
          {
            $set: {
              status: 'REJECTED',
              rejectionReason: reason,
              updatedAt: nowIso,
              version: existing.version + 1,
            },
          },
        );
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'service_request_reject',
          resourceType: 'service_request',
          resourceId: requestId,
          result: 'success',
          beforeState: existing.status,
          afterState: 'REJECTED',
          reason,
          requestId: req.requestId,
        });
      } else if (decision === 'SEND_TO_ASSESSMENT') {
        const engineerId = typeof body?.engineerId === 'string' ? body.engineerId.trim() : '';
        if (!engineerId) {
          deps.sendApiError(req, res, 422, 'MISSING_ENGINEER_ID', 'Cần chỉ định Kỹ thuật viên (KT) đánh giá.');
          return;
        }
        const ktStaff = await db
          .collection<{ userId?: string; code: string; role: string; status: string }>(COLLECTIONS.staffAccounts)
          .findOne({ $or: [{ userId: engineerId }, { code: engineerId }] } as never);
        if (!ktStaff || ktStaff.role !== 'KT' || ktStaff.status !== 'active') {
          deps.sendApiError(req, res, 422, 'INVALID_ENGINEER', 'Kỹ thuật viên được phân công không hợp lệ hoặc không hoạt động.');
          return;
        }
        try {
          assertTransition('service_request', existing.status, 'ASSESSMENT_PENDING');
        } catch (err) {
          if (handleDomainError(req, res, err)) return;
          throw err;
        }

        const existingAss = await db
          .collection<{ version: number }>(COLLECTIONS.technicalAssessments)
          .find({ requestId })
          .sort({ version: -1 })
          .limit(1)
          .toArray();
        const assVersion = (existingAss[0]?.version ?? 0) + 1;
        const assessmentId = `ASM-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;

        await db.collection(COLLECTIONS.technicalAssessments).insertOne({
          assessmentId,
          requestId,
          engineerId: ktStaff.userId || ktStaff.code,
          version: assVersion,
          status: 'ASSIGNED',
          feasibility: null,
          proposedScope: null,
          estimatedEffortHours: null,
          riskSummary: null,
          plannedMilestones: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        await db.collection(COLLECTIONS.serviceRequests).updateOne(
          { requestId, version: existing.version },
          {
            $set: {
              status: 'ASSESSMENT_PENDING',
              assignedEngineerId: ktStaff.userId || ktStaff.code,
              updatedAt: nowIso,
              version: existing.version + 1,
            },
          },
        );
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'assessment_assign',
          resourceType: 'service_request',
          resourceId: requestId,
          result: 'success',
          beforeState: existing.status,
          afterState: 'ASSESSMENT_PENDING',
          meta: { assessmentId, engineerId: ktStaff.userId || ktStaff.code },
          requestId: req.requestId,
        });
      } else {
        deps.sendApiError(req, res, 422, 'INVALID_VERIFY_DECISION', 'Quyết định xác minh phải là NEEDS_INFO, REJECT hoặc SEND_TO_ASSESSMENT.');
        return;
      }

      const updated = await db.collection(COLLECTIONS.serviceRequests).findOne({ requestId });
      sendSuccess(req, res, { request: updated });
    }),
  );

  // UC-03 Technical Assessment (KT BEFORE Project exists)
  router.post(
    '/requests/:requestId/assessments',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const requestId = decodeURIComponent(req.params.requestId || '').trim();
      const { db } = await deps.requireMongoDb();
      const serviceReq = await db.collection<{
        requestId: string;
        status: ServiceRequestState;
        version: number;
      }>(COLLECTIONS.serviceRequests).findOne({ requestId });
      if (!serviceReq) {
        deps.sendApiError(req, res, 404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu.');
        return;
      }

      const assignedAss = await db
        .collection<{
          assessmentId: string;
          engineerId: string;
          version: number;
          status: string;
        }>(COLLECTIONS.technicalAssessments)
        .findOne({ requestId, engineerId: req.sessionUser!.userId });

      if (
        !enforcePermission(req, res, deps, 'assessment:evaluate', {
          assessmentEngineerId: assignedAss?.engineerId ?? null,
        })
      ) {
        return;
      }

      if (!assignedAss || (assignedAss.status !== 'ASSIGNED' && assignedAss.status !== 'IN_PROGRESS')) {
        deps.sendApiError(req, res, 409, 'ASSESSMENT_LOCKED', 'Assessment không ở trạng thái cho phép đánh giá hoặc đã chốt.');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const feasible = body?.feasible === true;
      const targetState = feasible ? 'FEASIBLE' : 'NOT_FEASIBLE';
      const proposedScope = typeof body?.proposedScope === 'string' ? body.proposedScope.trim() : '';
      const estimatedEffortHours = Number(body?.estimatedEffortHours ?? 0);
      const riskSummary = typeof body?.riskSummary === 'string' ? body.riskSummary.trim() : '';
      const plannedMilestones = Array.isArray(body?.plannedMilestones) ? body.plannedMilestones : [];

      if (feasible && (!proposedScope || !Number.isFinite(estimatedEffortHours) || estimatedEffortHours <= 0 || plannedMilestones.length === 0)) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_ASSESSMENT_PAYLOAD',
          'Đánh giá khả thi cần phạm vi kỹ thuật, số giờ ước tính > 0 và ít nhất 1 mốc dự kiến.',
        );
        return;
      }

      try {
        assertTransition('technical_assessment', assignedAss.status, targetState);
        if (feasible) {
          assertTransition('service_request', serviceReq.status, 'ASSESSED');
        }
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.technicalAssessments).updateOne(
        { assessmentId: assignedAss.assessmentId },
        {
          $set: {
            status: targetState,
            feasibility: feasible ? 'FEASIBLE' : 'NOT_FEASIBLE',
            proposedScope,
            estimatedEffortHours,
            riskSummary,
            plannedMilestones,
            evaluatedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      );

      if (feasible) {
        await db.collection(COLLECTIONS.serviceRequests).updateOne(
          { requestId, version: serviceReq.version },
          {
            $set: {
              status: 'ASSESSED',
              updatedAt: nowIso,
              version: serviceReq.version + 1,
            },
          },
        );
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'assessment_evaluate',
        resourceType: 'technical_assessment',
        resourceId: assignedAss.assessmentId,
        result: 'success',
        beforeState: assignedAss.status,
        afterState: targetState,
        version: assignedAss.version,
        requestId: req.requestId,
      });

      const updatedAss = await db
        .collection(COLLECTIONS.technicalAssessments)
        .findOne({ assessmentId: assignedAss.assessmentId });
      sendSuccess(req, res, { assessment: updatedAss });
    }),
  );

  // 4. Quotes, Exception Approvals, & Customer Acceptance -> Order (UC-04, UC-05, UC-06)
  router.get(
    '/quotes',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN_HR_BOUNDARY', 'HR không được phép xem báo giá khách hàng.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const filter: Record<string, unknown> = {};
      if (actor.role === 'KH') {
        filter.customerId = actor.userId;
      } else if (actor.role === 'CS') {
        const scopedRequests = await db
          .collection<{ requestId: string }>(COLLECTIONS.serviceRequests)
          .find({
            $or: [
              { csAssigneeId: null },
              { csAssigneeId: { $exists: false } },
              { csAssigneeId: actor.userId },
              { delegatedCsIds: actor.userId },
            ],
          })
          .limit(300)
          .toArray();
        const allowedRequestIds = scopedRequests.map((r) => r.requestId);
        filter.$or = [
          { createdBy: actor.userId },
          { requestId: { $in: allowedRequestIds } },
        ];
      } else if (actor.role === 'KT') {
        const assignedAssessments = await db
          .collection<{ requestId: string }>(COLLECTIONS.technicalAssessments)
          .find({ engineerId: actor.userId })
          .limit(200)
          .toArray();
        filter.requestId = { $in: Array.from(new Set(assignedAssessments.map((a) => a.requestId))) };
      } else if (actor.role === 'ACC') {
        filter.status = 'ACCEPTED';
      }

      const quotes = await db
        .collection(COLLECTIONS.quotes)
        .find(filter)
        .sort({ updatedAt: -1 })
        .limit(200)
        .toArray();
      sendSuccess(req, res, { quotes });
    }),
  );

  router.post(
    '/quotes',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'quote:create')) return;
      const body = req.body as Record<string, unknown>;
      const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
      const assessmentId = typeof body?.assessmentId === 'string' ? body.assessmentId.trim() : '';
      const scope = typeof body?.scope === 'string' ? body.scope.trim() : '';
      const expiresAt = typeof body?.expiresAt === 'string' ? body.expiresAt.trim() : '';
      const paymentTerms = typeof body?.paymentTerms === 'string' ? body.paymentTerms.trim() : '';
      const currency = (body?.currency === 'USD' ? 'USD' : 'VND') as CurrencyCode;
      const subtotalMinor = Number(body?.subtotalMinor ?? 0);
      const discountMinor = Number(body?.discountMinor ?? 0);
      const lineItems = Array.isArray(body?.lineItems) ? body.lineItems : [];

      if (!requestId || !assessmentId || !scope || !expiresAt || !paymentTerms || lineItems.length === 0) {
        deps.sendApiError(req, res, 422, 'INVALID_QUOTE_FIELDS', 'Báo giá thiếu thông tin bắt buộc (request, assessment, lineItems, scope, terms, expiresAt).');
        return;
      }

      try {
        assertValidMinorMoney(subtotalMinor, currency);
        assertValidMinorMoney(discountMinor, currency);
      } catch (err) {
        deps.sendApiError(req, res, 422, 'INVALID_MONEY_AMOUNT', (err as Error).message);
        return;
      }
      if (discountMinor > subtotalMinor) {
        deps.sendApiError(req, res, 422, 'INVALID_DISCOUNT', 'Giảm giá không được lớn hơn tổng tiền.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const [serviceReq, assessment] = await Promise.all([
        db.collection<{
          requestId: string;
          customerId: string;
          csAssigneeId?: string | null;
          delegatedCsIds?: string[];
          status: string;
        }>(COLLECTIONS.serviceRequests).findOne({ requestId }),
        db.collection<{ assessmentId: string; requestId: string; status: string }>(COLLECTIONS.technicalAssessments).findOne({ assessmentId, requestId }),
      ]);

      if (!serviceReq || !assessment || assessment.status !== 'FEASIBLE') {
        deps.sendApiError(req, res, 409, 'ASSESSMENT_NOT_FEASIBLE', 'Chỉ được lập báo giá dựa trên technical assessment có kết luận FEASIBLE.');
        return;
      }

      if (
        !enforcePermission(req, res, deps, 'quote:create', {
          customerId: serviceReq.customerId,
          csAssigneeId: serviceReq.csAssigneeId ?? null,
          delegatedCsIds: serviceReq.delegatedCsIds,
        })
      ) {
        return;
      }

      let discountPolicy;
      let depositPolicy;
      try {
        [discountPolicy, depositPolicy] = await Promise.all([
          getActivePolicy(db, 'discount_refund_threshold', {
            nodeEnv: deps.nodeEnv,
            allowDemoSeedFallback: allowDemoFallback,
          }),
          getActivePolicy(db, 'deposit_funding_rule', {
            nodeEnv: deps.nodeEnv,
            allowDemoSeedFallback: allowDemoFallback,
          }),
        ]);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const maxDiscountPct = Number(discountPolicy.values.maxCsDiscountPercentWithoutAdApproval ?? 0);
      const discountPct = subtotalMinor > 0 ? (discountMinor / subtotalMinor) * 100 : 0;
      const requiresExceptionApproval = discountPct > maxDiscountPct;

      const existingQuotes = await db
        .collection<{ version: number }>(COLLECTIONS.quotes)
        .find({ requestId })
        .sort({ version: -1 })
        .limit(1)
        .toArray();
      const nextVersion = (existingQuotes[0]?.version ?? 0) + 1;

      const nowIso = new Date().toISOString();
      const quoteId = `QT-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const totalMinor = subtotalMinor - discountMinor;
      const depositPercent = Number(depositPolicy.values.minimumDepositPercent ?? 50);

      const quoteDoc = {
        quoteId,
        requestId,
        customerId: serviceReq.customerId,
        assessmentId,
        version: nextVersion,
        lineItems,
        subtotalMinor,
        discountMinor,
        amountMinor: totalMinor,
        currency,
        scope,
        expiresAt,
        paymentTerms,
        depositPercent,
        depositRequiredMinor: Math.ceil((totalMinor * depositPercent) / 100),
        requiresExceptionApproval,
        exceptionApprovalId: null as string | null,
        exceptionApproved: !requiresExceptionApproval,
        status: 'DRAFT' as QuoteState,
        createdBy: req.sessionUser!.userId,
        acceptedSnapshot: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await db.collection(COLLECTIONS.quotes).insertOne(quoteDoc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'quote_create',
        resourceType: 'quote',
        resourceId: quoteId,
        result: 'success',
        afterState: 'DRAFT',
        version: nextVersion,
        requestId: req.requestId,
      });

      sendSuccess(req, res, { quote: quoteDoc }, 201);
    }),
  );

  router.post(
    '/quotes/:quoteId/send',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'quote:send')) return;
      const quoteId = decodeURIComponent(req.params.quoteId || '').trim();
      const { db } = await deps.requireMongoDb();
      const quote = await db.collection<{
        quoteId: string;
        requestId: string;
        customerId: string;
        status: QuoteState;
        requiresExceptionApproval: boolean;
        exceptionApproved: boolean;
        amountMinor: number;
        expiresAt: string;
      }>(COLLECTIONS.quotes).findOne({ quoteId });
      if (!quote) {
        deps.sendApiError(req, res, 404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
        return;
      }
      const serviceReq = await db.collection<{
        requestId: string;
        csAssigneeId?: string | null;
        delegatedCsIds?: string[];
      }>(COLLECTIONS.serviceRequests).findOne({ requestId: quote.requestId });
      if (
        !enforcePermission(req, res, deps, 'quote:send', {
          customerId: quote.customerId,
          csAssigneeId: serviceReq?.csAssigneeId ?? null,
          delegatedCsIds: serviceReq?.delegatedCsIds,
        })
      ) {
        return;
      }

      if (quote.requiresExceptionApproval && !quote.exceptionApproved) {
        deps.sendApiError(
          req,
          res,
          409,
          'EXCEPTION_APPROVAL_REQUIRED',
          'Báo giá vượt ngưỡng chính sách, bắt buộc phải được Admin (AD) phê duyệt ngoại lệ trước khi gửi.',
        );
        return;
      }

      try {
        assertTransition('quote', quote.status, 'SENT');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db
        .collection(COLLECTIONS.quotes)
        .updateOne({ quoteId, status: 'DRAFT' }, { $set: { status: 'SENT', sentAt: nowIso, updatedAt: nowIso } });
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'quote_send',
        resourceType: 'quote',
        resourceId: quoteId,
        result: 'success',
        beforeState: 'DRAFT',
        afterState: 'SENT',
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.quotes).findOne({ quoteId });
      sendSuccess(req, res, { quote: updated });
    }),
  );

  // UC-06 Exception Approval Workflow
  router.get(
    '/exceptions',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role !== 'AD' && actor.role !== 'CS' && actor.role !== 'ACC' && actor.role !== 'KT') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Không có quyền xem danh sách duyệt ngoại lệ.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const filter = actor.role === 'AD' ? {} : { requesterId: actor.userId };
      const rows = await db
        .collection(COLLECTIONS.exceptionApprovals)
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { exceptions: rows });
    }),
  );

  router.post(
    '/exceptions',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'exception:request')) return;
      const body = req.body as Record<string, unknown>;
      const targetType = typeof body?.targetType === 'string' ? body.targetType.trim() : '';
      const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
      if (!targetType || !targetId || reason.length < 5) {
        deps.sendApiError(req, res, 422, 'INVALID_EXCEPTION_REQUEST', 'Cần đối tượng ngoại lệ và lý do (>=5 ký tự).');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const approvalId = `EXC-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const doc = {
        approvalId,
        targetType,
        targetId,
        reason,
        requesterId: req.sessionUser!.userId,
        requesterRole: req.sessionUser!.role,
        status: 'PENDING',
        approverId: null,
        decisionNote: null,
        decidedAt: null,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.exceptionApprovals).insertOne(doc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'exception_request',
        resourceType: 'exception_approval',
        resourceId: approvalId,
        result: 'success',
        afterState: 'PENDING',
        reason,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { exception: doc }, 201);
    }),
  );

  router.post(
    '/exceptions/:approvalId/decide',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      const approvalId = decodeURIComponent(req.params.approvalId || '').trim();
      const { db } = await deps.requireMongoDb();
      const existing = await db.collection<{
        approvalId: string;
        targetType: string;
        targetId: string;
        requesterId: string;
        status: string;
      }>(COLLECTIONS.exceptionApprovals).findOne({ approvalId });
      if (!existing) {
        deps.sendApiError(req, res, 404, 'EXCEPTION_NOT_FOUND', 'Không tìm thấy hồ sơ duyệt ngoại lệ.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'exception:approve', {
          requesterId: existing.requesterId,
        })
      ) {
        return;
      }

      const body = req.body as Record<string, unknown>;
      const decision = body?.decision === 'APPROVE' ? 'APPROVED' : body?.decision === 'REJECT' ? 'REJECTED' : '';
      if (!decision) {
        deps.sendApiError(req, res, 422, 'INVALID_DECISION', 'Quyết định phải là APPROVE hoặc REJECT.');
        return;
      }

      try {
        assertTransition('exception_approval', existing.status, decision);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.exceptionApprovals).updateOne(
        { approvalId, status: 'PENDING' },
        {
          $set: {
            status: decision,
            approverId: req.sessionUser!.userId,
            decisionNote: typeof body?.note === 'string' ? body.note.trim() : null,
            decidedAt: nowIso,
          },
        },
      );

      if (decision === 'APPROVED' && existing.targetType === 'quote') {
        await db.collection(COLLECTIONS.quotes).updateOne(
          { quoteId: existing.targetId },
          {
            $set: {
              exceptionApprovalId: approvalId,
              exceptionApproved: true,
              updatedAt: nowIso,
            },
          },
        );
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'exception_decide',
        resourceType: 'exception_approval',
        resourceId: approvalId,
        result: 'success',
        beforeState: 'PENDING',
        afterState: decision,
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.exceptionApprovals).findOne({ approvalId });
      sendSuccess(req, res, { exception: updated });
    }),
  );

  // UC-05 Customer Quote Accept -> Locks Snapshot & Creates Single Order (Idempotent)
  router.post(
    '/quotes/:quoteId/accept',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const quoteId = decodeURIComponent(req.params.quoteId || '').trim();
      const { db } = await deps.requireMongoDb();
      const quote = await db.collection<{
        quoteId: string;
        requestId: string;
        customerId: string;
        version: number;
        amountMinor: number;
        currency: CurrencyCode;
        scope: string;
        paymentTerms: string;
        depositPercent: number;
        depositRequiredMinor: number;
        expiresAt: string;
        status: QuoteState;
        lineItems: unknown[];
      }>(COLLECTIONS.quotes).findOne({ quoteId });

      if (!quote) {
        deps.sendApiError(req, res, 404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
        return;
      }
      if (!enforcePermission(req, res, deps, 'quote:decide', { customerId: quote.customerId })) {
        return;
      }

      const idempotencyKey =
        typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : `accept:${quoteId}:${quote.version}`;

      try {
        const result = await executeIdempotentCommand<Record<string, unknown>>(
          db,
          {
            actorId: req.sessionUser!.userId,
            command: 'quote:accept',
            resourceKey: quoteId,
            idempotencyKey,
            payload: { quoteId, version: quote.version },
          },
          async () => {
            const existingOrder = await db
              .collection(COLLECTIONS.orders)
              .findOne({ quoteId });
            if (existingOrder) {
              return { statusCode: 200, body: { quote, order: existingOrder, idempotentReplay: true } };
            }

            if (Date.parse(quote.expiresAt) < Date.now()) {
              await db
                .collection(COLLECTIONS.quotes)
                .updateOne({ quoteId, status: 'SENT' }, { $set: { status: 'EXPIRED', updatedAt: new Date().toISOString() } });
              throw new InvalidStateTransitionError('quote', 'SENT', 'EXPIRED', 'Báo giá đã hết hạn hiệu lực.');
            }

            assertTransition('quote', quote.status, 'ACCEPTED');

            const nowIso = new Date().toISOString();
            const snapshot = {
              quoteId: quote.quoteId,
              version: quote.version,
              amountMinor: quote.amountMinor,
              currency: quote.currency,
              scope: quote.scope,
              paymentTerms: quote.paymentTerms,
              depositRequiredMinor: quote.depositRequiredMinor,
              lineItems: quote.lineItems,
              acceptedBy: req.sessionUser!.userId,
              acceptedAt: nowIso,
            };

            const qUpd = await db.collection(COLLECTIONS.quotes).updateOne(
              { quoteId, status: 'SENT' },
              {
                $set: {
                  status: 'ACCEPTED',
                  acceptedSnapshot: snapshot,
                  acceptedAt: nowIso,
                  updatedAt: nowIso,
                },
              },
            );
            if (qUpd.matchedCount === 0) {
              throw new InvalidStateTransitionError('quote', quote.status, 'ACCEPTED', 'Báo giá đã được xử lý trước đó.');
            }

            const orderId = `ORD-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
            const orderDoc = {
              orderId,
              orderCode: `OD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
              quoteId: quote.quoteId,
              quoteVersion: quote.version,
              requestId: quote.requestId,
              customerId: quote.customerId,
              termsSnapshot: snapshot,
              amountMinor: quote.amountMinor,
              currency: quote.currency,
              depositRequiredMinor: quote.depositRequiredMinor,
              paidVerifiedMinor: 0,
              refundedMinor: 0,
              fundingGateMet: quote.depositRequiredMinor === 0,
              status: quote.depositRequiredMinor === 0 ? 'FUNDED' : 'AWAITING_PAYMENT',
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await db.collection(COLLECTIONS.orders).insertOne(orderDoc);

            const eventId = await enqueueOutboxEvent(db, {
              eventType: 'QuoteAccepted',
              aggregateType: 'order',
              aggregateId: orderId,
              recipientIds: [quote.customerId],
              payload: { orderCode: orderDoc.orderCode, amountMinor: quote.amountMinor },
            });
            await createNotificationForRecipients(db, {
              recipientIds: [quote.customerId],
              eventId,
              title: `Đơn hàng ${orderDoc.orderCode} đã tạo`,
              body: `Báo giá v${quote.version} đã được chấp thuận và khóa điều khoản.`,
              resourceType: 'order',
              resourceId: orderId,
            });
            await appendAuditEntry(db, {
              actorId: req.sessionUser!.userId,
              actorRole: req.sessionUser!.role,
              action: 'quote_accept',
              resourceType: 'quote',
              resourceId: quoteId,
              result: 'success',
              beforeState: 'SENT',
              afterState: 'ACCEPTED',
              meta: { orderId },
              requestId: req.requestId,
            });

            const updatedQuote = await db.collection(COLLECTIONS.quotes).findOne({ quoteId });
            return { statusCode: 201, body: { quote: updatedQuote, order: orderDoc } };
          },
        );
        sendSuccess(req, res, result.body, result.statusCode, { replayed: result.replayed });
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }
    }),
  );

  router.post(
    '/quotes/:quoteId/reject',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const quoteId = decodeURIComponent(req.params.quoteId || '').trim();
      const { db } = await deps.requireMongoDb();
      const quote = await db.collection<{
        quoteId: string;
        customerId: string;
        status: QuoteState;
      }>(COLLECTIONS.quotes).findOne({ quoteId });
      if (!quote) {
        deps.sendApiError(req, res, 404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
        return;
      }
      if (!enforcePermission(req, res, deps, 'quote:decide', { customerId: quote.customerId })) {
        return;
      }
      try {
        assertTransition('quote', quote.status, 'REJECTED');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }
      const body = req.body as Record<string, unknown>;
      await db.collection(COLLECTIONS.quotes).updateOne(
        { quoteId, status: 'SENT' },
        {
          $set: {
            status: 'REJECTED',
            rejectionReason: typeof body?.reason === 'string' ? body.reason.trim() : null,
            updatedAt: new Date().toISOString(),
          },
        },
      );
      const updated = await db.collection(COLLECTIONS.quotes).findOne({ quoteId });
      sendSuccess(req, res, { quote: updated });
    }),
  );

  return router;
}
