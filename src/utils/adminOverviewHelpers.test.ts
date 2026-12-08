import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminOverviewModel,
  buildAdminPipelineRows,
  computeSafePercent,
  filterAdminActionQueue,
  filterAdminAuditLogs,
  formatAdminMoneyCompact,
  getAdminWorkspaceDirectory,
} from './adminOverviewHelpers';
import type { DashboardSummaryResponse } from '../services/workflowService';

test('computeSafePercent handles zero totals, rounding, and clamping', () => {
  assert.equal(computeSafePercent(0, 0), 0);
  assert.equal(computeSafePercent(3, 0), 0);
  assert.equal(computeSafePercent(3, 4), 75);
  assert.equal(computeSafePercent(10, 8), 100);
  assert.equal(computeSafePercent(-2, 10), 0);
});

test('formatAdminMoneyCompact formats VND and USD cleanly', () => {
  assert.equal(formatAdminMoneyCompact(128500000, 'VND'), '128.500.000 đ');
  assert.equal(formatAdminMoneyCompact(25000, 'USD'), '$250.00 USD');
});

test('buildAdminOverviewModel maps live MongoDB adminOverview payload accurately', () => {
  const summary: DashboardSummaryResponse = {
    role: 'AD',
    kpis: {
      staffAccountsCount: 6,
      requestsCount: 8,
      ordersCount: 4,
      projectsCount: 3,
      pendingExceptionsCount: 2,
      pendingOnboardingCount: 1,
      openTicketsCount: 3,
      activePoliciesCount: 5,
      recentAuditCount: 42,
    },
    adminOverview: {
      generatedAt: '2026-12-03T10:00:00.000Z',
      customersCount: 19,
      staffBreakdown: {
        active: 6,
        disabled: 1,
        mfaEnabled: 3,
        passwordSelfChanged: 4,
        byRole: { AD: 1, ACC: 1, CS: 1, KT: 2, HR: 1 },
      },
      pipeline: {
        requests: { total: 8, pendingIntake: 2, assessing: 3, quoted: 3 },
        quotes: { total: 5, sent: 1, accepted: 4 },
        orders: { total: 4, awaitingFunding: 1, funded: 3, readyForAssign: 2 },
        projects: { total: 3, active: 2, completed: 1, pendingChangeRequests: 1 },
      },
      finance: {
        verifiedPaymentsCount: 4,
        awaitingVerificationCount: 1,
        verifiedVndMinor: 45000000,
        verifiedUsdMinor: 0,
        pendingRefundsCount: 0,
      },
      securityAndDocs: {
        documentsTotal: 10,
        documentsSafe: 8,
        documentsPendingScan: 2,
        activeGrantsCount: 5,
        outboxPendingCount: 1,
        activeCatalogCount: 3,
      },
      actionQueue: [
        {
          id: 'ex-1',
          code: 'EXC-01',
          category: 'approvals',
          kind: 'exception',
          title: 'Duyệt chiết khấu 18%',
          subtitle: 'CS · QUOTE',
          targetTab: 'exceptions',
          createdAt: '2026-12-03T09:00:00.000Z',
        },
        {
          id: 'ord-1',
          code: 'ORD-01',
          category: 'pipeline',
          kind: 'order_assign',
          title: 'Đơn ORD-01 đủ điều kiện cọc',
          subtitle: 'Chờ AD giao KT',
          targetTab: 'orders',
          createdAt: '2026-12-03T08:00:00.000Z',
        },
      ],
      recentAudits: [
        {
          auditId: 'aud-1',
          actorId: 'admin@lsstudio.com',
          actorRole: 'AD',
          action: 'staff_provision',
          resourceType: 'staff_account',
          resourceId: 'an.kt@lsstudio.com',
          result: 'ALLOW',
          occurredAt: '2026-12-03T09:50:00.000Z',
        },
      ],
    },
  };

  const model = buildAdminOverviewModel(summary, true, false, 'VN');
  assert.equal(model.isDemoPreview, false);
  assert.equal(model.staffAccountsCount, 6);
  assert.equal(model.customersCount, 19);
  assert.equal(model.totalPendingAdminActions, 6); // 2 ex + 1 onb + 2 readyForAssign + 1 CR
  assert.equal(model.mfaCoveragePct, 50);
  assert.equal(model.selfChangedPwdPct, 67);
  assert.equal(model.docsSafePct, 80);
  assert.equal(model.actionQueue.length, 2);
  assert.equal(model.recentAudits.length, 1);

  const stages = buildAdminPipelineRows(model, 'VN');
  assert.equal(stages.length, 6);
  assert.equal(stages[2].targetTab, 'orders');

  const directory = getAdminWorkspaceDirectory(model, 'VN');
  assert.equal(directory.length, 8);
  assert.equal(directory[1].attentionCount, 2); // readyForAssign
});

test('filterAdminActionQueue and filterAdminAuditLogs filter accurately by tab and query', () => {
  const model = buildAdminOverviewModel(null, false, true, 'VN');
  assert.equal(model.isDemoPreview, true);
  assert.equal(filterAdminActionQueue(model.actionQueue, 'all', '').length, 4);
  assert.equal(filterAdminActionQueue(model.actionQueue, 'approvals', '').length, 2);
  assert.equal(filterAdminActionQueue(model.actionQueue, 'pipeline', '').length, 2);
  assert.equal(filterAdminActionQueue(model.actionQueue, 'all', 'ORD-2612').length, 1);
  assert.equal(filterAdminAuditLogs(model.recentAudits, 'payment_verify').length, 1);
});
