import { UserRoleCode } from './heroData';

export type DashboardMonth = 'December' | 'November' | 'October';
export type ScheduleDayFilter = 'Today' | 'Tomorrow';
export type RecordStatus = 'pending' | 'in_progress' | 'completed' | 'alert';

export interface DashboardNavItem {
  id: string;
  label: string;
  viLabel: string;
  iconKey:
    | 'grid'
    | 'list'
    | 'calendar'
    | 'book'
    | 'chat'
    | 'award'
    | 'settings';
}

export interface PerformanceBar {
  id: string;
  label: string;
  score: number;
  maxScore: number;
}

export interface DonutMetric {
  id: string;
  label: string;
  percent: number;
}

export interface LinkedContact {
  id: string;
  name: string;
  roleTag: string;
  department: string;
  email: string;
  phone: string;
  initials: string;
  accentBg: string;
}

export interface ScheduleSlot {
  id: string;
  timeSlot: string;
  title: string;
  meta: string;
  featured?: boolean;
  done?: boolean;
}

export interface UpcomingEventItem {
  id: string;
  title: string;
  dateLabel: string;
  timeLabel: string;
  category: string;
  accentColor: string;
}

export interface RoleRecord {
  id: string;
  moduleId: string;
  code: string;
  title: string;
  subtitle: string;
  owner: string;
  metricValue: string;
  date: string;
  status: RecordStatus;
  actionLabel: string;
  completedLabel: string;
  assignedRole?: UserRoleCode;
  note?: string;
}

export interface DashboardNotification {
  id: string;
  title: string;
  time: string;
  unread: boolean;
}

export interface RoleDashboardConfig {
  roleCode: UserRoleCode;
  roleTitle: string;
  portalLabel: string;
  greetingSummary: string;
  reviewTargetModule: string;
  performanceTitle: string;
  bestMetricLabel: string;
  bestMetricUnit: string;
  allActionLabel: string;
  ringsTitle: string;
  contactsTitle: string;
  eventsTitle: string;
  newRecordLabel: string;
  sidebarItems: DashboardNavItem[];
  performanceByMonth: Record<DashboardMonth, { headlineValue: string; headlineTopic: string; bars: PerformanceBar[] }>;
  ringsByMonth: Record<DashboardMonth, DonutMetric[]>;
  linkedContacts: LinkedContact[];
  scheduleByDay: Record<ScheduleDayFilter, ScheduleSlot[]>;
  upcomingEvents: UpcomingEventItem[];
  initialRecords: RoleRecord[];
  initialNotifications: DashboardNotification[];
}

export const DASHBOARD_MONTHS: DashboardMonth[] = ['December', 'November', 'October'];

