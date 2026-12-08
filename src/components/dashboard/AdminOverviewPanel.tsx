import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { RoleDashboardConfig } from '../../utils/dashboardData';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { DashboardSummaryResponse } from '../../services/workflowService';
import {
  AdminQueueFilter,
  AdminStaffRoleKey,
  buildAdminOverviewModel,
  buildAdminPipelineRows,
  computeSafePercent,
  filterAdminActionQueue,
  filterAdminAuditLogs,
  formatAdminMoneyCompact,
  getAdminWorkspaceDirectory,
} from '../../utils/adminOverviewHelpers';

interface AdminOverviewPanelProps {
  userName: string;
  lang: DashboardLang;
  config: RoleDashboardConfig;
  liveSummary?: DashboardSummaryResponse | null;
  searchQuery: string;
  isLiveDb: boolean;
  usingSampleData: boolean;
  loading: boolean;
  refreshing?: boolean;
  loadError: string | null;
  actionError: string | null;
  onRefreshSummary?: () => void;
  onLoadSamplePreview: () => void;
  onDismissActionError: () => void;
  onNavigateTab: (tabId: string) => void;
}

const ROLE_LABELS: Record<AdminStaffRoleKey, { vn: string; en: string; barColor: string }> = {
  AD: { vn: 'AD · Quản trị hệ thống', en: 'AD · System Admin', barColor: 'bg-[#2E3C96]' },
  KT: { vn: 'KT · Kỹ thuật triển khai', en: 'KT · Engineering', barColor: 'bg-[#4353C9]' },
  CS: { vn: 'CS · Chăm sóc khách hàng', en: 'CS · Customer Care', barColor: 'bg-[#0EA5E9]' },
  ACC: { vn: 'ACC · Kế toán tài chính', en: 'ACC · Accounting', barColor: 'bg-[#16A34A]' },
  HR: { vn: 'HR · Nhân sự tuyển dụng', en: 'HR · Human Resources', barColor: 'bg-[#64748B]' },
};

