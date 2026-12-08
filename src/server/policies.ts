import type { Db } from 'mongodb';
import { COLLECTIONS } from './dbSchema';

export type PolicyKey =
  | 'deposit_funding_rule'
  | 'settlement_release_rule'
  | 'discount_refund_threshold'
  | 'approval_hierarchy'
  | 'sla_escalation'
  | 'rework_limit'
  | 'document_security_policy'
  | 'academic_integrity_and_ip_terms';

export interface PolicyConfigDoc {
  policyKey: PolicyKey;
  version: number;
  active: boolean;
  isDemoSeed: boolean;
  values: Record<string, unknown>;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export class PolicyNotConfiguredError extends Error {
  statusCode = 409;
  code = 'POLICY_NOT_CONFIGURED';
  policyKey: PolicyKey;

  constructor(policyKey: PolicyKey) {
    super(
      `Chính sách '${policyKey}' chưa được cấu hình và phê duyệt cho môi trường production (POLICY_NOT_CONFIGURED).`,
    );
    this.name = 'PolicyNotConfiguredError';
    this.policyKey = policyKey;
  }
}

export const MAX_DOCUMENT_BINARY_BYTES = 10 * 1024 * 1024;

export const DEMO_SEED_POLICIES: Record<PolicyKey, Record<string, unknown>> = {
  deposit_funding_rule: {
    minimumDepositPercent: 50,
    allowZeroDepositException: true,
    requireAdminExceptionForBelowPercent: true,
  },
  settlement_release_rule: {
    requireFullSettlementBeforeFinalHandover: true,
    allowReviewGrantBeforeFullSettlement: true,
  },
  discount_refund_threshold: {
    maxCsDiscountPercentWithoutAdApproval: 5,
    requireAdApprovalForAllRefunds: true,
  },
  approval_hierarchy: {
    exceptionApproverRoles: ['AD'],
    onboardingApproverRoles: ['AD'],
    requisitionApproverRoles: ['AD'],
  },
  sla_escalation: {
    firstResponseHours: 24,
    assessmentTurnaroundHours: 48,
    escalateToRole: 'AD',
  },
  rework_limit: {
    maxIncludedReworkRounds: 2,
    extraRoundRequiresChangeRequest: true,
  },
  document_security_policy: {
    maxFileSizeBytes: MAX_DOCUMENT_BINARY_BYTES,
    allowedMimeTypes: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'text/plain',
      'application/zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    signedUrlTtlSec: 120,
    requireSafeScanBeforeDownload: true,
    allowDevDemoScanner: false,
  },
  academic_integrity_and_ip_terms: {
    positioning: 'consulting_and_support_only',
    requireClientAcceptanceOfTerms: true,
  },
};

export async function getActivePolicy(
  db: Db,
  policyKey: PolicyKey,
  options: { nodeEnv: string; allowDemoSeedFallback?: boolean },
): Promise<PolicyConfigDoc> {
  const active = await db
    .collection<PolicyConfigDoc>(COLLECTIONS.policies)
    .findOne({ policyKey, active: true });

  if (active) {
    return active;
  }

  if (options.nodeEnv === 'production' || !options.allowDemoSeedFallback) {
    throw new PolicyNotConfiguredError(policyKey);
  }

  const nowIso = new Date().toISOString();
  return {
    policyKey,
    version: 0,
    active: true,
    isDemoSeed: true,
    values: DEMO_SEED_POLICIES[policyKey],
    approvedBy: null,
    approvedAt: null,
    createdAt: nowIso,
  };
}

export async function seedDemoPoliciesIfEmpty(db: Db): Promise<number> {
  const nowIso = new Date().toISOString();
  let inserted = 0;
  for (const [key, values] of Object.entries(DEMO_SEED_POLICIES) as Array<
    [PolicyKey, Record<string, unknown>]
  >) {
    const existing = await db.collection(COLLECTIONS.policies).findOne({ policyKey: key, active: true });
    if (!existing) {
      await db.collection<PolicyConfigDoc>(COLLECTIONS.policies).insertOne({
        policyKey: key,
        version: 1,
        active: true,
        isDemoSeed: true,
        values,
        approvedBy: null,
        approvedAt: null,
        createdAt: nowIso,
      });
      inserted += 1;
    }
  }
  return inserted;
}
