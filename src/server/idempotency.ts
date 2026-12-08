import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { COLLECTIONS } from './dbSchema';

export class IdempotencyConflictError extends Error {
  statusCode = 409;
  code = 'IDEMPOTENCY_KEY_CONFLICT';

  constructor(message = 'Idempotency-Key đã được sử dụng với dữ liệu yêu cầu khác.') {
    super(message);
    this.name = 'IdempotencyConflictError';
  }
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return `[${val.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function computeCanonicalPayloadHash(payload: unknown): string {
  return crypto.createHash('sha256').update(stableStringify(payload ?? {}), 'utf8').digest('hex');
}

export interface IdempotencyRecordDoc<T = unknown> {
  actorId: string;
  command: string;
  resourceKey: string;
  key: string;
  payloadHash: string;
  statusCode: number;
  responseBody: T;
  createdAt: Date;
  expiresAt: Date;
}

export async function executeIdempotentCommand<T>(
  db: Db,
  params: {
    actorId: string;
    command: string;
    resourceKey: string;
    idempotencyKey?: string;
    payload: unknown;
    ttlMs?: number;
  },
  executor: () => Promise<{ statusCode: number; body: T }>,
): Promise<{ statusCode: number; body: T; replayed: boolean }> {
  const key = params.idempotencyKey?.trim();
  if (!key) {
    const fresh = await executor();
    return { statusCode: fresh.statusCode, body: fresh.body, replayed: false };
  }

  const col = db.collection<IdempotencyRecordDoc<T>>(COLLECTIONS.idempotencyKeys);
  const payloadHash = computeCanonicalPayloadHash(params.payload);
  const existing = await col.findOne({
    actorId: params.actorId,
    command: params.command,
    resourceKey: params.resourceKey,
    key,
  });

  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      throw new IdempotencyConflictError();
    }
    return {
      statusCode: existing.statusCode,
      body: existing.responseBody,
      replayed: true,
    };
  }

  const fresh = await executor();
  const ttlMs = params.ttlMs ?? 24 * 60 * 60 * 1000;
  try {
    await col.insertOne({
      actorId: params.actorId,
      command: params.command,
      resourceKey: params.resourceKey,
      key,
      payloadHash,
      statusCode: fresh.statusCode,
      responseBody: fresh.body,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + ttlMs),
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      const winner = await col.findOne({
        actorId: params.actorId,
        command: params.command,
        resourceKey: params.resourceKey,
        key,
      });
      if (winner) {
        if (winner.payloadHash !== payloadHash) {
          throw new IdempotencyConflictError();
        }
        return {
          statusCode: winner.statusCode,
          body: winner.responseBody,
          replayed: true,
        };
      }
    }
  }

  return { statusCode: fresh.statusCode, body: fresh.body, replayed: false };
}

export async function appendAuditEntry(
  db: Db,
  entry: {
    actorId: string;
    actorEmail?: string;
    actorRole?: string;
    action: string;
    resourceType: string;
    resourceId: string;
    result: 'success' | 'failure' | 'blocked';
    beforeState?: string | null;
    afterState?: string | null;
    version?: number | null;
    reason?: string | null;
    requestId?: string | null;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await db.collection(COLLECTIONS.auditLogs).insertOne({
    auditId: `AUD-${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
    actorId: entry.actorId,
    actorEmail: entry.actorEmail ?? null,
    actorRole: entry.actorRole ?? null,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    result: entry.result,
    beforeState: entry.beforeState ?? null,
    afterState: entry.afterState ?? null,
    version: entry.version ?? null,
    reason: entry.reason ?? null,
    requestId: entry.requestId ?? null,
    meta: entry.meta ?? {},
    occurredAt: new Date().toISOString(),
    createdAt: new Date(),
  });
}

export type DomainEventType =
  | 'RequestSubmitted'
  | 'QuoteAccepted'
  | 'PaymentVerified'
  | 'ProjectAssigned'
  | 'MilestoneSubmitted'
  | 'MilestoneAccepted'
  | 'ReworkRequested'
  | 'ChangeApproved'
  | 'AccessGrantRevoked'
  | 'DocumentScanRequested'
  | 'DocumentScanBlocked'
  | 'RecruitmentApproved';

export async function enqueueOutboxEvent(
  db: Db,
  event: {
    eventType: DomainEventType;
    aggregateType: string;
    aggregateId: string;
    recipientIds: string[];
    payload: Record<string, unknown>;
  },
): Promise<string> {
  const eventId = `EVT-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const now = new Date();
  await db.collection(COLLECTIONS.outboxEvents).insertOne({
    eventId,
    eventType: event.eventType,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    recipientIds: event.recipientIds,
    payload: event.payload,
    status: 'PENDING',
    attempts: 0,
    nextAttemptAt: now.toISOString(),
    createdAt: now.toISOString(),
  });
  return eventId;
}
