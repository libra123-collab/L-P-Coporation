import type {
  AdminActionQueueItem,
  AdminOverviewPayload,
  AdminRecentAuditItem,
  DashboardSummaryResponse,
} from '../services/workflowService';
import type { DashboardLang } from './dashboardLocale';

export type AdminQueueFilter = 'all' | 'approvals' | 'pipeline';
export type AdminStaffRoleKey = 'AD' | 'ACC' | 'CS' | 'KT' | 'HR';

export interface AdminOverviewModel {
  isDemoPreview: boolean;
  generatedAt: string;
  staffAccountsCount: number;
  customersCount: number;
  requestsCount: number;
  ordersCount: number;
  projectsCount: number;
  pendingExceptionsCount: number;
  pendingOnboardingCount: number;
  openTicketsCount: number;
  activePoliciesCount: number;
  recentAuditCount: number;
  totalPendingAdminActions: number;
  mfaCoveragePct: number;
  selfChangedPwdPct: number;
  docsSafePct: number;
  staffBreakdown: AdminOverviewPayload['staffBreakdown'];
  pipeline: AdminOverviewPayload['pipeline'];
  finance: AdminOverviewPayload['finance'];
  securityAndDocs: AdminOverviewPayload['securityAndDocs'];
  actionQueue: AdminActionQueueItem[];
  recentAudits: AdminRecentAuditItem[];
}

export interface AdminWorkspaceModuleItem {
  tabId: string;
  title: string;
  description: string;
  summaryText: string;
  attentionCount: number;
}

export interface AdminPipelineStageRow {
  id: string;
  stageNumber: string;
  title: string;
  ownerRole: string;
  totalCount: number;
  breakdownText: string;
  targetTab: string;
  actionLabel: string;
}

export function computeSafePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

export function formatAdminMoneyCompact(amountMinor: number, currency: 'VND' | 'USD' = 'VND'): string {
  const safe = Number.isFinite(amountMinor) ? amountMinor : 0;
  if (currency === 'USD') {
    return `$${(safe / 100).toFixed(2)} USD`;
  }
  return `${new Intl.NumberFormat('vi-VN').format(safe)} đ`;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? n : fallback;
}

function buildEmptyOverviewPayload(kpis: Record<string, unknown>): AdminOverviewPayload {
  const activeStaff = num(kpis.staffAccountsCount, 0);
  const requestsTotal = num(kpis.requestsCount, 0);
  const ordersTotal = num(kpis.ordersCount, 0);
  const projectsTotal = num(kpis.projectsCount, 0);

  return {
    generatedAt: '',
    customersCount: 0,
    staffBreakdown: {
      active: activeStaff,
      disabled: 0,
      mfaEnabled: 0,
      passwordSelfChanged: 0,
      byRole: { AD: activeStaff > 0 ? 1 : 0, ACC: 0, CS: 0, KT: 0, HR: 0 },
    },
    pipeline: {
      requests: { total: requestsTotal, pendingIntake: 0, assessing: 0, quoted: 0 },
      quotes: { total: 0, sent: 0, accepted: 0 },
      orders: { total: ordersTotal, awaitingFunding: 0, funded: 0, readyForAssign: 0 },
      projects: { total: projectsTotal, active: 0, completed: 0, pendingChangeRequests: 0 },
    },
    finance: {
      verifiedPaymentsCount: 0,
      awaitingVerificationCount: 0,
      verifiedVndMinor: 0,
      verifiedUsdMinor: 0,
      pendingRefundsCount: 0,
    },
    securityAndDocs: {
      documentsTotal: 0,
      documentsSafe: 0,
      documentsPendingScan: 0,
      activeGrantsCount: 0,
      outboxPendingCount: 0,
      activeCatalogCount: 0,
    },
    actionQueue: [],
    recentAudits: [],
  };
}

