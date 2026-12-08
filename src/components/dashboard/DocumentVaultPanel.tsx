import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileLock2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { UserRoleCode } from '../../utils/heroData';
import {
  DocumentGrantItem,
  DocumentVersionItem,
  downloadDocumentSecurely,
  fetchDocuments,
  grantDocumentAccess,
  revokeDocumentGrant,
  uploadPrivateDocument,
} from '../../services/workflowService';

interface DocumentVaultPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
}

const SCAN_BADGE: Record<DocumentVersionItem['scanStatus'], string> = {
  SAFE: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  PENDING_SCAN: 'border-amber-200 bg-amber-50 text-amber-800',
  REJECTED: 'border-rose-200 bg-rose-50 text-rose-800',
  INFECTED: 'border-rose-300 bg-rose-100 text-rose-900',
  FAILED: 'border-orange-200 bg-orange-50 text-orange-800',
};

export function DocumentVaultPanel({ role, lang }: DocumentVaultPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentVersionItem[]>([]);
  const [issuedGrants, setIssuedGrants] = useState<DocumentGrantItem[]>([]);

  // Upload form
  const [parentType, setParentType] = useState<'project' | 'order' | 'service_request'>('project');
  const [parentId, setParentId] = useState('');
  const [category, setCategory] = useState<
    'technical' | 'customer_input' | 'deliverable' | 'financial_voucher'
  >(role === 'ACC' ? 'financial_voucher' : role === 'KH' ? 'customer_input' : 'technical');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [markSafeInDev, setMarkSafeInDev] = useState(false);

  // Scoped grant form
  const [grantVersionId, setGrantVersionId] = useState('');
  const [granteeId, setGranteeId] = useState('');
  const [grantDownload, setGrantDownload] = useState(true);
  const [grantExpiresAt, setGrantExpiresAt] = useState('');
  const [manualRevokeId, setManualRevokeId] = useState('');

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchDocuments();
      setDocuments(list);
      if (list[0] && !grantVersionId) {
        setGrantVersionId(list[0].versionId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách tài liệu bảo mật.');
    } finally {
      setLoading(false);
    }
  }, [grantVersionId]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !parentId.trim()) {
      setError(
        isVn
          ? 'Vui lòng chọn tệp và nhập mã hồ sơ/dự án/đơn hàng liên kết.'
          : 'Please select a file and specify the parent resource ID.',
      );
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId('upload');
    try {
      const docVer = await uploadPrivateDocument({
        parentType,
        parentId: parentId.trim(),
        category,
        file: selectedFile,
        markSafeInDev,
      });
      setNotice(
        isVn
          ? `Đã tải lên ${docVer.originalName} (${docVer.versionId} v${docVer.version}) · Trạng thái quét: ${docVer.scanStatus}.`
          : `Uploaded ${docVer.originalName} (${docVer.versionId}) · Scan status: ${docVer.scanStatus}.`,
      );
      setSelectedFile(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải lên tài liệu thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (doc: DocumentVersionItem) => {
    setError(null);
    setNotice(null);
    setBusyId(doc.versionId);
    try {
      await downloadDocumentSecurely(doc.versionId, doc.originalName);
      setNotice(
        isVn
          ? `Đã tải xuống an toàn ${doc.originalName} qua cổng kiểm soát.`
          : `Securely downloaded ${doc.originalName}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bị từ chối tải xuống tài liệu.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateGrant = async (e: FormEvent) => {
    e.preventDefault();
    if (!grantVersionId.trim() || !granteeId.trim()) return;
    setError(null);
    setNotice(null);
    setBusyId('grant');
    try {
      const grant = await grantDocumentAccess(grantVersionId.trim(), {
        granteeId: granteeId.trim(),
        actions: grantDownload ? ['view_metadata', 'download'] : ['view_metadata'],
        expiresAt: grantExpiresAt ? new Date(grantExpiresAt).toISOString() : undefined,
      });
      setIssuedGrants((prev) => [grant, ...prev]);
      setNotice(
        isVn
          ? `Đã cấp quyền ${grant.grantId} cho ${grant.granteeId} (${grant.actions.join(', ')}).`
          : `Granted ${grant.grantId} to ${grant.granteeId}.`,
      );
      setGranteeId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cấp quyền truy cập.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (grantId: string) => {
    if (!grantId.trim()) return;
    setError(null);
    setNotice(null);
    setBusyId(grantId);
    try {
      const revoked = await revokeDocumentGrant(grantId.trim());
      setIssuedGrants((prev) =>
        prev.map((g) => (g.grantId === revoked.grantId ? revoked : g)),
      );
      setNotice(
        isVn
          ? `Đã thu hồi ngay quyền truy cập ${revoked.grantId}.`
          : `Immediately revoked grant ${revoked.grantId}.`,
      );
      setManualRevokeId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thu hồi quyền.');
    } finally {
      setBusyId(null);
    }
  };

  const canManageGrants = role === 'KH' || role === 'KT' || role === 'AD';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display flex items-center gap-2 text-xl font-bold text-[#1E2545]">
            <FileLock2 className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
            <span>
              {isVn
                ? 'Kho Tài liệu Bảo mật & Kiểm soát Truy cập'
                : 'Private Document Security Vault'}
            </span>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Lưu trữ riêng tư ngoài web root (tối đa 10 MB/tệp), kiểm tra magic-bytes + SHA-256 + trạng thái quét (SAFE mới cho tải). ACC chỉ thấy chứng từ tài chính.'
              : 'Stored outside web root (max 10 MB/file) with magic-bytes, SHA-256 checksum, and SAFE malware gate enforcement.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDocuments()}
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

      {/* Upload Private Document Form */}
      <form
        onSubmit={(e) => void handleUpload(e)}
        className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5"
      >
        <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#1E2545]">
          <Upload className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
          <span>{isVn ? 'Tải lên Tài liệu Riêng tư (Có Versioning)' : 'Upload Versioned Private Document'}</span>
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label={isVn ? 'Loại hồ sơ cha' : 'Parent type'}
            value={parentType}
            onChange={(e) =>
              setParentType(e.target.value as 'project' | 'order' | 'service_request')
            }
            className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
          >
            <option value="project">Dự án (project)</option>
            <option value="service_request">Yêu cầu dịch vụ (service_request)</option>
            <option value="order">Đơn hàng (order)</option>
          </select>

          <input
            type="text"
            required
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            placeholder={isVn ? 'Mã liên kết (PRJ-... / SR-... / ORD-...)' : 'Parent ID (PRJ-... / ORD-...)'}
            className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
          />

          <select
            aria-label={isVn ? 'Phân loại tài liệu' : 'Document category'}
            value={category}
            onChange={(e) =>
              setCategory(
                e.target.value as
                  | 'technical'
                  | 'customer_input'
                  | 'deliverable'
                  | 'financial_voucher',
              )
            }
            className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
          >
            <option value="customer_input">Tài liệu đầu vào KH (customer_input)</option>
            <option value="technical">Tài liệu kỹ thuật (technical)</option>
            <option value="deliverable">Sản phẩm bàn giao (deliverable)</option>
            <option value="financial_voucher">Chứng từ tài chính (financial_voucher)</option>
          </select>

          <input
            type="file"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-[#2E3C96] file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={markSafeInDev}
              onChange={(e) => setMarkSafeInDev(e.target.checked)}
              className="accent-[#2E3C96]"
            />
            <span>
              {isVn
                ? 'Đánh dấu SAFE qua Demo Scanner (chỉ hoạt động ngoài production khi DEV_DEMO_SCANNER=true; mặc định PENDING_SCAN)'
                : 'Non-prod Demo Scanner SAFE verdict (otherwise remains PENDING_SCAN)'}
            </span>
          </label>
          <button
            type="submit"
            disabled={busyId === 'upload'}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75] disabled:opacity-60"
          >
            {busyId === 'upload' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{isVn ? 'Tải lên & Kiểm tra SHA-256' : 'Upload & Verify'}</span>
          </button>
        </div>
      </form>

      {/* Visible Document Versions List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <h2 className="font-display text-base font-bold text-[#1E2545]">
          {isVn ? 'Tài liệu trong Phạm vi Quyền của Bạn' : 'Scoped Documents'}
        </h2>
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{isVn ? 'Đang tải tài liệu...' : 'Loading documents...'}</span>
          </div>
        ) : documents.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            {isVn ? 'Chưa có tài liệu nào trong phạm vi của bạn.' : 'No documents in your scope yet.'}
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {documents.map((doc) => (
              <div
                key={doc.versionId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1E2545]">{doc.originalName}</span>
                    <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#2E3C96] border border-slate-200">
                      {doc.versionId} · v{doc.version}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${SCAN_BADGE[doc.scanStatus]}`}>
                      {doc.scanStatus}
                    </span>
                    <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {doc.category}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {doc.parentType}: {doc.parentId} · {(doc.sizeBytes / 1024).toFixed(1)} KB
                    {doc.checksumSha256 ? ` · SHA-256: ${doc.checksumSha256.slice(0, 16)}...` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {doc.scanStatus !== 'SAFE' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVn ? 'Bị cổng quét chặn tải' : 'Scan gate blocked'}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busyId === doc.versionId}
                    onClick={() => void handleDownload(doc)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2E3C96] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#222D75] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVn ? 'Tải qua Gateway' : 'Download'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Scoped Access Grants & Immediate Revocation (UC-13) */}
      {canManageGrants && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5">
          <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#1E2545]">
            <KeyRound className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
            <span>{isVn ? 'Cấp & Thu hồi Quyền Truy cập Có Thời hạn' : 'Scoped Access Grants & Revocation'}</span>
          </h2>

          <form onSubmit={(e) => void handleCreateGrant(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              value={grantVersionId}
              onChange={(e) => setGrantVersionId(e.target.value)}
              placeholder="DOCV-..."
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
            />
            <input
              type="text"
              required
              value={granteeId}
              onChange={(e) => setGranteeId(e.target.value)}
              placeholder={isVn ? 'User ID người nhận (STF-... / USR-...)' : 'Grantee User ID'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
            />
            <input
              type="datetime-local"
              value={grantExpiresAt}
              onChange={(e) => setGrantExpiresAt(e.target.value)}
              aria-label={isVn ? 'Thời điểm hết hạn quyền' : 'Grant expiry'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={grantDownload}
                onChange={(e) => setGrantDownload(e.target.checked)}
                className="accent-[#2E3C96]"
              />
              <span>{isVn ? 'Cho phép tải xuống' : 'Allow download'}</span>
            </label>
            <button
              type="submit"
              disabled={busyId === 'grant'}
              className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
            >
              {isVn ? 'Cấp quyền' : 'Issue Grant'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              value={manualRevokeId}
              onChange={(e) => setManualRevokeId(e.target.value)}
              placeholder={isVn ? 'Nhập mã grant cần thu hồi (GRT-...)' : 'Grant ID to revoke (GRT-...)'}
              className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
            />
            <button
              type="button"
              disabled={!manualRevokeId.trim() || busyId === manualRevokeId}
              onClick={() => void handleRevoke(manualRevokeId)}
              className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              {isVn ? 'Thu hồi Grant ngay' : 'Revoke Grant'}
            </button>
          </div>

          {issuedGrants.length > 0 && (
            <div className="space-y-2">
              {issuedGrants.map((g) => (
                <div key={g.grantId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs">
                  <span>
                    <strong className="font-mono text-[#2E3C96]">{g.grantId}</strong> → {g.granteeId} ({g.actions.join(', ')})
                  </span>
                  {g.revokedAt ? (
                    <span className="font-semibold text-rose-700">REVOKED</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(g.grantId)}
                      className="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                    >
                      {isVn ? 'Thu hồi' : 'Revoke'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
