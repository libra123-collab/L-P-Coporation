import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { UserRoleCode } from '../../utils/heroData';
import {
  ContactTicketItem,
  SupportTicketItem,
  TicketMessageItem,
  convertContactToTicket,
  createSupportTicket,
  fetchContactTickets,
  fetchSupportTickets,
  fetchTicketDetail,
  postTicketMessage,
  updateTicketStatus,
} from '../../services/workflowService';

interface SupportTicketsPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
}

const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'] as const;

export function SupportTicketsPanel({ role, lang }: SupportTicketsPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [contactTickets, setContactTickets] = useState<ContactTicketItem[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketItem | null>(null);
  const [messages, setMessages] = useState<TicketMessageItem[]>([]);

  // Create Ticket (KH)
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [projectId, setProjectId] = useState('');
  const [initialMessage, setInitialMessage] = useState('');

  // Reply composer (KH is forced to 'public' — never sees internal composer F18)
  const [replyBody, setReplyBody] = useState('');
  const [replyVisibility, setReplyVisibility] = useState<'public' | 'internal'>('public');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ticketList, contactList] = await Promise.all([
        fetchSupportTickets(),
        role === 'CS' || role === 'AD' ? fetchContactTickets() : Promise.resolve([]),
      ]);
      setTickets(ticketList);
      setContactTickets(contactList);
      if (selectedTicket) {
        const refreshed = await fetchTicketDetail(selectedTicket.ticketId).catch(() => null);
        if (refreshed) {
          setSelectedTicket(refreshed.ticket);
          setMessages(refreshed.messages);
        }
      } else if (ticketList[0]) {
        const firstDetail = await fetchTicketDetail(ticketList[0].ticketId).catch(() => null);
        if (firstDetail) {
          setSelectedTicket(firstDetail.ticket);
          setMessages(firstDetail.messages);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách ticket hỗ trợ.');
    } finally {
      setLoading(false);
    }
  }, [role, selectedTicket?.ticketId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openTicket = async (ticketId: string) => {
    setError(null);
    setBusyId(ticketId);
    try {
      const detail = await fetchTicketDetail(ticketId);
      setSelectedTicket(detail.ticket);
      setMessages(detail.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở chi tiết ticket.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusyId('create-ticket');
    try {
      const created = await createSupportTicket({
        subject: subject.trim(),
        message: initialMessage.trim(),
        priority,
        projectId: projectId.trim() || undefined,
      });
      setNotice(
        isVn
          ? `Đã tạo ticket hỗ trợ ${created.ticketCode}.`
          : `Created support ticket ${created.ticketCode}.`,
      );
      setSubject('');
      setInitialMessage('');
      setProjectId('');
      setShowNewTicket(false);
      await loadAll();
      await openTicket(created.ticketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo ticket hỗ trợ.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setError(null);
    setNotice(null);
    setBusyId('reply');
    try {
      const effectiveVisibility = role === 'KH' ? 'public' : replyVisibility;
      await postTicketMessage(selectedTicket.ticketId, {
        body: replyBody.trim(),
        visibility: effectiveVisibility,
      });
      setReplyBody('');
      await openTicket(selectedTicket.ticketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi phản hồi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!selectedTicket) return;
    setError(null);
    setNotice(null);
    setBusyId('status');
    try {
      const updated = await updateTicketStatus(selectedTicket.ticketId, status);
      setSelectedTicket(updated);
      setNotice(isVn ? `Đã chuyển ticket sang ${updated.status}.` : `Updated status to ${updated.status}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chuyển trạng thái ticket.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertContact = async (ticketCode: string) => {
    setError(null);
    setNotice(null);
    setBusyId(ticketCode);
    try {
      const converted = await convertContactToTicket(ticketCode);
      setNotice(
        isVn
          ? `Đã chuyển liên hệ ${ticketCode} → Ticket hỗ trợ ${converted.ticketCode}.`
          : `Converted contact ${ticketCode} → ${converted.ticketCode}.`,
      );
      await loadAll();
      await openTicket(converted.ticketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chuyển liên hệ thành ticket.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display flex items-center gap-2 text-xl font-bold text-[#1E2545]">
            <MessageSquare className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
            <span>{isVn ? 'Trung tâm Hỗ trợ & Ticket CRM' : 'Support Tickets & CRM Queue'}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {role === 'KH'
              ? isVn
                ? 'Theo dõi phản hồi chính thức từ bộ phận CSKH & Kỹ thuật. Ghi chú nội bộ được tách biệt hoàn toàn.'
                : 'Track official replies from CS & KT. Internal staff notes are strictly isolated.'
              : isVn
                ? 'Hỗ trợ trao đổi công khai (public) và ghi chú nội bộ (internal — KH không thể đọc), cùng hàng đợi chuyển đổi Contact công khai.'
                : 'Supports public replies, staff-only internal notes, and public contact form conversions.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {role === 'KH' && (
            <button
              type="button"
              onClick={() => setShowNewTicket((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVn ? 'Gửi Ticket Mới' : 'New Ticket'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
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

      {/* New Ticket Form (KH) */}
      {showNewTicket && role === 'KH' && (
        <form
          onSubmit={(e) => void handleCreateTicket(e)}
          className="space-y-3 rounded-2xl border border-[#4353C9]/30 bg-white p-5"
        >
          <h2 className="font-display text-base font-bold text-[#1E2545]">
            {isVn ? 'Tạo Yêu cầu Hỗ trợ Mới' : 'Create Support Ticket'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={isVn ? 'Tiêu đề vấn đề cần hỗ trợ' : 'Ticket subject'}
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              aria-label={isVn ? 'Mức ưu tiên' : 'Priority'}
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT')
              }
              className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            >
              <option value="LOW">LOW</option>
              <option value="NORMAL">NORMAL</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>
          <input
            type="text"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            placeholder={isVn ? 'Mã dự án liên kết (PRJ-... tùy chọn)' : 'Linked Project ID (optional)'}
            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
          />
          <textarea
            rows={3}
            required
            value={initialMessage}
            onChange={(e) => setInitialMessage(e.target.value)}
            placeholder={isVn ? 'Mô tả chi tiết nội dung cần hỗ trợ...' : 'Describe your issue...'}
            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewTicket(false)}
              className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              {isVn ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busyId === 'create-ticket'}
              className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
            >
              {isVn ? 'Gửi Ticket' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Ticket List & Thread */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h2 className="font-display text-sm font-bold text-[#1E2545]">
              {isVn ? 'Danh sách Ticket' : 'Tickets'} ({tickets.length})
            </h2>
            {loading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isVn ? 'Đang tải...' : 'Loading...'}</span>
              </div>
            ) : tickets.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isVn ? 'Chưa có ticket nào.' : 'No support tickets yet.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {tickets.map((t) => {
                  const active = selectedTicket?.ticketId === t.ticketId;
                  return (
                    <button
                      key={t.ticketId}
                      type="button"
                      onClick={() => void openTicket(t.ticketId)}
                      className={`w-full cursor-pointer rounded-xl border p-3 text-left text-xs transition-colors ${
                        active
                          ? 'border-[#2E3C96] bg-[#EEF2FA]'
                          : 'border-slate-200 bg-[#F8FAFF] hover:border-[#4353C9]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#2E3C96]">{t.ticketCode}</span>
                        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                          {t.status} · {t.priority}
                        </span>
                      </div>
                      <p className="mt-1 font-semibold text-[#1E2545]">{t.subject}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Public Contact Conversion Queue (CS / AD) */}
          {(role === 'CS' || role === 'AD') && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <h2 className="font-display text-sm font-bold text-[#1E2545]">
                {isVn ? 'Liên hệ Công khai Chờ Chuyển đổi' : 'Public Contact Intake'}
              </h2>
              {contactTickets.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  {isVn ? 'Chưa có liên hệ mới.' : 'No contact submissions.'}
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {contactTickets.map((ct) => (
                    <div
                      key={ct.ticketCode}
                      className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#2E3C96]">{ct.ticketCode}</span>
                        <span className="text-[11px] font-semibold text-slate-500">{ct.status}</span>
                      </div>
                      <p className="mt-1 font-semibold text-[#1E2545]">
                        {ct.name} ({ct.email})
                      </p>
                      <p className="mt-0.5 text-slate-600">{ct.topic}: {ct.message}</p>
                      {!ct.convertedSupportTicketId && ct.status !== 'converted' && (
                        <button
                          type="button"
                          disabled={busyId === ct.ticketCode}
                          onClick={() => void handleConvertContact(ct.ticketCode)}
                          className="mt-2 cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1 text-[11px] font-semibold text-white"
                        >
                          {isVn ? 'Chuyển thành Ticket CRM' : 'Convert to Support Ticket'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Thread Detail */}
        <div className="lg:col-span-7">
          {selectedTicket ? (
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="font-mono text-xs font-bold text-[#2E3C96]">
                    {selectedTicket.ticketCode} · {selectedTicket.ticketId}
                  </span>
                  <h2 className="font-display mt-1 text-lg font-bold text-[#1E2545]">
                    {selectedTicket.subject}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={isVn ? 'Chuyển trạng thái ticket' : 'Change ticket status'}
                    value={selectedTicket.status}
                    disabled={busyId === 'status'}
                    onChange={(e) => void handleStatusChange(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#1E2545]"
                  >
                    {TICKET_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.messageId}
                    className={`rounded-xl border p-3 text-xs ${
                      m.visibility === 'internal'
                        ? 'border-amber-200 bg-amber-50/80'
                        : 'border-slate-200 bg-[#F8FAFF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1E2545]">
                        {m.authorName} ({m.authorRole})
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500">
                        {m.visibility === 'internal' && <Lock className="h-3 w-3 text-amber-700" />}
                        <span>{m.visibility}</span>
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-slate-700">{m.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={(e) => void handleReply(e)} className="space-y-3 border-t border-slate-100 pt-4">
                {role !== 'KH' && (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-slate-600">
                      {isVn ? 'Chế độ hiển thị:' : 'Visibility:'}
                    </span>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="radio"
                        name="ticket-vis"
                        checked={replyVisibility === 'public'}
                        onChange={() => setReplyVisibility('public')}
                        className="accent-[#2E3C96]"
                      />
                      <span>{isVn ? 'Công khai (KH thấy)' : 'Public (Customer visible)'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-amber-800">
                      <input
                        type="radio"
                        name="ticket-vis"
                        checked={replyVisibility === 'internal'}
                        onChange={() => setReplyVisibility('internal')}
                        className="accent-amber-700"
                      />
                      <span>{isVn ? 'Ghi chú nội bộ (KH bị ẩn)' : 'Internal note (Staff only)'}</span>
                    </label>
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder={
                      role === 'KH' || replyVisibility === 'public'
                        ? isVn
                          ? 'Nhập nội dung phản hồi công khai...'
                          : 'Write public reply...'
                        : isVn
                          ? 'Nhập ghi chú nội bộ (chỉ nhân sự thấy)...'
                          : 'Write internal staff note...'
                    }
                    className="flex-1 rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'reply'}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white hover:bg-[#222D75]"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isVn ? 'Gửi' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              {isVn ? 'Chọn một ticket bên trái để xem hội thoại.' : 'Select a ticket to inspect messages.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