function buildDemoOverviewModel(lang: DashboardLang): AdminOverviewModel {
  const isVn = lang === 'VN';
  const staffBreakdown = {
    active: 12,
    disabled: 1,
    mfaEnabled: 10,
    passwordSelfChanged: 9,
    byRole: { AD: 2, ACC: 2, CS: 3, KT: 4, HR: 1 },
  };
  const pipeline = {
    requests: { total: 14, pendingIntake: 3, assessing: 4, quoted: 7 },
    quotes: { total: 9, sent: 2, accepted: 6 },
    orders: { total: 6, awaitingFunding: 1, funded: 5, readyForAssign: 1 },
    projects: { total: 5, active: 3, completed: 2, pendingChangeRequests: 1 },
  };
  const finance = {
    verifiedPaymentsCount: 8,
    awaitingVerificationCount: 1,
    verifiedVndMinor: 128500000,
    verifiedUsdMinor: 0,
    pendingRefundsCount: 0,
  };
  const securityAndDocs = {
    documentsTotal: 24,
    documentsSafe: 22,
    documentsPendingScan: 2,
    activeGrantsCount: 11,
    outboxPendingCount: 0,
    activeCatalogCount: 3,
  };
  const actionQueue: AdminActionQueueItem[] = [
    {
      id: 'demo-ex-1',
      code: 'EXC-201',
      category: 'approvals',
      kind: 'exception',
      title: isVn
        ? 'Đề nghị duyệt chiết khấu 15% cho gói Quản lý Dự án'
        : 'Approve 15% discount exception for Management Support package',
      subtitle: 'CS · QUOTE (QT-2026-09)',
      targetTab: 'exceptions',
      createdAt: '2026-12-03T08:30:00.000Z',
    },
    {
      id: 'demo-onb-1',
      code: 'ONB-108',
      category: 'approvals',
      kind: 'onboarding',
      title: isVn ? 'Phạm Minh Tuấn (KT)' : 'Phạm Minh Tuấn (KT)',
      subtitle: 'tuan.kt@lsstudio.com',
      targetTab: 'hr_onboarding',
      createdAt: '2026-12-03T07:45:00.000Z',
    },
    {
      id: 'demo-ord-1',
      code: 'ORD-2612',
      category: 'pipeline',
      kind: 'order_assign',
      title: isVn
        ? 'Đơn ORD-2612 đã đủ điều kiện đặt cọc'
        : 'Order ORD-2612 passed funding gate',
      subtitle: isVn
        ? 'Chờ Admin phân công trưởng nhóm KT'
        : 'Awaiting Admin KT lead assignment',
      targetTab: 'orders',
      createdAt: '2026-12-02T16:20:00.000Z',
    },
    {
      id: 'demo-cr-1',
      code: 'CR-042',
      category: 'pipeline',
      kind: 'change_request',
      title: isVn
        ? 'Bổ sung mô-đun xuất báo cáo PDF & phân quyền kho'
        : 'Add PDF report export & vault permission module',
      subtitle: isVn ? 'Dự án PRJ-109 · +4 ngày' : 'Project PRJ-109 · +4 days',
      targetTab: 'projects',
      createdAt: '2026-12-02T11:10:00.000Z',
    },
  ];
  const recentAudits: AdminRecentAuditItem[] = [
    {
      auditId: 'aud-demo-1',
      actorId: 'admin@lsstudio.com',
      actorRole: 'AD',
      action: 'staff_provision',
      resourceType: 'staff_account',
      resourceId: 'hoa.cs@lsstudio.com',
      result: 'ALLOW',
      occurredAt: '2026-12-03T09:15:00.000Z',
    },
    {
      auditId: 'aud-demo-2',
      actorId: 'lan.acc@lsstudio.com',
      actorRole: 'ACC',
      action: 'payment_verify',
      resourceType: 'payment',
      resourceId: 'PAY-882',
      result: 'ALLOW',
      occurredAt: '2026-12-03T08:40:00.000Z',
    },
    {
      auditId: 'aud-demo-3',
      actorId: 'minh.kt@lsstudio.com',
      actorRole: 'KT',
      action: 'document_scan_safe',
      resourceType: 'document_version',
      resourceId: 'DOC-409-v2',
      result: 'ALLOW',
      occurredAt: '2026-12-02T17:05:00.000Z',
    },
  ];

  return {
    isDemoPreview: true,
    generatedAt: '2026-12-03T09:20:00.000Z',
    staffAccountsCount: 12,
    customersCount: 38,
    requestsCount: 14,
    ordersCount: 6,
    projectsCount: 5,
    pendingExceptionsCount: 1,
    pendingOnboardingCount: 1,
    openTicketsCount: 2,
    activePoliciesCount: 4,
    recentAuditCount: 36,
    totalPendingAdminActions: 4,
    mfaCoveragePct: computeSafePercent(10, 12),
    selfChangedPwdPct: computeSafePercent(9, 12),
    docsSafePct: computeSafePercent(22, 24),
    staffBreakdown,
    pipeline,
    finance,
    securityAndDocs,
    actionQueue,
    recentAudits,
  };
}

