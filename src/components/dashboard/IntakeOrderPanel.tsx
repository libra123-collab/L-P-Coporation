import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Loader2, Plus, RefreshCw, Send } from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { UserRoleCode } from '../../utils/heroData';
import {
  AssessmentItem,
  OrderItem,
  QuoteItem,
  ServiceCatalogItem,
  ServiceRequestItem,
  acceptQuote,
  assignProjectFromOrder,
  claimServiceRequest,
  createQuote,
  createServiceRequest,
  fetchOrders,
  fetchQuotes,
  fetchRequestDetail,
  fetchRequests,
  fetchServiceCatalog,
  formatMoney,
  rejectQuote,
  requestExceptionApproval,
  sendQuote,
  submitServiceRequest,
  submitTechnicalAssessment,
  verifyServiceRequest,
} from '../../services/workflowService';

interface IntakeOrderPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
  mode: 'catalog' | 'requests' | 'assessments' | 'quotes' | 'orders';
  onGoToFinance?: () => void;
  onGoToProjects?: () => void;
}

export function IntakeOrderPanel({
  role,
  lang,
  mode,
  onGoToFinance,
  onGoToProjects,
}: IntakeOrderPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<ServiceCatalogItem[]>([]);
  const [requests, setRequests] = useState<ServiceRequestItem[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);

  // Detail modal/drawer state
  const [selectedReq, setSelectedReq] = useState<ServiceRequestItem | null>(null);
  const [selectedAssessments, setSelectedAssessments] = useState<AssessmentItem[]>([]);

  // KH Create Request Form
  const [showCreateForm, setShowCreateForm] = useState(mode === 'catalog');
  const [serviceCode, setServiceCode] = useState('SRV-DESIGN-01');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqScope, setReqScope] = useState('');
  const [reqDueAt, setReqDueAt] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  // CS Verify / Needs Info / Assign KT
  const [verifyEngineerId, setVerifyEngineerId] = useState('');
  const [verifyQuestion, setVerifyQuestion] = useState('');

  // KT Assessment Form
  const [assFeasible, setAssFeasible] = useState(true);
  const [assScope, setAssScope] = useState('');
  const [assHours, setAssHours] = useState('40');
  const [assRisk, setAssRisk] = useState('');
  const [assMilestones, setAssMilestones] = useState('Mốc 1: Phân tích & Kiến trúc\nMốc 2: Hoàn thiện & Bàn giao');

  // CS Quote Form
  const [quoteReqId, setQuoteReqId] = useState('');
  const [quoteAssId, setQuoteAssId] = useState('');
  const [quoteScope, setQuoteScope] = useState('');
  const [quoteSubtotal, setQuoteSubtotal] = useState('10000000');
  const [quoteDiscount, setQuoteDiscount] = useState('0');
  const [quoteTerms, setQuoteTerms] = useState('Đặt cọc 50% trước khi phân công, tất toán 50% trước bàn giao cuối.');

  // AD Assign Project Form
  const [assignLeadId, setAssignLeadId] = useState('');
  const [assignMemberIds, setAssignMemberIds] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catList, reqRes, quoteList, orderList] = await Promise.all([
        fetchServiceCatalog(),
        mode !== 'catalog' ? fetchRequests(1, 30) : Promise.resolve({ requests: [], total: 0 }),
        mode === 'quotes' || mode === 'requests' ? fetchQuotes() : Promise.resolve([]),
        mode === 'orders' ? fetchOrders() : Promise.resolve([]),
      ]);
      setCatalog(catList);
      if (catList.length > 0 && !catList.some((c) => c.code === serviceCode)) {
        setServiceCode(catList[0].code);
      }
      setRequests(reqRes.requests);
      setQuotes(quoteList);
      setOrders(orderList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quy trình.');
    } finally {
      setLoading(false);
    }
  }, [mode, serviceCode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = async (requestId: string) => {
    setError(null);
    setBusyId(requestId);
    try {
      const detail = await fetchRequestDetail(requestId);
      setSelectedReq(detail.request);
      setSelectedAssessments(detail.assessments);
      if (detail.assessments[0]) {
        setQuoteReqId(detail.request.requestId);
        setQuoteAssId(detail.assessments[0].assessmentId);
        setQuoteScope(detail.assessments[0].proposedScope);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải chi tiết yêu cầu.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRequest = async (e: FormEvent, submitNow: boolean) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('create-req');
    try {
      const created = await createServiceRequest({
        serviceCode,
        title: reqTitle.trim(),
        description: reqDesc.trim(),
        scope: reqScope.trim(),
        dueAt: reqDueAt ? new Date(reqDueAt).toISOString() : undefined,
        acceptedTerms,
      });
      if (submitNow) {
        const submitted = await submitServiceRequest(created.requestId);
        setNotice(
          isVn
            ? `Đã gửi yêu cầu ${submitted.requestCode || submitted.requestId} vào hàng đợi CS.`
            : `Submitted request ${submitted.requestCode || submitted.requestId} to CS queue.`,
        );
      } else {
        setNotice(isVn ? `Đã lưu bản nháp ${created.requestId}.` : `Saved draft ${created.requestId}.`);
      }
      setReqTitle('');
      setReqDesc('');
      setReqScope('');
      setShowCreateForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo yêu cầu.');
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusyId(id);
    try {
      await fn();
      await loadData();
      if (selectedReq) {
        const refreshed = await fetchRequestDetail(selectedReq.requestId).catch(() => null);
        if (refreshed) {
          setSelectedReq(refreshed.request);
          setSelectedAssessments(refreshed.assessments);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateQuoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runAction('create-quote', async () => {
      const subtotal = Number(quoteSubtotal);
      const discount = Number(quoteDiscount);
      const created = await createQuote({
        requestId: quoteReqId.trim(),
        assessmentId: quoteAssId.trim(),
        scope: quoteScope.trim(),
        paymentTerms: quoteTerms.trim(),
        currency: 'VND',
        subtotalMinor: subtotal,
        discountMinor: discount,
        expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
        lineItems: [{ label: quoteScope.trim().slice(0, 60) || 'Dịch vụ chính', amountMinor: subtotal }],
      });
      setNotice(
        created.requiresExceptionApproval
          ? isVn
            ? `Đã lập báo giá ${created.quoteId} v${created.version}. Cần gửi AD duyệt ngoại lệ trước khi gửi KH.`
            : `Quote ${created.quoteId} v${created.version} requires AD exception approval before sending.`
          : isVn
            ? `Đã lập báo giá ${created.quoteId} v${created.version}.`
            : `Created quote ${created.quoteId} v${created.version}.`,
      );
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {mode === 'catalog'
              ? isVn
                ? 'Danh mục 3 Nhóm Dịch vụ Cấu hình'
                : 'Configurable Service Catalog'
              : mode === 'assessments'
                ? isVn
                  ? 'Đánh giá Kỹ thuật (Assessment)'
                  : 'Technical Assessments'
                : mode === 'quotes'
                  ? isVn
                    ? 'Báo giá & Phiên bản Hợp đồng'
                    : 'Quotes & Versioned Terms'
                  : mode === 'orders'
                    ? isVn
                      ? 'Đơn hàng & Điều kiện Khởi tạo Dự án'
                      : 'Orders & Funding Gate'
                    : isVn
                      ? 'Quản lý Yêu cầu Dịch vụ'
                      : 'Service Requests'}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Dữ liệu liên thông thời gian thực từ MongoDB · Kiểm soát phân quyền & máy trạng thái tại backend.'
              : 'Live MongoDB operational records · Server-enforced RBAC & state machine gates.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'KH' && (mode === 'requests' || mode === 'catalog') && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVn ? 'Tạo yêu cầu mới' : 'New Request'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-xs font-semibold text-[#1E2545] hover:bg-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isVn ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Catalog Cards */}
      {mode === 'catalog' && (
        <div className="grid gap-4 md:grid-cols-3">
          {catalog.map((item) => (
            <div key={item.code} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5">
              <div>
                <div className="text-[11px] font-semibold text-[#4353C9]">
                  {item.code} · v{item.version}
                </div>
                <h2 className="font-display mt-1.5 text-base font-bold text-[#1E2545]">{item.name}</h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.description}</p>
                <p className="mt-3 text-xs font-bold text-[#1E2545] tabular-nums">
                  {isVn ? 'Đơn giá tham chiếu:' : 'Base reference:'}{' '}
                  {formatMoney(item.basePriceMinor, item.baseCurrency)}
                </p>
              </div>
              {role === 'KH' && (
                <button
                  type="button"
                  onClick={() => {
                    setServiceCode(item.code);
                    setShowCreateForm(true);
                  }}
                  className="mt-4 w-full cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
                >
                  {isVn ? 'Chọn dịch vụ này' : 'Select Service'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* KH Create Request Form */}
      {role === 'KH' && showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateRequest(e, true)}
          className="space-y-4 rounded-2xl border border-[#4353C9]/30 bg-white p-5"
        >
          <h2 className="font-display text-base font-bold text-[#1E2545]">
            {isVn ? 'Khởi tạo Yêu cầu Dịch vụ (UC-01)' : 'Create Service Request (UC-01)'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-service-code" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Nhóm dịch vụ' : 'Service Package'}
              </label>
              <select
                id="req-service-code"
                value={serviceCode}
                onChange={(e) => setServiceCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545]"
              >
                {catalog.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="req-due-date" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Hạn mong muốn' : 'Target Deadline'}
              </label>
              <input
                id="req-due-date"
                type="date"
                value={reqDueAt}
                onChange={(e) => setReqDueAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-title" className="block text-xs font-semibold text-slate-700">
              {isVn ? 'Tên đồ án / dự án' : 'Project / Request Title'}
            </label>
            <input
              id="req-title"
              type="text"
              required
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder={isVn ? 'VD: Thiết kế và quản lý tiến độ hệ thống kho tài liệu' : 'Request title'}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-[#1E2545]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-desc" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Mô tả mục tiêu (>= 20 ký tự để gửi)' : 'Description (>= 20 chars to submit)'}
              </label>
              <textarea
                id="req-desc"
                rows={3}
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs text-[#1E2545]"
              />
            </div>
            <div>
              <label htmlFor="req-scope" className="block text-xs font-semibold text-slate-700">
                {isVn ? 'Phạm vi bàn giao dự kiến (>= 10 ký tự để gửi)' : 'Expected Scope (>= 10 chars)'}
              </label>
              <textarea
                id="req-scope"
                rows={3}
                value={reqScope}
                onChange={(e) => setReqScope(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs text-[#1E2545]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="h-4 w-4 accent-[#2E3C96]"
            />
            <span>
              {isVn
                ? 'Xác nhận phạm vi hỗ trợ tư vấn/thiết kế/quản lý theo hợp đồng và chính sách bảo mật dữ liệu.'
                : 'Accept contractual advisory/management scope and data security terms.'}
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busyId === 'create-req'}
              onClick={(e) => void handleCreateRequest(e as unknown as FormEvent, false)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isVn ? 'Lưu nháp (DRAFT)' : 'Save Draft'}
            </button>
            <button
              type="submit"
              disabled={busyId === 'create-req'}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75] disabled:opacity-50"
            >
              {busyId === 'create-req' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>{isVn ? 'Gửi yêu cầu (SUBMITTED)' : 'Submit Request'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Requests Table (KH, CS, KT, AD) */}
      {(mode === 'requests' || mode === 'assessments') && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isVn ? 'Đang tải danh sách yêu cầu...' : 'Loading requests...'}</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFF] p-8 text-center">
              <p className="text-sm font-semibold text-[#1E2545]">
                {isVn ? 'Chưa có yêu cầu dịch vụ nào trong phạm vi của bạn' : 'No requests in your scope'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {role === 'KH'
                  ? isVn
                    ? 'Nhấn "Tạo yêu cầu mới" để khởi tạo hồ sơ.'
                    : 'Click "New Request" above to create one.'
                  : isVn
                    ? 'Các yêu cầu mới sẽ hiển thị khi khách hàng gửi hồ sơ.'
                    : 'New customer submissions will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3">{isVn ? 'Mã hồ sơ' : 'Code'}</th>
                    <th className="py-2.5 pr-4">{isVn ? 'Tiêu đề & Dịch vụ' : 'Title & Service'}</th>
                    <th className="py-2.5 pr-4">{isVn ? 'Trạng thái' : 'State'}</th>
                    <th className="py-2.5 pr-4">{isVn ? 'Cập nhật' : 'Updated'}</th>
                    <th className="py-2.5 text-right">{isVn ? 'Thao tác' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((r) => (
                    <tr key={r.requestId} className="hover:bg-[#F8FAFF]">
                      <td className="py-3 pr-3 font-mono font-semibold text-[#2E3C96] tabular-nums">
                        {r.requestCode || r.requestId}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#1E2545]">{r.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {r.serviceCode} · v{r.version}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#1E2545]">{r.status}</td>
                      <td className="py-3 pr-4 text-slate-500 tabular-nums">
                        {new Date(r.updatedAt).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {role === 'KH' && (r.status === 'DRAFT' || r.status === 'NEEDS_INFO') && (
                            <button
                              type="button"
                              disabled={busyId === r.requestId}
                              onClick={() => void runAction(r.requestId, async () => { await submitServiceRequest(r.requestId); })}
                              className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#222D75]"
                            >
                              {isVn ? 'Gửi duyệt' : 'Submit'}
                            </button>
                          )}
                          {role === 'CS' && r.status === 'SUBMITTED' && (
                            <button
                              type="button"
                              disabled={busyId === r.requestId}
                              onClick={() => void runAction(r.requestId, async () => { await claimServiceRequest(r.requestId); })}
                              className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#222D75]"
                            >
                              {isVn ? 'Nhận xử lý' : 'Claim'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openDetail(r.requestId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E2545] hover:bg-slate-50"
                          >
                            <FileText className="h-3 w-3" />
                            <span>{isVn ? 'Chi tiết' : 'Inspect'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Selected Request Workflow Actions (CS Verify / KT Evaluate) */}
      {selectedReq && (
        <div className="space-y-4 rounded-2xl border border-[#4353C9]/35 bg-white p-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <p className="font-mono text-xs font-bold text-[#4353C9]">
                {selectedReq.requestCode || selectedReq.requestId} · {selectedReq.status}
              </p>
              <h3 className="font-display text-base font-bold text-[#1E2545]">{selectedReq.title}</h3>
              <p className="mt-1 text-xs text-slate-600">{selectedReq.description}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedReq(null)}
              className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-[#1E2545]"
            >
              {isVn ? 'Đóng' : 'Close'}
            </button>
          </div>

          {role === 'CS' && selectedReq.status === 'UNDER_REVIEW' && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cs-kt-id" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Mã nhân sự KT nhận đánh giá (userId)' : 'KT Engineer ID'}
                </label>
                <input
                  id="cs-kt-id"
                  type="text"
                  value={verifyEngineerId}
                  onChange={(e) => setVerifyEngineerId(e.target.value)}
                  placeholder="STF-..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void runAction('verify-kt', async () => {
                      await verifyServiceRequest(selectedReq.requestId, {
                        decision: 'SEND_TO_ASSESSMENT',
                        engineerId: verifyEngineerId.trim(),
                      });
                    })
                  }
                  className="mt-2 cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {isVn ? 'Chuyển KT đánh giá' : 'Send to KT Assessment'}
                </button>
              </div>
              <div>
                <label htmlFor="cs-needs-info" className="block text-xs font-semibold text-slate-700">
                  {isVn ? 'Hoặc yêu cầu KH bổ sung (NEEDS_INFO)' : 'Request Additional Info'}
                </label>
                <input
                  id="cs-needs-info"
                  type="text"
                  value={verifyQuestion}
                  onChange={(e) => setVerifyQuestion(e.target.value)}
                  placeholder={isVn ? 'Nhập câu hỏi/hồ sơ thiếu...' : 'Question for customer...'}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void runAction('verify-info', async () => {
                      await verifyServiceRequest(selectedReq.requestId, {
                        decision: 'NEEDS_INFO',
                        question: verifyQuestion.trim(),
                      });
                    })
                  }
                  className="mt-2 cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900"
                >
                  {isVn ? 'Trả về NEEDS_INFO' : 'Mark NEEDS_INFO'}
                </button>
              </div>
            </div>
          )}

          {role === 'KT' && selectedReq.status === 'ASSESSMENT_PENDING' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4">
              <h4 className="text-xs font-bold text-[#1E2545]">
                {isVn ? 'Biểu mẫu Đánh giá Kỹ thuật (UC-03)' : 'Submit Technical Assessment (UC-03)'}
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  aria-label="Tính khả thi"
                  value={assFeasible ? 'YES' : 'NO'}
                  onChange={(e) => setAssFeasible(e.target.value === 'YES')}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="YES">{isVn ? 'Khả thi (FEASIBLE)' : 'FEASIBLE'}</option>
                  <option value="NO">{isVn ? 'Không khả thi (NOT_FEASIBLE)' : 'NOT_FEASIBLE'}</option>
                </select>
                <input
                  type="number"
                  value={assHours}
                  onChange={(e) => setAssHours(e.target.value)}
                  placeholder="Số giờ ước lượng"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs tabular-nums"
                />
                <input
                  type="text"
                  value={assRisk}
                  onChange={(e) => setAssRisk(e.target.value)}
                  placeholder={isVn ? 'Tóm tắt rủi ro' : 'Risk summary'}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={assScope}
                onChange={(e) => setAssScope(e.target.value)}
                placeholder={isVn ? 'Phạm vi đề xuất & giải pháp kỹ thuật...' : 'Proposed technical scope...'}
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
              />
              <textarea
                rows={2}
                value={assMilestones}
                onChange={(e) => setAssMilestones(e.target.value)}
                placeholder={isVn ? 'Danh sách mốc dự kiến (mỗi dòng 1 mốc)' : 'Planned milestones (one per line)'}
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  void runAction('submit-ass', async () => {
                    const plannedMilestones = assMilestones
                      .split('\n')
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((title) => ({ title }));
                    await submitTechnicalAssessment(selectedReq.requestId, {
                      feasible: assFeasible,
                      proposedScope: assScope.trim(),
                      estimatedEffortHours: Number(assHours) || 16,
                      riskSummary: assRisk.trim(),
                      plannedMilestones,
                    });
                  })
                }
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
              >
                {isVn ? 'Chốt kết quả đánh giá' : 'Submit Assessment'}
              </button>
            </div>
          )}

          {selectedAssessments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#1E2545]">
                {isVn ? 'Lịch sử Đánh giá Kỹ thuật:' : 'Assessment Versions:'}
              </p>
              {selectedAssessments.map((a) => (
                <div key={a.assessmentId} className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs">
                  <p className="font-semibold text-[#2E3C96]">
                    {a.assessmentId} · v{a.version} · {a.status} · {a.estimatedEffortHours}h
                  </p>
                  <p className="mt-1 text-slate-700">{a.proposedScope}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quotes Table & CS Quote Creation */}
      {mode === 'quotes' && (
        <div className="space-y-5">
          {role === 'CS' && (
            <form onSubmit={(e) => void handleCreateQuoteSubmit(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
              <h2 className="font-display text-base font-bold text-[#1E2545]">
                {isVn ? 'Lập Báo giá theo Assessment (UC-04)' : 'Create Versioned Quote (UC-04)'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={quoteReqId}
                  onChange={(e) => setQuoteReqId(e.target.value)}
                  placeholder="Request ID (REQ-...)"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={quoteAssId}
                  onChange={(e) => setQuoteAssId(e.target.value)}
                  placeholder="Assessment ID (ASS-...)"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  required
                  value={quoteSubtotal}
                  onChange={(e) => setQuoteSubtotal(e.target.value)}
                  placeholder="Tổng giá trị (VND)"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs tabular-nums"
                />
                <input
                  type="number"
                  value={quoteDiscount}
                  onChange={(e) => setQuoteDiscount(e.target.value)}
                  placeholder="Chiết khấu (VND)"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <input
                type="text"
                required
                value={quoteScope}
                onChange={(e) => setQuoteScope(e.target.value)}
                placeholder={isVn ? 'Phạm vi báo giá cam kết...' : 'Quoted scope...'}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={quoteTerms}
                onChange={(e) => setQuoteTerms(e.target.value)}
                placeholder={isVn ? 'Điều khoản thanh toán & đặt cọc...' : 'Payment terms...'}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busyId === 'create-quote'}
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
              >
                {isVn ? 'Tạo báo giá nháp' : 'Create Draft Quote'}
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            {quotes.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isVn ? 'Chưa có báo giá nào.' : 'No quotes available.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">{isVn ? 'Báo giá' : 'Quote'}</th>
                      <th className="py-2 pr-4">{isVn ? 'Phạm vi & Điều khoản' : 'Scope & Terms'}</th>
                      <th className="py-2 pr-4">{isVn ? 'Giá trị' : 'Amount'}</th>
                      <th className="py-2 pr-4">{isVn ? 'Trạng thái' : 'Status'}</th>
                      <th className="py-2 text-right">{isVn ? 'Quyết định' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quotes.map((q) => (
                      <tr key={q.quoteId}>
                        <td className="py-3 pr-3 font-mono font-semibold text-[#2E3C96] tabular-nums">
                          {q.quoteId} · v{q.version}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#1E2545]">{q.scope}</p>
                          <p className="text-[11px] text-slate-500">{q.paymentTerms}</p>
                        </td>
                        <td className="py-3 pr-4 font-bold text-[#1E2545] tabular-nums">
                          {formatMoney(q.amountMinor, q.currency)}
                        </td>
                        <td className="py-3 pr-4 font-semibold">
                          {q.status}
                          {q.requiresExceptionApproval && (
                            <span className="block text-[11px] text-amber-700">
                              Ngoại lệ: {q.exceptionApprovalStatus || 'Cần gửi AD duyệt'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {role === 'CS' && q.status === 'DRAFT' && q.requiresExceptionApproval && q.exceptionApprovalStatus !== 'APPROVED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(`exc-${q.quoteId}`, async () => {
                                    await requestExceptionApproval({
                                      targetType: 'quote',
                                      targetId: q.quoteId,
                                      reason: 'Đề nghị AD duyệt chiết khấu báo giá vượt ngưỡng policy.',
                                    });
                                    setNotice('Đã gửi yêu cầu duyệt ngoại lệ lên Admin (AD).');
                                  })
                                }
                                className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900"
                              >
                                {isVn ? 'Gửi AD duyệt ngoại lệ' : 'Request AD Exception'}
                              </button>
                            )}
                            {role === 'CS' && q.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(`send-${q.quoteId}`, async () => {
                                    await sendQuote(q.quoteId);
                                    setNotice(`Đã gửi báo giá ${q.quoteId} tới khách hàng.`);
                                  })
                                }
                                className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                {isVn ? 'Gửi KH' : 'Send to KH'}
                              </button>
                            )}
                            {role === 'KH' && q.status === 'SENT' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runAction(`acc-${q.quoteId}`, async () => {
                                      const res = await acceptQuote(q.quoteId);
                                      setNotice(
                                        `Đã chấp thuận báo giá! Đơn hàng ${res.order.orderCode} đã được tạo.`,
                                      );
                                      onGoToFinance?.();
                                    })
                                  }
                                  className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  {isVn ? 'Chấp thuận' : 'Accept'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runAction(`rej-${q.quoteId}`, async () => {
                                      await rejectQuote(q.quoteId, 'Khách hàng đề nghị điều chỉnh phạm vi/giá.');
                                    })
                                  }
                                  className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                                >
                                  {isVn ? 'Từ chối' : 'Reject'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Orders & AD Project Assignment (UC-08, AT-06) */}
      {mode === 'orders' && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5">
          {role === 'AD' && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 sm:grid-cols-2">
              <input
                type="text"
                value={assignLeadId}
                onChange={(e) => setAssignLeadId(e.target.value)}
                placeholder={isVn ? 'User ID Trưởng nhóm KT (Lead)' : 'Lead KT User ID'}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={assignMemberIds}
                onChange={(e) => setAssignMemberIds(e.target.value)}
                placeholder={isVn ? 'User ID các thành viên KT (cách bởi dấu phẩy)' : 'Member KT User IDs (comma-separated)'}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          )}

          {orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isVn ? 'Chưa có đơn hàng nào được tạo từ báo giá chấp thuận.' : 'No orders yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">{isVn ? 'Mã đơn' : 'Order'}</th>
                    <th className="py-2 pr-4">{isVn ? 'Tổng tiền / Đã thu' : 'Amount / Paid'}</th>
                    <th className="py-2 pr-4">{isVn ? 'Funding Gate' : 'Funding Gate'}</th>
                    <th className="py-2 pr-4">{isVn ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-2 text-right">{isVn ? 'Phân công' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((ord) => (
                    <tr key={ord.orderId}>
                      <td className="py-3 pr-3 font-mono font-semibold text-[#2E3C96] tabular-nums">
                        {ord.orderCode}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        <span className="font-bold text-[#1E2545]">
                          {formatMoney(ord.amountMinor, ord.currency)}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {isVn ? 'Đã xác minh:' : 'Verified:'} {formatMoney(ord.paidVerifiedMinor, ord.currency)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-semibold">
                        <span className={ord.fundingGateMet ? 'text-emerald-700' : 'text-amber-700'}>
                          {ord.fundingGateMet
                            ? isVn
                              ? 'Đạt điều kiện mở dự án'
                              : 'GATE MET'
                            : isVn
                              ? `Cần tối thiểu ${formatMoney(ord.depositRequiredMinor, ord.currency)}`
                              : 'UNFUNDED'}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#1E2545]">{ord.status}</td>
                      <td className="py-3 text-right">
                        {role === 'AD' && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(`proj-${ord.orderId}`, async () => {
                                const lead = assignLeadId.trim();
                                const members = assignMemberIds
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                const prj = await assignProjectFromOrder({
                                  orderId: ord.orderId,
                                  leadId: lead,
                                  memberIds: members.length ? members : [lead],
                                });
                                setNotice(`Đã phân công & khởi tạo dự án ${prj.projectCode}.`);
                                onGoToProjects?.();
                              })
                            }
                            className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#222D75]"
                          >
                            {isVn ? 'Mở dự án (AT-06)' : 'Assign Project'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