function formatShortTimestamp(iso: string, lang: DashboardLang): string {
  if (!iso) return lang === 'VN' ? 'Chưa rõ' : 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'VN' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getQueueActionLabel(kind: string, lang: DashboardLang): string {
  const isVn = lang === 'VN';
  if (kind === 'exception') return isVn ? 'Duyệt ngoại lệ' : 'Review';
  if (kind === 'onboarding') return isVn ? 'Duyệt nhân sự' : 'Approve HR';
  if (kind === 'order_assign') return isVn ? 'Giao nhóm KT' : 'Assign KT';
  if (kind === 'change_request') return isVn ? 'Duyệt CR' : 'Review CR';
  return isVn ? 'Xử lý' : 'Open';
}

function getQueueKindLabel(kind: string, lang: DashboardLang): string {
  const isVn = lang === 'VN';
  if (kind === 'exception') return isVn ? 'Ngoại lệ' : 'Exception';
  if (kind === 'onboarding') return isVn ? 'Nhân sự mới' : 'Onboarding';
  if (kind === 'order_assign') return isVn ? 'Giao dự án' : 'Order Assign';
  if (kind === 'change_request') return isVn ? 'Thay đổi (CR)' : 'Change Request';
  return isVn ? 'Hạng mục' : 'Item';
}

export function AdminOverviewPanel({
  userName,
  lang,
  config,
  liveSummary,
  searchQuery,
  isLiveDb,
  usingSampleData,
  loading,
  refreshing = false,
  loadError,
  actionError,
  onRefreshSummary,
  onLoadSamplePreview,
  onDismissActionError,
  onNavigateTab,
}: AdminOverviewPanelProps) {
  const [queueFilter, setQueueFilter] = useState<AdminQueueFilter>('all');
  const isVn = lang === 'VN';
  const firstName = userName.trim().split(' ').slice(-1)[0] || userName;

  const model = buildAdminOverviewModel(liveSummary, isLiveDb, usingSampleData, lang);
  const filteredQueue = filterAdminActionQueue(model.actionQueue, queueFilter, searchQuery);
  const filteredAudits = filterAdminAuditLogs(model.recentAudits, searchQuery);
  const pipelineRows = buildAdminPipelineRows(model, lang);
  const directoryItems = getAdminWorkspaceDirectory(model, lang);

  const revenueDisplay =
    model.finance.verifiedUsdMinor > 0 && model.finance.verifiedVndMinor === 0
      ? formatAdminMoneyCompact(model.finance.verifiedUsdMinor, 'USD')
      : formatAdminMoneyCompact(model.finance.verifiedVndMinor, 'VND');

  const roleKeys: AdminStaffRoleKey[] = ['AD', 'KT', 'CS', 'ACC', 'HR'];
  const maxRoleCount = Math.max(
    1,
    ...roleKeys.map((role) => model.staffBreakdown.byRole[role] ?? 0),
  );

  const primaryApprovalTab =
    model.pendingExceptionsCount > 0
      ? 'exceptions'
      : model.pendingOnboardingCount > 0
        ? 'hr_onboarding'
        : model.pipeline.orders.readyForAssign > 0
          ? 'orders'
          : 'projects';

  return (
    <div data-testid="admin-overview-panel" className="space-y-5">
      {/* Live MongoDB Sync Notice Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {loading || refreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2E3C96]" aria-hidden="true" />
          ) : (
            <Database
              className={`h-3.5 w-3.5 ${
                !model.isDemoPreview ? 'text-[#16A34A]' : 'text-[#D97706]'
              }`}
              aria-hidden="true"
            />
          )}
          <span className="font-semibold text-[#1E2545]">
            {loading
              ? isVn
                ? 'Đang đồng bộ số liệu tổng quan từ MongoDB...'
                : 'Syncing Admin overview from MongoDB...'
              : !model.isDemoPreview
                ? isVn
                  ? 'Dữ liệu vận hành trực tiếp từ MongoDB'
                  : 'Live MongoDB Operations Data'
                : isVn
                  ? 'Chế độ dữ liệu xem thử (Demo Preview)'
                  : 'Demo Preview Mode'}
          </span>
          {loadError && !loading && (
            <span className="text-[#D97706]">— {loadError}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!model.isDemoPreview && onRefreshSummary && (
            <button
              type="button"
              onClick={onRefreshSummary}
              disabled={refreshing || loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#2E3C96] transition-colors hover:bg-[#EEF2FA] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isVn ? 'Làm mới số liệu' : 'Refresh metrics'}</span>
            </button>
          )}
          {isLiveDb && !usingSampleData && model.requestsCount === 0 && model.staffAccountsCount === 0 && !loading && (
            <button
              type="button"
              onClick={onLoadSamplePreview}
              className="cursor-pointer rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#2E3C96] hover:bg-[#EEF2FA]"
            >
              {isVn ? 'Xem thử với dữ liệu mẫu' : 'Load sample preview'}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </span>
          <button
            type="button"
            onClick={onDismissActionError}
            className="cursor-pointer font-semibold whitespace-nowrap text-rose-700 hover:underline"
          >
            {isVn ? 'Đóng' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Executive Command Header */}
      <section
        aria-label={isVn ? 'Trung tâm điều hành Admin' : 'Admin Command Header'}
        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#2E3C96]">
              {config.portalLabel} ({config.roleCode})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {model.isDemoPreview
                ? isVn
                  ? 'Dữ liệu minh họa'
                  : 'Sample Preview'
                : isVn
                  ? 'Toàn hệ thống L&P'
                  : 'L&P System-Wide'}
            </span>
            {model.generatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {isVn ? 'Cập nhật' : 'Updated'} {formatShortTimestamp(model.generatedAt, lang)}
                </span>
              </>
            )}
          </div>
          <h1 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-[#1E2545]">
            {isVn
              ? `Xin chào, ${firstName} — Tổng quan Điều hành Hệ thống`
              : `Welcome, ${firstName} — System Operations Overview`}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            {model.totalPendingAdminActions > 0
              ? isVn
                ? `Hiện có ${model.totalPendingAdminActions} hạng mục đang chờ Admin phê duyệt hoặc phân công, cùng ${model.requestsCount} yêu cầu dịch vụ và ${model.projectsCount} dự án trên toàn hệ thống.`
                : `${model.totalPendingAdminActions} items require Admin approval or assignment across ${model.requestsCount} requests and ${model.projectsCount} projects.`
              : isVn
                ? `Mọi hàng đợi phê duyệt Admin đã xử lý xong. Hệ thống đang quản lý ${model.staffAccountsCount} nhân sự nội bộ, ${model.customersCount} khách hàng và ${model.projectsCount} dự án.`
                : `All Admin approval queues are clear. Managing ${model.staffAccountsCount} active staff, ${model.customersCount} customers, and ${model.projectsCount} projects.`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('users')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#222D75]"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVn ? 'Cấp tài khoản nhân sự' : 'Provision Staff'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab(primaryApprovalTab)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-[#1E2545] transition-colors hover:bg-[#EEF2FA]"
          >
            <span>{isVn ? 'Mở hàng đợi xử lý' : 'Open Action Queue'}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#2E3C96]" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Top 4 Clickable Executive KPI Cards */}
      <section aria-label={isVn ? 'Chỉ số tổng quan hệ thống' : 'System KPI Summary'}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateTab('users')}
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-left transition-colors hover:border-[#4353C9]/50"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {isVn ? 'Nhân sự & Khách hàng' : 'Staff & Customers'}
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-[#2E3C96] opacity-0 transition-opacity group-hover:opacity-100">
                  {isVn ? 'Quản lý →' : 'Manage →'}
                </span>
              </div>
              <p className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1E2545] tabular-nums">
                {model.staffAccountsCount}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  {isVn ? 'nhân sự' : 'staff'}
                </span>
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {model.customersCount} {isVn ? 'khách hàng KH' : 'customers'} ·{' '}
              {isVn ? `MFA ${model.mfaCoveragePct}%` : `${model.mfaCoveragePct}% MFA`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab(primaryApprovalTab)}
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-left transition-colors hover:border-[#4353C9]/50"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {isVn ? 'Chờ Admin phê duyệt' : 'Pending Decisions'}
                </span>
                <span
                  className={`shrink-0 text-[11px] font-semibold ${
                    model.totalPendingAdminActions > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
                  }`}
                >
                  {model.totalPendingAdminActions > 0
                    ? isVn
                      ? 'Cần xử lý'
                      : 'Needs review'
                    : isVn
                      ? 'Đã xử lý hết'
                      : 'All clear'}
                </span>
              </div>
              <p
                className={`font-display mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                  model.totalPendingAdminActions > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'
                }`}
              >
                {model.totalPendingAdminActions}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {model.pendingExceptionsCount} {isVn ? 'ngoại lệ' : 'exceptions'} ·{' '}
              {model.pendingOnboardingCount} {isVn ? 'nhân sự' : 'onboarding'} ·{' '}
              {model.pipeline.orders.readyForAssign} {isVn ? 'giao KT' : 'assign'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-left transition-colors hover:border-[#4353C9]/50"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {isVn ? 'Đơn hàng & Dự án' : 'Orders & Projects'}
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-[#2E3C96] opacity-0 transition-opacity group-hover:opacity-100">
                  {isVn ? 'Điều phối →' : 'Open →'}
                </span>
              </div>
              <p className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1E2545] tabular-nums">
                {model.ordersCount}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  {isVn ? 'đơn' : 'orders'}
                </span>{' '}
                <span className="text-slate-300">/</span> {model.projectsCount}{' '}
                <span className="text-sm font-semibold text-slate-500">
                  {isVn ? 'dự án' : 'projects'}
                </span>
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {model.requestsCount} {isVn ? 'yêu cầu' : 'requests'} ·{' '}
              {model.pipeline.projects.active} {isVn ? 'đang triển khai' : 'active'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('logs')}
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 text-left transition-colors hover:border-[#4353C9]/50"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {isVn ? 'Doanh thu & Bảo mật' : 'Revenue & Vault'}
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-[#2E3C96] opacity-0 transition-opacity group-hover:opacity-100">
                  {isVn ? 'Audit →' : 'Logs →'}
                </span>
              </div>
              <p className="font-display mt-2 truncate text-2xl font-bold tracking-tight text-[#16A34A] tabular-nums">
                {revenueDisplay}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {model.securityAndDocs.documentsSafe}/{model.securityAndDocs.documentsTotal}{' '}
              {isVn ? 'tài liệu SAFE' : 'SAFE docs'} · {model.recentAuditCount}{' '}
              {isVn ? 'audit log' : 'audits'}
            </p>
          </button>
        </div>
      </section>

      {/* Main 2-Column Operational Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.45fr_1fr]">
        {/* Left Column: Action Queue + End-to-End 6-Stage Pipeline */}
        <div className="flex flex-col gap-5">
          {/* Action Queue */}
          <section
            data-testid="admin-action-queue"
            className="rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn ? 'Hàng đợi Cần Admin Xử lý' : 'Admin Action Queue'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isVn
                    ? 'Tổng hợp yêu cầu duyệt ngoại lệ, nhân sự onboarding, đơn chờ giao KT và Change Request.'
                    : 'Pending exception approvals, HR onboarding, funded order assignments, and change requests.'}
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#F4F6FB] p-1">
                {(
                  [
                    { id: 'all', label: isVn ? 'Tất cả' : 'All' },
                    { id: 'approvals', label: isVn ? 'Phê duyệt' : 'Approvals' },
                    { id: 'pipeline', label: isVn ? 'Điều phối' : 'Delivery' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueFilter(tab.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                      queueFilter === tab.id
                        ? 'bg-white text-[#1E2545] shadow-xs'
                        : 'text-slate-600 hover:text-[#1E2545]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredQueue.length === 0 ? (
              <div className="mt-4 border-t border-slate-100 py-8 text-center">
                <ShieldCheck className="mx-auto h-7 w-7 text-[#16A34A]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#1E2545]">
                  {searchQuery.trim()
                    ? isVn
                      ? `Không có hạng mục chờ khớp với "${searchQuery.trim()}".`
                      : `No pending items matching "${searchQuery.trim()}".`
                    : isVn
                      ? 'Hiện không có hạng mục tồn đọng cần Admin phê duyệt.'
                      : 'No pending approvals or assignments right now.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {isVn
                    ? 'Bạn có thể kiểm tra chi tiết đơn hàng, dự án hoặc nhật ký hệ thống bên dưới.'
                    : 'Inspect orders, projects, or audit logs using the directory below.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('orders')}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-1.5 text-xs font-semibold text-[#2E3C96] hover:bg-[#EEF2FA]"
                  >
                    {isVn ? 'Xem Đơn & Giao KT' : 'Inspect Orders'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('logs')}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {isVn ? 'Xem Nhật ký Audit' : 'View Audit Logs'}
                  </button>
                </div>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {filteredQueue.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#2E3C96]">
                          {getQueueKindLabel(item.kind, lang)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] font-semibold text-slate-700">
                          {item.code}
                        </span>
                        {item.createdAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatShortTimestamp(item.createdAt, lang)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm font-semibold text-[#1E2545]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigateTab(item.targetTab)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-xl border border-[#2E3C96]/20 bg-[#F4F6FC] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-[#2E3C96] transition-colors hover:bg-[#E7ECFA] sm:self-center"
                    >
                      <span>{getQueueActionLabel(item.kind, lang)}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 6-Stage End-to-End Business & Security Pipeline Table */}
          <section
            data-testid="admin-pipeline-table"
            className="rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn
                    ? 'Toàn cảnh Quy trình Vận hành (6 Giai đoạn)'
                    : 'End-to-End Operations Pipeline (6 Stages)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isVn
                    ? 'Theo dõi khối lượng công việc thực tế từ tiếp nhận yêu cầu đến bảo mật tài liệu và kiểm toán.'
                    : 'Live workload across intake, quotes, funding gate, delivery, document security, and governance.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('policies')}
                className="shrink-0 cursor-pointer self-start text-xs font-semibold whitespace-nowrap text-[#2E3C96] underline underline-offset-4 hover:text-[#1E2545]"
              >
                {isVn ? 'Cấu hình Policy & DV' : 'Policies & Catalog'}
              </button>
            </div>

            {/* Mobile stacked view (< 640px) avoids cramped horizontal table clipping */}
            <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100 sm:hidden">
              {pipelineRows.map((row) => (
                <li key={row.id} className="py-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-semibold text-[#1E2545]">
                      <span className="mr-1.5 font-mono text-[11px] text-[#4353C9]">
                        {row.stageNumber}.
                      </span>
                      {row.title}
                    </div>
                    <span className="shrink-0 font-bold text-[#1E2545] tabular-nums">
                      {row.totalCount}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 tabular-nums">{row.breakdownText}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">{row.ownerRole}</span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(row.targetTab)}
                      className="cursor-pointer font-semibold whitespace-nowrap text-[#2E3C96] hover:underline"
                    >
                      {row.actionLabel} →
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop & Tablet table (>= 640px) */}
            <div className="mt-4 hidden overflow-x-auto border-t border-slate-100 sm:block">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">{isVn ? 'Giai đoạn' : 'Stage'}</th>
                    <th className="py-2.5 pr-3 whitespace-nowrap">{isVn ? 'Vai trò' : 'Roles'}</th>
                    <th className="py-2.5 pr-3 text-right whitespace-nowrap">
                      {isVn ? 'Tổng số' : 'Total'}
                    </th>
                    <th className="py-2.5 pr-3">{isVn ? 'Chi tiết trạng thái' : 'Status Breakdown'}</th>
                    <th className="py-2.5 text-right whitespace-nowrap">
                      {isVn ? 'Thao tác' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pipelineRows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-[#F8FAFF]">
                      <td className="py-3 pr-3 font-semibold text-[#1E2545]">
                        <span className="mr-1.5 font-mono text-[11px] text-[#4353C9]">
                          {row.stageNumber}.
                        </span>
                        {row.title}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap text-slate-500">
                        {row.ownerRole}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold text-[#1E2545] tabular-nums">
                        {row.totalCount}
                      </td>
                      <td className="py-3 pr-3 text-slate-600 tabular-nums">
                        {row.breakdownText}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigateTab(row.targetTab)}
                          className="cursor-pointer font-semibold whitespace-nowrap text-[#2E3C96] hover:underline"
                        >
                          {row.actionLabel} →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Staff & Security Posture + Recent Audit Activity */}
        <div className="flex flex-col gap-5">
          {/* Staff & Security Posture */}
          <section
            data-testid="admin-staff-security"
            className="rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn ? 'Cơ cấu Nhân sự & Bảo mật' : 'Staff & Security Posture'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {model.staffAccountsCount} {isVn ? 'đang hoạt động' : 'active'} ·{' '}
                  {model.staffBreakdown.disabled} {isVn ? 'tạm khóa' : 'disabled'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="cursor-pointer text-xs font-semibold whitespace-nowrap text-[#2E3C96] underline underline-offset-4 hover:text-[#1E2545]"
              >
                {isVn ? 'Phân quyền' : 'Manage roles'}
              </button>
            </div>

            {/* Role distribution bars */}
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              {roleKeys.map((roleKey) => {
                const count = model.staffBreakdown.byRole[roleKey] ?? 0;
                const widthPct = computeSafePercent(count, maxRoleCount);
                const meta = ROLE_LABELS[roleKey];
                return (
                  <div key={roleKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {isVn ? meta.vn : meta.en}
                      </span>
                      <span className="font-bold text-[#1E2545] tabular-nums">{count}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2FA]">
                      <div
                        style={{ width: `${count > 0 ? Math.max(8, widthPct) : 0}%` }}
                        className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Security Indicators List */}
            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">
                  {isVn ? 'Xác thực 2 bước (TOTP MFA)' : 'TOTP MFA Enabled'}
                </span>
                <span className="font-semibold text-[#1E2545] tabular-nums">
                  {model.staffBreakdown.mfaEnabled}/{model.staffAccountsCount} ({model.mfaCoveragePct}%)
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">
                  {isVn ? 'Nhân sự đã tự đổi MK cá nhân' : 'Self-Changed Passwords'}
                </span>
                <span className="font-semibold text-[#1E2545] tabular-nums">
                  {model.staffBreakdown.passwordSelfChanged}/{model.staffAccountsCount} (
                  {model.selfChangedPwdPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">
                  {isVn ? 'Chứng từ chờ Kế toán đối soát' : 'Receipts Awaiting Verification'}
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    model.finance.awaitingVerificationCount > 0
                      ? 'text-[#D97706]'
                      : 'text-[#16A34A]'
                  }`}
                >
                  {model.finance.awaitingVerificationCount}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">
                  {isVn ? 'Hoàn tiền / Outbox chờ xử lý' : 'Pending Refunds / Outbox'}
                </span>
                <span className="font-semibold text-[#1E2545] tabular-nums">
                  {model.finance.pendingRefundsCount} / {model.securityAndDocs.outboxPendingCount}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="cursor-pointer rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#2E3C96] hover:bg-[#EEF2FA]"
              >
                {isVn ? 'Cài đặt bảo mật & MFA' : 'Security & MFA Settings'}
              </button>
            </div>
          </section>

          {/* Recent Audit Activity */}
          <section
            data-testid="admin-recent-audits"
            className="rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn ? 'Nhật ký Kiểm toán Gần đây' : 'Recent Audit Activity'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {isVn
                    ? `Tổng ${model.recentAuditCount} bản ghi kiểm toán hệ thống`
                    : `${model.recentAuditCount} total audit trail entries`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('logs')}
                className="cursor-pointer text-xs font-semibold whitespace-nowrap text-[#2E3C96] underline underline-offset-4 hover:text-[#1E2545]"
              >
                {isVn ? 'Xem tất cả' : 'View all'}
              </button>
            </div>

            {filteredAudits.length === 0 ? (
              <div className="mt-4 border-t border-slate-100 py-6 text-center text-xs text-slate-500">
                {searchQuery.trim()
                  ? isVn
                    ? `Không tìm thấy nhật ký khớp "${searchQuery.trim()}".`
                    : `No audit logs matching "${searchQuery.trim()}".`
                  : isVn
                    ? 'Chưa có nhật ký kiểm toán nào được ghi nhận.'
                    : 'No audit log entries recorded yet.'}
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {filteredAudits.map((log, idx) => {
                  const isDenied =
                    log.result.toUpperCase().includes('DENY') ||
                    log.result.toUpperCase().includes('FAIL');
                  return (
                    <li key={log.auditId || `${log.action}-${idx}`} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[11px] font-semibold text-[#1E2545]">
                          {log.action}
                        </span>
                        <span
                          className={`shrink-0 text-[11px] font-semibold ${
                            isDenied ? 'text-[#DC2626]' : 'text-[#16A34A]'
                          }`}
                        >
                          {log.result}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums">
                        {log.actorRole} · {log.actorId} · {log.resourceType}
                        {log.resourceId ? ` (${log.resourceId})` : ''}
                        {log.occurredAt ? ` · ${formatShortTimestamp(log.occurredAt, lang)}` : ''}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Bottom Full-Width Strip: Admin Workspace Directory (8 Modules, Flat Single-Elevation Grid) */}
      <section data-testid="admin-workspace-directory" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <div>
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Bản đồ Phân hệ Quản trị (Admin)' : 'Admin Workspace Directory'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isVn
                ? 'Chọn nhanh bất kỳ phân hệ nào để kiểm tra chi tiết hoặc thực hiện phê duyệt.'
                : 'Jump directly to any Admin management module.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {directoryItems.map((mod) => (
            <button
              key={mod.tabId}
              type="button"
              onClick={() => onNavigateTab(mod.tabId)}
              className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition-colors hover:border-[#4353C9]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-[#1E2545] group-hover:text-[#2E3C96]">
                    {mod.title}
                  </span>
                  {mod.attentionCount > 0 && (
                    <span className="shrink-0 text-xs font-bold text-[#D97706] tabular-nums">
                      {mod.attentionCount} {isVn ? 'chờ' : 'pending'}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {mod.description}
                </p>
              </div>
              <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-slate-500 tabular-nums">
                <span className="truncate">{mod.summaryText}</span>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[#2E3C96] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