export function buildAdminOverviewModel(
  summary: DashboardSummaryResponse | null | undefined,
  isLiveDb: boolean,
  usingSampleData: boolean,
  lang: DashboardLang,
): AdminOverviewModel {
  if (!isLiveDb || usingSampleData) {
    return buildDemoOverviewModel(lang);
  }

  const kpis = summary?.kpis ?? {};
  const details = summary?.adminOverview ?? buildEmptyOverviewPayload(kpis);
  const pendingExceptionsCount = num(kpis.pendingExceptionsCount, 0);
  const pendingOnboardingCount = num(kpis.pendingOnboardingCount, 0);
  const readyForAssign = num(details.pipeline.orders.readyForAssign, 0);
  const pendingCr = num(details.pipeline.projects.pendingChangeRequests, 0);

  return {
    isDemoPreview: false,
    generatedAt: details.generatedAt || '',
    staffAccountsCount: num(details.staffBreakdown.active, num(kpis.staffAccountsCount, 0)),
    customersCount: num(details.customersCount, 0),
    requestsCount: num(details.pipeline.requests.total, num(kpis.requestsCount, 0)),
    ordersCount: num(details.pipeline.orders.total, num(kpis.ordersCount, 0)),
    projectsCount: num(details.pipeline.projects.total, num(kpis.projectsCount, 0)),
    pendingExceptionsCount,
    pendingOnboardingCount,
    openTicketsCount: num(kpis.openTicketsCount, 0),
    activePoliciesCount: num(kpis.activePoliciesCount, 0),
    recentAuditCount: num(kpis.recentAuditCount, 0),
    totalPendingAdminActions:
      pendingExceptionsCount + pendingOnboardingCount + readyForAssign + pendingCr,
    mfaCoveragePct: computeSafePercent(details.staffBreakdown.mfaEnabled, details.staffBreakdown.active),
    selfChangedPwdPct: computeSafePercent(
      details.staffBreakdown.passwordSelfChanged,
      details.staffBreakdown.active,
    ),
    docsSafePct: computeSafePercent(
      details.securityAndDocs.documentsSafe,
      details.securityAndDocs.documentsTotal,
    ),
    staffBreakdown: details.staffBreakdown,
    pipeline: details.pipeline,
    finance: details.finance,
    securityAndDocs: details.securityAndDocs,
    actionQueue: details.actionQueue ?? [],
    recentAudits: details.recentAudits ?? [],
  };
}

export function filterAdminActionQueue(
  items: AdminActionQueueItem[],
  filter: AdminQueueFilter,
  searchQuery: string,
): AdminActionQueueItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (filter !== 'all' && item.category !== filter) return false;
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q)
    );
  });
}

export function filterAdminAuditLogs(
  logs: AdminRecentAuditItem[],
  searchQuery: string,
): AdminRecentAuditItem[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return logs;
  return logs.filter(
    (log) =>
      log.action.toLowerCase().includes(q) ||
      log.actorId.toLowerCase().includes(q) ||
      log.actorRole.toLowerCase().includes(q) ||
      log.resourceType.toLowerCase().includes(q) ||
      log.resourceId.toLowerCase().includes(q),
  );
}

