import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  Loader2,
  RefreshCw,
  Scale,
} from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import {
  AuditLogItem,
  ExceptionApprovalItem,
  decideExceptionApproval,
  fetchAuditLogs,
  fetchExceptions,
  fetchPolicyDecisions,
} from '../../services/workflowService';
import { AdminPoliciesCatalogPanel } from './AdminPoliciesCatalogPanel';

interface AdminGovernancePanelProps {
  lang: DashboardLang;
  mode: 'exceptions' | 'policies' | 'logs';
}

export function AdminGovernancePanel({ lang, mode }: AdminGovernancePanelProps) {
  if (mode === 'policies') {
    return <AdminPoliciesCatalogPanel lang={lang} />;
  }

  return <AdminExceptionsOrLogsPanel lang={lang} mode={mode} />;
}

function AdminExceptionsOrLogsPanel({
  lang,
  mode,
}: {
  lang: DashboardLang;
  mode: 'exceptions' | 'logs';
}) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [exceptions, setExceptions] = useState<ExceptionApprovalItem[]>([]);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [decisions, setDecisions] = useState<Array<Record<string, unknown>>>([]);

  const loadGov = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'exceptions') {
        setExceptions(await fetchExceptions());
      } else {
        const [auditRes, decs] = await Promise.all([
          fetchAuditLogs(page, 25),
          fetchPolicyDecisions(),
        ]);
        setLogs(auditRes.logs);
        setLogsTotal(auditRes.total);
        setDecisions(decs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị Admin.');
    } finally {
      setLoading(false);
    }
  }, [mode, page]);

  useEffect(() => {
    void loadGov();
  }, [loadGov]);

  const handleDecideException = async (approvalId: string, decision: 'APPROVE' | 'REJECT') => {
    setError(null);
    setNotice(null);
    setBusyId(approvalId);
    try {
      const updated = await decideExceptionApproval(
        approvalId,
        decision,
        decisionNotes[approvalId]?.trim() || `AD quyết định ${decision}`,
      );
      setNotice(
        isVn
          ? `Đã xử lý ngoại lệ ${updated.approvalId} → ${updated.status}.`
          : `Decided exception ${updated.approvalId} → ${updated.status}.`,
      );
      await loadGov();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý phê duyệt ngoại lệ.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display flex items-center gap-2 text-xl font-bold text-[#1E2545]">
            {mode === 'exceptions' ? (
              <Scale className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
            ) : (
              <FileSearch className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
            )}
            <span>
              {mode === 'exceptions'
                ? isVn
                  ? 'Hàng đợi Phê duyệt Ngoại lệ (AD)'
                  : 'Admin Exception Approvals'
                : isVn
                  ? 'Nhật ký Kiểm toán & Quyết định Chính sách'
                  : 'Immutable Audit & Policy Logs'}
            </span>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Thao tác quản trị nhạy cảm yêu cầu phiên Admin (AD) đã xác thực TOTP MFA.'
              : 'Sensitive governance actions require an Admin session with verified TOTP MFA.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadGov()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-xs font-semibold text-[#1E2545]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isVn ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>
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

      {/* Exceptions Queue */}
      {mode === 'exceptions' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isVn ? 'Đang tải...' : 'Loading...'}</span>
            </div>
          ) : exceptions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isVn ? 'Không có yêu cầu ngoại lệ nào.' : 'No exception approvals queued.'}
            </p>
          ) : (
            <div className="space-y-3">
              {exceptions.map((ex) => (
                <div key={ex.approvalId} className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#2E3C96]">{ex.approvalId}</span>
                      <span className="ml-2 font-semibold text-[#1E2545]">
                        {ex.targetType}: {ex.targetId}
                      </span>
                    </div>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold border border-slate-200">
                      {ex.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{ex.reason}</p>
                  {ex.status === 'PENDING' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={decisionNotes[ex.approvalId] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({ ...prev, [ex.approvalId]: e.target.value }))
                        }
                        placeholder={isVn ? 'Ghi chú phê duyệt...' : 'Decision note...'}
                        className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === ex.approvalId}
                        onClick={() => void handleDecideException(ex.approvalId, 'APPROVE')}
                        className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                      >
                        {isVn ? 'Chấp thuận (APPROVE)' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ex.approvalId}
                        onClick={() => void handleDecideException(ex.approvalId, 'REJECT')}
                        className="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700"
                      >
                        {isVn ? 'Từ chối (REJECT)' : 'Reject'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}


      {/* Immutable Audit Logs & Policy Decisions */}
      {mode === 'logs' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[#1E2545]">
                {isVn ? 'Nhật ký Kiểm toán Bất biến' : 'Immutable Audit Logs'} ({logsTotal})
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50"
                >
                  {isVn ? 'Trước' : 'Prev'}
                </button>
                <span className="font-mono tabular-nums">{page}</span>
                <button
                  type="button"
                  disabled={logs.length < 25}
                  onClick={() => setPage((p) => p + 1)}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-50"
                >
                  {isVn ? 'Sau' : 'Next'}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isVn ? 'Đang tải audit logs...' : 'Loading audit logs...'}</span>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">{isVn ? 'Thời gian' : 'Time'}</th>
                      <th className="py-2 pr-3">{isVn ? 'Tác nhân' : 'Actor'}</th>
                      <th className="py-2 pr-3">{isVn ? 'Hành động' : 'Action'}</th>
                      <th className="py-2 pr-3">{isVn ? 'Tài nguyên' : 'Resource'}</th>
                      <th className="py-2">{isVn ? 'Kết quả' : 'Result'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log, idx) => (
                      <tr key={log.auditId || `${log.action}-${idx}`}>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 tabular-nums">
                          {new Date(log.occurredAt || log.createdAt || Date.now()).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2 pr-3 font-semibold text-[#1E2545]">
                          {log.actorRole} ({log.actorId})
                        </td>
                        <td className="py-2 pr-3 font-mono text-[#2E3C96]">{log.action}</td>
                        <td className="py-2 pr-3 font-mono text-slate-600">
                          {log.resourceType}:{log.resourceId}
                        </td>
                        <td className="py-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              log.result === 'blocked'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {log.result}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {decisions.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
              <h2 className="font-display text-base font-bold text-[#1E2545]">
                {isVn ? 'Lịch sử Đánh giá Chính sách (Policy Decisions)' : 'Policy Decision Trail'}
              </h2>
              <div className="mt-3 space-y-2 text-xs">
                {decisions.slice(0, 15).map((d, i) => (
                  <div key={String(d.decisionId || i)} className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-3">
                    <span className="font-mono font-bold text-[#2E3C96]">
                      {String(d.action || d.policyKey || 'DECISION')}
                    </span>{' '}
                    · {String(d.actorRole || '')} · {String(d.outcome || d.result || '')}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
