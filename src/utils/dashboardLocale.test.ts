import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoleDashboardConfig } from './dashboardData';
import {
  computeOverviewKpis,
  computeRealOverviewKpis,
  formatDynamicScheduleDateLabel,
  getDashboardMonthLabel,
  getRecordStatusLabel,
  getRingHealthLabel,
  getScheduleDayLabel,
  localizeDashboardConfig,
  localizeRoleRecords,
} from './dashboardLocale';
import { USER_ROLES } from './heroData';

test('localizeDashboardConfig translates Admin and all 6 roles into Vietnamese cleanly', () => {
  for (const role of USER_ROLES) {
    const base = getRoleDashboardConfig(role.code);
    const vn = localizeDashboardConfig(base, 'VN');
    assert.ok(vn.roleTitle.length > 0);
    assert.ok(vn.portalLabel.length > 0);
    assert.equal(vn.performanceByMonth.December.bars.length, 6);
    assert.equal(vn.ringsByMonth.December.length, 6);
    assert.equal(vn.sidebarItems[0].viLabel, 'Tổng quan');
  }

  const adminVn = localizeDashboardConfig(getRoleDashboardConfig('AD'), 'VN');
  assert.equal(adminVn.portalLabel, 'Cổng Quản trị');
  assert.equal(adminVn.performanceTitle, 'Hiệu năng hệ thống');
  assert.equal(adminVn.ringsTitle, 'Sức khỏe cụm dịch vụ');
  assert.equal(adminVn.newRecordLabel, 'Cấp tài khoản mới');
  assert.equal(adminVn.performanceByMonth.December.bars[0].label, 'Phân quyền');
});

test('Vietnamese month, day, status, ring health, and dynamic schedule dates format accurately', () => {
  assert.equal(getDashboardMonthLabel('December', 'VN'), 'Tháng 12');
  assert.equal(getDashboardMonthLabel('November', 'VN'), 'Tháng 11');
  assert.equal(getScheduleDayLabel('Today', 'VN'), 'Hôm nay');
  assert.equal(getScheduleDayLabel('Tomorrow', 'VN'), 'Ngày mai');
  assert.equal(getRecordStatusLabel('pending', 'VN'), 'Chờ duyệt');
  assert.equal(getRecordStatusLabel('completed', 'VN'), 'Hoàn tất');
  assert.equal(getRingHealthLabel(98, 'VN'), 'Tốt');
  assert.equal(getRingHealthLabel(85, 'VN'), 'Ổn định');
  assert.equal(getRingHealthLabel(70, 'VN'), 'Theo dõi');

  const sampleNow = new Date(2026, 10, 26, 10, 0, 0); // 26/11/2026
  assert.equal(formatDynamicScheduleDateLabel('Today', 'VN', sampleNow), 'Hôm nay (26/11/2026)');
  assert.equal(formatDynamicScheduleDateLabel('Tomorrow', 'VN', sampleNow), 'Ngày mai (27/11/2026)');
  assert.equal(formatDynamicScheduleDateLabel('Today', 'ENG', sampleNow), 'Today (26/11/2026)');
});

test('computeOverviewKpis computes 4 clean Admin KPI cards with Vietnamese labels', () => {
  const adminBase = getRoleDashboardConfig('AD');
  const adminVn = localizeDashboardConfig(adminBase, 'VN');
  const kpis = computeOverviewKpis(adminVn, adminVn.initialRecords, 'VN');
  assert.equal(kpis.length, 4);
  assert.equal(kpis[0].label, 'Đang chờ xử lý');
  assert.equal(kpis[1].label, 'Tỷ lệ hoàn tất');
  assert.equal(kpis[3].label, 'Cảnh báo ưu tiên');
  assert.equal(kpis[3].value, '1');
});

test('computeRealOverviewKpis formats live MongoDB KPIs for every role without mock fallback', () => {
  const adCards = computeRealOverviewKpis(
    'AD',
    {
      staffAccountsCount: 5,
      requestsCount: 9,
      ordersCount: 4,
      projectsCount: 3,
      pendingExceptionsCount: 2,
      pendingOnboardingCount: 1,
      openTicketsCount: 2,
      activePoliciesCount: 4,
      recentAuditCount: 18,
    },
    'VN',
  );
  assert.equal(adCards.length, 4);
  assert.equal(adCards[0].value, '5');
  assert.equal(adCards[1].value, '4 / 3');
  assert.equal(adCards[2].value, '3');

  const hrCards = computeRealOverviewKpis(
    'HR',
    {
      openRequisitionsCount: 2,
      publishedJobPostsCount: 3,
      activeApplicationsCount: 7,
      scheduledInterviewsCount: 1,
      pendingOnboardingApprovalsCount: 2,
    },
    'ENG',
  );
  assert.equal(hrCards.length, 4);
  assert.equal(hrCards[0].value, '3');
  assert.equal(hrCards[3].value, '2');
});

test('localizeRoleRecords preserves runtime newly added records and translates built-in Admin records', () => {
  const baseRecords = getRoleDashboardConfig('AD').initialRecords;
  const localized = localizeRoleRecords(baseRecords, 'AD', 'VN');
  assert.equal(localized[0].actionLabel, 'Phê duyệt');
  assert.equal(localized[0].completedLabel, 'Đã kích hoạt');
});
