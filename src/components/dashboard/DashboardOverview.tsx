import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Database,
  Loader2,
  Mail,
  MoreVertical,
  Phone,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  DASHBOARD_MONTHS,
  DashboardMonth,
  RoleDashboardConfig,
  RoleRecord,
  ScheduleDayFilter,
  ScheduleSlot,
  UpcomingEventItem,
  getRelativeEventDateLabel,
} from '../../utils/dashboardData';
import {
  DashboardLang,
  computeOverviewKpis,
  computeRealOverviewKpis,
  formatDynamicScheduleDateLabel,
  getDashboardMonthLabel,
  getRingHealthLabel,
  getScheduleDayLabel,
} from '../../utils/dashboardLocale';
import type { DashboardSummaryResponse } from '../../services/workflowService';
import { AdminOverviewPanel } from './AdminOverviewPanel';

interface DashboardOverviewProps {
  userName: string;
  lang: DashboardLang;
  config: RoleDashboardConfig;
  records: RoleRecord[];
  liveSummary?: DashboardSummaryResponse | null;
  searchQuery: string;
  isLiveDb: boolean;
  usingSampleData: boolean;
  loading: boolean;
  refreshingSummary?: boolean;
  loadError: string | null;
  actionError: string | null;
  completedScheduleIds: string[];
  onRefreshSummary?: () => void;
  onToggleScheduleSlot: (slotId: string) => void;
  onLoadSamplePreview: () => void;
  onDismissActionError: () => void;
  onNavigateTab: (tabId: string) => void;
  onQuickProcessRecord: (recordId: string) => void;
}

function SystemOverviewGraphic({
  lang,
  headlineValue,
  roleCode,
}: {
  lang: DashboardLang;
  headlineValue: string;
  roleCode: RoleDashboardConfig['roleCode'];
}) {
  const isVn = lang === 'VN';
  const centerTitle =
    roleCode === 'AD'
      ? isVn
        ? 'Trung tâm Quản trị'
        : 'Admin Core'
      : isVn
        ? 'Không gian Điều hành'
        : 'Workspace Core';
  const leftNodeLabel = isVn ? 'Phân quyền' : 'RBAC Auth';
  const rightNodeLabel = isVn ? 'Mã hóa AES' : 'AES Vault';
  const metricLabel = isVn ? 'Độ ổn định' : 'Uptime SLA';
  const displayValue =
    roleCode === 'AD' || roleCode === 'KT' || roleCode === 'CS' || roleCode === 'HR' || roleCode === 'KH'
      ? `${headlineValue}%`
      : headlineValue;

  return (
    <svg
      viewBox="0 0 280 154"
      className="h-32 w-56 shrink-0 sm:h-36 sm:w-64"
      fill="none"
      role="img"
      aria-label={isVn ? 'Sơ đồ trạng thái vận hành hệ thống' : 'System operations overview graphic'}
    >
      {/* Clean flat architectural frame */}
      <rect x="8" y="8" width="264" height="138" rx="16" fill="#F8FAFF" stroke="#DCE3F5" />

      {/* Subtle structural grid lines */}
      <path d="M24 44H256M24 114H256" stroke="#E8EDF9" strokeDasharray="3 3" />

      {/* Connecting bus lines */}
      <path d="M80 78H96M184 78H200" stroke="#9AA7E8" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="88" cy="78" r="2.5" fill="#4353C9" />
      <circle cx="192" cy="78" r="2.5" fill="#4353C9" />

      {/* Left satellite node */}
      <rect x="16" y="56" width="64" height="44" rx="10" fill="#FFFFFF" stroke="#D2DCF4" />
      <rect x="34" y="65" width="28" height="5.5" rx="2.75" fill="#4353C9" fillOpacity="0.85" />
      <text
        x="48"
        y="87"
        textAnchor="middle"
        fill="#334155"
        fontSize="8"
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {leftNodeLabel}
      </text>

      {/* Center hub card */}
      <rect x="96" y="42" width="88" height="72" rx="12" fill="#29368F" />
      <text
        x="140"
        y="61"
        textAnchor="middle"
        fill="#CBD5FF"
        fontSize="8"
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {centerTitle}
      </text>
      <text
        x="140"
        y="84"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="17"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {displayValue}
      </text>
      <text
        x="140"
        y="101"
        textAnchor="middle"
        fill="#A5F3FC"
        fontSize="8"
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {metricLabel}
      </text>

      {/* Right satellite node */}
      <rect x="200" y="56" width="64" height="44" rx="10" fill="#FFFFFF" stroke="#D2DCF4" />
      <rect x="218" y="65" width="28" height="5.5" rx="2.75" fill="#0EA5E9" fillOpacity="0.8" />
      <text
        x="232"
        y="87"
        textAnchor="middle"
        fill="#334155"
        fontSize="8"
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {rightNodeLabel}
      </text>

      {/* Bottom caption */}
      <text
        x="140"
        y="134"
        textAnchor="middle"
        fill="#64748B"
        fontSize="8.5"
        fontWeight="500"
        fontFamily="DM Sans, sans-serif"
      >
        {isVn ? 'Đồng bộ thời gian thực · An toàn đa vai trò' : 'Real-time sync · Multi-role guard'}
      </text>
    </svg>
  );
}