const ROLE_DASHBOARD_CONFIGS: Record<UserRoleCode, RoleDashboardConfig> = {
  AD: {
    roleCode: 'AD',
    roleTitle: 'Admin',
    portalLabel: 'Admin Portal',
    greetingSummary: 'Issue staff credentials for KT, ACC, CS, HR and review security audits today.',
    reviewTargetModule: 'users',
    performanceTitle: 'System Throughput',
    bestMetricLabel: 'Peak cluster SLA:',
    bestMetricUnit: 'All systems',
    allActionLabel: 'All clusters',
    ringsTitle: 'Cluster Health',
    contactsTitle: 'Department Leads',
    eventsTitle: 'Governance Events',
    newRecordLabel: 'Provision User',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'users', label: 'Users & Roles', viLabel: 'Phân quyền', iconKey: 'award' },
      { id: 'orders', label: 'Orders & Assign', viLabel: 'Đơn & Giao KT', iconKey: 'book' },
      { id: 'projects', label: 'Projects', viLabel: 'Dự án', iconKey: 'list' },
      { id: 'exceptions', label: 'Exceptions', viLabel: 'Duyệt ngoại lệ', iconKey: 'award' },
      { id: 'policies', label: 'Policies & Catalog', viLabel: 'Chính sách & DV', iconKey: 'book' },
      { id: 'logs', label: 'Audit & Outbox', viLabel: 'Nhật ký Audit', iconKey: 'chat' },
      { id: 'hr_onboarding', label: 'Staff Onboarding', viLabel: 'Duyệt nhân sự', iconKey: 'calendar' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '99.4',
        headlineTopic: 'Auth & RBAC gateway uptime',
        bars: [
          { id: 'b1', label: 'Auth & RBAC', score: 96, maxScore: 100 },
          { id: 'b2', label: 'AI Gateway', score: 92, maxScore: 100 },
          { id: 'b3', label: 'Vault Keys', score: 99, maxScore: 100 },
          { id: 'b4', label: 'Billing Sync', score: 84, maxScore: 100 },
          { id: 'b5', label: 'Audit Logs', score: 95, maxScore: 100 },
          { id: 'b6', label: 'Webhooks', score: 88, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '98.7',
        headlineTopic: 'Vault encryption throughput',
        bars: [
          { id: 'b1', label: 'Auth & RBAC', score: 93, maxScore: 100 },
          { id: 'b2', label: 'AI Gateway', score: 89, maxScore: 100 },
          { id: 'b3', label: 'Vault Keys', score: 97, maxScore: 100 },
          { id: 'b4', label: 'Billing Sync', score: 81, maxScore: 100 },
          { id: 'b5', label: 'Audit Logs', score: 91, maxScore: 100 },
          { id: 'b6', label: 'Webhooks', score: 86, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '97.9',
        headlineTopic: 'SSO federation latency',
        bars: [
          { id: 'b1', label: 'Auth & RBAC', score: 90, maxScore: 100 },
          { id: 'b2', label: 'AI Gateway', score: 86, maxScore: 100 },
          { id: 'b3', label: 'Vault Keys', score: 96, maxScore: 100 },
          { id: 'b4', label: 'Billing Sync', score: 78, maxScore: 100 },
          { id: 'b5', label: 'Audit Logs', score: 88, maxScore: 100 },
          { id: 'b6', label: 'Webhooks', score: 83, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'RBAC Sync', percent: 98 },
        { id: 'r2', label: '2FA Coverage', percent: 94 },
        { id: 'r3', label: 'Key Rotation', percent: 100 },
        { id: 'r4', label: 'Quota Usage', percent: 76 },
        { id: 'r5', label: 'SOC2 Controls', percent: 96 },
        { id: 'r6', label: 'Node SLA', percent: 99 },
      ],
      November: [
        { id: 'r1', label: 'RBAC Sync', percent: 95 },
        { id: 'r2', label: '2FA Coverage', percent: 90 },
        { id: 'r3', label: 'Key Rotation', percent: 97 },
        { id: 'r4', label: 'Quota Usage', percent: 72 },
        { id: 'r5', label: 'SOC2 Controls', percent: 93 },
        { id: 'r6', label: 'Node SLA', percent: 98 },
      ],
      October: [
        { id: 'r1', label: 'RBAC Sync', percent: 92 },
        { id: 'r2', label: '2FA Coverage', percent: 87 },
        { id: 'r3', label: 'Key Rotation', percent: 94 },
        { id: 'r4', label: 'Quota Usage', percent: 69 },
        { id: 'r5', label: 'SOC2 Controls', percent: 91 },
        { id: 'r6', label: 'Node SLA', percent: 96 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'Minh Trần (KT Lead)',
        roleTag: 'KT',
        department: 'Infrastructure & Security',
        email: 'minh.kt@astraai.io',
        phone: '+84 901 220 118',
        initials: 'MT',
        accentBg: 'bg-indigo-100 text-indigo-700',
      },
      {
        id: 'c2',
        name: 'Lan Phạm (ACC Lead)',
        roleTag: 'ACC',
        department: 'Finance & Billing Controls',
        email: 'lan.acc@astraai.io',
        phone: '+84 908 441 902',
        initials: 'LP',
        accentBg: 'bg-sky-100 text-sky-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '09:30', title: 'RBAC Policy Review', meta: '09:30 - 10:15 · Security Ops', featured: true },
        { id: 's2', timeSlot: '11:00', title: 'Key Vault Rotation', meta: '11:00 - 11:45 · Production' },
        { id: 's3', timeSlot: '13:30', title: 'Enterprise SSO Onboarding', meta: '13:30 - 14:15 · Horizon Labs' },
        { id: 's4', timeSlot: '15:30', title: 'Monthly Quota Audit', meta: '15:30 - 16:15 · Billing Sync' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '10:00', title: 'SOC 2 Evidence Export', meta: '10:00 - 10:45 · Compliance', featured: true },
        { id: 's6', timeSlot: '13:00', title: 'Staff Access Recertification', meta: '13:00 - 13:45 · All Roles' },
        { id: 's7', timeSlot: '16:00', title: 'Webhook Failover Drill', meta: '16:00 - 16:45 · US-West' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'Zero-Retention Vault Annual Compliance Audit',
        dateLabel: '28 November 2026',
        timeLabel: '09:00 AM',
        category: 'Security',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'Multi-Region Node Capacity Expansion Briefing',
        dateLabel: '03 December 2026',
        timeLabel: '02:00 PM',
        category: 'Infra',
        accentColor: 'bg-cyan-600',
      },
    ],
    initialRecords: [
      {
        id: 'ad-1',
        moduleId: 'users',
        code: 'USR-104',
        title: 'Nguyễn Hoàng Nam',
        subtitle: 'nam.nguyen@lsstudio.com · Provisioned KT staff login',
        owner: 'Admin Issued',
        metricValue: 'KT Role',
        date: 'Today, 09:15',
        status: 'pending',
        actionLabel: 'Activate',
        completedLabel: 'Active',
        assignedRole: 'KT',
      },
      {
        id: 'ad-2',
        moduleId: 'users',
        code: 'USR-105',
        title: 'Trần Thu Hà',
        subtitle: 'ha.tran@lsstudio.com · Provisioned ACC finance login',
        owner: 'Admin Issued',
        metricValue: 'ACC Role',
        date: 'Today, 08:40',
        status: 'pending',
        actionLabel: 'Activate',
        completedLabel: 'Active',
        assignedRole: 'ACC',
      },
      {
        id: 'ad-3',
        moduleId: 'security',
        code: 'AUD-412',
        title: 'AES-256 Key Rotation Check',
        subtitle: 'Vault Cluster SG-01 & US-04 certificate verification',
        owner: 'SecOps',
        metricValue: '100% keys',
        date: 'Today, 07:30',
        status: 'in_progress',
        actionLabel: 'Verify',
        completedLabel: 'Verified',
      },
      {
        id: 'ad-4',
        moduleId: 'workspaces',
        code: 'WSP-889',
        title: 'Horizon Enterprise Tenant',
        subtitle: '48 active seats · Zero-retention vault enforced',
        owner: 'Enterprise',
        metricValue: '48 seats',
        date: 'Yesterday',
        status: 'completed',
        actionLabel: 'Audit',
        completedLabel: 'Verified',
      },
      {
        id: 'ad-5',
        moduleId: 'logs',
        code: 'LOG-991',
        title: 'Unusual IP Sign-In Challenge',
        subtitle: 'Blocked unknown token refresh attempt on staging',
        owner: 'Edge Guard',
        metricValue: 'Blocked',
        date: 'Yesterday',
        status: 'alert',
        actionLabel: 'Resolve',
        completedLabel: 'Cleared',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: '2 newly provisioned staff accounts ready for handoff', time: '5m ago', unread: true },
      { id: 'n2', title: 'SOC 2 audit snapshot completed cleanly', time: '1h ago', unread: true },
      { id: 'n3', title: 'Key rotation scheduled for 11:00 AM', time: '3h ago', unread: false },
    ],
  },

  ACC: {
    roleCode: 'ACC',
    roleTitle: 'Kế toán',
    portalLabel: 'Finance Portal',
    greetingSummary: 'You have 4 pending invoices and monthly VAT reconciliation to close.',
    reviewTargetModule: 'payments',
    performanceTitle: 'Revenue Performance',
    bestMetricLabel: 'Top stream:',
    bestMetricUnit: 'Enterprise Plans',
    allActionLabel: 'All ledger',
    ringsTitle: 'Budget & Ratios',
    contactsTitle: 'Finance Stakeholders',
    eventsTitle: 'Closing Deadlines',
    newRecordLabel: 'Create Invoice',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'payments', label: 'Payments & Ledger', viLabel: 'Thanh toán & Sổ cái', iconKey: 'list' },
      { id: 'documents', label: 'Financial Vouchers', viLabel: 'Chứng từ', iconKey: 'book' },
      { id: 'projects', label: 'Settlement', viLabel: 'Quyết toán dự án', iconKey: 'award' },
      { id: 'schedule', label: 'Tax Calendar', viLabel: 'Lịch thuế', iconKey: 'calendar' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '1.84B',
        headlineTopic: 'Monthly recurring & services revenue (VND)',
        bars: [
          { id: 'b1', label: 'Pro Studio', score: 88, maxScore: 100 },
          { id: 'b2', label: 'Enterprise', score: 96, maxScore: 100 },
          { id: 'b3', label: 'API Usage', score: 79, maxScore: 100 },
          { id: 'b4', label: 'Renewals', score: 91, maxScore: 100 },
          { id: 'b5', label: 'Advisory', score: 68, maxScore: 100 },
          { id: 'b6', label: 'Add-ons', score: 74, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '1.69B',
        headlineTopic: 'Monthly recurring & services revenue (VND)',
        bars: [
          { id: 'b1', label: 'Pro Studio', score: 82, maxScore: 100 },
          { id: 'b2', label: 'Enterprise', score: 90, maxScore: 100 },
          { id: 'b3', label: 'API Usage', score: 74, maxScore: 100 },
          { id: 'b4', label: 'Renewals', score: 87, maxScore: 100 },
          { id: 'b5', label: 'Advisory', score: 64, maxScore: 100 },
          { id: 'b6', label: 'Add-ons', score: 70, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '1.52B',
        headlineTopic: 'Monthly recurring & services revenue (VND)',
        bars: [
          { id: 'b1', label: 'Pro Studio', score: 78, maxScore: 100 },
          { id: 'b2', label: 'Enterprise', score: 85, maxScore: 100 },
          { id: 'b3', label: 'API Usage', score: 69, maxScore: 100 },
          { id: 'b4', label: 'Renewals', score: 83, maxScore: 100 },
          { id: 'b5', label: 'Advisory', score: 60, maxScore: 100 },
          { id: 'b6', label: 'Add-ons', score: 66, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'Collection', percent: 94 },
        { id: 'r2', label: 'Budget Fit', percent: 87 },
        { id: 'r3', label: 'VAT Matched', percent: 92 },
        { id: 'r4', label: 'Payroll Ready', percent: 98 },
        { id: 'r5', label: 'Net Margin', percent: 79 },
        { id: 'r6', label: 'E-Invoice', percent: 100 },
      ],
      November: [
        { id: 'r1', label: 'Collection', percent: 91 },
        { id: 'r2', label: 'Budget Fit', percent: 85 },
        { id: 'r3', label: 'VAT Matched', percent: 89 },
        { id: 'r4', label: 'Payroll Ready', percent: 100 },
        { id: 'r5', label: 'Net Margin', percent: 76 },
        { id: 'r6', label: 'E-Invoice', percent: 98 },
      ],
      October: [
        { id: 'r1', label: 'Collection', percent: 88 },
        { id: 'r2', label: 'Budget Fit', percent: 82 },
        { id: 'r3', label: 'VAT Matched', percent: 86 },
        { id: 'r4', label: 'Payroll Ready', percent: 100 },
        { id: 'r5', label: 'Net Margin', percent: 74 },
        { id: 'r6', label: 'E-Invoice', percent: 96 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'Quốc Bảo (CFO)',
        roleTag: 'Finance',
        department: 'Treasury & Budget Sign-off',
        email: 'bao.cfo@astraai.io',
        phone: '+84 903 551 200',
        initials: 'QB',
        accentBg: 'bg-indigo-100 text-indigo-700',
      },
      {
        id: 'c2',
        name: 'Thu Trang (Tax)',
        roleTag: 'Audit',
        department: 'VAT & E-Invoice Compliance',
        email: 'trang.tax@astraai.io',
        phone: '+84 912 308 774',
        initials: 'TT',
        accentBg: 'bg-emerald-100 text-emerald-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '09:00', title: 'Bank Ledger Reconciliation', meta: '09:00 - 10:00 · Vietcombank & Stripe', featured: true },
        { id: 's2', timeSlot: '11:00', title: 'Approve Cloud Infra Payout', meta: '11:00 - 11:30 · 4 Vendor Bills' },
        { id: 's3', timeSlot: '14:00', title: 'Enterprise Renewal Invoicing', meta: '14:00 - 15:00 · Kinetix Studio' },
        { id: 's4', timeSlot: '16:30', title: 'Payroll Pre-Check Batch', meta: '16:30 - 17:15 · HR Sync' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '09:30', title: 'Monthly VAT E-Filing', meta: '09:30 - 10:30 · Tax Portal', featured: true },
        { id: 's6', timeSlot: '13:30', title: 'Q4 Cashflow Forecast Sync', meta: '13:30 - 14:15 · CFO Office' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'Monthly VAT Declaration & E-Invoice Lock',
        dateLabel: '30 November 2026',
        timeLabel: '05:00 PM',
        category: 'Tax',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'November Staff Payroll Disbursement Batch',
        dateLabel: '01 December 2026',
        timeLabel: '10:00 AM',
        category: 'Payroll',
        accentColor: 'bg-emerald-600',
      },
    ],
    initialRecords: [
      {
        id: 'acc-1',
        moduleId: 'invoices',
        code: 'INV-2601',
        title: 'Horizon Labs — Enterprise Annual',
        subtitle: '24 seats · Wire transfer verification pending',
        owner: 'Billing Desk',
        metricValue: '144,000,000 đ',
        date: 'Due Today',
        status: 'pending',
        actionLabel: 'Mark Paid',
        completedLabel: 'Paid',
      },
      {
        id: 'acc-2',
        moduleId: 'invoices',
        code: 'INV-2602',
        title: 'Kinetix Studio — Pro Studio',
        subtitle: '12 seats · E-invoice issued',
        owner: 'Billing Desk',
        metricValue: '42,500,000 đ',
        date: 'Due in 2d',
        status: 'in_progress',
        actionLabel: 'Mark Paid',
        completedLabel: 'Paid',
      },
      {
        id: 'acc-3',
        moduleId: 'expenses',
        code: 'EXP-419',
        title: 'GPU Inference Cluster Usage',
        subtitle: 'Monthly cloud compute settlement',
        owner: 'Infra Ops',
        metricValue: '68,200,000 đ',
        date: 'Today',
        status: 'pending',
        actionLabel: 'Approve',
        completedLabel: 'Approved',
      },
      {
        id: 'acc-4',
        moduleId: 'payroll',
        code: 'PAY-1126',
        title: 'November Engineering & Ops Payroll',
        subtitle: '34 full-time staff · PIT & Insurance calculated',
        owner: 'HR Sync',
        metricValue: '812,000,000 đ',
        date: '01 Dec 2026',
        status: 'in_progress',
        actionLabel: 'Disburse',
        completedLabel: 'Disbursed',
      },
      {
        id: 'acc-5',
        moduleId: 'invoices',
        code: 'INV-2594',
        title: 'Northstar Cloud — Custom SLA',
        subtitle: 'Overdue by 2 days · Reminder queued',
        owner: 'Collections',
        metricValue: '96,000,000 đ',
        date: 'Overdue 2d',
        status: 'alert',
        actionLabel: 'Mark Paid',
        completedLabel: 'Paid',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: 'INV-2601 from Horizon Labs awaiting payment match', time: '12m ago', unread: true },
      { id: 'n2', title: 'Cloud compute bill EXP-419 submitted for approval', time: '45m ago', unread: true },
      { id: 'n3', title: 'VAT e-invoice batch #88 validated successfully', time: '2h ago', unread: false },
    ],
  },

  CS: {
    roleCode: 'CS',
    roleTitle: 'Chăm sóc khách hàng',
    portalLabel: 'Customer Care',
    greetingSummary: 'You have 3 priority tickets waiting for first response and 2 onboarding calls.',
    reviewTargetModule: 'tickets',
    performanceTitle: 'SLA & CSAT Score',
    bestMetricLabel: 'Top channel:',
    bestMetricUnit: 'Live Chat (98.1%)',
    allActionLabel: 'All tickets',
    ringsTitle: 'Support Coverage',
    contactsTitle: 'VIP & Escalation Contacts',
    eventsTitle: 'Customer Sessions',
    newRecordLabel: 'New Ticket',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'requests', label: 'Intake Requests', viLabel: 'Tiếp nhận yêu cầu', iconKey: 'list' },
      { id: 'quotes', label: 'Quotes & Scope', viLabel: 'Báo giá', iconKey: 'book' },
      { id: 'projects', label: 'Project Closeout', viLabel: 'Đóng dự án', iconKey: 'award' },
      { id: 'tickets', label: 'Support & CRM', viLabel: 'Hỗ trợ & Liên hệ', iconKey: 'chat' },
      { id: 'schedule', label: 'Call Schedule', viLabel: 'Lịch tư vấn', iconKey: 'calendar' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '96.4',
        headlineTopic: 'First-contact resolution & CSAT index',
        bars: [
          { id: 'b1', label: 'Live Chat', score: 98, maxScore: 100 },
          { id: 'b2', label: 'Email Desk', score: 92, maxScore: 100 },
          { id: 'b3', label: 'Onboarding', score: 96, maxScore: 100 },
          { id: 'b4', label: 'Billing QA', score: 89, maxScore: 100 },
          { id: 'b5', label: 'API Help', score: 85, maxScore: 100 },
          { id: 'b6', label: 'VIP Care', score: 99, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '94.8',
        headlineTopic: 'First-contact resolution & CSAT index',
        bars: [
          { id: 'b1', label: 'Live Chat', score: 95, maxScore: 100 },
          { id: 'b2', label: 'Email Desk', score: 90, maxScore: 100 },
          { id: 'b3', label: 'Onboarding', score: 93, maxScore: 100 },
          { id: 'b4', label: 'Billing QA', score: 86, maxScore: 100 },
          { id: 'b5', label: 'API Help', score: 82, maxScore: 100 },
          { id: 'b6', label: 'VIP Care', score: 97, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '93.2',
        headlineTopic: 'First-contact resolution & CSAT index',
        bars: [
          { id: 'b1', label: 'Live Chat', score: 92, maxScore: 100 },
          { id: 'b2', label: 'Email Desk', score: 88, maxScore: 100 },
          { id: 'b3', label: 'Onboarding', score: 91, maxScore: 100 },
          { id: 'b4', label: 'Billing QA', score: 84, maxScore: 100 },
          { id: 'b5', label: 'API Help', score: 80, maxScore: 100 },
          { id: 'b6', label: 'VIP Care', score: 95, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'SLA < 15m', percent: 95 },
        { id: 'r2', label: 'CSAT 5★', percent: 92 },
        { id: 'r3', label: 'Resolved 1st', percent: 87 },
        { id: 'r4', label: 'VIP Health', percent: 98 },
        { id: 'r5', label: 'Docs Deflect', percent: 79 },
        { id: 'r6', label: 'Renewal Save', percent: 94 },
      ],
      November: [
        { id: 'r1', label: 'SLA < 15m', percent: 92 },
        { id: 'r2', label: 'CSAT 5★', percent: 90 },
        { id: 'r3', label: 'Resolved 1st', percent: 84 },
        { id: 'r4', label: 'VIP Health', percent: 96 },
        { id: 'r5', label: 'Docs Deflect', percent: 75 },
        { id: 'r6', label: 'Renewal Save', percent: 91 },
      ],
      October: [
        { id: 'r1', label: 'SLA < 15m', percent: 89 },
        { id: 'r2', label: 'CSAT 5★', percent: 88 },
        { id: 'r3', label: 'Resolved 1st', percent: 81 },
        { id: 'r4', label: 'VIP Health', percent: 94 },
        { id: 'r5', label: 'Docs Deflect', percent: 72 },
        { id: 'r6', label: 'Renewal Save', percent: 89 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'Elena Vance (VIP)',
        roleTag: 'Customer',
        department: 'Horizon Labs · Pro Studio Lead',
        email: 'elena@horizonlabs.co',
        phone: '+1 (415) 890-3321',
        initials: 'EV',
        accentBg: 'bg-violet-100 text-violet-700',
      },
      {
        id: 'c2',
        name: 'Đức Anh (KT Escalation)',
        roleTag: 'KT',
        department: 'Tier-2 API & Vault Support',
        email: 'ducanh.kt@astraai.io',
        phone: '+84 904 712 880',
        initials: 'DA',
        accentBg: 'bg-cyan-100 text-cyan-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '10:00', title: 'VIP Onboarding — Horizon Labs', meta: '10:00 - 10:45 · Video Call', featured: true },
        { id: 's2', timeSlot: '11:30', title: 'Ticket Triage Sync with KT', meta: '11:30 - 12:00 · 3 Escalations' },
        { id: 's3', timeSlot: '14:00', title: 'Customer QBR — Kinetix Studio', meta: '14:00 - 14:45 · Account Health' },
        { id: 's4', timeSlot: '16:00', title: 'Help Center Guide Update', meta: '16:00 - 16:45 · Knowledge Base' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '09:30', title: 'Pro Trial Follow-Up Calls', meta: '09:30 - 10:30 · 6 Teams', featured: true },
        { id: 's6', timeSlot: '15:00', title: 'Monthly CSAT Retrospective', meta: '15:00 - 15:45 · Care Team' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'Live Creator Onboarding Workshop & Q&A',
        dateLabel: '26 November 2026',
        timeLabel: '03:00 PM',
        category: 'Workshop',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'Enterprise Retention & Renewal Playbook Sync',
        dateLabel: '02 December 2026',
        timeLabel: '10:30 AM',
        category: 'Retention',
        accentColor: 'bg-violet-600',
      },
    ],
    initialRecords: [
      {
        id: 'cs-1',
        moduleId: 'tickets',
        code: 'TCK-308',
        title: 'SAML SSO Metadata Refresh Help',
        subtitle: 'Horizon Labs · Waiting 9m for response',
        owner: 'VIP Queue',
        metricValue: 'Urgent',
        date: 'Today, 09:42',
        status: 'alert',
        actionLabel: 'Resolve',
        completedLabel: 'Resolved',
      },
      {
        id: 'cs-2',
        moduleId: 'tickets',
        code: 'TCK-309',
        title: 'Workspace Export to Notion Markdown',
        subtitle: 'Maya Lin · Requested batch export preset',
        owner: 'Live Chat',
        metricValue: 'High',
        date: 'Today, 09:10',
        status: 'pending',
        actionLabel: 'Reply & Close',
        completedLabel: 'Resolved',
      },
      {
        id: 'cs-3',
        moduleId: 'onboarding',
        code: 'VIP-041',
        title: 'Kinetix Studio — 25 Seat Rollout',
        subtitle: 'Team training scheduled & templates imported',
        owner: 'Success Mgr',
        metricValue: '98% CSAT',
        date: 'Today',
        status: 'in_progress',
        actionLabel: 'Complete',
        completedLabel: 'Onboarded',
      },
      {
        id: 'cs-4',
        moduleId: 'kb',
        code: 'DOC-118',
        title: 'Zero-Retention Vault Setup Guide',
        subtitle: 'Updated screenshots & API token steps',
        owner: 'Docs Team',
        metricValue: '4.9 ★',
        date: 'Yesterday',
        status: 'completed',
        actionLabel: 'Publish',
        completedLabel: 'Published',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: 'Urgent VIP ticket TCK-308 needs reply within 15m', time: '4m ago', unread: true },
      { id: 'n2', title: 'Horizon Labs rated onboarding call 5/5 stars', time: '32m ago', unread: true },
      { id: 'n3', title: '2 tickets escalated to Kỹ thuật (KT) were resolved', time: '2h ago', unread: false },
    ],
  },

  KT: {
    roleCode: 'KT',
    roleTitle: 'Kỹ thuật',
    portalLabel: 'Engineering Ops',
    greetingSummary: '2 staging builds are ready for production release and 1 escalated incident is active.',
    reviewTargetModule: 'projects',
    performanceTitle: 'Service Reliability',
    bestMetricLabel: 'Fastest edge:',
    bestMetricUnit: 'Inference API (18ms)',
    allActionLabel: 'All services',
    ringsTitle: 'Node & Test Health',
    contactsTitle: 'Engineering Leads',
    eventsTitle: 'Release Milestones',
    newRecordLabel: 'Trigger Deploy',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'assessments', label: 'Assessments', viLabel: 'Khảo sát kỹ thuật', iconKey: 'list' },
      { id: 'projects', label: 'Projects & QA', viLabel: 'Dự án & Bàn giao', iconKey: 'book' },
      { id: 'documents', label: 'Technical Docs', viLabel: 'Tài liệu kỹ thuật', iconKey: 'award' },
      { id: 'schedule', label: 'Release Plan', viLabel: 'Lịch Release', iconKey: 'calendar' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '99.2',
        headlineTopic: 'P95 API latency & inference success rate',
        bars: [
          { id: 'b1', label: 'Inference', score: 97, maxScore: 100 },
          { id: 'b2', label: 'Vector DB', score: 94, maxScore: 100 },
          { id: 'b3', label: 'Auth Edge', score: 99, maxScore: 100 },
          { id: 'b4', label: 'Video Job', score: 86, maxScore: 100 },
          { id: 'b5', label: 'Webhooks', score: 91, maxScore: 100 },
          { id: 'b6', label: 'Cache CDN', score: 95, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '98.5',
        headlineTopic: 'P95 API latency & inference success rate',
        bars: [
          { id: 'b1', label: 'Inference', score: 94, maxScore: 100 },
          { id: 'b2', label: 'Vector DB', score: 91, maxScore: 100 },
          { id: 'b3', label: 'Auth Edge', score: 98, maxScore: 100 },
          { id: 'b4', label: 'Video Job', score: 82, maxScore: 100 },
          { id: 'b5', label: 'Webhooks', score: 89, maxScore: 100 },
          { id: 'b6', label: 'Cache CDN', score: 93, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '97.8',
        headlineTopic: 'P95 API latency & inference success rate',
        bars: [
          { id: 'b1', label: 'Inference', score: 91, maxScore: 100 },
          { id: 'b2', label: 'Vector DB', score: 88, maxScore: 100 },
          { id: 'b3', label: 'Auth Edge', score: 96, maxScore: 100 },
          { id: 'b4', label: 'Video Job', score: 79, maxScore: 100 },
          { id: 'b5', label: 'Webhooks', score: 86, maxScore: 100 },
          { id: 'b6', label: 'Cache CDN', score: 90, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'Test Pass', percent: 98 },
        { id: 'r2', label: 'GPU Pool', percent: 82 },
        { id: 'r3', label: 'Zero-Err', percent: 99 },
        { id: 'r4', label: 'CI Build', percent: 94 },
        { id: 'r5', label: 'Vault Ping', percent: 97 },
        { id: 'r6', label: 'Edge Sync', percent: 93 },
      ],
      November: [
        { id: 'r1', label: 'Test Pass', percent: 96 },
        { id: 'r2', label: 'GPU Pool', percent: 78 },
        { id: 'r3', label: 'Zero-Err', percent: 98 },
        { id: 'r4', label: 'CI Build', percent: 91 },
        { id: 'r5', label: 'Vault Ping', percent: 95 },
        { id: 'r6', label: 'Edge Sync', percent: 90 },
      ],
      October: [
        { id: 'r1', label: 'Test Pass', percent: 94 },
        { id: 'r2', label: 'GPU Pool', percent: 75 },
        { id: 'r3', label: 'Zero-Err', percent: 97 },
        { id: 'r4', label: 'CI Build', percent: 88 },
        { id: 'r5', label: 'Vault Ping', percent: 93 },
        { id: 'r6', label: 'Edge Sync', percent: 87 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'Lucas Meyer (VP Eng)',
        roleTag: 'Lead',
        department: 'Model Routing & Edge Architecture',
        email: 'lucas@astraai.io',
        phone: '+1 (415) 890-4110',
        initials: 'LM',
        accentBg: 'bg-indigo-100 text-indigo-700',
      },
      {
        id: 'c2',
        name: 'Bảo Ngọc (CS Care)',
        roleTag: 'CS',
        department: 'Customer Escalation Bridge',
        email: 'ngoc.cs@astraai.io',
        phone: '+84 902 884 123',
        initials: 'BN',
        accentBg: 'bg-sky-100 text-sky-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '10:00', title: 'Canary Deploy v4.2.8', meta: '10:00 - 10:45 · Asia-SE1 Cluster', featured: true },
        { id: 's2', timeSlot: '11:30', title: 'Vector DB Index Compaction', meta: '11:30 - 12:15 · Zero Downtime' },
        { id: 's3', timeSlot: '14:00', title: 'CS Escalation Triage', meta: '14:00 - 14:45 · Webhook Retries' },
        { id: 's4', timeSlot: '16:30', title: 'Latency Benchmark Review', meta: '16:30 - 17:00 · P95 Targets' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '09:30', title: 'Multi-Model Router Rollout', meta: '09:30 - 10:30 · Production', featured: true },
        { id: 's6', timeSlot: '15:00', title: 'Disaster Recovery Failover Test', meta: '15:00 - 16:00 · Standby Region' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'AstraAI Engine v4.3 Streaming Pipeline Upgrade',
        dateLabel: '29 November 2026',
        timeLabel: '11:00 PM',
        category: 'Release',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'Engineering Architecture & Security Summit',
        dateLabel: '05 December 2026',
        timeLabel: '02:30 PM',
        category: 'Tech',
        accentColor: 'bg-cyan-600',
      },
    ],
    initialRecords: [
      {
        id: 'kt-1',
        moduleId: 'incidents',
        code: 'INC-704',
        title: 'Webhook Signature Retry Spike',
        subtitle: 'Elevated 502 rate on external Slack connector',
        owner: 'Edge Team',
        metricValue: 'SEV-2',
        date: 'Today, 09:20',
        status: 'alert',
        actionLabel: 'Resolve',
        completedLabel: 'Mitigated',
      },
      {
        id: 'kt-2',
        moduleId: 'deployments',
        code: 'REL-428',
        title: 'Inference Router v4.2.8-rc2',
        subtitle: 'Passed 142 integration tests on staging',
        owner: 'CI/CD Bot',
        metricValue: '18ms P95',
        date: 'Today, 08:55',
        status: 'pending',
        actionLabel: 'Deploy Prod',
        completedLabel: 'Live',
      },
      {
        id: 'kt-3',
        moduleId: 'monitors',
        code: 'API-019',
        title: 'Vector Memory Shard Auto-Scale',
        subtitle: 'SG-01 node pool operating at 68% capacity',
        owner: 'Infra Ops',
        metricValue: '99.98%',
        date: 'Today',
        status: 'in_progress',
        actionLabel: 'Scale Check',
        completedLabel: 'Healthy',
      },
      {
        id: 'kt-4',
        moduleId: 'pipelines',
        code: 'JOB-552',
        title: 'Encrypted Vault Backup Snapshot',
        subtitle: 'Verified SHA-256 checksum across 3 replicas',
        owner: 'Storage',
        metricValue: '100% pass',
        date: 'Yesterday',
        status: 'completed',
        actionLabel: 'Re-run',
        completedLabel: 'Verified',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: 'SEV-2 incident INC-704 opened on Slack webhook edge', time: '7m ago', unread: true },
      { id: 'n2', title: 'Release REL-428 passed staging checks — ready for prod', time: '28m ago', unread: true },
      { id: 'n3', title: 'Nightly vault snapshot backup completed', time: '4h ago', unread: false },
    ],
  },

  HR: {
    roleCode: 'HR',
    roleTitle: 'Tuyển dụng',
    portalLabel: 'Talent Portal',
    greetingSummary: 'You have 4 shortlisted candidates awaiting review and 3 interviews today.',
    reviewTargetModule: 'hr_candidates',
    performanceTitle: 'Hiring Velocity',
    bestMetricLabel: 'Top pipeline:',
    bestMetricUnit: 'AI & Frontend Eng',
    allActionLabel: 'All roles',
    ringsTitle: 'Recruitment Funnel',
    contactsTitle: 'Hiring Managers',
    eventsTitle: 'Campus & Hiring Events',
    newRecordLabel: 'Add Candidate',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'hr_jobs', label: 'Job Openings', viLabel: 'Tin tuyển dụng', iconKey: 'book' },
      { id: 'hr_candidates', label: 'Candidates & Interviews', viLabel: 'Ứng viên & Phỏng vấn', iconKey: 'award' },
      { id: 'hr_onboarding', label: 'Onboarding Proposals', viLabel: 'Đề xuất nhân sự', iconKey: 'chat' },
      { id: 'schedule', label: 'Calendar', viLabel: 'Lịch HR', iconKey: 'calendar' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '91.6',
        headlineTopic: 'Offer acceptance & interview completion rate',
        bars: [
          { id: 'b1', label: 'AI Research', score: 94, maxScore: 100 },
          { id: 'b2', label: 'Frontend', score: 91, maxScore: 100 },
          { id: 'b3', label: 'Backend', score: 86, maxScore: 100 },
          { id: 'b4', label: 'Design', score: 89, maxScore: 100 },
          { id: 'b5', label: 'CS Care', score: 95, maxScore: 100 },
          { id: 'b6', label: 'Finance', score: 78, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '88.4',
        headlineTopic: 'Offer acceptance & interview completion rate',
        bars: [
          { id: 'b1', label: 'AI Research', score: 90, maxScore: 100 },
          { id: 'b2', label: 'Frontend', score: 87, maxScore: 100 },
          { id: 'b3', label: 'Backend', score: 82, maxScore: 100 },
          { id: 'b4', label: 'Design', score: 85, maxScore: 100 },
          { id: 'b5', label: 'CS Care', score: 91, maxScore: 100 },
          { id: 'b6', label: 'Finance', score: 74, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '85.1',
        headlineTopic: 'Offer acceptance & interview completion rate',
        bars: [
          { id: 'b1', label: 'AI Research', score: 86, maxScore: 100 },
          { id: 'b2', label: 'Frontend', score: 84, maxScore: 100 },
          { id: 'b3', label: 'Backend', score: 79, maxScore: 100 },
          { id: 'b4', label: 'Design', score: 81, maxScore: 100 },
          { id: 'b5', label: 'CS Care', score: 88, maxScore: 100 },
          { id: 'b6', label: 'Finance', score: 71, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'Offer Accept', percent: 92 },
        { id: 'r2', label: 'Screen SLA', percent: 88 },
        { id: 'r3', label: 'Tech Pass', percent: 79 },
        { id: 'r4', label: 'Onboarded', percent: 96 },
        { id: 'r5', label: 'Referral Mix', percent: 64 },
        { id: 'r6', label: 'Retention', percent: 97 },
      ],
      November: [
        { id: 'r1', label: 'Offer Accept', percent: 89 },
        { id: 'r2', label: 'Screen SLA', percent: 85 },
        { id: 'r3', label: 'Tech Pass', percent: 75 },
        { id: 'r4', label: 'Onboarded', percent: 94 },
        { id: 'r5', label: 'Referral Mix', percent: 61 },
        { id: 'r6', label: 'Retention', percent: 96 },
      ],
      October: [
        { id: 'r1', label: 'Offer Accept', percent: 86 },
        { id: 'r2', label: 'Screen SLA', percent: 82 },
        { id: 'r3', label: 'Tech Pass', percent: 72 },
        { id: 'r4', label: 'Onboarded', percent: 92 },
        { id: 'r5', label: 'Referral Mix', percent: 58 },
        { id: 'r6', label: 'Retention', percent: 95 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'David Thorne (Hiring)',
        roleTag: 'Research',
        department: 'AI Research & Safety Hiring Lead',
        email: 'david@astraai.io',
        phone: '+1 (415) 890-9912',
        initials: 'DT',
        accentBg: 'bg-indigo-100 text-indigo-700',
      },
      {
        id: 'c2',
        name: 'Maya Lin (Design Lead)',
        roleTag: 'Design',
        department: 'Product & Brand Portfolio Review',
        email: 'maya@astraai.io',
        phone: '+1 (415) 890-7741',
        initials: 'ML',
        accentBg: 'bg-violet-100 text-violet-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '10:00', title: 'Senior React Engineer — Final Round', meta: '10:00 - 11:00 · Phạm Gia Huy', featured: true },
        { id: 's2', timeSlot: '11:30', title: 'AI Prompt Designer — Portfolio', meta: '11:30 - 12:15 · Lê Thảo Vy' },
        { id: 's3', timeSlot: '14:00', title: 'New Hire Orientation Batch', meta: '14:00 - 15:00 · 3 Joiners' },
        { id: 's4', timeSlot: '16:00', title: 'Q1 Headcount Planning Sync', meta: '16:00 - 16:45 · Finance & Eng' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '09:30', title: 'Backend Distributed Eng Screen', meta: '09:30 - 10:15 · Hoàng Minh Quân', featured: true },
        { id: 's6', timeSlot: '14:30', title: 'Offer Calibration Review', meta: '14:30 - 15:15 · Compensation' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'AstraAI Engineering Open House & Tech Talk',
        dateLabel: '04 December 2026',
        timeLabel: '06:00 PM',
        category: 'Recruiting',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'December New Hire Onboarding Cohort',
        dateLabel: '07 December 2026',
        timeLabel: '09:30 AM',
        category: 'Onboarding',
        accentColor: 'bg-emerald-600',
      },
    ],
    initialRecords: [
      {
        id: 'hr-1',
        moduleId: 'candidates',
        code: 'CND-214',
        title: 'Phạm Gia Huy',
        subtitle: 'Senior Frontend Engineer · Score 94/100',
        owner: 'Frontend',
        metricValue: 'Final Round',
        date: 'Today, 10:00',
        status: 'in_progress',
        actionLabel: 'Send Offer',
        completedLabel: 'Offer Sent',
      },
      {
        id: 'hr-2',
        moduleId: 'candidates',
        code: 'CND-219',
        title: 'Lê Thảo Vy',
        subtitle: 'Product Designer · Portfolio shortlisted',
        owner: 'Design',
        metricValue: 'Interview',
        date: 'Today, 11:30',
        status: 'pending',
        actionLabel: 'Advance',
        completedLabel: 'Shortlisted',
      },
      {
        id: 'hr-3',
        moduleId: 'jobs',
        code: 'JOB-088',
        title: 'Staff Distributed Systems Engineer',
        subtitle: '34 applicants · 5 in technical round',
        owner: 'Backend',
        metricValue: '2 Openings',
        date: 'Active',
        status: 'in_progress',
        actionLabel: 'Close Role',
        completedLabel: 'Filled',
      },
      {
        id: 'hr-4',
        moduleId: 'onboarding',
        code: 'ONB-051',
        title: 'Vũ Quốc Khánh — Hardware & Laptop Setup',
        subtitle: 'Joined Customer Care team · IT badge pending',
        owner: 'People Ops',
        metricValue: 'Day 1',
        date: 'Yesterday',
        status: 'completed',
        actionLabel: 'Verify',
        completedLabel: 'Onboarded',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: 'Phạm Gia Huy final interview starts at 10:00 AM', time: '14m ago', unread: true },
      { id: 'n2', title: '6 new applications received for AI Research role', time: '1h ago', unread: true },
      { id: 'n3', title: 'Onboarding checklist completed for Vũ Quốc Khánh', time: '3h ago', unread: false },
    ],
  },

  KH: {
    roleCode: 'KH',
    roleTitle: 'Khách hàng',
    portalLabel: 'Creator Studio',
    greetingSummary: 'You have 3 active AI workflows ready to run and 1 new template update.',
    reviewTargetModule: 'requests',
    performanceTitle: 'Workspace Productivity',
    bestMetricLabel: 'Best workflow:',
    bestMetricUnit: 'Executive Research Brief',
    allActionLabel: 'All workflows',
    ringsTitle: 'Monthly Usage',
    contactsTitle: 'Your Support Advisors',
    eventsTitle: 'Community Events',
    newRecordLabel: 'New AI Project',
    sidebarItems: [
      { id: 'overview', label: 'Dashboard', viLabel: 'Tổng quan', iconKey: 'grid' },
      { id: 'catalog', label: 'Service Catalog', viLabel: 'Danh mục dịch vụ', iconKey: 'award' },
      { id: 'requests', label: 'My Requests', viLabel: 'Yêu cầu của tôi', iconKey: 'list' },
      { id: 'quotes', label: 'Quotes & Orders', viLabel: 'Báo giá & Đơn hàng', iconKey: 'book' },
      { id: 'payments', label: 'Payments', viLabel: 'Thanh toán', iconKey: 'list' },
      { id: 'projects', label: 'Projects & Acceptance', viLabel: 'Dự án & Nghiệm thu', iconKey: 'book' },
      { id: 'documents', label: 'Document Vault', viLabel: 'Kho tài liệu', iconKey: 'award' },
      { id: 'tickets', label: 'Support', viLabel: 'Hỗ trợ', iconKey: 'chat' },
      { id: 'settings', label: 'Settings', viLabel: 'Cài đặt', iconKey: 'settings' },
    ],
    performanceByMonth: {
      December: {
        headlineValue: '95.4',
        headlineTopic: 'Weekly time saved & prompt accuracy score',
        bars: [
          { id: 'b1', label: 'Briefing', score: 95, maxScore: 100 },
          { id: 'b2', label: 'Copywriting', score: 88, maxScore: 100 },
          { id: 'b3', label: 'Code Assist', score: 91, maxScore: 100 },
          { id: 'b4', label: 'Data Audit', score: 79, maxScore: 100 },
          { id: 'b5', label: 'Storyboards', score: 84, maxScore: 100 },
          { id: 'b6', label: 'Vault Sync', score: 93, maxScore: 100 },
        ],
      },
      November: {
        headlineValue: '91.8',
        headlineTopic: 'Weekly time saved & prompt accuracy score',
        bars: [
          { id: 'b1', label: 'Briefing', score: 90, maxScore: 100 },
          { id: 'b2', label: 'Copywriting', score: 84, maxScore: 100 },
          { id: 'b3', label: 'Code Assist', score: 87, maxScore: 100 },
          { id: 'b4', label: 'Data Audit', score: 75, maxScore: 100 },
          { id: 'b5', label: 'Storyboards', score: 80, maxScore: 100 },
          { id: 'b6', label: 'Vault Sync', score: 89, maxScore: 100 },
        ],
      },
      October: {
        headlineValue: '88.2',
        headlineTopic: 'Weekly time saved & prompt accuracy score',
        bars: [
          { id: 'b1', label: 'Briefing', score: 86, maxScore: 100 },
          { id: 'b2', label: 'Copywriting', score: 80, maxScore: 100 },
          { id: 'b3', label: 'Code Assist', score: 83, maxScore: 100 },
          { id: 'b4', label: 'Data Audit', score: 71, maxScore: 100 },
          { id: 'b5', label: 'Storyboards', score: 76, maxScore: 100 },
          { id: 'b6', label: 'Vault Sync', score: 85, maxScore: 100 },
        ],
      },
    },
    ringsByMonth: {
      December: [
        { id: 'r1', label: 'Briefing Runs', percent: 92 },
        { id: 'r2', label: 'Creative Copy', percent: 83 },
        { id: 'r3', label: 'Code Synthesis', percent: 78 },
        { id: 'r4', label: 'Vault Privacy', percent: 100 },
        { id: 'r5', label: 'Team Shares', percent: 96 },
        { id: 'r6', label: 'Quota Left', percent: 89 },
      ],
      November: [
        { id: 'r1', label: 'Briefing Runs', percent: 88 },
        { id: 'r2', label: 'Creative Copy', percent: 79 },
        { id: 'r3', label: 'Code Synthesis', percent: 74 },
        { id: 'r4', label: 'Vault Privacy', percent: 100 },
        { id: 'r5', label: 'Team Shares', percent: 91 },
        { id: 'r6', label: 'Quota Left', percent: 84 },
      ],
      October: [
        { id: 'r1', label: 'Briefing Runs', percent: 83 },
        { id: 'r2', label: 'Creative Copy', percent: 75 },
        { id: 'r3', label: 'Code Synthesis', percent: 70 },
        { id: 'r4', label: 'Vault Privacy', percent: 100 },
        { id: 'r5', label: 'Team Shares', percent: 87 },
        { id: 'r6', label: 'Quota Left', percent: 79 },
      ],
    },
    linkedContacts: [
      {
        id: 'c1',
        name: 'Minh Anh (CS Mentor)',
        roleTag: 'CS',
        department: 'Workspace Onboarding & Prompt Help',
        email: 'minhanh.cs@astraai.io',
        phone: '+84 903 114 552',
        initials: 'MA',
        accentBg: 'bg-indigo-100 text-indigo-700',
      },
      {
        id: 'c2',
        name: 'Đức Anh (Solutions)',
        roleTag: 'KT',
        department: 'API Integration & Security Vault',
        email: 'ducanh.kt@astraai.io',
        phone: '+84 904 712 880',
        initials: 'DA',
        accentBg: 'bg-cyan-100 text-cyan-700',
      },
    ],
    scheduleByDay: {
      Today: [
        { id: 's1', timeSlot: '10:00', title: 'Q4 Launch Narrative Draft', meta: '10:00 - 10:30 · Creative Studio', featured: true },
        { id: 's2', timeSlot: '11:30', title: 'Product Spec Synthesis', meta: '11:30 - 12:15 · Research Brief' },
        { id: 's3', timeSlot: '13:30', title: '1:1 Workflow Clinic', meta: '13:30 - 14:00 · With Minh Anh (CS)' },
        { id: 's4', timeSlot: '15:30', title: 'PII & Secret Sanitizer Pass', meta: '15:30 - 16:00 · Encrypted Vault' },
      ],
      Tomorrow: [
        { id: 's5', timeSlot: '09:30', title: 'Weekly Sprint Roadmap Run', meta: '09:30 - 10:15 · Template Studio', featured: true },
        { id: 's6', timeSlot: '14:00', title: 'Team Storyboard Review', meta: '14:00 - 14:45 · 6 Scenes' },
      ],
    },
    upcomingEvents: [
      {
        id: 'e1',
        title: 'AstraAI Creator Fest — Next-Gen Workflow Showcase',
        dateLabel: '14 December 2026',
        timeLabel: '12:00 PM',
        category: 'Showcase',
        accentColor: 'bg-indigo-600',
      },
      {
        id: 'e2',
        title: 'Live Webinar: Encrypted Canvas & Prompt Libraries',
        dateLabel: '21 December 2026',
        timeLabel: '11:00 AM',
        category: 'Webinar',
        accentColor: 'bg-cyan-600',
      },
    ],
    initialRecords: [
      {
        id: 'kh-1',
        moduleId: 'projects',
        code: 'PRJ-101',
        title: 'Q4 Product Adoption Synthesis',
        subtitle: 'Research brief · Ready to run & export',
        owner: 'Productivity',
        metricValue: '12 sec',
        date: 'Today',
        status: 'pending',
        actionLabel: 'Run Workflow',
        completedLabel: 'Generated',
      },
      {
        id: 'kh-2',
        moduleId: 'templates',
        code: 'TPL-204',
        title: 'Campaign & Launch Narrative',
        subtitle: '3 headline angles + tone presets',
        owner: 'Creative',
        metricValue: '10 sec',
        date: 'Today',
        status: 'in_progress',
        actionLabel: 'Run Template',
        completedLabel: 'Ready',
      },
      {
        id: 'kh-3',
        moduleId: 'billing',
        code: 'PLN-001',
        title: 'Creator Free Plan (50 runs/month)',
        subtitle: 'AES-256 Encrypted Vault included · 44 runs remaining',
        owner: 'Subscription',
        metricValue: '$0 / mo',
        date: 'Active',
        status: 'completed',
        actionLabel: 'Verify Plan',
        completedLabel: 'Active',
      },
      {
        id: 'kh-4',
        moduleId: 'support',
        code: 'SUP-042',
        title: 'Enable Team Template Sharing',
        subtitle: 'Submitted to Customer Care (CS)',
        owner: 'Support',
        metricValue: 'Open',
        date: 'Yesterday',
        status: 'pending',
        actionLabel: 'Mark Done',
        completedLabel: 'Closed',
      },
    ],
    initialNotifications: [
      { id: 'n1', title: 'New Executive Research Brief template added to your studio', time: '10m ago', unread: true },
      { id: 'n2', title: 'Zero-retention encryption verified for your workspace', time: '2h ago', unread: true },
      { id: 'n3', title: 'Creator Fest 2026 seat reservation confirmed', time: '1d ago', unread: false },
    ],
  },
};

export function getRoleDashboardConfig(role: UserRoleCode): RoleDashboardConfig {
  return ROLE_DASHBOARD_CONFIGS[role] ?? ROLE_DASHBOARD_CONFIGS.KH;
}

export function getScheduleDayDateString(
  day: ScheduleDayFilter,
  lang: 'VN' | 'ENG' = 'VN',
  now: Date = new Date(),
): string {
  const target = new Date(now);
  if (day === 'Tomorrow') {
    target.setDate(target.getDate() + 1);
  }
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const yyyy = target.getFullYear();
  if (lang === 'VN') {
    return `${dd}/${mm}/${yyyy}`;
  }
  return target.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getRelativeEventDateLabel(
  offsetDays: number,
  lang: 'VN' | 'ENG' = 'VN',
  now: Date = new Date(),
): string {
  const target = new Date(now);
  target.setDate(target.getDate() + offsetDays);
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const yyyy = target.getFullYear();
  if (lang === 'VN') {
    return `${dd}/${mm}/${yyyy}`;
  }
  return target.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function filterRoleRecords(
  records: RoleRecord[],
  moduleId: string,
  statusFilter: 'all' | RecordStatus,
  searchQuery: string,
): RoleRecord[] {
  const query = searchQuery.trim().toLowerCase();
  return records.filter((item) => {
    const matchesModule = moduleId === 'overview' || item.moduleId === moduleId;
    if (!matchesModule) return false;
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    if (!matchesStatus) return false;
    if (!query) return true;
    return (
      item.title.toLowerCase().includes(query) ||
      item.subtitle.toLowerCase().includes(query) ||
      item.code.toLowerCase().includes(query) ||
      item.owner.toLowerCase().includes(query)
    );
  });
}

export function processRoleRecordAction(
  records: RoleRecord[],
  recordId: string,
  nextRole?: UserRoleCode,
): RoleRecord[] {
  return records.map((record) => {
    if (record.id !== recordId) return record;
    const updatedRole = nextRole ?? record.assignedRole;
    return {
      ...record,
      status: 'completed',
      assignedRole: updatedRole,
      metricValue: nextRole ? `${nextRole} Role` : record.metricValue,
      subtitle: nextRole
        ? `${record.subtitle.split('·')[0].trim()} · Assigned ${nextRole}`
        : record.subtitle,
    };
  });
}

export function addRoleRecord(
  records: RoleRecord[],
  input: {
    moduleId: string;
    title: string;
    subtitle: string;
    metricValue: string;
    actionLabel: string;
    completedLabel: string;
    assignedRole?: UserRoleCode;
  },
): RoleRecord[] {
  const nextIndex = records.length + 101;
  const newRecord: RoleRecord = {
    id: `rec-${Date.now()}-${nextIndex}`,
    moduleId: input.moduleId,
    code: `NEW-${nextIndex}`,
    title: input.title.trim(),
    subtitle: input.subtitle.trim() || 'Created inside workspace dashboard',
    owner: 'You',
    metricValue: input.metricValue.trim() || 'Active',
    date: 'Just now',
    status: 'pending',
    actionLabel: input.actionLabel,
    completedLabel: input.completedLabel,
    assignedRole: input.assignedRole,
  };
  return [newRecord, ...records];
}

export function computeRoleMetricsSummary(records: RoleRecord[]): {
  total: number;
  pending: number;
  completed: number;
  completionRate: number;
} {
  const total = records.length;
  if (total === 0) {
    return { total: 0, pending: 0, completed: 0, completionRate: 100 };
  }
  const completed = records.filter((r) => r.status === 'completed').length;
  const pending = total - completed;
  const completionRate = Math.round((completed / total) * 100);
  return { total, pending, completed, completionRate };
}
