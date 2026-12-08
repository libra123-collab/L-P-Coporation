import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRoleRecord,
  computeRoleMetricsSummary,
  filterRoleRecords,
  getRoleDashboardConfig,
  processRoleRecordAction,
} from './dashboardData';
import { USER_ROLES } from './heroData';

test('all 6 user roles return a complete dashboard configuration matching the standard template', () => {
  for (const role of USER_ROLES) {
    const config = getRoleDashboardConfig(role.code);
    assert.equal(config.roleCode, role.code);
    assert.equal(config.sidebarItems[0].id, 'overview');
    assert.equal(config.sidebarItems[config.sidebarItems.length - 1].id, 'settings');
    assert.equal(config.performanceByMonth.December.bars.length, 6);
    assert.equal(config.performanceByMonth.November.bars.length, 6);
    assert.equal(config.ringsByMonth.December.length, 6);
    assert.ok(config.linkedContacts.length >= 2);
    assert.ok(config.scheduleByDay.Today.length >= 3);
    assert.ok(config.upcomingEvents.length >= 2);
    assert.ok(config.initialRecords.length >= 4);
  }
});

test('processRoleRecordAction marks record completed and updates Admin assigned role when provided', () => {
  const adminConfig = getRoleDashboardConfig('AD');
  const updated = processRoleRecordAction(adminConfig.initialRecords, 'ad-1', 'HR');
  const target = updated.find((r) => r.id === 'ad-1');
  assert.ok(target);
  assert.equal(target.status, 'completed');
  assert.equal(target.assignedRole, 'HR');
  assert.equal(target.metricValue, 'HR Role');
});

test('addRoleRecord and filterRoleRecords add and filter items by module, status, and query', () => {
  const csConfig = getRoleDashboardConfig('CS');
  const withNew = addRoleRecord(csConfig.initialRecords, {
    moduleId: 'tickets',
    title: 'SSO SAML Setup',
    subtitle: 'Customer enterprise setup help',
    metricValue: 'High',
    actionLabel: 'Resolve',
    completedLabel: 'Resolved',
  });
  assert.equal(withNew.length, csConfig.initialRecords.length + 1);
  const hits = filterRoleRecords(withNew, 'tickets', 'pending', 'SAML');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'SSO SAML Setup');
});

test('computeRoleMetricsSummary tracks completed vs pending counts accurately', () => {
  const accConfig = getRoleDashboardConfig('ACC');
  const before = computeRoleMetricsSummary(accConfig.initialRecords);
  const after = computeRoleMetricsSummary(
    processRoleRecordAction(accConfig.initialRecords, 'acc-1'),
  );
  assert.equal(after.completed, before.completed + 1);
  assert.equal(after.pending, before.pending - 1);
  assert.ok(after.completionRate > before.completionRate);
});
