import type { Db } from 'mongodb';

export type FixedRoleCode = 'AD' | 'ACC' | 'CS' | 'KT' | 'HR' | 'KH';
export type CurrencyCode = 'VND' | 'USD';

export const COLLECTIONS = {
  users: 'users',
  staffAccounts: 'staff_accounts',
  systemLocks: 'system_locks',
  oauthStates: 'oauth_states',
  oauthExchangeCodes: 'oauth_exchange_codes',
  revokedSessions: 'revoked_sessions',
  rateLimits: 'rate_limits',
  loginLockouts: 'login_lockouts',
  schemaMigrations: 'schema_migrations',
  policies: 'policies',
  policyDecisions: 'policy_decisions',
  auditLogs: 'audit_logs',
  outboxEvents: 'outbox_events',
  idempotencyKeys: 'idempotency_keys',
  exceptionApprovals: 'exception_approvals',
  serviceCatalog: 'service_catalog',
  serviceRequests: 'service_requests',
  requestAttachments: 'request_attachments',
  technicalAssessments: 'technical_assessments',
  quotes: 'quotes',
  orders: 'orders',
  paymentIntents: 'payment_intents',
  payments: 'payments',
  ledgerEntries: 'ledger_entries',
  refunds: 'refunds',
  projects: 'projects',
  projectMembers: 'project_members',
  milestones: 'milestones',
  tasks: 'tasks',
  qaChecks: 'qa_checks',
  deliverables: 'deliverables',
  changeRequests: 'change_requests',
  acceptances: 'acceptances',
  handoverRecords: 'handover_records',
  documents: 'documents',
  documentVersions: 'document_versions',
  documentAccessGrants: 'document_access_grants',
  documentDownloadEvents: 'document_download_events',
  supportTickets: 'support_tickets',
  ticketMessages: 'ticket_messages',
  contactTickets: 'contact_tickets',
  notifications: 'notifications',
  recruitmentRequisitions: 'recruitment_requisitions',
  jobPosts: 'job_posts',
  applications: 'applications',
  interviews: 'interviews',
  evaluations: 'evaluations',
  offers: 'offers',
  onboardingApprovals: 'onboarding_approvals',
} as const;

export interface MoneyAmount {
  amountMinor: number;
  currency: CurrencyCode;
}

export interface SchemaIndexReport {
  verifiedCount: number;
  createdCount: number;
  duplicateConflicts: Array<{ collection: string; index: string; sampleKey: unknown }>;
  failures: Array<{ collection: string; index: string; error: string }>;
}

interface IndexSpecDef {
  collection: string;
  keys: Record<string, 1 | -1>;
  options?: Record<string, unknown>;
  duplicateGroupId?: string | Record<string, string>;
}

