import crypto from 'node:crypto';
import { Router } from 'express';
import { COLLECTIONS, type CurrencyCode } from '../dbSchema';
import {
  appendAuditEntry,
  enqueueOutboxEvent,
  executeIdempotentCommand,
  IdempotencyConflictError,
} from '../idempotency';
import { PolicyNotConfiguredError } from '../policies';
import {
  assertTransition,
  InvalidStateTransitionError,
  type ApplicationState,
  type JobPostState,
  type SupportTicketState,
} from '../stateMachines';
import {
  createNotificationForRecipients,
  enforcePermission,
  parsePagination,
  sendSuccess,
  type AuthedWorkflowRequest,
  type WorkflowRouteDeps,
} from '../workflowShared';
import { validateStaffCredentialStrength } from '../staffPasswordRule';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STAFF_ROLES = new Set(['AD', 'ACC', 'CS', 'KT', 'HR']);

export function createHrCrmRouter(deps: WorkflowRouteDeps): Router {
  const router = Router();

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
    if (err instanceof IdempotencyConflictError) {
      deps.sendApiError(req, r, 409, err.code, err.message);
      return true;
    }
    if (err instanceof PolicyNotConfiguredError) {
      deps.sendApiError(req, r, 409, err.code, err.message, { policyKey: err.policyKey });
      return true;
    }
    return false;
  }

  async function resolveProjectScope(
    db: Awaited<ReturnType<WorkflowRouteDeps['requireMongoDb']>>['db'],
    projectId: string | null | undefined,
  ) {
    if (!projectId) {
      return { projectLeadId: null as string | null, activeProjectMemberIds: [] as string[] };
    }
    const project = await db.collection(COLLECTIONS.projects).findOne<{
      leadId?: string;
    }>({ projectId });
    const members = await db
      .collection(COLLECTIONS.projectMembers)
      .find<{ userId: string }>({ projectId, active: true })
      .limit(50)
      .toArray();
    return {
      projectLeadId: project?.leadId ?? null,
      activeProjectMemberIds: members.map((m) => m.userId),
    };
  }

  // =========================================================================
  // 1. CRM Support Tickets & Public Contact Linkage (UC-15, F18)
  // =========================================================================

  router.get(
    '/tickets',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        enforcePermission(req, res, deps, 'ticket:read', {});
        return;
      }
      if (actor.role === 'ACC') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Kế toán (ACC) không thuộc phạm vi xử lý ticket hỗ trợ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const { page, limit, skip } = parsePagination(req);
      const filter: Record<string, unknown> = {};
      if (typeof req.query.status === 'string' && req.query.status.trim()) {
        filter.status = req.query.status.trim().toUpperCase();
      }
      const requestedProjectId =
        typeof req.query.projectId === 'string' && req.query.projectId.trim()
          ? req.query.projectId.trim()
          : '';
      if (requestedProjectId) {
        filter.projectId = requestedProjectId;
      }

      if (actor.role === 'KH') {
        filter.customerId = actor.userId;
      } else if (actor.role === 'CS') {
        filter.$or = [
          { assigneeCsId: null },
          { assigneeCsId: { $exists: false } },
          { assigneeCsId: actor.userId },
          { delegatedCsIds: actor.userId },
        ];
      } else if (actor.role === 'KT') {
        const memberships = await db
          .collection(COLLECTIONS.projectMembers)
          .find<{ projectId: string }>({ userId: actor.userId, active: true })
          .limit(200)
          .toArray();
        const leadProjects = await db
          .collection(COLLECTIONS.projects)
          .find<{ projectId: string }>({ leadId: actor.userId })
          .limit(200)
          .toArray();
        const allowedProjectIds = Array.from(
          new Set([
            ...memberships.map((m) => m.projectId),
            ...leadProjects.map((p) => p.projectId),
          ]),
        );
        if (allowedProjectIds.length === 0) {
          sendSuccess(req, res, { tickets: [] }, 200, { page, limit, total: 0 });
          return;
        }
        if (requestedProjectId) {
          if (!allowedProjectIds.includes(requestedProjectId)) {
            sendSuccess(req, res, { tickets: [] }, 200, { page, limit, total: 0 });
            return;
          }
          filter.projectId = requestedProjectId;
        } else {
          filter.projectId = { $in: allowedProjectIds };
        }
      }

      const [tickets, total] = await Promise.all([
        db
          .collection(COLLECTIONS.supportTickets)
          .find(filter)
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        db.collection(COLLECTIONS.supportTickets).countDocuments(filter),
      ]);

      sendSuccess(req, res, { tickets }, 200, { page, limit, total });
    }),
  );

  router.post(
    '/tickets',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'ticket:create')) return;

      const body = req.body as Record<string, unknown>;
      const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
      const category = typeof body?.category === 'string' ? body.category.trim().slice(0, 48) : 'general';
      const priority =
        body?.priority === 'HIGH' || body?.priority === 'URGENT' || body?.priority === 'LOW'
          ? body.priority
          : 'NORMAL';
      const initialMessage = typeof body?.message === 'string' ? body.message.trim() : '';
      const orderId = typeof body?.orderId === 'string' && body.orderId.trim() ? body.orderId.trim() : null;
      const projectId =
        typeof body?.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : null;

      if (subject.length < 4 || subject.length > 160 || initialMessage.length < 5) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_TICKET_INPUT',
          'Tiêu đề (>= 4 ký tự) và nội dung (>= 5 ký tự) là bắt buộc.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      if (orderId) {
        const ord = await db.collection(COLLECTIONS.orders).findOne<{ customerId: string }>({ orderId });
        if (!ord || ord.customerId !== req.sessionUser!.userId) {
          deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Đơn hàng liên kết không thuộc quyền sở hữu của bạn.');
          return;
        }
      }
      if (projectId) {
        const proj = await db.collection(COLLECTIONS.projects).findOne<{ customerId: string }>({ projectId });
        if (!proj || proj.customerId !== req.sessionUser!.userId) {
          deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Dự án liên kết không thuộc quyền sở hữu của bạn.');
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const ticketId = `SUP-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const ticketCode = `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const ticketDoc = {
        ticketId,
        ticketCode,
        customerId: req.sessionUser!.userId,
        customerEmail: req.sessionUser!.email,
        orderId,
        projectId,
        contactTicketCode: null,
        subject,
        category,
        priority,
        status: 'OPEN' as SupportTicketState,
        assigneeCsId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.supportTickets).insertOne(ticketDoc);

      await db.collection(COLLECTIONS.ticketMessages).insertOne({
        messageId: `TMSG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        ticketId,
        authorId: req.sessionUser!.userId,
        authorRole: req.sessionUser!.role,
        authorName: req.sessionUser!.name,
        visibility: 'public',
        body: initialMessage.slice(0, 4000),
        createdAt: nowIso,
      });

      const csStaff = await db
        .collection(COLLECTIONS.staffAccounts)
        .find<{ userId?: string; code?: string }>({ role: { $in: ['CS', 'AD'] }, status: 'active' })
        .limit(20)
        .toArray();
      await createNotificationForRecipients(db, {
        recipientIds: csStaff.map((s) => s.userId || s.code || '').filter(Boolean),
        eventId: ticketId,
        title: `Ticket hỗ trợ mới ${ticketCode}`,
        body: subject,
        resourceType: 'support_ticket',
        resourceId: ticketId,
      });

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorEmail: req.sessionUser!.email,
        actorRole: req.sessionUser!.role,
        action: 'ticket_create',
        resourceType: 'support_ticket',
        resourceId: ticketId,
        result: 'success',
        afterState: 'OPEN',
        requestId: req.requestId,
      });

      sendSuccess(req, res, { ticket: ticketDoc }, 201);
    }),
  );

  router.get(
    '/tickets/:ticketId',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const ticketId = decodeURIComponent(req.params.ticketId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ticket = await db.collection(COLLECTIONS.supportTickets).findOne<{
        ticketId: string;
        customerId: string;
        projectId?: string | null;
        assigneeCsId?: string | null;
        delegatedCsIds?: string[];
      }>({ ticketId });
      if (!ticket) {
        deps.sendApiError(req, res, 404, 'TICKET_NOT_FOUND', 'Không tìm thấy ticket hỗ trợ.');
        return;
      }

      const scope = await resolveProjectScope(db, ticket.projectId);
      if (
        !enforcePermission(req, res, deps, 'ticket:read', {
          customerId: ticket.customerId,
          csAssigneeId: ticket.assigneeCsId ?? null,
          delegatedCsIds: ticket.delegatedCsIds,
          ticketHasProject: Boolean(ticket.projectId),
          projectLeadId: scope.projectLeadId,
          activeProjectMemberIds: scope.activeProjectMemberIds,
        })
      ) {
        return;
      }

      const msgFilter: Record<string, unknown> = { ticketId };
      if (req.sessionUser!.role === 'KH') {
        msgFilter.visibility = 'public';
      }

      const messages = await db
        .collection(COLLECTIONS.ticketMessages)
        .find(msgFilter)
        .sort({ createdAt: 1 })
        .limit(200)
        .toArray();

      sendSuccess(req, res, { ticket, messages });
    }),
  );

  router.post(
    '/tickets/:ticketId/messages',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const ticketId = decodeURIComponent(req.params.ticketId || '').trim();
      const body = req.body as Record<string, unknown>;
      const visibility = body?.visibility === 'internal' ? 'internal' : 'public';
      const content = typeof body?.body === 'string' ? body.body.trim() : '';
      const nextStatusRaw = typeof body?.nextStatus === 'string' ? body.nextStatus.trim().toUpperCase() : '';

      if (content.length < 2 || content.length > 4000) {
        deps.sendApiError(req, res, 422, 'INVALID_MESSAGE', 'Nội dung tin nhắn không hợp lệ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const ticket = await db.collection(COLLECTIONS.supportTickets).findOne<{
        ticketId: string;
        ticketCode: string;
        customerId: string;
        projectId?: string | null;
        assigneeCsId?: string | null;
        delegatedCsIds?: string[];
        status: SupportTicketState;
      }>({ ticketId });
      if (!ticket) {
        deps.sendApiError(req, res, 404, 'TICKET_NOT_FOUND', 'Không tìm thấy ticket hỗ trợ.');
        return;
      }

      const scope = await resolveProjectScope(db, ticket.projectId);
      const action = visibility === 'internal' ? 'ticket:reply_internal' : 'ticket:reply_public';
      if (
        !enforcePermission(req, res, deps, action, {
          customerId: ticket.customerId,
          csAssigneeId: ticket.assigneeCsId ?? null,
          delegatedCsIds: ticket.delegatedCsIds,
          ticketHasProject: Boolean(ticket.projectId),
          projectLeadId: scope.projectLeadId,
          activeProjectMemberIds: scope.activeProjectMemberIds,
        })
      ) {
        return;
      }

      let targetStatus = ticket.status;
      if (nextStatusRaw && nextStatusRaw !== ticket.status) {
        try {
          assertTransition('support_ticket', ticket.status, nextStatusRaw);
          targetStatus = nextStatusRaw as SupportTicketState;
        } catch (err) {
          if (handleDomainError(req, res, err)) return;
          throw err;
        }
      } else if (visibility === 'public' && req.sessionUser!.role !== 'KH' && ticket.status === 'OPEN') {
        targetStatus = 'IN_PROGRESS';
      } else if (req.sessionUser!.role === 'KH' && ticket.status === 'WAITING_CUSTOMER') {
        targetStatus = 'IN_PROGRESS';
      }

      const nowIso = new Date().toISOString();
      const messageDoc = {
        messageId: `TMSG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        ticketId,
        authorId: req.sessionUser!.userId,
        authorRole: req.sessionUser!.role,
        authorName: req.sessionUser!.name,
        visibility,
        body: content,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.ticketMessages).insertOne(messageDoc);

      await db.collection(COLLECTIONS.supportTickets).updateOne(
        { ticketId },
        {
          $set: {
            status: targetStatus,
            ...(req.sessionUser!.role === 'CS' ? { assigneeCsId: req.sessionUser!.userId } : {}),
            updatedAt: nowIso,
          },
        },
      );

      if (visibility === 'public' && req.sessionUser!.role !== 'KH') {
        await createNotificationForRecipients(db, {
          recipientIds: [ticket.customerId],
          eventId: messageDoc.messageId,
          title: `Phản hồi mới cho ticket ${ticket.ticketCode}`,
          body: content.slice(0, 120),
          resourceType: 'support_ticket',
          resourceId: ticketId,
        });
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: visibility === 'internal' ? 'ticket_reply_internal' : 'ticket_reply_public',
        resourceType: 'support_ticket',
        resourceId: ticketId,
        result: 'success',
        beforeState: ticket.status,
        afterState: targetStatus,
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.supportTickets).findOne({ ticketId });
      sendSuccess(req, res, { ticket: updated, message: messageDoc }, 201);
    }),
  );

  router.patch(
    '/tickets/:ticketId/status',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const ticketId = decodeURIComponent(req.params.ticketId || '').trim();
      const nextStatus =
        typeof (req.body as Record<string, unknown>)?.status === 'string'
          ? String((req.body as Record<string, unknown>).status).trim().toUpperCase()
          : '';
      const { db } = await deps.requireMongoDb();
      const ticket = await db.collection(COLLECTIONS.supportTickets).findOne<{
        ticketId: string;
        customerId: string;
        projectId?: string | null;
        assigneeCsId?: string | null;
        delegatedCsIds?: string[];
        status: SupportTicketState;
      }>({ ticketId });
      if (!ticket) {
        deps.sendApiError(req, res, 404, 'TICKET_NOT_FOUND', 'Không tìm thấy ticket hỗ trợ.');
        return;
      }

      const scope = await resolveProjectScope(db, ticket.projectId);
      if (
        !enforcePermission(req, res, deps, 'ticket:reply_public', {
          customerId: ticket.customerId,
          csAssigneeId: ticket.assigneeCsId ?? null,
          delegatedCsIds: ticket.delegatedCsIds,
          ticketHasProject: Boolean(ticket.projectId),
          projectLeadId: scope.projectLeadId,
          activeProjectMemberIds: scope.activeProjectMemberIds,
        })
      ) {
        return;
      }

      try {
        assertTransition('support_ticket', ticket.status, nextStatus);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db
        .collection(COLLECTIONS.supportTickets)
        .updateOne({ ticketId }, { $set: { status: nextStatus, updatedAt: nowIso } });

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'ticket_status_change',
        resourceType: 'support_ticket',
        resourceId: ticketId,
        result: 'success',
        beforeState: ticket.status,
        afterState: nextStatus,
        requestId: req.requestId,
      });

      const updated = await db.collection(COLLECTIONS.supportTickets).findOne({ ticketId });
      sendSuccess(req, res, { ticket: updated });
    }),
  );

  router.get(
    '/contact-tickets',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (req.sessionUser!.role !== 'CS' && req.sessionUser!.role !== 'AD') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Chỉ CS hoặc AD được xem yêu cầu liên hệ công khai.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const items = await db
        .collection(COLLECTIONS.contactTickets)
        .find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { contactTickets: items });
    }),
  );

  router.post(
    '/contact-tickets/:ticketCode/convert',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (req.sessionUser!.role !== 'CS' && req.sessionUser!.role !== 'AD') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Chỉ CS hoặc AD được chuyển contact thành ticket hỗ trợ.');
        return;
      }
      const ticketCode = decodeURIComponent(req.params.ticketCode || '').trim();
      const { db } = await deps.requireMongoDb();
      const contact = await db.collection(COLLECTIONS.contactTickets).findOne<{
        ticketCode: string;
        name: string;
        email: string;
        topic: string;
        message: string;
        linkedTicketId?: string | null;
      }>({ ticketCode });
      if (!contact) {
        deps.sendApiError(req, res, 404, 'CONTACT_TICKET_NOT_FOUND', 'Không tìm thấy yêu cầu liên hệ.');
        return;
      }
      if (contact.linkedTicketId) {
        const existing = await db
          .collection(COLLECTIONS.supportTickets)
          .findOne({ ticketId: contact.linkedTicketId });
        sendSuccess(req, res, { ticket: existing, alreadyConverted: true });
        return;
      }

      const matchedCustomer = await db
        .collection(COLLECTIONS.users)
        .findOne<{ userId?: string }>({ email: contact.email.toLowerCase(), accountType: 'customer' });
      const customerId = matchedCustomer?.userId || `CONTACT:${contact.email.toLowerCase()}`;
      const nowIso = new Date().toISOString();
      const ticketId = `SUP-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const supportCode = `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const ticketDoc = {
        ticketId,
        ticketCode: supportCode,
        customerId,
        customerEmail: contact.email.toLowerCase(),
        orderId: null,
        projectId: null,
        contactTicketCode: contact.ticketCode,
        subject: `[Liên hệ] ${contact.topic}`,
        category: 'contact_intake',
        priority: 'NORMAL',
        status: 'OPEN' as SupportTicketState,
        assigneeCsId: req.sessionUser!.role === 'CS' ? req.sessionUser!.userId : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.supportTickets).insertOne(ticketDoc);
      await db.collection(COLLECTIONS.ticketMessages).insertOne({
        messageId: `TMSG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        ticketId,
        authorId: customerId,
        authorRole: 'KH',
        authorName: contact.name,
        visibility: 'public',
        body: contact.message,
        createdAt: nowIso,
      });
      await db
        .collection(COLLECTIONS.contactTickets)
        .updateOne({ ticketCode }, { $set: { status: 'converted', linkedTicketId: ticketId, updatedAt: nowIso } });

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'contact_ticket_convert',
        resourceType: 'support_ticket',
        resourceId: ticketId,
        result: 'success',
        meta: { contactTicketCode: ticketCode },
        requestId: req.requestId,
      });

      sendSuccess(req, res, { ticket: ticketDoc, alreadyConverted: false }, 201);
    }),
  );

  // =========================================================================
  // 2. Notifications (Recipient-scoped, F04)
  // =========================================================================

  router.get(
    '/notifications',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const { db } = await deps.requireMongoDb();
      const { page, limit, skip } = parsePagination(req);
      const filter = { recipientId: req.sessionUser!.userId };
      const [items, total, unreadCount] = await Promise.all([
        db
          .collection(COLLECTIONS.notifications)
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        db.collection(COLLECTIONS.notifications).countDocuments(filter),
        db.collection(COLLECTIONS.notifications).countDocuments({
          recipientId: req.sessionUser!.userId,
          readAt: null,
        }),
      ]);
      sendSuccess(req, res, { notifications: items, unreadCount }, 200, { page, limit, total });
    }),
  );

  router.patch(
    '/notifications/:notificationId/read',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const notificationId = decodeURIComponent(req.params.notificationId || '').trim();
      const { db } = await deps.requireMongoDb();
      const notif = await db.collection(COLLECTIONS.notifications).findOne<{
        notificationId: string;
        recipientId: string;
        readAt?: string | null;
      }>({ notificationId });
      if (!notif) {
        deps.sendApiError(req, res, 404, 'NOTIFICATION_NOT_FOUND', 'Không tìm thấy thông báo.');
        return;
      }
      if (notif.recipientId !== req.sessionUser!.userId) {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Bạn không có quyền đánh dấu thông báo này.');
        return;
      }
      const nowIso = notif.readAt || new Date().toISOString();
      await db
        .collection(COLLECTIONS.notifications)
        .updateOne({ notificationId }, { $set: { readAt: nowIso } });
      sendSuccess(req, res, { notificationId, readAt: nowIso });
    }),
  );

  // =========================================================================
  // 3. Real MongoDB KPI Summary & Admin Audit/Decision Logs (F17)
  // =========================================================================

  router.get(
    '/dashboard/summary',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      const { db } = await deps.requireMongoDb();
      const unreadNotificationsCount = await db
        .collection(COLLECTIONS.notifications)
        .countDocuments({ recipientId: actor.userId, readAt: null });

      if (actor.role === 'HR') {
        const [
          openRequisitionsCount,
          publishedJobPostsCount,
          activeApplicationsCount,
          scheduledInterviewsCount,
          pendingOnboardingApprovalsCount,
        ] = await Promise.all([
          db.collection(COLLECTIONS.recruitmentRequisitions).countDocuments({ status: { $in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'] } }),
          db.collection(COLLECTIONS.jobPosts).countDocuments({ status: 'PUBLISHED' }),
          db
            .collection(COLLECTIONS.applications)
            .countDocuments({ status: { $in: ['RECEIVED', 'SCREENING', 'INTERVIEW', 'OFFERED'] } }),
          db.collection(COLLECTIONS.interviews).countDocuments({ status: 'SCHEDULED' }),
          db.collection(COLLECTIONS.onboardingApprovals).countDocuments({ status: 'PENDING' }),
        ]);

        sendSuccess(req, res, {
          role: 'HR',
          kpis: {
            openRequisitionsCount,
            publishedJobPostsCount,
            activeApplicationsCount,
            scheduledInterviewsCount,
            pendingOnboardingApprovalsCount,
            unreadNotificationsCount,
          },
        });
        return;
      }

      if (actor.role === 'KH') {
        const [
          myRequestsCount,
          pendingQuotesCount,
          activeOrdersCount,
          khProjects,
          openTicketsCount,
          orders,
        ] = await Promise.all([
          db.collection(COLLECTIONS.serviceRequests).countDocuments({ customerId: actor.userId }),
          db.collection(COLLECTIONS.quotes).countDocuments({ customerId: actor.userId, status: 'SENT' }),
          db
            .collection(COLLECTIONS.orders)
            .countDocuments({ customerId: actor.userId, status: { $in: ['AWAITING_PAYMENT', 'FUNDED', 'ACTIVE'] } }),
          db
            .collection(COLLECTIONS.projects)
            .find<{ projectId: string; status: string }>({ customerId: actor.userId })
            .limit(200)
            .toArray(),
          db
            .collection(COLLECTIONS.supportTickets)
            .countDocuments({ customerId: actor.userId, status: { $in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] } }),
          db
            .collection(COLLECTIONS.orders)
            .find<{ paidVerifiedMinor?: number; paidTotalMinor?: number; currency?: CurrencyCode }>({ customerId: actor.userId })
            .limit(100)
            .toArray(),
        ]);

        const activeProjectIds = khProjects
          .filter((p) => p.status !== 'CLOSED' && p.status !== 'CANCELLED')
          .map((p) => p.projectId);
        const activeProjectsCount = activeProjectIds.length;
        const allKhProjectIds = khProjects.map((p) => p.projectId);
        const pendingAcceptanceMilestonesCount = allKhProjectIds.length
          ? await db
              .collection(COLLECTIONS.milestones)
              .countDocuments({ projectId: { $in: allKhProjectIds }, status: 'SUBMITTED' })
          : 0;

        const paidTotalByCurrency: Record<string, number> = { VND: 0, USD: 0 };
        for (const o of orders) {
          const cur = o.currency === 'USD' ? 'USD' : 'VND';
          paidTotalByCurrency[cur] += Number(o.paidVerifiedMinor ?? o.paidTotalMinor ?? 0);
        }

        sendSuccess(req, res, {
          role: 'KH',
          kpis: {
            myRequestsCount,
            pendingQuotesCount,
            activeOrdersCount,
            activeProjectsCount,
            pendingAcceptanceMilestonesCount,
            openTicketsCount,
            paidTotalByCurrency,
            unreadNotificationsCount,
          },
        });
        return;
      }

      if (actor.role === 'CS') {
        const [
          submittedRequestsCount,
          underReviewRequestsCount,
          pendingQuotesCount,
          openTicketsCount,
          contactTicketsCount,
        ] = await Promise.all([
          db.collection(COLLECTIONS.serviceRequests).countDocuments({ status: 'SUBMITTED' }),
          db
            .collection(COLLECTIONS.serviceRequests)
            .countDocuments({ status: { $in: ['UNDER_REVIEW', 'NEEDS_INFO', 'ASSESSMENT_PENDING', 'ASSESSED'] } }),
          db.collection(COLLECTIONS.quotes).countDocuments({ status: { $in: ['DRAFT', 'SENT'] } }),
          db
            .collection(COLLECTIONS.supportTickets)
            .countDocuments({ status: { $in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] } }),
          db.collection(COLLECTIONS.contactTickets).countDocuments({ status: 'open' }),
        ]);

        sendSuccess(req, res, {
          role: 'CS',
          kpis: {
            submittedRequestsCount,
            underReviewRequestsCount,
            pendingQuotesCount,
            openTicketsCount,
            contactTicketsCount,
            unreadNotificationsCount,
          },
        });
        return;
      }

      if (actor.role === 'KT') {
        const memberships = await db
          .collection(COLLECTIONS.projectMembers)
          .find<{ projectId: string }>({ userId: actor.userId, active: true })
          .limit(200)
          .toArray();
        const leadProjects = await db
          .collection(COLLECTIONS.projects)
          .find<{ projectId: string }>({ leadId: actor.userId })
          .limit(200)
          .toArray();
        const myProjectIds = Array.from(
          new Set([...memberships.map((m) => m.projectId), ...leadProjects.map((p) => p.projectId)]),
        );

        const [assignedAssessmentsCount, openTasksCount, reworkMilestonesCount] = await Promise.all([
          db
            .collection(COLLECTIONS.technicalAssessments)
            .countDocuments({ engineerId: actor.userId, status: { $in: ['ASSIGNED', 'IN_PROGRESS'] } }),
          myProjectIds.length
            ? db
                .collection(COLLECTIONS.tasks)
                .countDocuments({ projectId: { $in: myProjectIds }, status: { $in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } })
            : Promise.resolve(0),
          myProjectIds.length
            ? db
                .collection(COLLECTIONS.milestones)
                .countDocuments({ projectId: { $in: myProjectIds }, status: 'REWORK_REQUIRED' })
            : Promise.resolve(0),
        ]);

        sendSuccess(req, res, {
          role: 'KT',
          kpis: {
            assignedAssessmentsCount,
            activeProjectsCount: myProjectIds.length,
            openTasksCount,
            reworkMilestonesCount,
            unreadNotificationsCount,
          },
        });
        return;
      }

      if (actor.role === 'ACC') {
        const [
          awaitingVerificationPaymentsCount,
          verifiedPaymentsCount,
          refundPendingCount,
          ordersAwaitingSettlementCount,
          verifiedPayments,
          refundedRecords,
        ] = await Promise.all([
          db.collection(COLLECTIONS.payments).countDocuments({ status: { $in: ['PENDING', 'PROCESSING'] } }),
          db.collection(COLLECTIONS.payments).countDocuments({ status: 'VERIFIED' }),
          db.collection(COLLECTIONS.refunds).countDocuments({ status: { $in: ['PENDING', 'REFUND_PENDING'] } }),
          db
            .collection(COLLECTIONS.orders)
            .countDocuments({ status: { $in: ['FUNDED', 'ACTIVE', 'AWAITING_SETTLEMENT'] } }),
          db
            .collection(COLLECTIONS.payments)
            .find<{ amountMinor?: number; currency?: CurrencyCode }>({ status: 'VERIFIED' })
            .limit(200)
            .toArray(),
          db
            .collection(COLLECTIONS.refunds)
            .find<{ amountMinor?: number; currency?: CurrencyCode }>({ status: { $in: ['EXECUTED', 'REFUNDED'] } })
            .limit(200)
            .toArray(),
        ]);

        const verifiedTotalByCurrency: Record<string, number> = { VND: 0, USD: 0 };
        for (const p of verifiedPayments) {
          const cur = p.currency === 'USD' ? 'USD' : 'VND';
          verifiedTotalByCurrency[cur] += Number(p.amountMinor ?? 0);
        }
        const refundedTotalByCurrency: Record<string, number> = { VND: 0, USD: 0 };
        for (const r of refundedRecords) {
          const cur = r.currency === 'USD' ? 'USD' : 'VND';
          refundedTotalByCurrency[cur] += Number(r.amountMinor ?? 0);
        }

        sendSuccess(req, res, {
          role: 'ACC',
          kpis: {
            awaitingVerificationPaymentsCount,
            verifiedPaymentsCount,
            refundPendingCount,
            ordersAwaitingSettlementCount,
            verifiedTotalByCurrency,
            refundedTotalByCurrency,
            unreadNotificationsCount,
          },
        });
        return;
      }

      // AD system-wide real KPIs + rich operational overview breakdown
      const [
        staffAccountsList,
        customersCount,
        serviceRequestsList,
        quotesList,
        ordersList,
        projectsList,
        pendingChangeRequests,
        pendingExceptions,
        pendingOnboarding,
        openTicketsCount,
        activePoliciesCount,
        activeCatalogCount,
        recentAuditCount,
        recentAuditsRaw,
        paymentsList,
        pendingRefundsCount,
        documentVersionsList,
        activeGrantsCount,
        outboxPendingCount,
      ] = await Promise.all([
        db
          .collection(COLLECTIONS.staffAccounts)
          .find<{
            email: string;
            role: string;
            status: string;
            mfaEnabled?: boolean;
            passwordChangedAt?: string | null;
          }>(
            {},
            { projection: { _id: 0, email: 1, role: 1, status: 1, mfaEnabled: 1, passwordChangedAt: 1 } },
          )
          .limit(500)
          .toArray(),
        db.collection(COLLECTIONS.users).countDocuments({}),
        db
          .collection(COLLECTIONS.serviceRequests)
          .find<{ status: string }>({}, { projection: { _id: 0, status: 1 } })
          .limit(1000)
          .toArray(),
        db
          .collection(COLLECTIONS.quotes)
          .find<{ status: string }>({}, { projection: { _id: 0, status: 1 } })
          .limit(1000)
          .toArray(),
        db
          .collection(COLLECTIONS.orders)
          .find<{
            orderId: string;
            orderCode?: string;
            status: string;
            fundingGateMet?: boolean;
            amountMinor?: number;
            currency?: CurrencyCode;
            createdAt?: string;
          }>(
            {},
            {
              projection: {
                _id: 0,
                orderId: 1,
                orderCode: 1,
                status: 1,
                fundingGateMet: 1,
                amountMinor: 1,
                currency: 1,
                createdAt: 1,
              },
            },
          )
          .limit(1000)
          .toArray(),
        db
          .collection(COLLECTIONS.projects)
          .find<{ orderId: string; status: string }>(
            {},
            { projection: { _id: 0, orderId: 1, status: 1 } },
          )
          .limit(1000)
          .toArray(),
        db
          .collection(COLLECTIONS.changeRequests)
          .find<{
            changeId: string;
            projectId: string;
            proposedScope?: string;
            impactDays?: number;
            createdAt?: string;
          }>(
            { adminApproved: false, status: { $nin: ['REJECTED', 'APPLIED'] } },
            { projection: { _id: 0, changeId: 1, projectId: 1, proposedScope: 1, impactDays: 1, createdAt: 1 } },
          )
          .sort({ createdAt: -1 })
          .limit(10)
          .toArray(),
        db
          .collection(COLLECTIONS.exceptionApprovals)
          .find<{
            approvalId: string;
            targetType: string;
            targetId: string;
            reason?: string;
            requesterRole?: string;
            createdAt?: string;
          }>(
            { status: 'PENDING' },
            { projection: { _id: 0, approvalId: 1, targetType: 1, targetId: 1, reason: 1, requesterRole: 1, createdAt: 1 } },
          )
          .sort({ createdAt: -1 })
          .limit(10)
          .toArray(),
        db
          .collection(COLLECTIONS.onboardingApprovals)
          .find<{
            approvalId: string;
            name: string;
            targetRole: string;
            suggestedEmail: string;
            createdAt?: string;
          }>(
            { status: 'PENDING' },
            { projection: { _id: 0, approvalId: 1, name: 1, targetRole: 1, suggestedEmail: 1, createdAt: 1 } },
          )
          .sort({ createdAt: -1 })
          .limit(10)
          .toArray(),
        db
          .collection(COLLECTIONS.supportTickets)
          .countDocuments({ status: { $in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] } }),
        db.collection(COLLECTIONS.policies).countDocuments({ active: true }),
        db.collection(COLLECTIONS.serviceCatalog).countDocuments({ active: true }),
        db.collection(COLLECTIONS.auditLogs).countDocuments({}),
        db
          .collection(COLLECTIONS.auditLogs)
          .find<{
            auditId?: string;
            actorId?: string;
            actorRole?: string;
            action?: string;
            resourceType?: string;
            resourceId?: string;
            result?: string;
            occurredAt?: string;
            createdAt?: string;
          }>(
            {},
            {
              projection: {
                _id: 0,
                auditId: 1,
                actorId: 1,
                actorRole: 1,
                action: 1,
                resourceType: 1,
                resourceId: 1,
                result: 1,
                occurredAt: 1,
                createdAt: 1,
              },
            },
          )
          .sort({ occurredAt: -1, createdAt: -1 })
          .limit(6)
          .toArray(),
        db
          .collection(COLLECTIONS.payments)
          .find<{ status: string; amountMinor?: number; currency?: CurrencyCode }>(
            {},
            { projection: { _id: 0, status: 1, amountMinor: 1, currency: 1 } },
          )
          .limit(1000)
          .toArray(),
        db.collection(COLLECTIONS.refunds).countDocuments({ status: { $in: ['REQUESTED', 'APPROVED'] } }),
        db
          .collection(COLLECTIONS.documentVersions)
          .find<{ scanStatus?: string }>({}, { projection: { _id: 0, scanStatus: 1 } })
          .limit(1000)
          .toArray(),
        db.collection(COLLECTIONS.documentAccessGrants).countDocuments({ revokedAt: null }),
        db.collection(COLLECTIONS.outboxEvents).countDocuments({ status: { $in: ['PENDING', 'RETRY'] } }),
      ]);

      const activeStaff = staffAccountsList.filter((s) => s.status === 'active');
      const disabledStaffCount = staffAccountsList.filter((s) => s.status !== 'active').length;
      const byRole: Record<'AD' | 'ACC' | 'CS' | 'KT' | 'HR', number> = {
        AD: 0,
        ACC: 0,
        CS: 0,
        KT: 0,
        HR: 0,
      };
      let mfaEnabledCount = 0;
      let passwordSelfChangedCount = 0;
      for (const s of activeStaff) {
        if (s.role === 'AD' || s.role === 'ACC' || s.role === 'CS' || s.role === 'KT' || s.role === 'HR') {
          byRole[s.role] += 1;
        }
        if (s.mfaEnabled) mfaEnabledCount += 1;
        if (s.passwordChangedAt) passwordSelfChangedCount += 1;
      }

      const assignedOrderIds = new Set(projectsList.map((p) => p.orderId));
      const unassignedFundedOrders = ordersList.filter(
        (o) => Boolean(o.fundingGateMet) && !assignedOrderIds.has(o.orderId),
      );

      let verifiedPaymentsCount = 0;
      let awaitingVerificationCount = 0;
      let verifiedVndMinor = 0;
      let verifiedUsdMinor = 0;
      for (const p of paymentsList) {
        if (p.status === 'VERIFIED') {
          verifiedPaymentsCount += 1;
          if (p.currency === 'USD') verifiedUsdMinor += Number(p.amountMinor ?? 0);
          else verifiedVndMinor += Number(p.amountMinor ?? 0);
        } else if (p.status === 'AWAITING_VERIFICATION') {
          awaitingVerificationCount += 1;
        }
      }

      const documentsSafe = documentVersionsList.filter((d) => d.scanStatus === 'SAFE').length;
      const documentsPendingScan = documentVersionsList.filter((d) => d.scanStatus === 'PENDING_SCAN').length;

      const actionQueue = [
        ...pendingExceptions.map((ex) => ({
          id: `ex-${ex.approvalId}`,
          code: ex.approvalId,
          category: 'approvals' as const,
          kind: 'exception' as const,
          title: ex.reason || `${ex.targetType} ${ex.targetId}`,
          subtitle: `${ex.requesterRole ?? 'STAFF'} · ${ex.targetType} (${ex.targetId})`,
          targetTab: 'exceptions',
          createdAt: ex.createdAt ?? '',
        })),
        ...pendingOnboarding.map((onb) => ({
          id: `onb-${onb.approvalId}`,
          code: onb.approvalId,
          category: 'approvals' as const,
          kind: 'onboarding' as const,
          title: `${onb.name} (${onb.targetRole})`,
          subtitle: onb.suggestedEmail,
          targetTab: 'hr_onboarding',
          createdAt: onb.createdAt ?? '',
        })),
        ...unassignedFundedOrders.slice(0, 6).map((ord) => ({
          id: `ord-${ord.orderId}`,
          code: ord.orderCode || ord.orderId,
          category: 'pipeline' as const,
          kind: 'order_assign' as const,
          title: `Đơn ${ord.orderCode || ord.orderId} đã đủ điều kiện đặt cọc`,
          subtitle: `Chờ Admin phân công trưởng nhóm KT`,
          targetTab: 'orders',
          createdAt: ord.createdAt ?? '',
        })),
        ...pendingChangeRequests.slice(0, 6).map((cr) => ({
          id: `cr-${cr.changeId}`,
          code: cr.changeId,
          category: 'pipeline' as const,
          kind: 'change_request' as const,
          title: cr.proposedScope || `Change Request ${cr.changeId}`,
          subtitle: `Dự án ${cr.projectId}${cr.impactDays ? ` · +${cr.impactDays} ngày` : ''}`,
          targetTab: 'projects',
          createdAt: cr.createdAt ?? '',
        })),
      ]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 8);

      const staffAccountsCount = activeStaff.length;
      const requestsCount = serviceRequestsList.length;
      const ordersCount = ordersList.length;
      const projectsCount = projectsList.length;
      const pendingExceptionsCount = pendingExceptions.length;
      const pendingOnboardingCount = pendingOnboarding.length;

      sendSuccess(req, res, {
        role: 'AD',
        kpis: {
          staffAccountsCount,
          requestsCount,
          ordersCount,
          projectsCount,
          pendingExceptionsCount,
          pendingOnboardingCount,
          openTicketsCount,
          activePoliciesCount,
          recentAuditCount,
          unreadNotificationsCount,
        },
        adminOverview: {
          generatedAt: new Date().toISOString(),
          customersCount,
          staffBreakdown: {
            active: staffAccountsCount,
            disabled: disabledStaffCount,
            mfaEnabled: mfaEnabledCount,
            passwordSelfChanged: passwordSelfChangedCount,
            byRole,
          },
          pipeline: {
            requests: {
              total: requestsCount,
              pendingIntake: serviceRequestsList.filter((r) =>
                ['SUBMITTED', 'NEEDS_INFO', 'UNDER_REVIEW'].includes(r.status),
              ).length,
              assessing: serviceRequestsList.filter((r) => r.status === 'ASSESSING').length,
              quoted: serviceRequestsList.filter((r) =>
                ['QUOTED', 'ACCEPTED', 'CONVERTED'].includes(r.status),
              ).length,
            },
            quotes: {
              total: quotesList.length,
              sent: quotesList.filter((q) => q.status === 'SENT').length,
              accepted: quotesList.filter((q) => q.status === 'ACCEPTED').length,
            },
            orders: {
              total: ordersCount,
              awaitingFunding: ordersList.filter((o) => !o.fundingGateMet && o.status !== 'CANCELLED').length,
              funded: ordersList.filter((o) => Boolean(o.fundingGateMet)).length,
              readyForAssign: unassignedFundedOrders.length,
            },
            projects: {
              total: projectsCount,
              active: projectsList.filter((p) =>
                ['ACTIVE', 'IN_PROGRESS', 'ON_HOLD'].includes(p.status),
              ).length,
              completed: projectsList.filter((p) =>
                ['COMPLETED', 'HANDED_OVER', 'CLOSED'].includes(p.status),
              ).length,
              pendingChangeRequests: pendingChangeRequests.length,
            },
          },
          finance: {
            verifiedPaymentsCount,
            awaitingVerificationCount,
            verifiedVndMinor,
            verifiedUsdMinor,
            pendingRefundsCount,
          },
          securityAndDocs: {
            documentsTotal: documentVersionsList.length,
            documentsSafe,
            documentsPendingScan,
            activeGrantsCount,
            outboxPendingCount,
            activeCatalogCount,
          },
          actionQueue,
          recentAudits: recentAuditsRaw.map((a) => ({
            auditId: a.auditId ?? '',
            actorId: a.actorId ?? 'system',
            actorRole: a.actorRole ?? 'SYSTEM',
            action: a.action ?? 'unknown',
            resourceType: a.resourceType ?? '',
            resourceId: a.resourceId ?? '',
            result: a.result ?? 'SUCCESS',
            occurredAt: a.occurredAt ?? a.createdAt ?? '',
          })),
        },
      });
    }),
  );

  router.get(
    '/admin/audit-logs',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:audit_read')) return;
      const { db } = await deps.requireMongoDb();
      const { page, limit, skip } = parsePagination(req);
      const filter: Record<string, unknown> = {};
      if (typeof req.query.resourceType === 'string' && req.query.resourceType.trim()) {
        filter.resourceType = req.query.resourceType.trim();
      }
      if (typeof req.query.action === 'string' && req.query.action.trim()) {
        filter.action = req.query.action.trim();
      }

      const [logs, total] = await Promise.all([
        db
          .collection(COLLECTIONS.auditLogs)
          .find(filter)
          .sort({ occurredAt: -1, createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        db.collection(COLLECTIONS.auditLogs).countDocuments(filter),
      ]);
      sendSuccess(req, res, { logs }, 200, { page, limit, total });
    }),
  );

  router.get(
    '/admin/policy-decisions',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'admin:audit_read')) return;
      const { db } = await deps.requireMongoDb();
      const { page, limit, skip } = parsePagination(req);
      const [decisions, total] = await Promise.all([
        db
          .collection(COLLECTIONS.policyDecisions)
          .find({})
          .sort({ decidedAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        db.collection(COLLECTIONS.policyDecisions).countDocuments({}),
      ]);
      sendSuccess(req, res, { decisions }, 200, { page, limit, total });
    }),
  );

  // =========================================================================
  // 4. Isolated HR & Recruitment Pipeline (UC-16..UC-18, AT-05, AT-12)
  // =========================================================================

  router.get(
    '/hr/requisitions',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const { db } = await deps.requireMongoDb();
      const items = await db
        .collection(COLLECTIONS.recruitmentRequisitions)
        .find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { requisitions: items });
    }),
  );

  router.post(
    '/hr/requisitions',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      const department = typeof body?.department === 'string' ? body.department.trim() : 'Engineering';
      const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().toUpperCase() : 'KT';
      const headcount = Number(body?.headcount ?? 1);
      if (title.length < 3 || !STAFF_ROLES.has(targetRole) || !Number.isInteger(headcount) || headcount < 1 || headcount > 50) {
        deps.sendApiError(req, res, 422, 'INVALID_REQUISITION', 'Tiêu đề, vai trò mục tiêu và số lượng tuyển phải hợp lệ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const nowIso = new Date().toISOString();
      const requisitionId = `REQ-HR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const doc = {
        requisitionId,
        title,
        department,
        targetRole,
        headcount,
        status: req.sessionUser!.role === 'AD' ? 'APPROVED' : 'PENDING_APPROVAL',
        requestedBy: req.sessionUser!.userId,
        approvedBy: req.sessionUser!.role === 'AD' ? req.sessionUser!.userId : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.recruitmentRequisitions).insertOne(doc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'hr_requisition_create',
        resourceType: 'recruitment_requisition',
        resourceId: requisitionId,
        result: 'success',
        afterState: doc.status,
        requestId: req.requestId,
      });
      sendSuccess(req, res, { requisition: doc }, 201);
    }),
  );

  router.post(
    '/hr/requisitions/:requisitionId/approve',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:approve_onboarding')) return;
      const requisitionId = decodeURIComponent(req.params.requisitionId || '').trim();
      const { db } = await deps.requireMongoDb();
      const reqDoc = await db
        .collection(COLLECTIONS.recruitmentRequisitions)
        .findOne<{ requisitionId: string; status: string }>({ requisitionId });
      if (!reqDoc) {
        deps.sendApiError(req, res, 404, 'REQUISITION_NOT_FOUND', 'Không tìm thấy yêu cầu tuyển dụng.');
        return;
      }
      const nowIso = new Date().toISOString();
      await db
        .collection(COLLECTIONS.recruitmentRequisitions)
        .updateOne(
          { requisitionId },
          { $set: { status: 'APPROVED', approvedBy: req.sessionUser!.userId, updatedAt: nowIso } },
        );
      const updated = await db
        .collection(COLLECTIONS.recruitmentRequisitions)
        .findOne({ requisitionId });
      sendSuccess(req, res, { requisition: updated });
    }),
  );

  router.get(
    '/hr/job-posts',
    deps.asyncHandler(async (req, res) => {
      const publicOnly = req.query.publicOnly === 'true' || !req.headers.authorization;
      const { db } = await deps.requireMongoDb();
      if (publicOnly && !req.headers.cookie?.includes('astraai_session')) {
        const posts = await db
          .collection(COLLECTIONS.jobPosts)
          .find({ status: 'PUBLISHED' })
          .sort({ updatedAt: -1 })
          .limit(50)
          .toArray();
        sendSuccess(req, res, { jobPosts: posts });
        return;
      }

      // Check session if requesting all job posts
      await new Promise<void>((resolve, reject) => {
        deps.requireSession(req, res, (err?: unknown) => {
          if (err) reject(err);
          else resolve();
        });
      });
      if (res.headersSent) return;

      if (req.query.publicOnly === 'true') {
        const posts = await db
          .collection(COLLECTIONS.jobPosts)
          .find({ status: 'PUBLISHED' })
          .sort({ updatedAt: -1 })
          .limit(50)
          .toArray();
        sendSuccess(req, res, { jobPosts: posts });
        return;
      }

      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const posts = await db
        .collection(COLLECTIONS.jobPosts)
        .find({})
        .sort({ updatedAt: -1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { jobPosts: posts });
    }),
  );

  router.post(
    '/hr/job-posts',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      const department = typeof body?.department === 'string' ? body.department.trim() : 'Design & Engineering';
      const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().toUpperCase() : 'KT';
      const description = typeof body?.description === 'string' ? body.description.trim() : '';
      const location = typeof body?.location === 'string' ? body.location.trim() : 'TP.HCM / Remote';
      const requisitionId =
        typeof body?.requisitionId === 'string' && body.requisitionId.trim() ? body.requisitionId.trim() : null;

      if (title.length < 3 || description.length < 10 || !STAFF_ROLES.has(targetRole)) {
        deps.sendApiError(req, res, 422, 'INVALID_JOB_POST', 'Thông tin tin tuyển dụng không hợp lệ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const nowIso = new Date().toISOString();
      const jobId = `JOB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const doc = {
        jobId,
        requisitionId,
        title,
        department,
        targetRole,
        location,
        description,
        status: 'DRAFT' as JobPostState,
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.jobPosts).insertOne(doc);
      sendSuccess(req, res, { jobPost: doc }, 201);
    }),
  );

  router.post(
    '/hr/job-posts/:jobId/transition',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const jobId = decodeURIComponent(req.params.jobId || '').trim();
      const nextStatus =
        typeof (req.body as Record<string, unknown>)?.status === 'string'
          ? String((req.body as Record<string, unknown>).status).trim().toUpperCase()
          : '';
      const { db } = await deps.requireMongoDb();
      const post = await db
        .collection(COLLECTIONS.jobPosts)
        .findOne<{ jobId: string; status: JobPostState }>({ jobId });
      if (!post) {
        deps.sendApiError(req, res, 404, 'JOB_POST_NOT_FOUND', 'Không tìm thấy tin tuyển dụng.');
        return;
      }

      if (post.status === 'PENDING_APPROVAL' && nextStatus === 'PUBLISHED' && req.sessionUser!.role !== 'AD') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Chỉ Admin (AD) mới phê duyệt xuất bản tin tuyển dụng.');
        return;
      }

      try {
        assertTransition('job_post', post.status, nextStatus);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.jobPosts).updateOne(
        { jobId },
        {
          $set: {
            status: nextStatus,
            ...(nextStatus === 'PUBLISHED' ? { publishedAt: nowIso, approvedBy: req.sessionUser!.userId } : {}),
            updatedAt: nowIso,
          },
        },
      );
      const updated = await db.collection(COLLECTIONS.jobPosts).findOne({ jobId });
      sendSuccess(req, res, { jobPost: updated });
    }),
  );

  router.post(
    '/careers/apply',
    deps.asyncHandler(async (req, res) => {
      const body = req.body as Record<string, unknown>;
      const jobId = typeof body?.jobId === 'string' ? body.jobId.trim() : '';
      const candidateName = typeof body?.candidateName === 'string' ? body.candidateName.trim() : '';
      const candidateEmail =
        typeof body?.candidateEmail === 'string' ? body.candidateEmail.trim().toLowerCase() : '';
      const phone = typeof body?.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
      const summary = typeof body?.summary === 'string' ? body.summary.trim().slice(0, 2000) : '';

      if (!jobId || candidateName.length < 2 || !EMAIL_REGEX.test(candidateEmail)) {
        deps.sendApiError(req, res, 422, 'INVALID_APPLICATION', 'Họ tên, email và mã tin tuyển dụng là bắt buộc.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const job = await db
        .collection(COLLECTIONS.jobPosts)
        .findOne<{ jobId: string; status: JobPostState; targetRole: string }>({ jobId });
      if (!job || job.status !== 'PUBLISHED') {
        deps.sendApiError(req, res, 404, 'JOB_NOT_OPEN', 'Tin tuyển dụng không tồn tại hoặc chưa mở ứng tuyển.');
        return;
      }

      const nowIso = new Date().toISOString();
      const applicationId = `APP-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const doc = {
        applicationId,
        jobId,
        targetRole: job.targetRole,
        candidateName,
        candidateEmail,
        phone,
        summary,
        status: 'RECEIVED' as ApplicationState,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.applications).insertOne(doc);
      sendSuccess(req, res, { application: doc }, 201);
    }),
  );

  router.get(
    '/hr/applications',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const { db } = await deps.requireMongoDb();
      const { page, limit, skip } = parsePagination(req);
      const filter: Record<string, unknown> = {};
      if (typeof req.query.status === 'string' && req.query.status.trim()) {
        filter.status = req.query.status.trim().toUpperCase();
      }
      if (typeof req.query.jobId === 'string' && req.query.jobId.trim()) {
        filter.jobId = req.query.jobId.trim();
      }

      const [applications, total] = await Promise.all([
        db
          .collection(COLLECTIONS.applications)
          .find(filter)
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        db.collection(COLLECTIONS.applications).countDocuments(filter),
      ]);
      sendSuccess(req, res, { applications }, 200, { page, limit, total });
    }),
  );

  router.post(
    '/hr/applications',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const jobId = typeof body?.jobId === 'string' ? body.jobId.trim() : '';
      const candidateName = typeof body?.candidateName === 'string' ? body.candidateName.trim() : '';
      const candidateEmail =
        typeof body?.candidateEmail === 'string' ? body.candidateEmail.trim().toLowerCase() : '';
      const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().toUpperCase() : 'KT';
      const summary = typeof body?.summary === 'string' ? body.summary.trim().slice(0, 2000) : '';

      if (candidateName.length < 2 || !EMAIL_REGEX.test(candidateEmail) || !STAFF_ROLES.has(targetRole)) {
        deps.sendApiError(req, res, 422, 'INVALID_APPLICATION', 'Thông tin ứng viên không hợp lệ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const nowIso = new Date().toISOString();
      const applicationId = `APP-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const doc = {
        applicationId,
        jobId: jobId || null,
        targetRole,
        candidateName,
        candidateEmail,
        phone: typeof body?.phone === 'string' ? body.phone.trim().slice(0, 32) : '',
        summary,
        status: 'RECEIVED' as ApplicationState,
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.applications).insertOne(doc);
      sendSuccess(req, res, { application: doc }, 201);
    }),
  );

  router.post(
    '/hr/applications/:applicationId/transition',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const applicationId = decodeURIComponent(req.params.applicationId || '').trim();
      const nextStatus =
        typeof (req.body as Record<string, unknown>)?.status === 'string'
          ? String((req.body as Record<string, unknown>).status).trim().toUpperCase()
          : '';
      const { db } = await deps.requireMongoDb();
      const appDoc = await db
        .collection(COLLECTIONS.applications)
        .findOne<{ applicationId: string; status: ApplicationState }>({ applicationId });
      if (!appDoc) {
        deps.sendApiError(req, res, 404, 'APPLICATION_NOT_FOUND', 'Không tìm thấy hồ sơ ứng viên.');
        return;
      }
      try {
        assertTransition('application', appDoc.status, nextStatus);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db
        .collection(COLLECTIONS.applications)
        .updateOne({ applicationId }, { $set: { status: nextStatus, updatedAt: nowIso } });
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'hr_application_transition',
        resourceType: 'application',
        resourceId: applicationId,
        result: 'success',
        beforeState: appDoc.status,
        afterState: nextStatus,
        requestId: req.requestId,
      });
      const updated = await db.collection(COLLECTIONS.applications).findOne({ applicationId });
      sendSuccess(req, res, { application: updated });
    }),
  );

  router.get(
    '/hr/interviews',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const { db } = await deps.requireMongoDb();
      const interviews = await db
        .collection(COLLECTIONS.interviews)
        .find({})
        .sort({ scheduledStartAt: 1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { interviews });
    }),
  );

  router.post(
    '/hr/interviews',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const applicationId = typeof body?.applicationId === 'string' ? body.applicationId.trim() : '';
      const interviewerId = typeof body?.interviewerId === 'string' ? body.interviewerId.trim() : '';
      const scheduledStartAt = typeof body?.scheduledStartAt === 'string' ? body.scheduledStartAt.trim() : '';
      const scheduledEndAt = typeof body?.scheduledEndAt === 'string' ? body.scheduledEndAt.trim() : '';
      const meetingLink = typeof body?.meetingLink === 'string' ? body.meetingLink.trim().slice(0, 300) : '';

      const startMs = Date.parse(scheduledStartAt);
      const endMs = Date.parse(scheduledEndAt);
      if (!applicationId || !interviewerId || Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_INTERVIEW_SCHEDULE',
          'Thời gian bắt đầu/kết thúc, mã ứng viên và người phỏng vấn phải hợp lệ.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      const appDoc = await db
        .collection(COLLECTIONS.applications)
        .findOne<{ applicationId: string; status: ApplicationState }>({ applicationId });
      if (!appDoc) {
        deps.sendApiError(req, res, 404, 'APPLICATION_NOT_FOUND', 'Không tìm thấy hồ sơ ứng viên.');
        return;
      }

      // Check overlapping scheduled interviews for the same interviewer
      const existing = await db
        .collection(COLLECTIONS.interviews)
        .find<{ interviewId: string; scheduledStartAt: string; scheduledEndAt: string }>({
          interviewerId,
          status: 'SCHEDULED',
        })
        .limit(100)
        .toArray();
      const conflict = existing.find((iv) => {
        const ivStart = Date.parse(iv.scheduledStartAt);
        const ivEnd = Date.parse(iv.scheduledEndAt);
        return startMs < ivEnd && endMs > ivStart;
      });
      if (conflict) {
        deps.sendApiError(
          req,
          res,
          409,
          'INTERVIEW_CONFLICT',
          `Người phỏng vấn ${interviewerId} đã có lịch trùng với ${conflict.interviewId}.`,
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const interviewId = `INT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const interviewDoc = {
        interviewId,
        applicationId,
        interviewerId,
        scheduledStartAt: new Date(startMs).toISOString(),
        scheduledEndAt: new Date(endMs).toISOString(),
        meetingLink,
        status: 'SCHEDULED',
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.interviews).insertOne(interviewDoc);
      if (appDoc.status === 'RECEIVED' || appDoc.status === 'SCREENING') {
        await db
          .collection(COLLECTIONS.applications)
          .updateOne({ applicationId }, { $set: { status: 'INTERVIEW', updatedAt: nowIso } });
      }
      sendSuccess(req, res, { interview: interviewDoc }, 201);
    }),
  );

  router.post(
    '/hr/applications/:applicationId/evaluations',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const applicationId = decodeURIComponent(req.params.applicationId || '').trim();
      const body = req.body as Record<string, unknown>;
      const score = Number(body?.score ?? 0);
      const recommendation =
        body?.recommendation === 'HIRE' || body?.recommendation === 'NO_HIRE' || body?.recommendation === 'HOLD'
          ? body.recommendation
          : 'HOLD';
      const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 2000) : '';
      if (!Number.isFinite(score) || score < 1 || score > 10) {
        deps.sendApiError(req, res, 422, 'INVALID_EVALUATION', 'Điểm đánh giá phải từ 1 đến 10.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const evalDoc = {
        evaluationId: `EVL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        applicationId,
        evaluatorId: req.sessionUser!.userId,
        score,
        recommendation,
        notes,
        createdAt: new Date().toISOString(),
      };
      await db.collection(COLLECTIONS.evaluations).insertOne(evalDoc);
      sendSuccess(req, res, { evaluation: evalDoc }, 201);
    }),
  );

  router.get(
    '/hr/offers',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const { db } = await deps.requireMongoDb();
      const offers = await db.collection(COLLECTIONS.offers).find({}).sort({ createdAt: -1 }).limit(100).toArray();
      sendSuccess(req, res, { offers });
    }),
  );

  router.post(
    '/hr/offers',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const applicationId = typeof body?.applicationId === 'string' ? body.applicationId.trim() : '';
      const position = typeof body?.position === 'string' ? body.position.trim() : '';
      const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().toUpperCase() : 'KT';
      const compensationNote = typeof body?.compensationNote === 'string' ? body.compensationNote.trim() : '';
      if (!applicationId || position.length < 2 || !STAFF_ROLES.has(targetRole)) {
        deps.sendApiError(req, res, 422, 'INVALID_OFFER', 'Thông tin đề nghị nhận việc không hợp lệ.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const appDoc = await db
        .collection(COLLECTIONS.applications)
        .findOne<{ applicationId: string; status: ApplicationState }>({ applicationId });
      if (!appDoc) {
        deps.sendApiError(req, res, 404, 'APPLICATION_NOT_FOUND', 'Không tìm thấy hồ sơ ứng viên.');
        return;
      }

      const nowIso = new Date().toISOString();
      const offerDoc = {
        offerId: `OFR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        applicationId,
        position,
        targetRole,
        compensationNote: compensationNote.slice(0, 400),
        status: 'SENT',
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.offers).insertOne(offerDoc);
      if (appDoc.status === 'INTERVIEW' || appDoc.status === 'SCREENING') {
        await db
          .collection(COLLECTIONS.applications)
          .updateOne({ applicationId }, { $set: { status: 'OFFERED', updatedAt: nowIso } });
      }
      sendSuccess(req, res, { offer: offerDoc }, 201);
    }),
  );

  router.post(
    '/hr/offers/:offerId/decision',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const offerId = decodeURIComponent(req.params.offerId || '').trim();
      const decision =
        (req.body as Record<string, unknown>)?.decision === 'ACCEPTED' ? 'ACCEPTED' : 'DECLINED';
      const { db } = await deps.requireMongoDb();
      const offer = await db.collection(COLLECTIONS.offers).findOne<{ offerId: string }>({ offerId });
      if (!offer) {
        deps.sendApiError(req, res, 404, 'OFFER_NOT_FOUND', 'Không tìm thấy offer.');
        return;
      }
      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.offers).updateOne({ offerId }, { $set: { status: decision, updatedAt: nowIso } });
      const updated = await db.collection(COLLECTIONS.offers).findOne({ offerId });
      sendSuccess(req, res, { offer: updated });
    }),
  );

  // Onboarding Proposals (HR proposes -> AD approves & provisions staff account WITHOUT project access AT-12)
  router.get(
    '/hr/onboarding-approvals',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const { db } = await deps.requireMongoDb();
      const approvals = await db
        .collection(COLLECTIONS.onboardingApprovals)
        .find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();
      sendSuccess(req, res, { onboardingApprovals: approvals });
    }),
  );

  router.post(
    '/hr/onboarding-approvals',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:manage')) return;
      const body = req.body as Record<string, unknown>;
      const candidateName = typeof body?.name === 'string' ? body.name.trim() : '';
      const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().toUpperCase() : '';
      const suggestedEmail =
        typeof body?.suggestedEmail === 'string' ? body.suggestedEmail.trim().toLowerCase() : '';
      const applicationId =
        typeof body?.applicationId === 'string' && body.applicationId.trim() ? body.applicationId.trim() : null;
      const offerId = typeof body?.offerId === 'string' && body.offerId.trim() ? body.offerId.trim() : null;
      const departmentId =
        typeof body?.departmentId === 'string' && body.departmentId.trim() ? body.departmentId.trim() : null;
      const position = typeof body?.position === 'string' && body.position.trim() ? body.position.trim() : null;

      if (candidateName.length < 2 || !STAFF_ROLES.has(targetRole) || !EMAIL_REGEX.test(suggestedEmail)) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_ONBOARDING_PROPOSAL',
          'Tên nhân sự mới, vai trò nghiệp vụ và email đề xuất phải hợp lệ.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      const nowIso = new Date().toISOString();
      const approvalId = `ONB-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const doc = {
        approvalId,
        name: candidateName,
        targetRole,
        suggestedEmail,
        applicationId,
        offerId,
        departmentId,
        position,
        status: 'PENDING',
        proposedBy: req.sessionUser!.userId,
        decidedBy: null,
        provisionedUserId: null,
        provisionedEmail: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.onboardingApprovals).insertOne(doc);

      const admins = await db
        .collection(COLLECTIONS.staffAccounts)
        .find<{ userId?: string; code?: string }>({ role: 'AD', status: 'active' })
        .limit(10)
        .toArray();
      await createNotificationForRecipients(db, {
        recipientIds: admins.map((a) => a.userId || a.code || '').filter(Boolean),
        eventId: approvalId,
        title: `Đề xuất onboarding mới: ${candidateName} (${targetRole})`,
        body: `Email đề xuất: ${suggestedEmail}`,
        resourceType: 'onboarding_approval',
        resourceId: approvalId,
      });

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'hr_onboarding_propose',
        resourceType: 'onboarding_approval',
        resourceId: approvalId,
        result: 'success',
        afterState: 'PENDING',
        requestId: req.requestId,
      });

      sendSuccess(req, res, { onboardingApproval: doc }, 201);
    }),
  );

  router.post(
    '/hr/onboarding-approvals/:approvalId/decide',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'hr:approve_onboarding')) return;
      const approvalId = decodeURIComponent(req.params.approvalId || '').trim();
      const body = req.body as Record<string, unknown>;
      const decision = body?.decision === 'APPROVED' ? 'APPROVED' : body?.decision === 'REJECTED' ? 'REJECTED' : '';
      const rawTempPassword =
        typeof body?.temporaryPassword === 'string' && body.temporaryPassword
          ? body.temporaryPassword
          : typeof body?.password === 'string' && body.password
            ? body.password
            : '';
      const emailOverride =
        typeof body?.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : '';
      const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : '';
      const idempotencyKey =
        (req.headers['idempotency-key'] as string | undefined)?.trim() ||
        `onboarding:${approvalId}:${decision}`;

      if (!decision) {
        deps.sendApiError(req, res, 422, 'INVALID_DECISION', 'Quyết định phải là APPROVED hoặc REJECTED.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const approval = await db.collection(COLLECTIONS.onboardingApprovals).findOne<{
        approvalId: string;
        name: string;
        targetRole: 'AD' | 'ACC' | 'CS' | 'KT' | 'HR';
        suggestedEmail: string;
        applicationId?: string | null;
        departmentId?: string | null;
        position?: string | null;
        status: string;
        proposedBy: string;
      }>({ approvalId });
      if (!approval) {
        deps.sendApiError(req, res, 404, 'ONBOARDING_NOT_FOUND', 'Không tìm thấy hồ sơ đề xuất onboarding.');
        return;
      }
      if (approval.status !== 'PENDING') {
        deps.sendApiError(
          req,
          res,
          409,
          'INVALID_STATE_TRANSITION',
          `Đề xuất onboarding đã ở trạng thái ${approval.status}.`,
        );
        return;
      }
      if (decision === 'APPROVED') {
        if (!deps.provisionStaffAccount) {
          deps.sendApiError(req, res, 503, 'PROVISIONING_UNAVAILABLE', 'Chức năng cấp tài khoản chưa sẵn sàng.');
          return;
        }
        if (rawTempPassword) {
          const finalEmail = emailOverride || approval.suggestedEmail;
          const pwCheck = validateStaffCredentialStrength(rawTempPassword, { email: finalEmail });
          if (!pwCheck.valid) {
            deps.sendApiError(
              req,
              res,
              422,
              pwCheck.code || 'WEAK_PASSWORD',
              pwCheck.error || 'Mật khẩu tạm không đáp ứng tiêu chuẩn bảo mật.',
            );
            return;
          }
        }
      }

      let freshOnboardingCredential: {
        temporaryPassword: string;
        inviteToken: string;
        expiresAt: string;
        mustChangePassword: boolean;
        singleUse: boolean;
      } | null = null;

      try {
        const result = await executeIdempotentCommand(
          db,
          {
            actorId: req.sessionUser!.userId,
            command: 'hr_onboarding_decide',
            resourceKey: approvalId,
            idempotencyKey,
            payload: { decision, emailOverride },
          },
          async () => {
            const nowIso = new Date().toISOString();
            let provisionedSummary: { userId: string; code: string; email: string; role: string } | null = null;
            if (decision === 'APPROVED') {
              const finalEmail = emailOverride || approval.suggestedEmail;
              const provisioned = await deps.provisionStaffAccount!({
                name: approval.name,
                email: finalEmail,
                role: approval.targetRole,
                ...(rawTempPassword ? { temporaryPassword: rawTempPassword } : {}),
                departmentId: approval.departmentId ?? null,
                position: approval.position ?? null,
                createdByEmail: req.sessionUser!.email,
              });
              provisionedSummary = {
                userId: provisioned.userId,
                code: provisioned.code,
                email: provisioned.email,
                role: provisioned.role,
              };
              freshOnboardingCredential = provisioned.onboardingCredential;

              if (approval.applicationId) {
                await db
                  .collection(COLLECTIONS.applications)
                  .updateOne(
                    { applicationId: approval.applicationId },
                    { $set: { status: 'HIRED', updatedAt: nowIso } },
                  );
              }
            }

            // Explicitly NEVER insert any project_members rows here (AT-12 invariant)
            await db.collection(COLLECTIONS.onboardingApprovals).updateOne(
              { approvalId },
              {
                $set: {
                  status: decision,
                  decidedBy: req.sessionUser!.userId,
                  decidedNote: note,
                  provisionedUserId: provisionedSummary?.userId ?? null,
                  provisionedEmail: provisionedSummary?.email ?? null,
                  updatedAt: nowIso,
                },
              },
            );

            await createNotificationForRecipients(db, {
              recipientIds: [approval.proposedBy],
              eventId: approvalId,
              title:
                decision === 'APPROVED'
                  ? `Đã phê duyệt onboarding: ${approval.name}`
                  : `Từ chối onboarding: ${approval.name}`,
              body: provisionedSummary ? `Tài khoản ${provisionedSummary.email} đã được cấp.` : note || 'Đã xử lý.',
              resourceType: 'onboarding_approval',
              resourceId: approvalId,
            });

            await enqueueOutboxEvent(db, {
              eventType: 'RecruitmentApproved',
              aggregateType: 'onboarding_approval',
              aggregateId: approvalId,
              recipientIds: [approval.proposedBy, ...(provisionedSummary ? [provisionedSummary.userId] : [])],
              payload: {
                decision,
                targetRole: approval.targetRole,
                provisionedUserId: provisionedSummary?.userId ?? null,
              },
            });

            await appendAuditEntry(db, {
              actorId: req.sessionUser!.userId,
              actorEmail: req.sessionUser!.email,
              actorRole: req.sessionUser!.role,
              action: decision === 'APPROVED' ? 'hr_onboarding_approve' : 'hr_onboarding_reject',
              resourceType: 'onboarding_approval',
              resourceId: approvalId,
              result: 'success',
              beforeState: 'PENDING',
              afterState: decision,
              meta: { provisionedEmail: provisionedSummary?.email ?? null },
              requestId: req.requestId,
            });

            const updated = await db.collection(COLLECTIONS.onboardingApprovals).findOne({ approvalId });
            return {
              statusCode: 200,
              body: { onboardingApproval: updated, provisionedStaff: provisionedSummary },
            };
          },
        );
        const responseBody = freshOnboardingCredential
          ? { ...result.body, onboardingCredential: freshOnboardingCredential }
          : result.body;
        sendSuccess(req, res, responseBody, result.statusCode);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        const statusErr = err as { statusCode?: number; code?: string; message?: string };
        if (statusErr?.statusCode && statusErr?.code) {
          deps.sendApiError(req, res, statusErr.statusCode, statusErr.code, statusErr.message || 'Lỗi tạo tài khoản.');
          return;
        }
        throw err;
      }
    }),
  );

  return router;
}
