import crypto from 'node:crypto';
import type { Db } from 'mongodb';
import { COLLECTIONS } from './dbSchema';

export interface LegacyRoleRecord {
  id: string;
  ownerEmail?: string;
  ownerRole?: string;
  module?: string;
  title?: string;
  status?: string;
  isSample?: boolean;
  migratedBatchId?: string | null;
}

export interface LegacyMigrationReport {
  batchId: string;
  dryRun: boolean;
  scannedCount: number;
  sampleSkippedCount: number;
  classifiedCounts: Record<string, number>;
  archivedCount: number;
  rolledBack: boolean;
  notes: string[];
}

/**
 * Classifies legacy `role_records` WITHOUT blindly promoting `status: "completed"`
 * into `quote: ACCEPTED`, `payment: VERIFIED`, or `acceptance: APPROVED` (Section F).
 */
export function classifyLegacyRoleRecord(record: LegacyRoleRecord): {
  category:
    | 'sample_ignored'
    | 'legacy_intake_note'
    | 'legacy_billing_note'
    | 'legacy_delivery_note'
    | 'legacy_unclassified';
  needsManualReview: boolean;
} {
  if (record.isSample) {
    return { category: 'sample_ignored', needsManualReview: false };
  }
  const mod = (record.module || '').toLowerCase();
  if (mod === 'requests' || mod === 'intake' || mod === 'tickets') {
    return { category: 'legacy_intake_note', needsManualReview: true };
  }
  if (mod === 'billing' || mod === 'invoices' || mod === 'payments') {
    return { category: 'legacy_billing_note', needsManualReview: true };
  }
  if (mod === 'projects' || mod === 'deliverables' || mod === 'tasks') {
    return { category: 'legacy_delivery_note', needsManualReview: true };
  }
  return { category: 'legacy_unclassified', needsManualReview: true };
}

export async function runLegacyRoleRecordsMigration(
  db: Db,
  options: { dryRun: boolean; actorId: string; rollbackBatchId?: string },
): Promise<LegacyMigrationReport> {
  const archiveCollection = db.collection('legacy_role_records_archive');
  const legacyCollection = db.collection<LegacyRoleRecord>('role_records');

  if (options.rollbackBatchId) {
    const deleteRes = await archiveCollection.deleteMany({ batchId: options.rollbackBatchId });
    await legacyCollection.updateMany(
      { migratedBatchId: options.rollbackBatchId },
      { $unset: { migratedBatchId: '' } },
    );
    await db.collection(COLLECTIONS.auditLogs).insertOne({
      auditId: `AUD-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
      actorId: options.actorId,
      action: 'legacy_migration_rollback',
      resourceType: 'schema_migration',
      resourceId: options.rollbackBatchId,
      result: 'success',
      occurredAt: new Date().toISOString(),
    });
    return {
      batchId: options.rollbackBatchId,
      dryRun: false,
      scannedCount: deleteRes.deletedCount ?? 0,
      sampleSkippedCount: 0,
      classifiedCounts: {},
      archivedCount: 0,
      rolledBack: true,
      notes: ['Rolled back archived legacy classification records safely; original role_records preserved.'],
    };
  }

  const batchId = `MIG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const records = await legacyCollection.find({}).limit(2000).toArray();
  const classifiedCounts: Record<string, number> = {};
  let sampleSkippedCount = 0;
  let archivedCount = 0;
  const nowIso = new Date().toISOString();

  for (const rec of records) {
    const { category, needsManualReview } = classifyLegacyRoleRecord(rec);
    classifiedCounts[category] = (classifiedCounts[category] ?? 0) + 1;
    if (category === 'sample_ignored') {
      sampleSkippedCount += 1;
      continue;
    }

    if (!options.dryRun) {
      await archiveCollection.updateOne(
        { sourceRecordId: rec.id },
        {
          $setOnInsert: {
            sourceRecordId: rec.id,
            batchId,
            category,
            needsManualReview,
            originalStatus: rec.status ?? null,
            ownerEmail: rec.ownerEmail ?? null,
            ownerRole: rec.ownerRole ?? null,
            module: rec.module ?? null,
            title: rec.title ?? null,
            promotedToFinancialOrAcceptance: false,
            archivedAt: nowIso,
          },
        },
        { upsert: true },
      );
      await legacyCollection.updateOne({ id: rec.id }, { $set: { migratedBatchId: batchId } });
      archivedCount += 1;
    }
  }

  if (!options.dryRun) {
    await db.collection(COLLECTIONS.auditLogs).insertOne({
      auditId: `AUD-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
      actorId: options.actorId,
      action: 'legacy_migration_archive',
      resourceType: 'schema_migration',
      resourceId: batchId,
      result: 'success',
      meta: { scannedCount: records.length, archivedCount, classifiedCounts },
      occurredAt: nowIso,
    });
  }

  return {
    batchId,
    dryRun: options.dryRun,
    scannedCount: records.length,
    sampleSkippedCount,
    classifiedCounts,
    archivedCount,
    rolledBack: false,
    notes: [
      'Completed/sample flags are never auto-promoted into ACCEPTED quotes, VERIFIED payments, or APPROVED acceptances.',
    ],
  };
}
