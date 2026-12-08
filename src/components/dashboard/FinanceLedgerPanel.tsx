import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { UserRoleCode } from '../../utils/heroData';
import {
  LedgerEntryItem,
  OrderItem,
  PaymentItem,
  createPaymentIntent,
  createRefundRequest,
  fetchLedger,
  fetchOrders,
  fetchPayments,
  formatMoney,
  reconcileManualPayment,
} from '../../services/workflowService';

interface FinanceLedgerPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
}

export function FinanceLedgerPanel({ role, lang }: FinanceLedgerPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [ledger, setLedger] = useState<LedgerEntryItem[]>([]);

  // KH Payment Intent Form
  const [payOrderId, setPayOrderId] = useState('');
  const [payProvider, setPayProvider] = useState<'manual_bank' | 'stripe' | 'momo'>('manual_bank');
  const [payAmount, setPayAmount] = useState('4000000');
  const [payReceiptUrl, setPayReceiptUrl] = useState('');

  // ACC Reconcile Inputs
  const [txnMap, setTxnMap] = useState<Record<string, string>>({});
  const [stmtMap, setStmtMap] = useState<Record<string, string>>({});

  // ACC/AD Refund Form
  const [refundPayId, setRefundPayId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordList, payList, ledList] = await Promise.all([
        fetchOrders(),
        fetchPayments(),
        role === 'ACC' || role === 'AD' ? fetchLedger() : Promise.resolve([]),
      ]);
      setOrders(ordList);
      setPayments(payList);
      setLedger(ledList);
      if (ordList[0]) {
        setPayOrderId((prev) => prev || ordList[0].orderId);
        setPayAmount((prev) => prev || String(ordList[0].depositRequiredMinor || ordList[0].amountMinor));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tài chính.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  const handleCreatePayment = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('pay-intent');
    try {
      const p = await createPaymentIntent(payOrderId, {
        provider: payProvider,
        amountMinor: Number(payAmount),
        receiptUrl: payReceiptUrl.trim() || undefined,
      });
      setNotice(
        isVn
          ? `Đã tạo giao dịch chờ xác minh ${p.paymentId} (${formatMoney(p.amountMinor, p.currency)}). Kế toán (ACC) cần đối soát chứng từ thực nhận.`
          : `Created pending payment ${p.paymentId}. Awaiting ACC bank reconciliation.`,
      );
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể khởi tạo giao dịch thanh toán.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReconcile = async (paymentId: string) => {
    setError(null);
    setNotice(null);
    setBusyId(paymentId);
    try {
      const res = await reconcileManualPayment(paymentId, {
        providerTxnId: (txnMap[paymentId] ?? '').trim(),
        bankStatementRef: (stmtMap[paymentId] ?? '').trim(),
      });
      setNotice(
        isVn
          ? `Đã đối soát ${paymentId} → VERIFIED · Đơn ${res.order.orderCode} (${res.order.status}).`
          : `Reconciled ${paymentId} → VERIFIED · Order ${res.order.orderCode}.`,
      );
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đối soát thanh toán thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('refund');
    try {
      const r = await createRefundRequest({
        paymentId: refundPayId.trim(),
        amountMinor: Number(refundAmount),
        reason: refundReason.trim(),
      });
      setNotice(isVn ? `Đã tạo đề nghị hoàn tiền ${r.refundId} (${r.status}).` : `Created refund ${r.refundId}.`);
      setRefundReason('');
      await loadFinance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo lệnh hoàn tiền.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {isVn ? 'Thanh toán, Đối soát & Sổ cái (Ledger)' : 'Payments, Reconciliation & Ledger'}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Chỉ Kế toán (ACC) có quyền đối soát tiền thực nhận bằng mã giao dịch ngân hàng & số sao kê. Ảnh biên lai không đủ để xác minh.'
              : 'Only ACC can reconcile bank transfers with real bank transaction & statement references.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFinance()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-xs font-semibold text-[#1E2545]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isVn ? 'Làm mới' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KH Create Payment Intent */}
      {role === 'KH' && orders.length > 0 && (
        <form onSubmit={(e) => void handleCreatePayment(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#1E2545]">
            {isVn ? 'Tạo Giao dịch Thanh toán cho Đơn hàng' : 'Submit Order Payment Intent'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label={isVn ? 'Chọn đơn hàng' : 'Select order'}
              value={payOrderId}
              onChange={(e) => setPayOrderId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            >
              {orders.map((o) => (
                <option key={o.orderId} value={o.orderId}>
                  {o.orderCode} ({formatMoney(o.amountMinor, o.currency)})
                </option>
              ))}
            </select>
            <select
              aria-label={isVn ? 'Phương thức thanh toán' : 'Payment provider'}
              value={payProvider}
              onChange={(e) => setPayProvider(e.target.value as 'manual_bank' | 'stripe' | 'momo')}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            >
              <option value="manual_bank">Chuyển khoản Ngân hàng (ACC đối soát)</option>
              <option value="stripe">Stripe Webhook</option>
              <option value="momo">MoMo Webhook</option>
            </select>
            <input
              type="number"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Số tiền (VND)"
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs tabular-nums"
            />
            <input
              type="url"
              value={payReceiptUrl}
              onChange={(e) => setPayReceiptUrl(e.target.value)}
              placeholder={isVn ? 'Link ảnh biên lai tham khảo (tùy chọn)' : 'Receipt URL (optional)'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === 'pay-intent'}
            className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
          >
            {isVn ? 'Gửi thông báo thanh toán' : 'Create Payment Intent'}
          </button>
        </form>
      )}

      {/* Payments & ACC Reconciliation Queue */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <h2 className="font-display text-base font-bold text-[#1E2545]">
          {isVn ? 'Giao dịch Thanh toán' : 'Payment Records'}
        </h2>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{isVn ? 'Đang tải giao dịch...' : 'Loading payments...'}</span>
          </div>
        ) : payments.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            {isVn ? 'Chưa có giao dịch thanh toán nào.' : 'No payment intents recorded yet.'}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">{isVn ? 'Mã GD' : 'Payment'}</th>
                  <th className="py-2 pr-4">{isVn ? 'Đơn / Kênh' : 'Order / Provider'}</th>
                  <th className="py-2 pr-4">{isVn ? 'Số tiền' : 'Amount'}</th>
                  <th className="py-2 pr-4">{isVn ? 'Trạng thái' : 'Status'}</th>
                  <th className="py-2 text-right">{isVn ? 'Đối soát ACC' : 'ACC Reconcile'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.paymentId}>
                    <td className="py-3 pr-3 font-mono font-semibold text-[#2E3C96]">{p.paymentId}</td>
                    <td className="py-3 pr-4">
                      <span className="font-semibold text-[#1E2545]">{p.orderId}</span>
                      <span className="block text-[11px] text-slate-500">{p.provider}</span>
                    </td>
                    <td className="py-3 pr-4 font-bold tabular-nums">{formatMoney(p.amountMinor, p.currency)}</td>
                    <td className="py-3 pr-4 font-semibold">
                      <span className={p.status === 'VERIFIED' ? 'text-emerald-700' : 'text-amber-700'}>
                        {p.status}
                      </span>
                      {p.providerTxnId && (
                        <span className="block font-mono text-[10px] text-slate-500">Ref: {p.providerTxnId}</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {role === 'ACC' && p.status !== 'VERIFIED' && (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <input
                            type="text"
                            placeholder="Mã GD NH (>=5 ký tự)"
                            value={txnMap[p.paymentId] ?? ''}
                            onChange={(e) => setTxnMap((prev) => ({ ...prev, [p.paymentId]: e.target.value }))}
                            className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="Số sao kê NH (>=5 ký tự)"
                            value={stmtMap[p.paymentId] ?? ''}
                            onChange={(e) => setStmtMap((prev) => ({ ...prev, [p.paymentId]: e.target.value }))}
                            className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={busyId === p.paymentId}
                            onClick={() => void handleReconcile(p.paymentId)}
                            className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            {isVn ? 'Xác nhận VERIFIED' : 'Reconcile'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ACC/AD Immutable Ledger & Refund Request */}
      {(role === 'ACC' || role === 'AD') && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(e) => void handleRefundSubmit(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Đề nghị Hoàn tiền có Giới hạn (UC-07)' : 'Bounded Refund Request'}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={refundPayId}
                onChange={(e) => setRefundPayId(e.target.value)}
                placeholder="Payment ID (PAY-...)"
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <input
                type="number"
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder="Số tiền hoàn (VND)"
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <input
              type="text"
              required
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder={isVn ? 'Lý do hoàn tiền (>=5 ký tự)...' : 'Refund reason...'}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busyId === 'refund'}
              className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
            >
              {isVn ? 'Tạo lệnh hoàn tiền' : 'Submit Refund'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Sổ cái Tài chính Bất biến (Ledger)' : 'Append-Only Ledger'}
            </h2>
            {ledger.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                {isVn ? 'Chưa phát sinh bút toán kế toán nào.' : 'No ledger entries recorded.'}
              </p>
            ) : (
              <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
                {ledger.map((e) => {
                  const metaParts = [
                    e.orderId,
                    e.providerTxnId ? `Ref: ${e.providerTxnId}` : '',
                    e.bankStatementRef ? `Stmt: ${e.bankStatementRef}` : '',
                    e.note ?? '',
                  ].filter(Boolean);
                  return (
                    <li key={e.ledgerId} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFF] px-3 py-2">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#2E3C96]">{e.entryType}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {metaParts.join(' · ')}
                        </span>
                      </div>
                      <span className="shrink-0 font-bold text-[#1E2545] tabular-nums">
                        {formatMoney(e.amountMinor, e.currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