function CircularProgressRing({
  percent,
  lang,
}: {
  percent: number;
  lang: DashboardLang;
}) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 95 ? '#16A34A' : clamped >= 80 ? '#4353C9' : '#D97706';
  const healthLabel = getRingHealthLabel(clamped, lang);
  const healthColor =
    clamped >= 95 ? 'text-emerald-700' : clamped >= 80 ? 'text-[#39489A]' : 'text-amber-700';

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-[68px] w-[68px] items-center justify-center">
        <svg viewBox="0 0 68 68" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="34" cy="34" r={radius} fill="none" stroke="#E5E9F6" strokeWidth="6.5" />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <span className="font-display absolute text-sm font-bold text-[#1E2545] tabular-nums">
          {clamped}%
        </span>
      </div>
      <span className={`mt-1 text-[11px] font-semibold ${healthColor}`}>{healthLabel}</span>
    </div>
  );
}

export function DashboardOverview({
  userName,
  lang,
  config,
  records,
  liveSummary,
  searchQuery,
  isLiveDb,
  usingSampleData,
  loading,
  refreshingSummary = false,
  loadError,
  actionError,
  completedScheduleIds,
  onRefreshSummary,
  onToggleScheduleSlot,
  onLoadSamplePreview,
  onDismissActionError,
  onNavigateTab,
  onQuickProcessRecord,
}: DashboardOverviewProps) {
  const [perfMonth, setPerfMonth] = useState<DashboardMonth>('December');
  const [ringMonth, setRingMonth] = useState<DashboardMonth>('December');
  const [scheduleDay, setScheduleDay] = useState<ScheduleDayFilter>('Today');
  const [selectedBarId, setSelectedBarId] = useState<string | null>(null);
  const [activeEventModal, setActiveEventModal] = useState<UpcomingEventItem | null>(null);

  if (config.roleCode === 'AD') {
    return (
      <AdminOverviewPanel
        userName={userName}
        lang={lang}
        config={config}
        liveSummary={liveSummary}
        searchQuery={searchQuery}
        isLiveDb={isLiveDb}
        usingSampleData={usingSampleData}
        loading={loading}
        refreshing={refreshingSummary}
        loadError={loadError}
        actionError={actionError}
        onRefreshSummary={onRefreshSummary}
        onLoadSamplePreview={onLoadSamplePreview}
        onDismissActionError={onDismissActionError}
        onNavigateTab={onNavigateTab}
      />
    );
  }

  const isVn = lang === 'VN';
  const firstName = userName.trim().split(' ')[0] || userName;
  const pendingRecords = records.filter((r) => r.status !== 'completed');
  const perfData = config.performanceByMonth[perfMonth];
  const ringData = config.ringsByMonth[ringMonth];
  const scheduleSlots = config.scheduleByDay[scheduleDay];
  const hasLiveKpis = Boolean(isLiveDb && !usingSampleData && liveSummary?.kpis);
  const kpiCards = hasLiveKpis
    ? computeRealOverviewKpis(config.roleCode, liveSummary!.kpis, lang)
    : computeOverviewKpis(config, records, lang);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredContacts = normalizedQuery
    ? config.linkedContacts.filter(
        (c) =>
          c.name.toLowerCase().includes(normalizedQuery) ||
          c.department.toLowerCase().includes(normalizedQuery),
      )
    : config.linkedContacts;

  const filteredEvents = normalizedQuery
    ? config.upcomingEvents.filter(
        (e) =>
          e.title.toLowerCase().includes(normalizedQuery) ||
          e.category.toLowerCase().includes(normalizedQuery),
      )
    : config.upcomingEvents;

  const selectedBar = selectedBarId
    ? perfData.bars.find((b) => b.id === selectedBarId) ?? null
    : null;

  const toggleScheduleDone = (slot: ScheduleSlot) => {
    if (usingSampleData || !isLiveDb) return;
    onToggleScheduleSlot(slot.id);
  };

  return (
    <div className="space-y-5">
      {/* Live vs Demo State Notice Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs shadow-[0_2px_8px_rgba(15,23,42,0.02)]">
        <div className="flex items-center gap-2">
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2E3C96]" aria-hidden="true" />
          ) : (
            <Database
              className={`h-3.5 w-3.5 ${
                isLiveDb && !usingSampleData ? 'text-emerald-600' : 'text-amber-600'
              }`}
              aria-hidden="true"
            />
          )}
          <span className="font-semibold text-[#1E2545]">
            {loading
              ? isVn
                ? 'Đang đồng bộ dữ liệu từ MongoDB...'
                : 'Syncing live workspace from MongoDB...'
              : isLiveDb && !usingSampleData
                ? isVn
                  ? 'Dữ liệu thực từ MongoDB'
                  : 'Live MongoDB Workspace'
                : isVn
                  ? 'Chế độ dữ liệu mẫu (Demo Preview)'
                  : 'Demo Preview Data'}
          </span>
          {loadError && !loading && (
            <span className="text-amber-700">— {loadError}</span>
          )}
        </div>
        {isLiveDb && !usingSampleData && records.length === 0 && !loading && (
          <button
            type="button"
            onClick={onLoadSamplePreview}
            className="cursor-pointer rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1 text-[11px] font-semibold text-[#2E3C96] hover:bg-[#EEF2FA]"
          >
            {isVn ? 'Tải dữ liệu mẫu xem thử' : 'Load sample preview'}
          </button>
        )}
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
            className="cursor-pointer font-semibold text-rose-700 hover:underline"
          >
            {isVn ? 'Đóng' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Strip */}
      <section aria-label={isVn ? 'Chỉ số tóm tắt' : 'Key metrics summary'} className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-[#1E2545]">
            {isVn ? 'Chỉ số điều hành tổng quan' : 'Executive KPI Summary'}
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
              hasLiveKpis
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {hasLiveKpis
              ? isVn
                ? 'MongoDB Live'
                : 'MongoDB Live'
              : isVn
                ? 'Dữ liệu mô phỏng tham khảo'
                : 'Demo Preview'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {kpiCards.map((kpi) => {
            const accentBar =
              kpi.tone === 'emerald'
                ? 'text-emerald-700'
                : kpi.tone === 'rose'
                  ? 'text-rose-700'
                  : kpi.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-[#39489A]';
            return (
              <div
                key={kpi.id}
                className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"
              >
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className={`font-display mt-1 text-2xl font-bold tracking-tight tabular-nums ${accentBar}`}>
                  {kpi.value}
                </p>
                <p className="mt-1 text-[11px] font-medium text-slate-500">{kpi.helper}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.68fr_1fr]">
        {/* Center-Left Main Column */}
        <div className="flex flex-col gap-5">
          {/* Greeting & Modern Architecture Summary Card */}
          <section
            aria-label={isVn ? 'Tóm tắt không gian làm việc' : 'Workspace summary'}
            className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:flex-row sm:items-center"
          >
            <div className="max-w-md">
              <p className="text-xs font-semibold text-[#4353C9]">
                {config.portalLabel} · {config.roleTitle}
              </p>
              <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#1E2545]">
                {isVn ? `Xin chào, ${firstName}!` : `Hello, ${firstName}!`}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {pendingRecords.length > 0
                  ? isVn
                    ? `Hiện có ${pendingRecords.length} hạng mục ${config.roleTitle} đang chờ xử lý hôm nay.`
                    : config.greetingSummary
                  : isVn
                    ? `Tuyệt vời! Toàn bộ hạng mục ${config.roleTitle} hôm nay đã được xử lý xong.`
                    : `All ${config.roleTitle} action items are caught up for today!`}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateTab(config.reviewTargetModule)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#222D75]"
                >
                  <span>{isVn ? 'Xem & xử lý ngay' : 'Review queue'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {pendingRecords[0] && (
                  <button
                    type="button"
                    disabled={usingSampleData || !isLiveDb}
                    onClick={() => onQuickProcessRecord(pendingRecords[0].id)}
                    title={
                      usingSampleData || !isLiveDb
                        ? isVn
                          ? 'Chế độ xem thử (Chỉ đọc) — không thể ghi vào DB thực'
                          : 'Demo preview is read-only'
                        : undefined
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#3B499B]/25 bg-[#F4F6FC] px-3.5 py-2 text-xs font-semibold text-[#2E3C96] transition-colors hover:bg-[#E7ECFA] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {pendingRecords[0].actionLabel}: {pendingRecords[0].code}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <SystemOverviewGraphic
              lang={lang}
              headlineValue={perfData.headlineValue}
              roleCode={config.roleCode}
            />
          </section>

          {/* Middle Row: Modernized Performance Bar Chart + 6 Progress Rings */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.24fr_0.96fr]">
            {/* Performance Bar Chart Card */}
            <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-[#1E2545]">
                      {config.performanceTitle}
                    </h2>
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      {isVn ? 'Dữ liệu mô phỏng tham khảo' : 'Demo Preview'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{config.bestMetricLabel}</p>
                </div>
                <div className="relative">
                  <select
                    aria-label={isVn ? 'Chọn tháng hiệu năng' : 'Select performance month'}
                    value={perfMonth}
                    onChange={(e) => setPerfMonth(e.target.value as DashboardMonth)}
                    className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-[#F4F6FB] py-1.5 pr-7 pl-3 text-xs font-semibold text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                  >
                    {DASHBOARD_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {getDashboardMonthLabel(m, lang)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2.5 border-b border-slate-100 pb-4">
                <div className="flex min-w-0 items-baseline gap-2">
                  <span className="font-display shrink-0 text-[28px] leading-none font-bold text-[#1E2545] tabular-nums">
                    {selectedBar
                      ? `${selectedBar.score}%`
                      : config.roleCode === 'ACC'
                        ? perfData.headlineValue
                        : `${perfData.headlineValue}%`}
                  </span>
                  <span className="line-clamp-2 text-[11px] leading-snug text-slate-500">
                    {selectedBar
                      ? `${selectedBar.label} · ${getDashboardMonthLabel(perfMonth, lang)}`
                      : perfData.headlineTopic}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(config.reviewTargetModule)}
                  className="shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#2E3C96] transition-colors hover:bg-[#F4F6FB]"
                >
                  {config.allActionLabel}
                </button>
              </div>

              {/* Clean Proportional 6-Column Vertical Bar Chart with Reference Track */}
              <div className="relative mt-5 flex-1 pt-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-7 bottom-9 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-slate-200/80" />
                  <div className="border-t border-dashed border-slate-200/80" />
                  <div className="border-t border-slate-200" />
                </div>

                <div className="relative grid grid-cols-6 items-end gap-2">
                  {perfData.bars.map((bar) => {
                    const isSelected = selectedBarId === bar.id;
                    const fillPct = Math.round((bar.score / bar.maxScore) * 100);
                    return (
                      <button
                        key={bar.id}
                        type="button"
                        onClick={() => setSelectedBarId((prev) => (prev === bar.id ? null : bar.id))}
                        className="group flex cursor-pointer flex-col items-center focus-visible:outline-2 focus-visible:outline-[#4353C9]"
                        aria-label={`${bar.label}: ${bar.score}%`}
                      >
                        <span
                          className={`mb-1.5 text-[11px] font-bold tabular-nums transition-colors ${
                            isSelected
                              ? 'text-[#29368F]'
                              : 'text-slate-600 group-hover:text-[#29368F]'
                          }`}
                        >
                          {bar.score}
                        </span>
                        <div
                          className={`relative flex h-32 w-7 items-end overflow-hidden rounded-lg bg-[#EEF2FA] transition-transform duration-150 group-hover:-translate-y-0.5 sm:w-8 ${
                            isSelected ? 'ring-2 ring-[#29368F] ring-offset-2' : ''
                          }`}
                        >
                          <div
                            style={{ height: `${fillPct}%` }}
                            className={`w-full rounded-t-md transition-all duration-500 ease-out ${
                              isSelected
                                ? 'bg-[#253288]'
                                : 'bg-[#4E5FD4] group-hover:bg-[#3A48B8]'
                            }`}
                          />
                        </div>
                        <span className="mt-2 line-clamp-2 min-h-[28px] text-center text-[11px] leading-tight font-medium text-slate-600">
                          {bar.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 6 Health Donut Rings Card */}
            <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#1E2545]">
                    {config.ringsTitle}
                  </h2>
                  <span className="mt-0.5 inline-block rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {isVn ? 'Dữ liệu mô phỏng tham khảo' : 'Demo Preview'}
                  </span>
                </div>
                <div className="relative">
                  <select
                    aria-label={isVn ? 'Chọn tháng chỉ số' : 'Select metrics month'}
                    value={ringMonth}
                    onChange={(e) => setRingMonth(e.target.value as DashboardMonth)}
                    className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-[#F4F6FB] py-1.5 pr-7 pl-3 text-xs font-semibold text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                  >
                    {DASHBOARD_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {getDashboardMonthLabel(m, lang)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mt-5 grid flex-1 grid-cols-2 gap-x-4 gap-y-4">
                {ringData.map((ring) => (
                  <div key={ring.id} className="flex flex-col items-center text-center">
                    <CircularProgressRing percent={ring.percent} lang={lang} />
                    <span className="mt-1 text-xs font-medium text-slate-700">{ring.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Bottom Left: Department Leads / Contacts */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {config.contactsTitle}
                </h2>
                <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  {isVn ? 'Dữ liệu mô phỏng tham khảo' : 'Demo Preview'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab(config.reviewTargetModule)}
                className="cursor-pointer text-xs font-semibold text-[#39489A] underline underline-offset-4 hover:text-[#253288]"
              >
                {isVn ? 'Xem tất cả' : 'See all'}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {filteredContacts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {isVn
                    ? `Không tìm thấy đầu mối phù hợp với "${searchQuery}".`
                    : `No contacts matching "${searchQuery}".`}
                </p>
              ) : (
                filteredContacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F9FAFD] px-4 py-3 transition-colors hover:border-[#4353C9]/40"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${contact.accentBg}`}
                      >
                        {contact.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1E2545]">
                          {contact.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">{contact.department}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={`mailto:${contact.email}`}
                        aria-label={isVn ? `Gửi thư cho ${contact.name}` : `Email ${contact.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-white hover:text-[#2E3C96]"
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <a
                        href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                        aria-label={isVn ? `Gọi cho ${contact.name}` : `Call ${contact.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-white hover:text-[#2E3C96]"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Calendar Timeline + Upcoming Events */}
        <div className="flex flex-col gap-5">
          {/* Calendar Timeline Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-[#1E2545]">
                    {isVn ? 'Lịch vận hành' : 'Schedule'}
                  </h2>
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {isLiveDb && !usingSampleData
                      ? isVn
                        ? 'Lịch mẫu · Trạng thái lưu MongoDB'
                        : 'Demo Schedule · Synced Status'
                      : isVn
                        ? 'Dữ liệu mô phỏng tham khảo'
                        : 'Demo Preview'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {scheduleSlots.length} {isVn ? 'đầu việc' : 'items'} ·{' '}
                  {formatDynamicScheduleDateLabel(scheduleDay, lang)}
                </p>
              </div>
              <div className="relative">
                <select
                  aria-label={isVn ? 'Lọc ngày lịch làm việc' : 'Filter calendar day'}
                  value={scheduleDay}
                  onChange={(e) => setScheduleDay(e.target.value as ScheduleDayFilter)}
                  className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-[#F4F6FB] py-1.5 pr-7 pl-3 text-xs font-semibold text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                >
                  <option value="Today">{getScheduleDayLabel('Today', lang)}</option>
                  <option value="Tomorrow">{getScheduleDayLabel('Tomorrow', lang)}</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {scheduleSlots.map((slot, idx) => {
                const isDone = completedScheduleIds.includes(slot.id);
                return (
                  <div key={slot.id}>
                    {idx === 1 && (
                      <div aria-hidden="true" className="my-3 flex items-center gap-2 pl-12">
                        <span className="h-2 w-2 rounded-full bg-[#39489A]" />
                        <span className="h-px flex-1 border-t border-dashed border-[#39489A]/40" />
                      </div>
                    )}
                    <div className="flex items-stretch gap-3">
                      <span className="w-11 shrink-0 pt-3 text-right text-[11px] font-semibold text-slate-400 tabular-nums">
                        {slot.timeSlot}
                      </span>
                      <button
                        type="button"
                        disabled={usingSampleData || !isLiveDb}
                        onClick={() => toggleScheduleDone(slot)}
                        className={`flex flex-1 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-75 ${
                          slot.featured && !isDone
                            ? 'bg-[#2E3C96] text-white'
                            : isDone
                              ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'bg-[#F3F5FB] text-[#1E2545] hover:bg-[#E8ECF8]'
                        }`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            slot.featured && !isDone
                              ? 'bg-white text-[#2E3C96]'
                              : isDone
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white text-[#39489A]'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Calendar className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-xs font-semibold ${
                              isDone ? 'line-through opacity-80' : ''
                            }`}
                          >
                            {slot.title}
                          </span>
                          <span
                            className={`mt-0.5 block truncate text-[11px] tabular-nums ${
                              slot.featured && !isDone ? 'text-indigo-100' : 'text-slate-500'
                            }`}
                          >
                            {isDone ? (isVn ? 'Đã đánh dấu hoàn thành' : 'Completed') : slot.meta}
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Upcoming Events Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {config.eventsTitle}
                </h2>
                <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  {isVn ? 'Dữ liệu mô phỏng tham khảo' : 'Demo Preview'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('schedule')}
                className="cursor-pointer text-xs font-semibold text-[#39489A] underline underline-offset-4 hover:text-[#253288]"
              >
                {isVn ? 'Xem tất cả' : 'See all'}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {filteredEvents.map((eventItem, idx) => {
                const dynamicDate = getRelativeEventDateLabel((idx + 1) * 3, lang);
                return (
                <div
                  key={eventItem.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-[#F9FAFD] p-3 transition-colors hover:border-[#4353C9]/40"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${eventItem.accentColor}`}
                  >
                    {idx % 2 === 0 ? (
                      <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <Server className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-semibold text-[#1E2545]">
                      {eventItem.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      {dynamicDate} · {eventItem.timeLabel} · {eventItem.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveEventModal({ ...eventItem, dateLabel: dynamicDate })}
                    aria-label={isVn ? `Xem chi tiết ${eventItem.title}` : `Inspect ${eventItem.title}`}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-[#1E2545]"
                  >
                    <MoreVertical className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                );
              })}
            </div>

            {activeEventModal && (
              <div className="mt-3 rounded-xl border border-[#4353C9]/30 bg-[#EEF2FA] p-3.5 text-xs text-[#1E2545]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{activeEventModal.title}</p>
                    <p className="mt-1 text-slate-600 tabular-nums">
                      {activeEventModal.dateLabel} {isVn ? 'lúc' : 'at'} {activeEventModal.timeLabel}{' '}
                      · {isVn ? 'Nhóm' : 'Category'}: {activeEventModal.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveEventModal(null)}
                    className="cursor-pointer font-semibold text-[#2E3C96]"
                  >
                    {isVn ? 'Đóng' : 'Close'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