export function buildAdminPipelineRows(
  model: AdminOverviewModel,
  lang: DashboardLang,
): AdminPipelineStageRow[] {
  const isVn = lang === 'VN';
  const { requests, quotes, orders, projects } = model.pipeline;
  const { securityAndDocs, finance } = model;

  return [
    {
      id: 'stage-requests',
      stageNumber: '01',
      title: isVn ? 'Tiếp nhận & Thẩm định yêu cầu' : 'Service Request Intake',
      ownerRole: 'KH · CS · KT',
      totalCount: requests.total,
      breakdownText: isVn
        ? `${requests.pendingIntake} chờ tiếp nhận · ${requests.assessing} đang thẩm định · ${requests.quoted} đã báo giá`
        : `${requests.pendingIntake} intake · ${requests.assessing} assessing · ${requests.quoted} quoted`,
      targetTab: 'orders',
      actionLabel: isVn ? 'Xem yêu cầu' : 'Open intake',
    },
    {
      id: 'stage-quotes',
      stageNumber: '02',
      title: isVn ? 'Báo giá & Duyệt ngoại lệ' : 'Quotations & Exceptions',
      ownerRole: 'CS · KH · AD',
      totalCount: quotes.total,
      breakdownText: isVn
        ? `${quotes.sent} chờ KH phản hồi · ${quotes.accepted} đã chấp thuận · ${model.pendingExceptionsCount} ngoại lệ chờ duyệt`
        : `${quotes.sent} sent · ${quotes.accepted} accepted · ${model.pendingExceptionsCount} exceptions pending`,
      targetTab: model.pendingExceptionsCount > 0 ? 'exceptions' : 'orders',
      actionLabel: isVn
        ? model.pendingExceptionsCount > 0
          ? 'Duyệt ngoại lệ'
          : 'Xem báo giá'
        : model.pendingExceptionsCount > 0
          ? 'Review exceptions'
          : 'View quotes',
    },
    {
      id: 'stage-orders',
      stageNumber: '03',
      title: isVn ? 'Đơn hàng & Đặt cọc (Funding Gate)' : 'Orders & Funding Gate',
      ownerRole: 'ACC · AD',
      totalCount: orders.total,
      breakdownText: isVn
        ? `${orders.awaitingFunding} chờ xác nhận cọc · ${orders.readyForAssign} chờ AD giao KT · ${finance.awaitingVerificationCount} chứng từ chờ soát`
        : `${orders.awaitingFunding} awaiting funding · ${orders.readyForAssign} ready to assign · ${finance.awaitingVerificationCount} receipts pending`,
      targetTab: 'orders',
      actionLabel: isVn ? 'Điều phối đơn' : 'Assign orders',
    },
    {
      id: 'stage-projects',
      stageNumber: '04',
      title: isVn ? 'Triển khai Dự án & Change Request' : 'Project Delivery & Change Requests',
      ownerRole: 'KT · KH · AD',
      totalCount: projects.total,
      breakdownText: isVn
        ? `${projects.active} đang triển khai · ${projects.completed} hoàn tất/bàn giao · ${projects.pendingChangeRequests} CR chờ duyệt`
        : `${projects.active} active · ${projects.completed} completed · ${projects.pendingChangeRequests} CRs pending`,
      targetTab: 'projects',
      actionLabel: isVn ? 'Theo dõi dự án' : 'Inspect projects',
    },
    {
      id: 'stage-vault',
      stageNumber: '05',
      title: isVn ? 'Kho Tài liệu Riêng tư & Bảo mật' : 'Private Document Vault & Security',
      ownerRole: 'KT · KH · AD',
      totalCount: securityAndDocs.documentsTotal,
      breakdownText: isVn
        ? `${securityAndDocs.documentsSafe} đạt chuẩn SAFE (${model.docsSafePct}%) · ${securityAndDocs.documentsPendingScan} chờ quét · ${securityAndDocs.activeGrantsCount} quyền tải hiệu lực`
        : `${securityAndDocs.documentsSafe} SAFE (${model.docsSafePct}%) · ${securityAndDocs.documentsPendingScan} pending scan · ${securityAndDocs.activeGrantsCount} active grants`,
      targetTab: 'projects',
      actionLabel: isVn ? 'Kiểm tra dự án' : 'Inspect vault',
    },
    {
      id: 'stage-governance',
      stageNumber: '06',
      title: isVn ? 'Hỗ trợ KH, Chính sách & Kiểm toán' : 'Support, Policies & Audit Trail',
      ownerRole: 'CS · AD',
      totalCount: model.recentAuditCount,
      breakdownText: isVn
        ? `${model.openTicketsCount} ticket đang mở · ${model.activePoliciesCount} policy hiệu lực · ${securityAndDocs.activeCatalogCount} dịch vụ mở`
        : `${model.openTicketsCount} open tickets · ${model.activePoliciesCount} policies · ${securityAndDocs.activeCatalogCount} active services`,
      targetTab: 'logs',
      actionLabel: isVn ? 'Mở nhật ký Audit' : 'Open audit logs',
    },
  ];
}