const CANONICAL_INDEX_SPECS: IndexSpecDef[] = [
  { collection: COLLECTIONS.oauthStates, keys: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
  { collection: COLLECTIONS.oauthExchangeCodes, keys: { codeHash: 1 }, options: { unique: true }, duplicateGroupId: '$codeHash' },
  { collection: COLLECTIONS.oauthExchangeCodes, keys: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
  { collection: COLLECTIONS.policies, keys: { policyKey: 1, version: 1 }, options: { unique: true }, duplicateGroupId: { policyKey: '$policyKey', version: '$version' } },
  { collection: COLLECTIONS.policies, keys: { policyKey: 1, active: 1 } },
  {
    collection: COLLECTIONS.idempotencyKeys,
    keys: { actorId: 1, command: 1, resourceKey: 1, key: 1 },
    options: { unique: true },
    duplicateGroupId: { actorId: '$actorId', command: '$command', resourceKey: '$resourceKey', key: '$key' },
  },
  { collection: COLLECTIONS.idempotencyKeys, keys: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
  { collection: COLLECTIONS.outboxEvents, keys: { status: 1, nextAttemptAt: 1 } },
  { collection: COLLECTIONS.auditLogs, keys: { resourceType: 1, resourceId: 1, occurredAt: -1 } },
  { collection: COLLECTIONS.auditLogs, keys: { actorId: 1, occurredAt: -1 } },
  { collection: COLLECTIONS.serviceCatalog, keys: { code: 1, version: 1 }, options: { unique: true }, duplicateGroupId: { code: '$code', version: '$version' } },
  { collection: COLLECTIONS.serviceRequests, keys: { requestCode: 1 }, options: { unique: true }, duplicateGroupId: '$requestCode' },
  { collection: COLLECTIONS.serviceRequests, keys: { customerId: 1, status: 1, updatedAt: -1 } },
  { collection: COLLECTIONS.serviceRequests, keys: { csAssigneeId: 1, status: 1, dueAt: 1 } },
  { collection: COLLECTIONS.technicalAssessments, keys: { requestId: 1, version: 1 }, options: { unique: true }, duplicateGroupId: { requestId: '$requestId', version: '$version' } },
  { collection: COLLECTIONS.technicalAssessments, keys: { engineerId: 1, status: 1 } },
  { collection: COLLECTIONS.quotes, keys: { quoteId: 1 }, options: { unique: true }, duplicateGroupId: '$quoteId' },
  { collection: COLLECTIONS.quotes, keys: { requestId: 1, version: 1 }, options: { unique: true }, duplicateGroupId: { requestId: '$requestId', version: '$version' } },
  { collection: COLLECTIONS.orders, keys: { orderCode: 1 }, options: { unique: true }, duplicateGroupId: '$orderCode' },
  { collection: COLLECTIONS.orders, keys: { quoteId: 1 }, options: { unique: true }, duplicateGroupId: '$quoteId' },
  { collection: COLLECTIONS.orders, keys: { customerId: 1, status: 1 } },
  { collection: COLLECTIONS.payments, keys: { paymentId: 1 }, options: { unique: true }, duplicateGroupId: '$paymentId' },
  {
    collection: COLLECTIONS.payments,
    keys: { provider: 1, providerTxnId: 1 },
    options: { unique: true, partialFilterExpression: { providerTxnId: { $type: 'string' } } },
  },
  { collection: COLLECTIONS.ledgerEntries, keys: { ledgerId: 1 }, options: { unique: true }, duplicateGroupId: '$ledgerId' },
  { collection: COLLECTIONS.ledgerEntries, keys: { orderId: 1, createdAt: 1 } },
  { collection: COLLECTIONS.refunds, keys: { refundId: 1 }, options: { unique: true }, duplicateGroupId: '$refundId' },
  { collection: COLLECTIONS.projects, keys: { projectCode: 1 }, options: { unique: true }, duplicateGroupId: '$projectCode' },
  { collection: COLLECTIONS.projects, keys: { orderId: 1 }, options: { unique: true }, duplicateGroupId: '$orderId' },
  { collection: COLLECTIONS.projectMembers, keys: { projectId: 1, userId: 1 }, options: { unique: true }, duplicateGroupId: { projectId: '$projectId', userId: '$userId' } },
  { collection: COLLECTIONS.projectMembers, keys: { userId: 1, active: 1 } },
  { collection: COLLECTIONS.milestones, keys: { projectId: 1, seq: 1 }, options: { unique: true }, duplicateGroupId: { projectId: '$projectId', seq: '$seq' } },
  { collection: COLLECTIONS.tasks, keys: { projectId: 1, milestoneId: 1, status: 1 } },
  { collection: COLLECTIONS.changeRequests, keys: { changeId: 1 }, options: { unique: true }, duplicateGroupId: '$changeId' },
  { collection: COLLECTIONS.acceptances, keys: { acceptanceId: 1 }, options: { unique: true }, duplicateGroupId: '$acceptanceId' },
  { collection: COLLECTIONS.documents, keys: { documentId: 1 }, options: { unique: true }, duplicateGroupId: '$documentId' },
  { collection: COLLECTIONS.documentVersions, keys: { documentId: 1, version: 1 }, options: { unique: true }, duplicateGroupId: { documentId: '$documentId', version: '$version' } },
  { collection: COLLECTIONS.documentVersions, keys: { storageKey: 1 }, options: { unique: true }, duplicateGroupId: '$storageKey' },
  { collection: COLLECTIONS.documentAccessGrants, keys: { grantId: 1 }, options: { unique: true }, duplicateGroupId: '$grantId' },
  { collection: COLLECTIONS.documentAccessGrants, keys: { documentVersionId: 1, granteeId: 1, revokedAt: 1 } },
  { collection: COLLECTIONS.supportTickets, keys: { ticketCode: 1 }, options: { unique: true }, duplicateGroupId: '$ticketCode' },
  { collection: COLLECTIONS.supportTickets, keys: { customerId: 1, status: 1 } },
  { collection: COLLECTIONS.notifications, keys: { recipientId: 1, readAt: 1, createdAt: -1 } },
  { collection: COLLECTIONS.interviews, keys: { interviewerId: 1, scheduledStartAt: 1 } },
];

export function assertValidMinorMoney(amountMinor: unknown, currency: unknown): MoneyAmount {
  if (typeof amountMinor !== 'number' || !Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new Error('Số tiền phải là số nguyên (đơn vị nhỏ nhất) không âm.');
  }
  if (currency !== 'VND' && currency !== 'USD') {
    throw new Error('Đơn vị tiền tệ phải là VND hoặc USD.');
  }
  return { amountMinor, currency };
}

export function formatMinorMoney(amountMinor: number, currency: CurrencyCode): string {
  if (currency === 'VND') {
    return `${new Intl.NumberFormat('vi-VN').format(amountMinor)} VND`;
  }
  return `$${(amountMinor / 100).toFixed(2)} USD`;
}

export async function ensureCanonicalIndexes(
  db: Db,
  options?: { strict?: boolean; logger?: (msg: string) => void },
): Promise<SchemaIndexReport> {
  const report: SchemaIndexReport = {
    verifiedCount: 0,
    createdCount: 0,
    duplicateConflicts: [],
    failures: [],
  };
  const log = options?.logger ?? ((msg: string) => console.warn(msg));

  for (const spec of CANONICAL_INDEX_SPECS) {
    const indexLabel = Object.entries(spec.keys)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    try {
      const col = db.collection(spec.collection);
      let indexOpts = spec.options ? { ...spec.options } : undefined;

      if (indexOpts?.unique && spec.duplicateGroupId && typeof col.aggregate === 'function') {
        try {
          const dupes = await col
            .aggregate([
              { $group: { _id: spec.duplicateGroupId, count: { $sum: 1 } } },
              { $match: { count: { $gt: 1 }, _id: { $ne: null } } },
              { $limit: 1 },
            ])
            .toArray();
          if (dupes.length > 0) {
            report.duplicateConflicts.push({
              collection: spec.collection,
              index: indexLabel,
              sampleKey: dupes[0]?._id ?? null,
            });
            log(
              `[AstraAI Schema] Duplicate rows detected in '${spec.collection}' for (${indexLabel}); creating non-unique index to avoid data loss.`,
            );
            const { unique: _omitUnique, ...fallbackOpts } = indexOpts;
            indexOpts = Object.keys(fallbackOpts).length > 0 ? fallbackOpts : undefined;
          }
        } catch {
          // Minimal mock DBs may not implement full $group/$ne pipeline; proceed to createIndex
        }
      }

      if (indexOpts) {
        await col.createIndex(spec.keys, indexOpts);
      } else {
        await col.createIndex(spec.keys);
      }
      report.createdCount += 1;
      report.verifiedCount += 1;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'index creation failed';
      report.failures.push({
        collection: spec.collection,
        index: indexLabel,
        error: errMsg,
      });
      log(`[AstraAI Schema] Index failed on '${spec.collection}' (${indexLabel}): ${errMsg}`);
    }
  }

  if (options?.strict && report.failures.length > 0) {
    throw new Error(
      `SCHEMA_INDEX_FAILED: ${report.failures.length} canonical index operation(s) failed.`,
    );
  }

  return report;
}
