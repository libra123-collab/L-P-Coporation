import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import {
  PolicyItem,
  ServiceCatalogItem,
  fetchPoliciesWithMeta,
  fetchServiceCatalog,
  formatMoney,
  seedDemoPolicies,
  updatePolicyConfig,
  upsertCatalogService,
} from '../../services/workflowService';
import {
  PolicyCategory,
  PolicyViewFilter,
  SERVICE_GROUP_METADATA,
  applyPolicyFieldUpdate,
  buildPolicyViewModels,
  getServiceGroupLabel,
  normalizeCatalogServiceItem,
} from '../../utils/adminPoliciesHelpers';

interface AdminPoliciesCatalogPanelProps {
  lang: DashboardLang;
}

const CATEGORY_LABELS: Record<PolicyCategory, { vn: string; en: string }> = {
  finance: { vn: 'Tài chính & Báo giá', en: 'Finance & Quotes' },
  workflow: { vn: 'Quy trình & SLA', en: 'Workflow & SLA' },
  security: { vn: 'Bảo mật & Sở hữu trí tuệ', en: 'Security & IP Terms' },
};

export function AdminPoliciesCatalogPanel({ lang }: AdminPoliciesCatalogPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [viewFilter, setViewFilter] = useState<PolicyViewFilter>('all');
  const [catalog, setCatalog] = useState<ServiceCatalogItem[]>([]);
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [policyDefaults, setPolicyDefaults] = useState<Record<string, Record<string, unknown>>>({});
  const [nodeEnv, setNodeEnv] = useState<string>('development');

  // Guided policy draft state + optional raw JSON inspection toggle
  const [policyDrafts, setPolicyDrafts] = useState<Record<string, Record<string, unknown>>>({});
  const [expandedJsonKey, setExpandedJsonKey] = useState<string | null>(null);
  const [rawJsonDrafts, setRawJsonDrafts] = useState<Record<string, string>>({});
  const [policyReason, setPolicyReason] = useState('');

  // Service Catalog Upsert Form
  const [editingServiceCode, setEditingServiceCode] = useState<string | null>(null);
  const [srvCode, setSrvCode] = useState('SRV-DESIGN-01');
  const [srvGroup, setSrvGroup] = useState<ServiceCatalogItem['group']>('design_support');
  const [srvName, setSrvName] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvCurrency, setSrvCurrency] = useState<'VND' | 'USD'>('VND');
  const [srvPrice, setSrvPrice] = useState('8000000');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [polMeta, cats] = await Promise.all([
        fetchPoliciesWithMeta(),
        fetchServiceCatalog(),
      ]);
      const normalizedCatalog = cats.map(normalizeCatalogServiceItem);
      setCatalog(normalizedCatalog);
      setPolicies(polMeta.policies);
      setPolicyDefaults(polMeta.defaults ?? {});
      if (polMeta.nodeEnv) setNodeEnv(polMeta.nodeEnv);

      const viewModels = buildPolicyViewModels(polMeta.policies, polMeta.defaults, lang);
      const nextDrafts: Record<string, Record<string, unknown>> = {};
      const nextRawJson: Record<string, string> = {};
      for (const vm of viewModels) {
        nextDrafts[vm.meta.policyKey] = vm.effectiveValues;
        nextRawJson[vm.meta.policyKey] = JSON.stringify(vm.effectiveValues, null, 2);
      }
      setPolicyDrafts(nextDrafts);
      setRawJsonDrafts(nextRawJson);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể tải danh mục dịch vụ và chính sách.'
            : 'Failed to load service catalog and policies.',
      );
    } finally {
      setLoading(false);
    }
  }, [isVn, lang]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const policyModels = buildPolicyViewModels(policies, policyDefaults, lang);
  const configuredCount = policyModels.filter((p) => p.configured).length;

  const handleSeedDefaults = async () => {
    setError(null);
    setNotice(null);
    setBusyId('seed-demo');
    try {
      await seedDemoPolicies();
      setNotice(
        isVn
          ? 'Đã áp dụng và lưu bộ 8 chính sách vận hành chuẩn vào cơ sở dữ liệu.'
          : 'Initialized all 8 baseline governance policies in the database.',
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể khởi tạo bộ chính sách chuẩn.'
            : 'Unable to seed baseline policies.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectServiceToEdit = (service: ServiceCatalogItem) => {
    setEditingServiceCode(service.code);
    setSrvCode(service.code);
    setSrvGroup(service.group);
    setSrvName(service.name);
    setSrvDesc(service.description);
    setSrvCurrency(service.baseCurrency);
    setSrvPrice(String(service.basePriceMinor));
    setNotice(
      isVn
        ? `Đang chỉnh sửa gói ${service.code} (${service.name}). Khi lưu sẽ phát hành phiên bản v${service.version + 1}.`
        : `Editing ${service.code}. Saving will publish version v${service.version + 1}.`,
    );
    const formEl = document.getElementById('service-editor-form');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleResetServiceForm = () => {
    setEditingServiceCode(null);
    setSrvCode('SRV-DESIGN-01');
    setSrvGroup('design_support');
    setSrvName('');
    setSrvDesc('');
    setSrvCurrency('VND');
    setSrvPrice('8000000');
  };

  const handleUpsertService = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsedPrice = Number(srvPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError(isVn ? 'Đơn giá tham chiếu phải là số >= 0.' : 'Reference price must be >= 0.');
      return;
    }

    setBusyId('upsert-srv');
    try {
      const saved = await upsertCatalogService({
        code: srvCode.trim().toUpperCase(),
        group: srvGroup,
        name: srvName.trim(),
        description: srvDesc.trim(),
        baseCurrency: srvCurrency,
        basePriceMinor: Math.round(parsedPrice),
        active: true,
      });
      setNotice(
        isVn
          ? `Đã lưu gói dịch vụ ${saved.code} (phiên bản v${saved.version}) — Đơn giá ${formatMoney(saved.basePriceMinor, saved.baseCurrency)}.`
          : `Saved service ${saved.code} (v${saved.version}) — ${formatMoney(saved.basePriceMinor, saved.baseCurrency)}.`,
      );
      setEditingServiceCode(null);
      setSrvName('');
      setSrvDesc('');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể lưu cấu hình gói dịch vụ.'
            : 'Unable to save service offering.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePolicy = async (policyKey: string) => {
    setError(null);
    setNotice(null);
    setBusyId(policyKey);
    try {
      let valuesToSave = policyDrafts[policyKey] ?? {};
      if (expandedJsonKey === policyKey && rawJsonDrafts[policyKey]) {
        valuesToSave = JSON.parse(rawJsonDrafts[policyKey]) as Record<string, unknown>;
      }
      const updated = await updatePolicyConfig(
        policyKey,
        valuesToSave,
        policyReason.trim() || 'Cập nhật quy tắc chính sách từ Cổng Quản trị Admin',
      );
      const def = policyModels.find((m) => m.meta.policyKey === policyKey)?.meta;
      const title = def ? (isVn ? def.titleVn : def.titleEn) : updated.policyKey;
      setNotice(
        isVn
          ? `Đã phát hành "${title}" (phiên bản v${updated.version}) và ghi nhận vào Nhật ký Audit.`
          : `Published "${title}" (v${updated.version}) and recorded in Audit Logs.`,
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể phát hành phiên bản chính sách mới (kiểm tra quyền Admin MFA hoặc dữ liệu nhập).'
            : 'Unable to publish new policy version.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const previewPriceNumeric = Number(srvPrice);
  const formattedPreviewPrice = formatMoney(
    Number.isFinite(previewPriceNumeric) && previewPriceNumeric >= 0 ? previewPriceNumeric : 0,
    srvCurrency,
  );

  const showServicesSection = viewFilter === 'all' || viewFilter === 'services';
  const visiblePolicies =
    viewFilter === 'finance' || viewFilter === 'workflow' || viewFilter === 'security'
      ? policyModels.filter((vm) => vm.meta.category === viewFilter)
      : viewFilter === 'all'
        ? policyModels
        : [];

  return (
    <div data-testid="admin-policies-panel" className="space-y-6">
      {/* Header & Overview Strip */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#2E3C96]">
                {isVn ? 'Quản trị Cấu hình L&P' : 'L&P Governance & Offerings'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isVn
                  ? 'Yêu cầu xác thực TOTP MFA khi phát hành thay đổi'
                  : 'Admin TOTP MFA required for publishing updates'}
              </span>
            </div>
            <h1 className="font-display mt-1.5 text-xl font-bold tracking-tight text-[#1E2545] sm:text-2xl">
              {isVn
                ? 'Chính sách Vận hành & Danh mục Dịch vụ'
                : 'Service Catalog & Business Policies'}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {isVn
                ? 'Trang này quản lý 2 phần cốt lõi của hệ thống: (1) Danh mục 3 nhóm dịch vụ mà Khách hàng lựa chọn khi gửi yêu cầu kèm đơn giá tham chiếu; và (2) 8 bộ quy tắc tự động kiểm soát đặt cọc, mức chiết khấu, thời hạn SLA, chỉnh sửa và bảo mật kho tài liệu.'
                : 'Manage two core pillars: (1) The 3 service packages customers select when submitting requests along with base reference pricing; and (2) 8 versioned policies governing deposits, discounts, SLAs, rework limits, and document security.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {configuredCount < policyModels.length && nodeEnv !== 'production' && (
              <button
                type="button"
                disabled={busyId === 'seed-demo'}
                onClick={() => void handleSeedDefaults()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isVn ? 'Áp dụng bộ chính sách chuẩn' : 'Apply Baseline Policies'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-[#1E2545] transition-colors hover:bg-[#EEF2FA] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isVn ? 'Làm mới' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* 3 Clear Summary Metrics + Segmented Navigation Filter */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">
              {isVn ? 'Danh mục dịch vụ đang mở' : 'Active Service Catalog'}
            </p>
            <p className="mt-0.5 text-sm font-bold text-[#1E2545] tabular-nums">
              {catalog.length} {isVn ? 'gói dịch vụ' : 'offerings'} ·{' '}
              <span className="font-medium text-slate-500">
                {isVn ? 'Thiết kế, Quản lý, Bảo mật' : 'Design, Management, Security'}
              </span>
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">
              {isVn ? 'Trạng thái Chính sách Hệ thống' : 'Governance Policies Status'}
            </p>
            <p
              className={`mt-0.5 text-sm font-bold tabular-nums ${
                configuredCount === policyModels.length ? 'text-[#16A34A]' : 'text-[#D97706]'
              }`}
            >
              {configuredCount}/{policyModels.length}{' '}
              {isVn ? 'chính sách đã lưu DB' : 'configured in DB'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">
              {isVn ? 'Cơ chế kiểm soát thay đổi' : 'Change Governance'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#1E2545]">
              {isVn
                ? 'Phát hành phiên bản mới · Lưu Nhật ký Audit'
                : 'Versioned releases · Audited'}
            </p>
          </div>
        </div>

        {/* Interactive Filter Tabs */}
        <div
          role="tablist"
          aria-label={isVn ? 'Lọc khu vực cấu hình' : 'Filter configuration sections'}
          className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-4"
        >
          {(
            [
              { id: 'all', label: isVn ? 'Tất cả' : 'All' },
              { id: 'services', label: isVn ? `Danh mục Dịch vụ (${catalog.length})` : `Services (${catalog.length})` },
              { id: 'finance', label: isVn ? 'Tài chính & Báo giá (3)' : 'Finance & Quotes (3)' },
              { id: 'workflow', label: isVn ? 'Quy trình & SLA (3)' : 'Workflow & SLA (3)' },
              { id: 'security', label: isVn ? 'Bảo mật & IP (2)' : 'Security & IP (2)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={viewFilter === tab.id}
              onClick={() => setViewFilter(tab.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewFilter === tab.id
                  ? 'bg-[#2E3C96] text-white'
                  : 'bg-[#F4F6FB] text-slate-600 hover:bg-[#E8EDF9] hover:text-[#1E2545]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-5 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#2E3C96]" aria-hidden="true" />
          <span>
            {isVn
              ? 'Đang tải danh mục dịch vụ và cấu hình chính sách...'
              : 'Loading service catalog and governance policies...'}
          </span>
        </div>
      ) : (
        <>
          {/* SECTION 1: SERVICE CATALOG (3 GROUPS) */}
          {showServicesSection && (
            <section data-testid="admin-catalog-section" className="space-y-4">
              <div className="px-1">
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn
                    ? '1. Danh mục 3 Nhóm Dịch vụ Cung cấp cho Khách hàng'
                    : '1. Customer Service Catalog (3 Core Groups)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isVn
                    ? 'Các gói dịch vụ hiển thị trực tiếp ở cổng Khách hàng (KH) và bước lập báo giá (CS/KT). Bấm "Chỉnh sửa gói này" để cập nhật tên, mô tả hoặc đơn giá.'
                    : 'These service offerings appear in the Customer intake portal and CS/KT quotation workflows.'}
                </p>
              </div>

              {/* Single-elevation 3-column Service Cards (NO cards-within-cards) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {catalog.map((s) => {
                  const groupMeta = SERVICE_GROUP_METADATA[s.group];
                  return (
                    <article
                      key={`${s.code}-v${s.version}`}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-[#2E3C96]">
                            {getServiceGroupLabel(s.group, lang)}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                            {s.code} · v{s.version}
                          </span>
                        </div>

                        <h3 className="mt-2 text-base font-bold leading-snug text-[#1E2545]">
                          {s.name}
                        </h3>

                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {s.description ||
                            (isVn ? groupMeta?.scopeNoteVn : groupMeta?.scopeNoteEn)}
                        </p>

                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-medium text-slate-500">
                            {isVn ? 'Đơn giá tham chiếu cơ bản' : 'Base reference price'}
                          </p>
                          <p className="font-display mt-0.5 text-xl font-bold text-[#16A34A] tabular-nums">
                            {formatMoney(s.basePriceMinor, s.baseCurrency)}
                          </p>
                        </div>

                        {s.checklist && s.checklist.length > 0 && (
                          <div className="mt-3 border-t border-slate-100 pt-3">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {isVn ? 'Thông tin tiếp nhận chuẩn:' : 'Intake checklist:'}
                            </p>
                            <ul className="mt-1 space-y-1 text-xs text-slate-600">
                              {s.checklist.slice(0, 3).map((item) => (
                                <li key={item}>· {item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] font-semibold text-[#16A34A]">
                          {s.active
                            ? isVn
                              ? 'Đang mở tiếp nhận'
                              : 'Active'
                            : isVn
                              ? 'Tạm ẩn'
                              : 'Inactive'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectServiceToEdit(s)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#2E3C96] transition-colors hover:bg-[#EEF2FA]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isVn ? 'Chỉnh sửa gói này' : 'Edit offering'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Clean Labeled Service Editor Card */}
              <form
                id="service-editor-form"
                onSubmit={(e) => void handleUpsertService(e)}
                className="rounded-2xl border border-slate-200/80 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E2545]">
                      {editingServiceCode
                        ? isVn
                          ? `Cập nhật Gói Dịch vụ ${editingServiceCode} (Phát hành phiên bản mới)`
                          : `Update Service ${editingServiceCode} (New Version)`
                        : isVn
                          ? 'Thêm mới hoặc Cập nhật Gói Dịch vụ'
                          : 'Add or Update Service Offering'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {isVn
                        ? 'Nhập mã gói có sẵn để nâng cấp lên phiên bản tiếp theo, hoặc nhập mã mới để bổ sung dịch vụ vào nhóm tương ứng.'
                        : 'Use an existing service code to publish its next version, or enter a new code to add a package.'}
                    </p>
                  </div>
                  {editingServiceCode && (
                    <button
                      type="button"
                      onClick={handleResetServiceForm}
                      className="cursor-pointer text-xs font-semibold text-slate-500 underline underline-offset-4 hover:text-[#1E2545]"
                    >
                      {isVn ? 'Hủy chọn sửa' : 'Clear selection'}
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="srv-code-input"
                      className="mb-1 block text-xs font-semibold text-[#1E2545]"
                    >
                      {isVn ? 'Mã gói dịch vụ' : 'Service code'}
                    </label>
                    <input
                      id="srv-code-input"
                      type="text"
                      required
                      value={srvCode}
                      onChange={(e) => setSrvCode(e.target.value)}
                      placeholder="SRV-DESIGN-01"
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="srv-group-select"
                      className="mb-1 block text-xs font-semibold text-[#1E2545]"
                    >
                      {isVn ? 'Thuộc nhóm dịch vụ' : 'Service group'}
                    </label>
                    <select
                      id="srv-group-select"
                      value={srvGroup}
                      onChange={(e) =>
                        setSrvGroup(e.target.value as ServiceCatalogItem['group'])
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                    >
                      <option value="design_support">
                        {isVn ? 'Hỗ trợ Thiết kế & Kiến trúc' : 'Design & Architecture Support'}
                      </option>
                      <option value="management_support">
                        {isVn ? 'Hỗ trợ Quản lý & Nghiệm thu Dự án' : 'Project Management Support'}
                      </option>
                      <option value="document_security">
                        {isVn ? 'Bảo mật & Kiểm soát Tài liệu' : 'Document Vault & Security'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="srv-name-input"
                      className="mb-1 block text-xs font-semibold text-[#1E2545]"
                    >
                      {isVn ? 'Tên hiển thị gói dịch vụ' : 'Display name'}
                    </label>
                    <input
                      id="srv-name-input"
                      type="text"
                      required
                      value={srvName}
                      onChange={(e) => setSrvName(e.target.value)}
                      placeholder={
                        isVn
                          ? 'Ví dụ: Tư vấn kiến trúc & giao diện đồ án'
                          : 'e.g. Architecture & UI/UX Design Support'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="srv-price-input"
                      className="mb-1 block text-xs font-semibold text-[#1E2545]"
                    >
                      {isVn ? 'Đơn giá tham chiếu' : 'Reference price'}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="srv-price-input"
                        type="number"
                        min={0}
                        required
                        value={srvPrice}
                        onChange={(e) => setSrvPrice(e.target.value)}
                        placeholder="8000000"
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545] tabular-nums focus:border-[#4353C9] focus:bg-white focus:outline-none"
                      />
                      <select
                        aria-label={isVn ? 'Đơn vị tiền tệ' : 'Currency'}
                        value={srvCurrency}
                        onChange={(e) => setSrvCurrency(e.target.value as 'VND' | 'USD')}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-2.5 py-2 text-xs font-semibold text-[#1E2545]"
                      >
                        <option value="VND">VND</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      {isVn ? 'Hiển thị:' : 'Preview:'}{' '}
                      <span className="font-semibold text-[#16A34A]">{formattedPreviewPrice}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label
                      htmlFor="srv-desc-input"
                      className="mb-1 block text-xs font-semibold text-[#1E2545]"
                    >
                      {isVn ? 'Mô tả phạm vi công việc & cam kết' : 'Scope & deliverables summary'}
                    </label>
                    <input
                      id="srv-desc-input"
                      type="text"
                      required
                      value={srvDesc}
                      onChange={(e) => setSrvDesc(e.target.value)}
                      placeholder={
                        isVn
                          ? 'Mô tả rõ các đầu việc, phạm vi hỗ trợ và tài liệu bàn giao...'
                          : 'Describe included scope, milestones, and deliverables...'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyId === 'upsert-srv'}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#2E3C96] px-5 py-2.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
                  >
                    {busyId === 'upsert-srv' && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {isVn ? 'Lưu & Phát hành Dịch vụ' : 'Save & Publish Service'}
                    </span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* SECTION 2: 8 BUSINESS & SECURITY POLICIES */}
          {visiblePolicies.length > 0 && (
            <section data-testid="admin-policies-section" className="space-y-4">
              <div className="flex flex-col justify-between gap-3 px-1 lg:flex-row lg:items-end">
                <div>
                  <h2 className="font-display text-base font-bold text-[#1E2545]">
                    {isVn
                      ? `2. Bộ Quy tắc Chính sách Vận hành & Bảo mật (${visiblePolicies.length})`
                      : `2. Business & Security Governance Policies (${visiblePolicies.length})`}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {isVn
                      ? 'Mỗi thẻ giải thích rõ chính sách kiểm soát gì trong thực tế và cho phép điều chỉnh trực tiếp từng thông số mà không cần sửa mã JSON.'
                      : 'Each policy explains what workflow rule it enforces and lets you update parameters directly via guided controls.'}
                  </p>
                </div>

                <div className="w-full lg:max-w-md">
                  <label
                    htmlFor="policy-audit-reason"
                    className="mb-1 block text-[11px] font-semibold text-slate-600"
                  >
                    {isVn
                      ? 'Lý do thay đổi chính sách (lưu vào Nhật ký Audit khi phát hành):'
                      : 'Audit reason for policy updates:'}
                  </label>
                  <input
                    id="policy-audit-reason"
                    type="text"
                    value={policyReason}
                    onChange={(e) => setPolicyReason(e.target.value)}
                    placeholder={
                      isVn
                        ? 'Ví dụ: Điều chỉnh mức đặt cọc tối thiểu cho dự án doanh nghiệp...'
                        : 'e.g. Adjust minimum deposit threshold for enterprise orders...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#1E2545] focus:border-[#4353C9] focus:outline-none"
                  />
                </div>
              </div>

              {configuredCount === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                    <p>
                      {isVn
                        ? 'Các chính sách bên dưới đang hiển thị giá trị mặc định tham khảo vì chưa được lưu vào MongoDB. Bạn có thể bấm "Áp dụng bộ chính sách chuẩn" ở đầu trang hoặc lưu từng chính sách bên dưới.'
                        : 'Policies below currently display default baseline values and are not yet saved in MongoDB. Click "Apply Baseline Policies" above or save individual cards below.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {visiblePolicies.map((vm) => {
                  const key = vm.meta.policyKey;
                  const draftValues = policyDrafts[key] ?? vm.effectiveValues;
                  const catMeta = CATEGORY_LABELS[vm.meta.category];
                  const isJsonOpen = expandedJsonKey === key;

                  return (
                    <article
                      key={key}
                      data-testid={`policy-card-${key}`}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5"
                    >
                      <div>
                        {/* Quiet Metadata Header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#2E3C96]">
                            {isVn ? catMeta.vn : catMeta.en} ·{' '}
                            <span className="font-normal text-slate-500">
                              {isVn ? 'Vai trò:' : 'Roles:'} {vm.meta.affectedRoles}
                            </span>
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              vm.configured ? 'text-[#16A34A]' : 'text-[#D97706]'
                            }`}
                          >
                            {vm.configured
                              ? isVn
                                ? `Đang áp dụng · v${vm.version}`
                                : `Active · v${vm.version}`
                              : isVn
                                ? 'Chưa lưu DB · Mặc định'
                                : 'Unconfigured · Default'}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-[#1E2545]">
                            {isVn ? vm.meta.titleVn : vm.meta.titleEn}
                          </h3>
                          <span className="font-mono text-[11px] text-slate-400">{key}</span>
                        </div>

                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {isVn ? vm.meta.purposeVn : vm.meta.purposeEn}
                        </p>

                        {/* Plain-language operational summary of active values */}
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-semibold text-slate-500">
                            {isVn ? 'Quy tắc đang áp dụng theo cấu hình:' : 'Effective operational rules:'}
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-[#1E2545]">
                            {vm.ruleBullets.map((line) => (
                              <li key={line} className="leading-relaxed">
                                · {line}
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Guided Visual Controls */}
                        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-semibold text-slate-500">
                            {isVn ? 'Điều chỉnh thông số:' : 'Adjust parameters:'}
                          </p>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {vm.meta.fields.map((field) => {
                              const inputId = `${key}-${field.key}`;
                              const currentVal = draftValues[field.key];

                              if (field.kind === 'boolean') {
                                return (
                                  <label
                                    key={field.key}
                                    htmlFor={inputId}
                                    className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F8FAFF] p-2.5 text-xs text-[#1E2545] sm:col-span-2"
                                  >
                                    <input
                                      id={inputId}
                                      type="checkbox"
                                      checked={Boolean(currentVal)}
                                      onChange={(e) => {
                                        const nextObj = applyPolicyFieldUpdate(
                                          draftValues,
                                          field,
                                          e.target.checked,
                                        );
                                        setPolicyDrafts((prev) => ({ ...prev, [key]: nextObj }));
                                        setRawJsonDrafts((prev) => ({
                                          ...prev,
                                          [key]: JSON.stringify(nextObj, null, 2),
                                        }));
                                      }}
                                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#2E3C96]"
                                    />
                                    <span className="leading-snug font-medium">
                                      {isVn ? field.labelVn : field.labelEn}
                                    </span>
                                  </label>
                                );
                              }

                              if (field.kind === 'select') {
                                return (
                                  <div key={field.key} className="sm:col-span-2">
                                    <label
                                      htmlFor={inputId}
                                      className="mb-1 block text-xs font-medium text-slate-700"
                                    >
                                      {isVn ? field.labelVn : field.labelEn}
                                    </label>
                                    <select
                                      id={inputId}
                                      value={String(currentVal ?? '')}
                                      onChange={(e) => {
                                        const nextObj = applyPolicyFieldUpdate(
                                          draftValues,
                                          field,
                                          e.target.value,
                                        );
                                        setPolicyDrafts((prev) => ({ ...prev, [key]: nextObj }));
                                        setRawJsonDrafts((prev) => ({
                                          ...prev,
                                          [key]: JSON.stringify(nextObj, null, 2),
                                        }));
                                      }}
                                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                                    >
                                      {(field.options ?? []).map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {isVn ? opt.labelVn : opt.labelEn}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              }

                              if (field.kind === 'string_list') {
                                const textVal = Array.isArray(currentVal)
                                  ? currentVal.join(', ')
                                  : String(currentVal ?? '');
                                return (
                                  <div key={field.key}>
                                    <label
                                      htmlFor={inputId}
                                      className="mb-1 block text-xs font-medium text-slate-700"
                                    >
                                      {isVn ? field.labelVn : field.labelEn}
                                    </label>
                                    <input
                                      id={inputId}
                                      type="text"
                                      value={textVal}
                                      onChange={(e) => {
                                        const nextObj = applyPolicyFieldUpdate(
                                          draftValues,
                                          field,
                                          e.target.value,
                                        );
                                        setPolicyDrafts((prev) => ({ ...prev, [key]: nextObj }));
                                        setRawJsonDrafts((prev) => ({
                                          ...prev,
                                          [key]: JSON.stringify(nextObj, null, 2),
                                        }));
                                      }}
                                      placeholder={isVn ? field.hintVn : field.hintEn}
                                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                                    />
                                  </div>
                                );
                              }

                              const displayNum =
                                field.kind === 'bytes_mb'
                                  ? Math.max(
                                      1,
                                      Math.round(Number(currentVal ?? 10485760) / (1024 * 1024)),
                                    )
                                  : Number(currentVal ?? 0);

                              return (
                                <div key={field.key}>
                                  <label
                                    htmlFor={inputId}
                                    className="mb-1 block text-xs font-medium text-slate-700"
                                  >
                                    {isVn ? field.labelVn : field.labelEn}
                                  </label>
                                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFF] focus-within:border-[#4353C9] focus-within:bg-white">
                                    <input
                                      id={inputId}
                                      type="number"
                                      min={field.min ?? 0}
                                      max={field.max ?? 100000}
                                      value={Number.isFinite(displayNum) ? displayNum : 0}
                                      onChange={(e) => {
                                        const nextObj = applyPolicyFieldUpdate(
                                          draftValues,
                                          field,
                                          e.target.value,
                                        );
                                        setPolicyDrafts((prev) => ({ ...prev, [key]: nextObj }));
                                        setRawJsonDrafts((prev) => ({
                                          ...prev,
                                          [key]: JSON.stringify(nextObj, null, 2),
                                        }));
                                      }}
                                      className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs font-semibold text-[#1E2545] tabular-nums focus:outline-none"
                                    />
                                    {(field.unitVn || field.unitEn) && (
                                      <span className="border-l border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-500">
                                        {isVn ? field.unitVn : field.unitEn}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {isJsonOpen && (
                            <div>
                              <label
                                htmlFor={`${key}-raw-json`}
                                className="mb-1 block text-[11px] font-semibold text-slate-500"
                              >
                                {isVn ? 'Cấu hình JSON chi tiết:' : 'Raw JSON parameters:'}
                              </label>
                              <textarea
                                id={`${key}-raw-json`}
                                rows={5}
                                value={rawJsonDrafts[key] ?? ''}
                                onChange={(e) =>
                                  setRawJsonDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                }
                                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] p-2.5 font-mono text-[11px] text-[#1E2545]"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedJsonKey((prev) => (prev === key ? null : key))
                          }
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#2E3C96]"
                        >
                          {isJsonOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isJsonOpen
                              ? isVn
                                ? 'Ẩn JSON nâng cao'
                                : 'Hide raw JSON'
                              : isVn
                                ? 'Xem JSON nâng cao'
                                : 'View raw JSON'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === key}
                          onClick={() => void handleSavePolicy(key)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
                        >
                          {busyId === key && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>
                            {vm.configured
                              ? isVn
                                ? `Lưu & Phát hành v${vm.version + 1}`
                                : `Save & Publish v${vm.version + 1}`
                              : isVn
                                ? 'Kích hoạt & Lưu v1'
                                : 'Activate & Save v1'}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