export function getAdminWorkspaceDirectory(
  model: AdminOverviewModel,
  lang: DashboardLang,
): AdminWorkspaceModuleItem[] {
  const isVn = lang === 'VN';
  return [
    {
      tabId: 'users',
      title: isVn ? 'Phân quyền & Cấp tài khoản' : 'Users & Role Provisioning',
      description: isVn
        ? 'Cấp tài khoản nội bộ theo ràng buộc ngày sinh 8 số, đặt lại mật khẩu và khóa/mở tài khoản.'
        : 'Provision staff accounts with 8-digit DOB passwords, reset credentials, and manage role status.',
      summaryText: isVn
        ? `${model.staffAccountsCount} nhân sự hoạt động · ${model.staffBreakdown.disabled} tạm khóa`
        : `${model.staffAccountsCount} active staff · ${model.staffBreakdown.disabled} disabled`,
      attentionCount: 0,
    },
    {
      tabId: 'orders',
      title: isVn ? 'Đơn hàng & Giao Kỹ thuật' : 'Orders & KT Assignment',
      description: isVn
        ? 'Theo dõi yêu cầu, báo giá và phân công trưởng nhóm KT cho các đơn hàng đã đạt điều kiện cọc.'
        : 'Track requests, quotes, and assign KT leads once order funding gates pass.',
      summaryText: isVn
        ? `${model.ordersCount} đơn hàng · ${model.pipeline.orders.readyForAssign} chờ giao KT`
        : `${model.ordersCount} orders · ${model.pipeline.orders.readyForAssign} ready to assign`,
      attentionCount: model.pipeline.orders.readyForAssign,
    },
    {
      tabId: 'projects',
      title: isVn ? 'Quản lý Dự án & CR' : 'Projects & Change Requests',
      description: isVn
        ? 'Giám sát tiến độ cột mốc, kiểm tra QA, phê duyệt thay đổi phạm vi (CR) và bàn giao.'
        : 'Monitor milestone delivery, QA checks, approve scope change requests, and handover.',
      summaryText: isVn
        ? `${model.projectsCount} dự án · ${model.pipeline.projects.pendingChangeRequests} CR chờ duyệt`
        : `${model.projectsCount} projects · ${model.pipeline.projects.pendingChangeRequests} CRs pending`,
      attentionCount: model.pipeline.projects.pendingChangeRequests,
    },
    {
      tabId: 'exceptions',
      title: isVn ? 'Duyệt ngoại lệ nghiệp vụ' : 'Exception Approvals',
      description: isVn
        ? 'Phê duyệt chiết khấu báo giá vượt ngưỡng chính sách hoặc ngoại lệ hoàn tiền.'
        : 'Approve or reject quote discount and refund policy exceptions.',
      summaryText: isVn
        ? `${model.pendingExceptionsCount} ngoại lệ đang chờ quyết định`
        : `${model.pendingExceptionsCount} exceptions awaiting decision`,
      attentionCount: model.pendingExceptionsCount,
    },
    {
      tabId: 'hr_onboarding',
      title: isVn ? 'Duyệt nhân sự Onboarding' : 'Staff Onboarding Approvals',
      description: isVn
        ? 'Thẩm định đề xuất nhân sự từ HR và cấp tài khoản với mật khẩu 8 số theo ngày sinh.'
        : 'Approve HR onboarding proposals and provision accounts with 8-digit DOB passwords.',
      summaryText: isVn
        ? `${model.pendingOnboardingCount} hồ sơ nhân sự chờ AD duyệt`
        : `${model.pendingOnboardingCount} proposals awaiting approval`,
      attentionCount: model.pendingOnboardingCount,
    },
    {
      tabId: 'policies',
      title: isVn ? 'Chính sách & Danh mục DV' : 'Policies & Service Catalog',
      description: isVn
        ? 'Cấu hình ngưỡng chiết khấu, tỷ lệ đặt cọc, thời hạn link tải tài liệu và gói dịch vụ.'
        : 'Configure discount caps, deposit rules, grant TTLs, and service catalog offerings.',
      summaryText: isVn
        ? `${model.activePoliciesCount} chính sách · ${model.securityAndDocs.activeCatalogCount} dịch vụ`
        : `${model.activePoliciesCount} policies · ${model.securityAndDocs.activeCatalogCount} services`,
      attentionCount: 0,
    },
    {
      tabId: 'logs',
      title: isVn ? 'Nhật ký Audit & Outbox' : 'Audit Logs & Outbox',
      description: isVn
        ? 'Tra cứu lịch sử thao tác phân quyền, phê duyệt ngoại lệ, quyết định policy và hàng đợi sự kiện.'
        : 'Inspect RBAC audit trail, policy decisions, and outbox delivery queue.',
      summaryText: isVn
        ? `${model.recentAuditCount} bản ghi audit · ${model.securityAndDocs.outboxPendingCount} outbox chờ`
        : `${model.recentAuditCount} audit logs · ${model.securityAndDocs.outboxPendingCount} outbox pending`,
      attentionCount: 0,
    },
    {
      tabId: 'settings',
      title: isVn ? 'Cài đặt Bảo mật & MFA' : 'Security Settings & MFA',
      description: isVn
        ? 'Đổi mật khẩu tài khoản quản trị, kích hoạt xác thực 2 bước TOTP và kiểm tra kết nối MongoDB.'
        : 'Change password, manage RFC 6238 TOTP MFA, and inspect MongoDB connectivity.',
      summaryText: isVn
        ? `MFA toàn hệ thống: ${model.mfaCoveragePct}% nhân sự`
        : `Staff MFA coverage: ${model.mfaCoveragePct}%`,
      attentionCount: 0,
    },
  ];
}
