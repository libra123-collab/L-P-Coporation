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
import { getActivePolicy, PolicyNotConfiguredError } from '../policies';
import {
  assertTransition,
  InvalidStateTransitionError,
  type MilestoneState,
  type OrderState,
  type PaymentState,
  type ProjectState,
  type TaskState,
} from '../stateMachines';
import {
  createNotificationForRecipients,
  enforcePermission,
  sendSuccess,
  type AuthedWorkflowRequest,
  type WorkflowRouteDeps,
} from '../workflowShared';

export function createFinanceProjectRouter(deps: WorkflowRouteDeps): Router {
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

  async function recomputeOrderFunding(db: Awaited<ReturnType<WorkflowRouteDeps['requireMongoDb']>>['db'], orderId: string) {
    const order = await db.collection<{
      orderId: string;
      customerId: string;
      orderCode: string;
      amountMinor: number;
      depositRequiredMinor: number;
      status: OrderState;
      fundingGateMet: boolean;
    }>(COLLECTIONS.orders).findOne({ orderId });
    if (!order) return null;

    const verifiedPayments = await db
      .collection<{ amountMinor: number; refundedMinor?: number; status: PaymentState }>(COLLECTIONS.payments)
      .find({ orderId, status: { $in: ['VERIFIED', 'REFUND_PENDING', 'REFUNDED'] } })
      .limit(200)
      .toArray();

    const paidVerifiedMinor = verifiedPayments.reduce((sum, p) => sum + (p.amountMinor || 0), 0);
    const refundedMinor = verifiedPayments.reduce((sum, p) => sum + (p.refundedMinor || 0), 0);
    const netPaidMinor = Math.max(0, paidVerifiedMinor - refundedMinor);
    const fundingGateMet = netPaidMinor >= order.depositRequiredMinor;
    const nowIso = new Date().toISOString();

    let nextStatus: OrderState = order.status;
    if (fundingGateMet && order.status === 'AWAITING_PAYMENT') {
      nextStatus = 'FUNDED';
    }

    await db.collection(COLLECTIONS.orders).updateOne(
      { orderId },
      {
        $set: {
          paidVerifiedMinor,
          refundedMinor,
          netPaidMinor,
          fundingGateMet,
          status: nextStatus,
          updatedAt: nowIso,
        },
      },
    );
    return { ...order, paidVerifiedMinor, refundedMinor, netPaidMinor, fundingGateMet, status: nextStatus };
  }

  async function getProjectContext(db: Awaited<ReturnType<WorkflowRouteDeps['requireMongoDb']>>['db'], projectId: string) {
    const project = await db.collection<{
      projectId: string;
      projectCode: string;
      orderId: string;
      customerId: string;
      leadId: string;
      scopeVersion: number;
      status: ProjectState;
      dueAt: string | null;
      version: number;
    }>(COLLECTIONS.projects).findOne({ projectId });
    if (!project) return null;

    const members = await db
      .collection<{ userId: string; active: boolean; memberRole: string }>(COLLECTIONS.projectMembers)
      .find({ projectId, active: true })
      .limit(100)
      .toArray();

    return {
      project,
      activeMemberIds: members.map((m) => m.userId),
    };
  }

  // 1. Orders & Payment Intents (UC-07)
  router.get(
    '/orders',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR' || actor.role === 'KT') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Vai trò này không có quyền xem danh sách đơn hàng tài chính.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const filter = actor.role === 'KH' ? { customerId: actor.userId } : {};
      const orders = await db
        .collection(COLLECTIONS.orders)
        .find(filter)
        .sort({ updatedAt: -1 })
        .limit(200)
        .toArray();
      sendSuccess(req, res, { orders });
    }),
  );

  router.post(
    '/orders/:orderId/payment-intents',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const orderId = decodeURIComponent(req.params.orderId || '').trim();
      const { db } = await deps.requireMongoDb();
      const order = await db.collection<{
        orderId: string;
        customerId: string;
        currency: CurrencyCode;
        amountMinor: number;
        status: OrderState;
      }>(COLLECTIONS.orders).findOne({ orderId });

      if (!order) {
        deps.sendApiError(req, res, 404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.');
        return;
      }
      if (!enforcePermission(req, res, deps, 'payment:create_intent', { customerId: order.customerId })) {
        return;
      }

      const body = req.body as Record<string, unknown>;
      const amountMinor = Number(body?.amountMinor ?? 0);
      const currency = (body?.currency ?? order.currency) as CurrencyCode;
      const provider = typeof body?.provider === 'string' ? body.provider.trim().toLowerCase() : 'manual_bank';
      const receiptNote = typeof body?.receiptNote === 'string' ? body.receiptNote.trim().slice(0, 500) : '';
      const receiptAttachmentId =
        typeof body?.receiptAttachmentId === 'string' ? body.receiptAttachmentId.trim() : null;

      try {
        assertValidMinorMoney(amountMinor, currency);
      } catch (err) {
        deps.sendApiError(req, res, 422, 'INVALID_MONEY_AMOUNT', (err as Error).message);
        return;
      }
      if (amountMinor <= 0 || currency !== order.currency) {
        deps.sendApiError(req, res, 422, 'CURRENCY_OR_AMOUNT_MISMATCH', 'Số tiền > 0 và đơn vị tiền tệ phải khớp đơn hàng.');
        return;
      }

      const paymentId = `PAY-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const paymentDoc = {
        paymentId,
        orderId: order.orderId,
        customerId: order.customerId,
        amountMinor,
        currency,
        provider,
        providerTxnId: null as string | null,
        receiptAttachmentId,
        receiptNote,
        verificationSource: null as string | null,
        verifiedBy: null as string | null,
        verifiedAt: null as string | null,
        refundedMinor: 0,
        status: 'PENDING' as PaymentState,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.payments).insertOne(paymentDoc);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'payment_intent_create',
        resourceType: 'payment',
        resourceId: paymentId,
        result: 'success',
        afterState: 'PENDING',
        meta: { orderId, amountMinor, currency, provider },
        requestId: req.requestId,
      });

      sendSuccess(req, res, { payment: paymentDoc }, 201);
    }),
  );

  // 2. Payments Listing, Signed Webhook Adapter & ACC Manual Reconciliation (AT-02, AT-03)
  router.get(
    '/payments',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR' || actor.role === 'KT') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN', 'Không có quyền xem giao dịch thanh toán.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      const filter = actor.role === 'KH' ? { customerId: actor.userId } : {};
      const [payments, ledger] = await Promise.all([
        db.collection(COLLECTIONS.payments).find(filter).sort({ updatedAt: -1 }).limit(200).toArray(),
        actor.role === 'ACC' || actor.role === 'AD'
          ? db.collection(COLLECTIONS.ledgerEntries).find({}).sort({ createdAt: -1 }).limit(200).toArray()
          : Promise.resolve([]),
      ]);
      sendSuccess(req, res, { payments, ledger });
    }),
  );

  router.get(
    '/ledger',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role !== 'ACC' && actor.role !== 'AD') {
        deps.sendApiError(
          req,
          res,
          403,
          'FORBIDDEN',
          'Chỉ Kế toán (ACC) hoặc Admin (AD) mới có quyền truy cập sổ cái tài chính.',
        );
        return;
      }
      const { db } = await deps.requireMongoDb();
      const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
      const filter: Record<string, unknown> = orderId ? { orderId } : {};
      const entries = await db
        .collection(COLLECTIONS.ledgerEntries)
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();
      sendSuccess(req, res, { entries });
    }),
  );

  // Signed Provider Webhook (AT-03 Idempotent + Concurrency-safe + Replay-safe + No status regression)
  router.post(
    '/payments/webhook/:provider',
    deps.asyncHandler(async (req, res) => {
      const provider = decodeURIComponent(req.params.provider || '').trim().toLowerCase();
      const secret = deps.webhookSecrets?.[provider] || process.env[`PAYMENT_WEBHOOK_SECRET_${provider.toUpperCase()}`] || '';
      if (!secret) {
        deps.sendApiError(
          req,
          res,
          503,
          'WEBHOOK_PROVIDER_NOT_CONFIGURED',
          `Nhà cung cấp thanh toán '${provider}' chưa cấu hình webhook secret trên máy chủ.`,
        );
        return;
      }
      if (provider === 'fake_sandbox' && deps.nodeEnv === 'production') {
        deps.sendApiError(req, res, 403, 'SANDBOX_DISABLED_IN_PROD', 'Fake sandbox adapter bị vô hiệu hóa ở production.');
        return;
      }

      const sigHeader = String(req.headers['x-webhook-signature'] || '').trim();
      const body = req.body as Record<string, unknown>;
      const canonicalRaw = JSON.stringify(body ?? {});
      const expectedSig = crypto.createHmac('sha256', secret).update(canonicalRaw, 'utf8').digest('hex');

      const sigBuf = Buffer.from(sigHeader, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        deps.sendApiError(req, res, 401, 'INVALID_WEBHOOK_SIGNATURE', 'Chữ ký webhook thanh toán không hợp lệ.');
        return;
      }

      const eventId = typeof body?.eventId === 'string' ? body.eventId.trim() : '';
      const paymentId = typeof body?.paymentId === 'string' ? body.paymentId.trim() : '';
      const providerTxnId = typeof body?.providerTxnId === 'string' ? body.providerTxnId.trim() : '';
      const amountMinor = Number(body?.amountMinor ?? 0);
      const currency = body?.currency as CurrencyCode;
      const eventStatus = typeof body?.status === 'string' ? body.status.trim().toUpperCase() : 'VERIFIED';

      if (!eventId || !paymentId || !providerTxnId) {
        deps.sendApiError(req, res, 422, 'INVALID_WEBHOOK_PAYLOAD', 'Thiếu eventId, paymentId hoặc providerTxnId.');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const payment = await db.collection<{
        paymentId: string;
        orderId: string;
        customerId: string;
        amountMinor: number;
        currency: CurrencyCode;
        status: PaymentState;
        providerTxnId: string | null;
      }>(COLLECTIONS.payments).findOne({ paymentId });
      if (!payment) {
        deps.sendApiError(req, res, 404, 'PAYMENT_NOT_FOUND', 'Không tìm thấy payment intent.');
        return;
      }

      if (payment.amountMinor !== amountMinor || payment.currency !== currency) {
        deps.sendApiError(req, res, 422, 'WEBHOOK_AMOUNT_MISMATCH', 'Số tiền hoặc tiền tệ trong webhook không khớp payment intent.');
        return;
      }

      // Dedupe across both eventId AND (provider, providerTxnId)
      const dupKey = `webhook:${provider}:${providerTxnId}`;
      try {
        const result = await executeIdempotentCommand<Record<string, unknown>>(
          db,
          {
            actorId: `provider:${provider}`,
            command: 'payment:webhook',
            resourceKey: dupKey,
            idempotencyKey: dupKey,
            payload: { paymentId, providerTxnId, amountMinor, currency, eventStatus },
          },
          async () => {
            // Prevent late webhook from regressing an already VERIFIED / REFUNDED payment
            if (payment.status === 'VERIFIED' || payment.status === 'REFUND_PENDING' || payment.status === 'REFUNDED') {
              return { statusCode: 200, body: { payment, deduplicated: true } };
            }

            if (eventStatus === 'FAILED') {
              assertTransition('payment', payment.status, 'FAILED');
              await db.collection(COLLECTIONS.payments).updateOne(
                { paymentId, status: payment.status },
                { $set: { status: 'FAILED', providerTxnId, updatedAt: new Date().toISOString() } },
              );
              const failed = await db.collection(COLLECTIONS.payments).findOne({ paymentId });
              return { statusCode: 200, body: { payment: failed } };
            }

            // Conditional atomic state update prevents two concurrent webhooks from writing duplicate ledger entries
            const nowIso = new Date().toISOString();
            const upd = await db.collection(COLLECTIONS.payments).updateOne(
              { paymentId, status: { $in: ['PENDING', 'PROCESSING'] } },
              {
                $set: {
                  status: 'VERIFIED',
                  providerTxnId,
                  verificationSource: `webhook:${provider}`,
                  verifiedBy: `webhook:${provider}`,
                  verifiedAt: nowIso,
                  updatedAt: nowIso,
                },
              },
            );
            if (upd.matchedCount === 0) {
              const latest = await db.collection(COLLECTIONS.payments).findOne({ paymentId });
              return { statusCode: 200, body: { payment: latest, deduplicated: true } };
            }

            const ledgerDoc = {
              ledgerId: `LDG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
              orderId: payment.orderId,
              paymentId: payment.paymentId,
              entryType: 'CREDIT_PAYMENT',
              amountMinor: payment.amountMinor,
              currency: payment.currency,
              providerTxnId,
              createdBy: `webhook:${provider}`,
              createdAt: nowIso,
            };
            await db.collection(COLLECTIONS.ledgerEntries).insertOne(ledgerDoc);
            const updatedOrder = await recomputeOrderFunding(db, payment.orderId);

            const adUsers = await db
              .collection<{ userId?: string; code: string }>(COLLECTIONS.staffAccounts)
              .find({ role: 'AD', status: 'active' })
              .limit(20)
              .toArray();
            const adIds = adUsers.map((a) => a.userId || a.code);
            const evtId = await enqueueOutboxEvent(db, {
              eventType: 'PaymentVerified',
              aggregateType: 'payment',
              aggregateId: paymentId,
              recipientIds: adIds,
              payload: { orderId: payment.orderId, amountMinor: payment.amountMinor, providerTxnId },
            });
            await createNotificationForRecipients(db, {
              recipientIds: adIds,
              eventId: evtId,
              title: `Thanh toán ${paymentId} đã xác minh`,
              body: `Đơn ${updatedOrder?.orderCode ?? payment.orderId} đã ghi nhận tiền vào sổ cái.`,
              resourceType: 'order',
              resourceId: payment.orderId,
            });
            await appendAuditEntry(db, {
              actorId: `webhook:${provider}`,
              action: 'payment_webhook_verified',
              resourceType: 'payment',
              resourceId: paymentId,
              result: 'success',
              beforeState: payment.status,
              afterState: 'VERIFIED',
              meta: { providerTxnId, eventId },
              requestId: req.requestId,
            });

            const verifiedPayment = await db.collection(COLLECTIONS.payments).findOne({ paymentId });
            return { statusCode: 200, body: { payment: verifiedPayment, order: updatedOrder, ledgerEntry: ledgerDoc } };
          },
        );
        sendSuccess(req, res, result.body, result.statusCode, { replayed: result.replayed });
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }
    }),
  );

  // ACC Manual Bank Reconciliation (AT-02: CS blocked 403; receipt image alone rejected 422)
  router.post(
    '/payments/:paymentId/reconcile',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'payment:verify_manual')) return;
      const paymentId = decodeURIComponent(req.params.paymentId || '').trim();
      const body = req.body as Record<string, unknown>;
      const providerTxnId = typeof body?.providerTxnId === 'string' ? body.providerTxnId.trim() : '';
      const bankStatementRef = typeof body?.bankStatementRef === 'string' ? body.bankStatementRef.trim() : '';

      // Receipt image alone is insufficient; ACC must supply verified bank/provider reference
      if (!providerTxnId || providerTxnId.length < 4 || !bankStatementRef || bankStatementRef.length < 4) {
        deps.sendApiError(
          req,
          res,
          422,
          'RECEIPT_ONLY_INSUFFICIENT',
          'Đối soát thủ công yêu cầu mã giao dịch ngân hàng (providerTxnId) và mã sao kê đối chiếu hợp lệ. Ảnh biên lai không đủ để xác minh tiền.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      const payment = await db.collection<{
        paymentId: string;
        orderId: string;
        amountMinor: number;
        currency: CurrencyCode;
        status: PaymentState;
      }>(COLLECTIONS.payments).findOne({ paymentId });
      if (!payment) {
        deps.sendApiError(req, res, 404, 'PAYMENT_NOT_FOUND', 'Không tìm thấy giao dịch.');
        return;
      }

      try {
        assertTransition('payment', payment.status, 'VERIFIED');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const dupTxn = await db
        .collection(COLLECTIONS.payments)
        .findOne({ providerTxnId, paymentId: { $ne: paymentId } } as never);
      if (dupTxn) {
        deps.sendApiError(req, res, 409, 'DUPLICATE_PROVIDER_TXN', 'Mã giao dịch ngân hàng đã được đối soát cho thanh toán khác.');
        return;
      }

      const nowIso = new Date().toISOString();
      const upd = await db.collection(COLLECTIONS.payments).updateOne(
        { paymentId, status: { $in: ['PENDING', 'PROCESSING'] } },
        {
          $set: {
            status: 'VERIFIED',
            providerTxnId,
            bankStatementRef,
            verificationSource: 'acc_manual_reconcile',
            verifiedBy: req.sessionUser!.userId,
            verifiedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      );
      if (upd.matchedCount === 0) {
        deps.sendApiError(req, res, 409, 'PAYMENT_ALREADY_RECONCILED', 'Giao dịch đã được xử lý trước đó.');
        return;
      }

      const ledgerDoc = {
        ledgerId: `LDG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        entryType: 'CREDIT_PAYMENT',
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        providerTxnId,
        bankStatementRef,
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.ledgerEntries).insertOne(ledgerDoc);
      const updatedOrder = await recomputeOrderFunding(db, payment.orderId);
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'payment_acc_reconcile',
        resourceType: 'payment',
        resourceId: paymentId,
        result: 'success',
        beforeState: payment.status,
        afterState: 'VERIFIED',
        meta: { providerTxnId, bankStatementRef },
        requestId: req.requestId,
      });

      const verifiedPayment = await db.collection(COLLECTIONS.payments).findOne({ paymentId });
      sendSuccess(req, res, { payment: verifiedPayment, order: updatedOrder, ledgerEntry: ledgerDoc });
    }),
  );

  // Refunds with cumulative guard & AD exception approval
  router.post(
    '/refunds',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'refund:approve')) return;
      const body = req.body as Record<string, unknown>;
      const paymentId = typeof body?.paymentId === 'string' ? body.paymentId.trim() : '';
      const amountMinor = Number(body?.amountMinor ?? 0);
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
      if (!paymentId || reason.length < 5) {
        deps.sendApiError(req, res, 422, 'INVALID_REFUND_REQUEST', 'Cần paymentId và lý do hoàn tiền (>=5 ký tự).');
        return;
      }

      const { db } = await deps.requireMongoDb();
      const payment = await db.collection<{
        paymentId: string;
        orderId: string;
        amountMinor: number;
        refundedMinor?: number;
        currency: CurrencyCode;
        status: PaymentState;
      }>(COLLECTIONS.payments).findOne({ paymentId });
      if (!payment || (payment.status !== 'VERIFIED' && payment.status !== 'REFUND_PENDING')) {
        deps.sendApiError(req, res, 409, 'PAYMENT_NOT_REFUNDABLE', 'Chỉ có thể hoàn tiền trên giao dịch đã VERIFIED.');
        return;
      }

      try {
        assertValidMinorMoney(amountMinor, payment.currency);
      } catch (err) {
        deps.sendApiError(req, res, 422, 'INVALID_MONEY_AMOUNT', (err as Error).message);
        return;
      }
      if (amountMinor <= 0) {
        deps.sendApiError(req, res, 422, 'INVALID_REFUND_AMOUNT', 'Số tiền hoàn phải > 0.');
        return;
      }

      const pendingRefunds = await db
        .collection<{ amountMinor: number; status: string }>(COLLECTIONS.refunds)
        .find({ paymentId, status: { $in: ['PENDING', 'EXECUTED'] } })
        .limit(100)
        .toArray();
      const committedMinor = pendingRefunds.reduce((sum, r) => sum + (r.amountMinor || 0), 0);
      if (committedMinor + amountMinor > payment.amountMinor) {
        deps.sendApiError(
          req,
          res,
          409,
          'REFUND_EXCEEDS_AVAILABLE',
          'Tổng số tiền hoàn (bao gồm lệnh đang chờ) vượt quá số tiền thực thu hợp lệ.',
        );
        return;
      }

      let policy;
      try {
        policy = await getActivePolicy(db, 'discount_refund_threshold', {
          nodeEnv: deps.nodeEnv,
          allowDemoSeedFallback: allowDemoFallback,
        });
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const requiresAdApproval = Boolean(policy.values.requireAdApprovalForAllRefunds ?? true);
      if (requiresAdApproval && req.sessionUser!.role !== 'AD') {
        deps.sendApiError(req, res, 403, 'AD_REFUND_APPROVAL_REQUIRED', 'Chính sách yêu cầu Admin (AD) phê duyệt lệnh hoàn tiền.');
        return;
      }

      const nowIso = new Date().toISOString();
      const refundId = `RFD-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      const newTotalRefunded = (payment.refundedMinor ?? 0) + amountMinor;
      const nextPaymentState: PaymentState = newTotalRefunded >= payment.amountMinor ? 'REFUNDED' : 'VERIFIED';

      await db.collection(COLLECTIONS.refunds).insertOne({
        refundId,
        paymentId,
        orderId: payment.orderId,
        amountMinor,
        currency: payment.currency,
        reason,
        approvedBy: req.sessionUser!.userId,
        status: 'EXECUTED',
        createdAt: nowIso,
      });

      await db.collection(COLLECTIONS.payments).updateOne(
        { paymentId },
        {
          $set: {
            refundedMinor: newTotalRefunded,
            status: nextPaymentState,
            updatedAt: nowIso,
          },
        },
      );

      await db.collection(COLLECTIONS.ledgerEntries).insertOne({
        ledgerId: `LDG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        orderId: payment.orderId,
        paymentId,
        refundId,
        entryType: 'DEBIT_REFUND',
        amountMinor: -amountMinor,
        currency: payment.currency,
        createdBy: req.sessionUser!.userId,
        createdAt: nowIso,
      });
      await recomputeOrderFunding(db, payment.orderId);

      const refundDoc = await db.collection(COLLECTIONS.refunds).findOne({ refundId });
      sendSuccess(req, res, { refund: refundDoc }, 201);
    }),
  );

  // 3. Projects, Assignment Gate & Execution (UC-08, UC-09, AT-06, AT-08)
  router.get(
    '/projects',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const actor = req.sessionUser!;
      if (actor.role === 'HR') {
        deps.sendApiError(req, res, 403, 'FORBIDDEN_HR_BOUNDARY', 'HR không được phép xem dự án khách hàng.');
        return;
      }
      const { db } = await deps.requireMongoDb();
      let filter: Record<string, unknown> = {};
      if (actor.role === 'KH') {
        filter = { customerId: actor.userId };
      } else if (actor.role === 'KT') {
        const memberships = await db
          .collection<{ projectId: string }>(COLLECTIONS.projectMembers)
          .find({ userId: actor.userId, active: true })
          .limit(200)
          .toArray();
        const ids = memberships.map((m) => m.projectId);
        filter = { projectId: { $in: ids } };
      }
      const projects = await db
        .collection(COLLECTIONS.projects)
        .find(filter)
        .sort({ updatedAt: -1 })
        .limit(200)
        .toArray();
      sendSuccess(req, res, { projects });
    }),
  );

  router.get(
    '/projects/:projectId',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'project:read', {
          customerId: ctx.project.customerId,
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }
      const [members, milestones, tasks, changes, acceptances] = await Promise.all([
        db.collection(COLLECTIONS.projectMembers).find({ projectId, active: true }).limit(100).toArray(),
        db.collection(COLLECTIONS.milestones).find({ projectId }).sort({ seq: 1 }).limit(100).toArray(),
        db.collection(COLLECTIONS.tasks).find({ projectId }).sort({ updatedAt: -1 }).limit(200).toArray(),
        db.collection(COLLECTIONS.changeRequests).find({ projectId }).sort({ createdAt: -1 }).limit(100).toArray(),
        db.collection(COLLECTIONS.acceptances).find({ projectId }).sort({ createdAt: -1 }).limit(100).toArray(),
      ]);
      sendSuccess(req, res, {
        project: ctx.project,
        members,
        milestones,
        tasks,
        changes,
        acceptances,
      });
    }),
  );

  // UC-08 Project Assignment (AT-06: Blocked 409 unless quote ACCEPTED AND fundingGateMet)
  router.post(
    '/projects',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'project:assign')) return;
      const body = req.body as Record<string, unknown>;
      const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
      const rawLeadId = typeof body?.leadId === 'string' ? body.leadId.trim() : '';
      const rawMemberIds = Array.isArray(body?.memberIds)
        ? body.memberIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean)
        : [];
      const milestonesInput = Array.isArray(body?.milestones) ? body.milestones : [];

      if (!orderId || !rawLeadId) {
        deps.sendApiError(req, res, 422, 'INVALID_PROJECT_ASSIGNMENT', 'Cần orderId và leadId (KT).');
        return;
      }

      if (new Set(rawMemberIds).size !== rawMemberIds.length) {
        deps.sendApiError(
          req,
          res,
          422,
          'DUPLICATE_PROJECT_MEMBERS',
          'Danh sách thành viên dự án (memberIds) không được chứa mã nhân sự trùng lặp.',
        );
        return;
      }

      const { db } = await deps.requireMongoDb();
      const candidateStaffIds = Array.from(new Set([rawLeadId, ...rawMemberIds]));
      const matchedStaff = await db
        .collection<{
          userId?: string;
          code: string;
          role: string;
          status: string;
          name?: string;
        }>(COLLECTIONS.staffAccounts)
        .find({
          $or: [{ userId: { $in: candidateStaffIds } }, { code: { $in: candidateStaffIds } }],
        } as never)
        .toArray();

      const findMatchedStaff = (inputId: string) =>
        matchedStaff.find((s) => s.userId === inputId || s.code === inputId) ?? null;

      const leadStaff = findMatchedStaff(rawLeadId);
      if (!leadStaff) {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_PROJECT_STAFF',
          `Trưởng nhóm kỹ thuật (${rawLeadId}) không tồn tại trong danh sách nhân sự.`,
        );
        return;
      }
      if (leadStaff.status !== 'active') {
        deps.sendApiError(
          req,
          res,
          422,
          'INACTIVE_PROJECT_STAFF',
          `Nhân sự ${leadStaff.name || rawLeadId} đang bị tạm khóa, không thể làm trưởng nhóm dự án.`,
        );
        return;
      }
      if (leadStaff.role !== 'KT') {
        deps.sendApiError(
          req,
          res,
          422,
          'INVALID_PROJECT_STAFF_ROLE',
          `Chỉ Kỹ thuật viên (KT) mới được gán làm trưởng nhóm dự án (nhận vai trò ${leadStaff.role}).`,
        );
        return;
      }

      const canonicalLeadId = leadStaff.userId || leadStaff.code;
      const resolvedMemberIds: string[] = [];
      for (const rawMid of rawMemberIds) {
        const staffDoc = findMatchedStaff(rawMid);
        if (!staffDoc) {
          deps.sendApiError(
            req,
            res,
            422,
            'INVALID_PROJECT_STAFF',
            `Thành viên kỹ thuật (${rawMid}) không tồn tại trong hệ thống nhân sự.`,
          );
          return;
        }
        if (staffDoc.status !== 'active') {
          deps.sendApiError(
            req,
            res,
            422,
            'INACTIVE_PROJECT_STAFF',
            `Tài khoản ${staffDoc.name || rawMid} đang bị tạm khóa, không thể gán vào dự án.`,
          );
          return;
        }
        if (staffDoc.role !== 'KT') {
          deps.sendApiError(
            req,
            res,
            422,
            'INVALID_PROJECT_STAFF_ROLE',
            `Chỉ Kỹ thuật viên (KT) đang hoạt động mới được gán vào dự án (tài khoản ${rawMid} có vai trò ${staffDoc.role}).`,
          );
          return;
        }
        resolvedMemberIds.push(staffDoc.userId || staffDoc.code);
      }

      if (new Set(resolvedMemberIds).size !== resolvedMemberIds.length) {
        deps.sendApiError(
          req,
          res,
          422,
          'DUPLICATE_PROJECT_MEMBERS',
          'Danh sách thành viên dự án có bản ghi trỏ về cùng một Kỹ thuật viên.',
        );
        return;
      }

      const leadId = canonicalLeadId;
      const memberIds = resolvedMemberIds;
      const idempotencyKey =
        typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : `assign:${orderId}`;

      try {
        const result = await executeIdempotentCommand<Record<string, unknown>>(
          db,
          {
            actorId: req.sessionUser!.userId,
            command: 'project:assign',
            resourceKey: orderId,
            idempotencyKey,
            payload: { orderId, leadId, memberIds },
          },
          async () => {
            const existingProject = await db
              .collection(COLLECTIONS.projects)
              .findOne({ orderId });
            if (existingProject) {
              return { statusCode: 200, body: { project: existingProject, idempotentReplay: true } };
            }

            const order = await db.collection<{
              orderId: string;
              orderCode: string;
              quoteId: string;
              requestId: string;
              customerId: string;
              fundingGateMet: boolean;
              status: OrderState;
            }>(COLLECTIONS.orders).findOne({ orderId });
            if (!order) {
              throw new InvalidStateTransitionError('order', 'NONE', 'FUNDED', 'Không tìm thấy đơn hàng để tạo dự án.');
            }

            const quote = await db.collection<{ quoteId: string; status: string }>(COLLECTIONS.quotes).findOne({
              quoteId: order.quoteId,
            });
            if (!quote || quote.status !== 'ACCEPTED') {
              throw new InvalidStateTransitionError(
                'quote',
                quote?.status || 'UNKNOWN',
                'ACCEPTED',
                'Khách hàng chưa chấp thuận báo giá (quote ACCEPTED).',
              );
            }

            if (!order.fundingGateMet) {
              throw new InvalidStateTransitionError(
                'order',
                order.status,
                'FUNDED',
                'Đơn hàng chưa đạt điều kiện thanh toán/đặt cọc (funding gate) nên chưa thể mở dự án.',
              );
            }

            const nowIso = new Date().toISOString();
            const projectId = `PRJ-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
            const projectDoc = {
              projectId,
              projectCode: `PJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
              orderId: order.orderId,
              quoteId: order.quoteId,
              requestId: order.requestId,
              customerId: order.customerId,
              leadId,
              scopeVersion: 1,
              status: 'ASSIGNED' as ProjectState,
              dueAt: typeof body?.dueAt === 'string' ? body.dueAt : null,
              version: 1,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            await db.collection(COLLECTIONS.projects).insertOne(projectDoc);

            const allMembers = Array.from(new Set([leadId, ...memberIds]));
            for (const uid of allMembers) {
              await db.collection(COLLECTIONS.projectMembers).insertOne({
                projectId,
                userId: uid,
                memberRole: uid === leadId ? 'lead' : 'member',
                active: true,
                assignedAt: nowIso,
              });
            }

            const normalizedMilestones =
              milestonesInput.length > 0
                ? milestonesInput
                : [{ title: 'Bàn giao thiết kế / kết quả giai đoạn 1', acceptanceCriteria: 'Đạt checklist QA' }];
            const createdMilestones = [];
            for (let i = 0; i < normalizedMilestones.length; i += 1) {
              const m = normalizedMilestones[i] as Record<string, unknown>;
              const mDoc = {
                milestoneId: `MLS-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
                projectId,
                seq: i + 1,
                title: typeof m?.title === 'string' && m.title.trim() ? m.title.trim() : `Mốc ${i + 1}`,
                acceptanceCriteria:
                  typeof m?.acceptanceCriteria === 'string' ? m.acceptanceCriteria : 'Đạt yêu cầu phạm vi',
                dueAt: typeof m?.dueAt === 'string' ? m.dueAt : null,
                status: 'NOT_STARTED' as MilestoneState,
                submittedDeliverableVersionId: null,
                submittedChecksum: null,
                reworkRound: 0,
                version: 1,
                createdAt: nowIso,
                updatedAt: nowIso,
              };
              await db.collection(COLLECTIONS.milestones).insertOne(mDoc);
              createdMilestones.push(mDoc);
            }

            await db.collection(COLLECTIONS.orders).updateOne(
              { orderId },
              { $set: { status: 'ACTIVE', updatedAt: nowIso } },
            );

            const evtId = await enqueueOutboxEvent(db, {
              eventType: 'ProjectAssigned',
              aggregateType: 'project',
              aggregateId: projectId,
              recipientIds: allMembers,
              payload: { projectCode: projectDoc.projectCode, orderCode: order.orderCode },
            });
            await createNotificationForRecipients(db, {
              recipientIds: allMembers,
              eventId: evtId,
              title: `Phân công dự án ${projectDoc.projectCode}`,
              body: `Bạn đã được gán vào dự án ${projectDoc.projectCode}.`,
              resourceType: 'project',
              resourceId: projectId,
            });
            await appendAuditEntry(db, {
              actorId: req.sessionUser!.userId,
              actorRole: req.sessionUser!.role,
              action: 'project_assign',
              resourceType: 'project',
              resourceId: projectId,
              result: 'success',
              afterState: 'ASSIGNED',
              meta: { orderId, leadId, memberCount: allMembers.length },
              requestId: req.requestId,
            });

            return { statusCode: 201, body: { project: projectDoc, milestones: createdMilestones } };
          },
        );
        sendSuccess(req, res, result.body, result.statusCode, { replayed: result.replayed });
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }
    }),
  );

  // Tasks & Kanban (AT-08 enforces active project membership using DB projectId, ignoring forged payload projectId)
  router.post(
    '/projects/:projectId/tasks',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'project:work', {
          customerId: ctx.project.customerId,
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }
      if (ctx.project.status === 'ON_HOLD' || ctx.project.status === 'CANCELLED' || ctx.project.status === 'CLOSED') {
        deps.sendApiError(req, res, 409, 'PROJECT_HOLD_OR_CLOSED', `Dự án đang ở trạng thái ${ctx.project.status}, không thể tạo task mới.`);
        return;
      }

      const body = req.body as Record<string, unknown>;
      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
      const milestoneId = typeof body?.milestoneId === 'string' ? body.milestoneId.trim() : '';
      if (!title || !milestoneId) {
        deps.sendApiError(req, res, 422, 'INVALID_TASK', 'Task cần title và milestoneId.');
        return;
      }

      const nowIso = new Date().toISOString();
      const taskDoc = {
        taskId: `TSK-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        projectId,
        milestoneId,
        title,
        assigneeId: typeof body?.assigneeId === 'string' ? body.assigneeId.trim() : req.sessionUser!.userId,
        status: 'TODO' as TaskState,
        dueAt: typeof body?.dueAt === 'string' ? body.dueAt : null,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.tasks).insertOne(taskDoc);
      if (ctx.project.status === 'ASSIGNED' || ctx.project.status === 'PLANNED') {
        await db.collection(COLLECTIONS.projects).updateOne(
          { projectId },
          { $set: { status: 'IN_PROGRESS', updatedAt: nowIso } },
        );
      }
      sendSuccess(req, res, { task: taskDoc }, 201);
    }),
  );

  router.patch(
    '/tasks/:taskId',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const taskId = decodeURIComponent(req.params.taskId || '').trim();
      const { db } = await deps.requireMongoDb();
      const task = await db.collection<{
        taskId: string;
        projectId: string;
        status: TaskState;
        version: number;
      }>(COLLECTIONS.tasks).findOne({ taskId });
      if (!task) {
        deps.sendApiError(req, res, 404, 'TASK_NOT_FOUND', 'Không tìm thấy task.');
        return;
      }

      // CRITICAL AT-08: Always resolve membership from DB task.projectId, NEVER trust body.projectId
      const ctx = await getProjectContext(db, task.projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án của task.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'project:work', {
          customerId: ctx.project.customerId,
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        await appendAuditEntry(db, {
          actorId: req.sessionUser!.userId,
          actorRole: req.sessionUser!.role,
          action: 'task_update_denied',
          resourceType: 'task',
          resourceId: taskId,
          result: 'blocked',
          meta: { projectId: task.projectId },
          requestId: req.requestId,
        });
        return;
      }
      if (ctx.project.status === 'ON_HOLD') {
        deps.sendApiError(req, res, 409, 'PROJECT_ON_HOLD', 'Dự án đang ON_HOLD, không được cập nhật task.');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const nextStatus = typeof body?.status === 'string' ? body.status.trim() : '';
      if (!nextStatus) {
        deps.sendApiError(req, res, 422, 'MISSING_TASK_STATUS', 'Cần trạng thái mới cho task.');
        return;
      }

      try {
        assertTransition('task', task.status, nextStatus);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.tasks).updateOne(
        { taskId, version: task.version },
        { $set: { status: nextStatus, updatedAt: nowIso, version: task.version + 1 } },
      );
      const updated = await db.collection(COLLECTIONS.tasks).findOne({ taskId });
      sendSuccess(req, res, { task: updated });
    }),
  );

  // QA Checks + Milestone Submit + KH Acceptance/Rework (UC-09, UC-11, AT-09)
  router.post(
    '/projects/:projectId/qa-checks',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'project:work', {
          customerId: ctx.project.customerId,
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }
      const body = req.body as Record<string, unknown>;
      const milestoneId = typeof body?.milestoneId === 'string' ? body.milestoneId.trim() : '';
      const status = body?.status === 'PASSED' ? 'PASSED' : body?.status === 'FAILED' ? 'FAILED' : 'PENDING';
      const checklistNotes = typeof body?.notes === 'string' ? body.notes.trim() : '';
      const qaDoc = {
        qaId: `QA-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        projectId,
        milestoneId,
        status,
        notes: checklistNotes,
        checkedBy: req.sessionUser!.userId,
        createdAt: new Date().toISOString(),
      };
      await db.collection(COLLECTIONS.qaChecks).insertOne(qaDoc);
      sendSuccess(req, res, { qaCheck: qaDoc }, 201);
    }),
  );

  router.post(
    '/milestones/:milestoneId/submit',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const milestoneId = decodeURIComponent(req.params.milestoneId || '').trim();
      const { db } = await deps.requireMongoDb();
      const milestone = await db.collection<{
        milestoneId: string;
        projectId: string;
        title: string;
        status: MilestoneState;
        version: number;
      }>(COLLECTIONS.milestones).findOne({ milestoneId });
      if (!milestone) {
        deps.sendApiError(req, res, 404, 'MILESTONE_NOT_FOUND', 'Không tìm thấy milestone.');
        return;
      }

      const ctx = await getProjectContext(db, milestone.projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'milestone:submit', {
          customerId: ctx.project.customerId,
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }
      if (ctx.project.status === 'ON_HOLD' || ctx.project.status === 'CANCELLED') {
        deps.sendApiError(req, res, 409, 'PROJECT_HOLD', 'Dự án đang tạm dừng, không thể nộp nghiệm thu mốc.');
        return;
      }

      const body = req.body as Record<string, unknown>;
      const deliverableVersionId = typeof body?.deliverableVersionId === 'string' ? body.deliverableVersionId.trim() : '';
      const checksumSha256 = typeof body?.checksumSha256 === 'string' ? body.checksumSha256.trim() : '';
      if (!deliverableVersionId || !checksumSha256) {
        deps.sendApiError(req, res, 422, 'MISSING_DELIVERABLE_VERSION', 'Nộp mốc bắt buộc phải gắn phiên bản bản giao (deliverableVersionId) và checksum SHA-256.');
        return;
      }

      // Normalize NOT_STARTED -> IN_PROGRESS -> SUBMITTED
      if (milestone.status === 'NOT_STARTED') {
        assertTransition('milestone', 'NOT_STARTED', 'IN_PROGRESS');
      }
      try {
        const fromState = milestone.status === 'NOT_STARTED' ? 'IN_PROGRESS' : milestone.status;
        assertTransition('milestone', fromState, 'SUBMITTED');
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.milestones).updateOne(
        { milestoneId, version: milestone.version },
        {
          $set: {
            status: 'SUBMITTED',
            submittedDeliverableVersionId: deliverableVersionId,
            submittedChecksum: checksumSha256,
            submittedBy: req.sessionUser!.userId,
            submittedAt: nowIso,
            updatedAt: nowIso,
            version: milestone.version + 1,
          },
        },
      );
      await db.collection(COLLECTIONS.projects).updateOne(
        { projectId: ctx.project.projectId },
        { $set: { status: 'REVIEW', updatedAt: nowIso } },
      );

      const evtId = await enqueueOutboxEvent(db, {
        eventType: 'MilestoneSubmitted',
        aggregateType: 'milestone',
        aggregateId: milestoneId,
        recipientIds: [ctx.project.customerId],
        payload: { projectId: ctx.project.projectId, milestoneId, title: milestone.title },
      });
      await createNotificationForRecipients(db, {
        recipientIds: [ctx.project.customerId],
        eventId: evtId,
        title: `Mốc "${milestone.title}" sẵn sàng nghiệm thu`,
        body: `Kỹ thuật đã nộp bản giao phiên bản ${deliverableVersionId}.`,
        resourceType: 'project',
        resourceId: ctx.project.projectId,
      });

      const updated = await db.collection(COLLECTIONS.milestones).findOne({ milestoneId });
      sendSuccess(req, res, { milestone: updated });
    }),
  );

  // KH Acceptance or Rework (UC-11, AT-09)
  router.post(
    '/milestones/:milestoneId/decision',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const milestoneId = decodeURIComponent(req.params.milestoneId || '').trim();
      const { db } = await deps.requireMongoDb();
      const milestone = await db.collection<{
        milestoneId: string;
        projectId: string;
        title: string;
        status: MilestoneState;
        submittedDeliverableVersionId: string | null;
        submittedChecksum: string | null;
        reworkRound: number;
        version: number;
      }>(COLLECTIONS.milestones).findOne({ milestoneId });
      if (!milestone) {
        deps.sendApiError(req, res, 404, 'MILESTONE_NOT_FOUND', 'Không tìm thấy milestone.');
        return;
      }
      const ctx = await getProjectContext(db, milestone.projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'milestone:accept_or_rework', {
          customerId: ctx.project.customerId,
        })
      ) {
        return;
      }

      if (milestone.status !== 'SUBMITTED' || !milestone.submittedDeliverableVersionId) {
        deps.sendApiError(
          req,
          res,
          409,
          'MILESTONE_NOT_SUBMITTED',
          'Chỉ có thể nghiệm thu khi KT đã submit bản giao cho mốc này.',
        );
        return;
      }

      const body = req.body as Record<string, unknown>;
      const decision =
        body?.decision === 'APPROVE'
          ? 'APPROVED'
          : body?.decision === 'REWORK'
            ? 'REWORK_REQUIRED'
            : '';
      const comment = typeof body?.comment === 'string' ? body.comment.trim() : '';
      if (!decision) {
        deps.sendApiError(req, res, 422, 'INVALID_ACCEPTANCE_DECISION', 'Quyết định phải là APPROVE hoặc REWORK.');
        return;
      }
      if (decision === 'REWORK_REQUIRED' && comment.length < 5) {
        deps.sendApiError(req, res, 422, 'MISSING_REWORK_COMMENT', 'Khi yêu cầu sửa lại (REWORK), khách hàng cần ghi rõ lý do.');
        return;
      }

      try {
        assertTransition('milestone', milestone.status, decision);
      } catch (err) {
        if (handleDomainError(req, res, err)) return;
        throw err;
      }

      const nowIso = new Date().toISOString();
      const nextReworkRound =
        decision === 'REWORK_REQUIRED' ? (milestone.reworkRound ?? 0) + 1 : milestone.reworkRound ?? 0;

      const acceptanceDoc = {
        acceptanceId: `ACC-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        projectId: milestone.projectId,
        milestoneId,
        deliverableVersionId: milestone.submittedDeliverableVersionId,
        checksumSha256: milestone.submittedChecksum,
        round: nextReworkRound,
        decision,
        comment,
        decidedBy: req.sessionUser!.userId,
        decidedAt: nowIso,
        createdAt: nowIso,
      };
      await db.collection(COLLECTIONS.acceptances).insertOne(acceptanceDoc);

      await db.collection(COLLECTIONS.milestones).updateOne(
        { milestoneId, version: milestone.version },
        {
          $set: {
            status: decision,
            reworkRound: nextReworkRound,
            updatedAt: nowIso,
            version: milestone.version + 1,
          },
        },
      );

      if (decision === 'REWORK_REQUIRED') {
        await db.collection(COLLECTIONS.projects).updateOne(
          { projectId: ctx.project.projectId },
          { $set: { status: 'REWORK', updatedAt: nowIso } },
        );
        await enqueueOutboxEvent(db, {
          eventType: 'ReworkRequested',
          aggregateType: 'milestone',
          aggregateId: milestoneId,
          recipientIds: ctx.activeMemberIds,
          payload: { comment, round: nextReworkRound },
        });
      } else {
        const allMilestones = await db
          .collection<{ status: MilestoneState }>(COLLECTIONS.milestones)
          .find({ projectId: ctx.project.projectId })
          .limit(100)
          .toArray();
        const allApproved = allMilestones.every((m) => m.status === 'APPROVED');
        if (allApproved) {
          await db.collection(COLLECTIONS.projects).updateOne(
            { projectId: ctx.project.projectId },
            { $set: { status: 'ACCEPTED', updatedAt: nowIso } },
          );
        }
        await enqueueOutboxEvent(db, {
          eventType: 'MilestoneAccepted',
          aggregateType: 'milestone',
          aggregateId: milestoneId,
          recipientIds: ctx.activeMemberIds,
          payload: { allApproved },
        });
      }

      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'milestone_acceptance_decision',
        resourceType: 'acceptance',
        resourceId: acceptanceDoc.acceptanceId,
        result: 'success',
        beforeState: 'SUBMITTED',
        afterState: decision,
        reason: comment,
        requestId: req.requestId,
      });

      const updatedMilestone = await db.collection(COLLECTIONS.milestones).findOne({ milestoneId });
      sendSuccess(req, res, { milestone: updatedMilestone, acceptance: acceptanceDoc });
    }),
  );

  // 4. Change Requests (UC-10, AT-07: Preserves accepted quote snapshot and creates new scope/quote version)
  router.post(
    '/projects/:projectId/changes',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'change_request:create', {
          customerId: ctx.project.customerId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }

      const body = req.body as Record<string, unknown>;
      const proposedScope = typeof body?.proposedScope === 'string' ? body.proposedScope.trim() : '';
      const impactCostMinor = Number(body?.impactCostMinor ?? 0);
      const impactDays = Number(body?.impactDays ?? 0);
      if (proposedScope.length < 5) {
        deps.sendApiError(req, res, 422, 'INVALID_CHANGE_REQUEST', 'Mô tả thay đổi phạm vi phải >= 5 ký tự.');
        return;
      }

      const nowIso = new Date().toISOString();
      const changeDoc = {
        changeId: `CHG-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        projectId,
        orderId: ctx.project.orderId,
        previousScopeVersion: ctx.project.scopeVersion,
        proposedScope,
        impactCostMinor: Number.isInteger(impactCostMinor) ? impactCostMinor : 0,
        impactDays: Number.isFinite(impactDays) ? impactDays : 0,
        requestedBy: req.sessionUser!.userId,
        customerApproved: false,
        adminApproved: false,
        status: 'PROPOSED',
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.collection(COLLECTIONS.changeRequests).insertOne(changeDoc);
      sendSuccess(req, res, { changeRequest: changeDoc }, 201);
    }),
  );

  router.post(
    '/changes/:changeId/approve',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const changeId = decodeURIComponent(req.params.changeId || '').trim();
      const { db } = await deps.requireMongoDb();
      const change = await db.collection<{
        changeId: string;
        projectId: string;
        orderId: string;
        proposedScope: string;
        impactCostMinor: number;
        customerApproved: boolean;
        adminApproved: boolean;
        status: string;
      }>(COLLECTIONS.changeRequests).findOne({ changeId });
      if (!change) {
        deps.sendApiError(req, res, 404, 'CHANGE_NOT_FOUND', 'Không tìm thấy yêu cầu thay đổi.');
        return;
      }
      const ctx = await getProjectContext(db, change.projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'change_request:approve', {
          customerId: ctx.project.customerId,
        })
      ) {
        return;
      }
      if (req.sessionUser!.authKind === 'staff') {
        let mfaPassed = false;
        deps.requireStaffMfaVerified(req, res, () => {
          mfaPassed = true;
        });
        if (!mfaPassed) return;
      }

      const nowIso = new Date().toISOString();
      const isKh = req.sessionUser!.role === 'KH';
      const isAd = req.sessionUser!.role === 'AD';
      const customerApproved = change.customerApproved || isKh;
      const adminApproved = change.adminApproved || isAd || change.impactCostMinor === 0;
      const bothApproved = customerApproved && adminApproved;

      if (!bothApproved) {
        await db.collection(COLLECTIONS.changeRequests).updateOne(
          { changeId },
          { $set: { customerApproved, adminApproved, updatedAt: nowIso } },
        );
        const partial = await db.collection(COLLECTIONS.changeRequests).findOne({ changeId });
        sendSuccess(req, res, { changeRequest: partial });
        return;
      }

      assertTransition('change_request', change.status, 'APPROVED');
      assertTransition('change_request', 'APPROVED', 'APPLIED');

      const nextScopeVersion = ctx.project.scopeVersion + 1;
      await db.collection(COLLECTIONS.projects).updateOne(
        { projectId: ctx.project.projectId },
        { $set: { scopeVersion: nextScopeVersion, updatedAt: nowIso } },
      );

      // Create new linked quote version if change adds cost, NEVER overwriting previously ACCEPTED snapshot (AT-07)
      let newQuoteVersion = null;
      if (change.impactCostMinor !== 0) {
        const order = await db
          .collection<{ quoteId: string; requestId: string; currency: CurrencyCode }>(COLLECTIONS.orders)
          .findOne({ orderId: ctx.project.orderId });
        if (order) {
          const latestQuotes = await db
            .collection<{ version: number; amountMinor: number }>(COLLECTIONS.quotes)
            .find({ requestId: order.requestId })
            .sort({ version: -1 })
            .limit(1)
            .toArray();
          const nextV = (latestQuotes[0]?.version ?? 1) + 1;
          newQuoteVersion = {
            quoteId: `QT-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
            requestId: order.requestId,
            customerId: ctx.project.customerId,
            parentQuoteId: order.quoteId,
            changeId,
            version: nextV,
            amountMinor: Math.max(0, (latestQuotes[0]?.amountMinor ?? 0) + change.impactCostMinor),
            currency: order.currency,
            scope: change.proposedScope,
            status: 'ACCEPTED',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await db.collection(COLLECTIONS.quotes).insertOne(newQuoteVersion);
        }
      }

      await db.collection(COLLECTIONS.changeRequests).updateOne(
        { changeId },
        {
          $set: {
            customerApproved,
            adminApproved,
            status: 'APPLIED',
            appliedScopeVersion: nextScopeVersion,
            appliedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      );

      const updatedChange = await db.collection(COLLECTIONS.changeRequests).findOne({ changeId });
      sendSuccess(req, res, { changeRequest: updatedChange, newQuoteVersion, scopeVersion: nextScopeVersion });
    }),
  );

  // 5. ACC Settlement -> KT Handover -> CS Close Dual Gate (UC-12, AT-11)
  router.post(
    '/projects/:projectId/settlement',
    deps.requireSession,
    deps.requireStaffMfaVerified,
    deps.asyncHandler(async (req, res) => {
      if (!enforcePermission(req, res, deps, 'payment:verify_manual')) return;
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }

      const order = await recomputeOrderFunding(db, ctx.project.orderId);
      if (!order || (order.netPaidMinor ?? 0) < order.amountMinor) {
        deps.sendApiError(
          req,
          res,
          409,
          'SETTLEMENT_UNPAID',
          'Đơn hàng chưa thanh toán đủ 100% giá trị hợp đồng để xác nhận tất toán.',
        );
        return;
      }

      const nowIso = new Date().toISOString();
      await db.collection(COLLECTIONS.orders).updateOne(
        { orderId: order.orderId },
        { $set: { status: 'FULFILLED', settledBy: req.sessionUser!.userId, settledAt: nowIso, updatedAt: nowIso } },
      );
      await appendAuditEntry(db, {
        actorId: req.sessionUser!.userId,
        actorRole: req.sessionUser!.role,
        action: 'order_settlement_confirm',
        resourceType: 'order',
        resourceId: order.orderId,
        result: 'success',
        afterState: 'FULFILLED',
        requestId: req.requestId,
      });

      const updatedOrder = await db.collection(COLLECTIONS.orders).findOne({ orderId: order.orderId });
      sendSuccess(req, res, { order: updatedOrder });
    }),
  );

  router.post(
    '/projects/:projectId/handover',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (
        !enforcePermission(req, res, deps, 'project:handover', {
          projectLeadId: ctx.project.leadId,
          activeProjectMemberIds: ctx.activeMemberIds,
        })
      ) {
        return;
      }

      if (ctx.project.status !== 'ACCEPTED') {
        deps.sendApiError(
          req,
          res,
          409,
          'ACCEPTANCE_GATE_UNMET',
          'Chỉ được bàn giao cuối sau khi tất cả mốc bắt buộc đã được KH nghiệm thu (project ACCEPTED).',
        );
        return;
      }

      const settlementPolicy = await getActivePolicy(db, 'settlement_release_rule', {
        nodeEnv: deps.nodeEnv,
        allowDemoSeedFallback: allowDemoFallback,
      }).catch((err) => {
        if (handleDomainError(req, res, err)) return null;
        throw err;
      });
      if (!settlementPolicy) return;

      const order = await db
        .collection<{ status: OrderState }>(COLLECTIONS.orders)
        .findOne({ orderId: ctx.project.orderId });
      if (settlementPolicy.values.requireFullSettlementBeforeFinalHandover && order?.status !== 'FULFILLED') {
        deps.sendApiError(
          req,
          res,
          409,
          'SETTLEMENT_GATE_UNMET',
          'Chính sách yêu cầu Kế toán (ACC) xác nhận tất toán tài chính trước khi bàn giao tài sản cuối.',
        );
        return;
      }

      const body = req.body as Record<string, unknown>;
      const summary = typeof body?.summary === 'string' ? body.summary.trim() : 'Bàn giao đầy đủ tài sản và biên bản nghiệm thu.';
      const nowIso = new Date().toISOString();
      const handoverDoc = {
        handoverId: `HND-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
        projectId,
        orderId: ctx.project.orderId,
        summary,
        finalDeliverableVersionIds: Array.isArray(body?.finalDeliverableVersionIds)
          ? body.finalDeliverableVersionIds
          : [],
        preparedBy: req.sessionUser!.userId,
        handedOverAt: nowIso,
      };
      await db.collection(COLLECTIONS.handoverRecords).insertOne(handoverDoc);
      assertTransition('project', ctx.project.status, 'HANDED_OVER');
      await db.collection(COLLECTIONS.projects).updateOne(
        { projectId },
        { $set: { status: 'HANDED_OVER', updatedAt: nowIso } },
      );

      const updatedProject = await db.collection(COLLECTIONS.projects).findOne({ projectId });
      sendSuccess(req, res, { project: updatedProject, handover: handoverDoc });
    }),
  );

  router.post(
    '/projects/:projectId/close',
    deps.requireSession,
    deps.asyncHandler(async (req, res) => {
      const projectId = decodeURIComponent(req.params.projectId || '').trim();
      const { db } = await deps.requireMongoDb();
      const ctx = await getProjectContext(db, projectId);
      if (!ctx) {
        deps.sendApiError(req, res, 404, 'PROJECT_NOT_FOUND', 'Không tìm thấy dự án.');
        return;
      }
      if (!enforcePermission(req, res, deps, 'project:close')) return;

      if (ctx.project.status !== 'HANDED_OVER') {
        deps.sendApiError(
          req,
          res,
          409,
          'HANDOVER_GATE_UNMET',
          'Chỉ được đóng hồ sơ khi dự án đã hoàn tất cả hai cổng nghiệm thu và bàn giao (HANDED_OVER).',
        );
        return;
      }

      const nowIso = new Date().toISOString();
      assertTransition('project', ctx.project.status, 'CLOSED');
      await Promise.all([
        db.collection(COLLECTIONS.projects).updateOne(
          { projectId },
          { $set: { status: 'CLOSED', closedBy: req.sessionUser!.userId, closedAt: nowIso, updatedAt: nowIso } },
        ),
        db.collection(COLLECTIONS.orders).updateOne(
          { orderId: ctx.project.orderId },
          { $set: { status: 'CLOSED', updatedAt: nowIso } },
        ),
      ]);
      const updatedProject = await db.collection(COLLECTIONS.projects).findOne({ projectId });
      sendSuccess(req, res, { project: updatedProject });
    }),
  );

  return router;
}
