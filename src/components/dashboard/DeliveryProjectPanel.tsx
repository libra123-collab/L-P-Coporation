import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { UserRoleCode } from '../../utils/heroData';
import {
  ChangeRequestItem,
  MilestoneItem,
  ProjectItem,
  TaskItem,
  approveChangeRequest,
  closeProject,
  confirmProjectSettlement,
  createProjectChangeRequest,
  createProjectTask,
  decideMilestoneAcceptance,
  fetchProjectDetail,
  fetchProjects,
  formatMoney,
  handoverProject,
  submitMilestoneDeliverable,
  updateTaskStatus,
} from '../../services/workflowService';

interface DeliveryProjectPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
}

export function DeliveryProjectPanel({ role, lang }: DeliveryProjectPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<{
    project: ProjectItem;
    milestones: MilestoneItem[];
    tasks: TaskItem[];
    changes: ChangeRequestItem[];
  } | null>(null);

  // KT Task & Milestone Submit inputs
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskMilestoneId, setNewTaskMilestoneId] = useState('');
  const [submitDocIdMap, setSubmitDocIdMap] = useState<Record<string, string>>({});
  const [submitShaMap, setSubmitShaMap] = useState<Record<string, string>>({});

  // KH Rework Comment
  const [reworkCommentMap, setReworkCommentMap] = useState<Record<string, string>>({});

  // Change Request Form
  const [crScope, setCrScope] = useState('');
  const [crCost, setCrCost] = useState('0');
  const [crDays, setCrDays] = useState('3');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchProjects();
      setProjects(list);
      const target = selectedId && list.some((p) => p.projectId === selectedId) ? selectedId : list[0]?.projectId || '';
      setSelectedId(target);
      if (target) {
        const d = await fetchProjectDetail(target);
        setDetail({
          project: d.project,
          milestones: d.milestones,
          tasks: d.tasks,
          changes: d.changes,
        });
      } else {
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách dự án.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const selectProject = async (projectId: string) => {
    setSelectedId(projectId);
    setError(null);
    try {
      const d = await fetchProjectDetail(projectId);
      setDetail({
        project: d.project,
        milestones: d.milestones,
        tasks: d.tasks,
        changes: d.changes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải chi tiết dự án.');
    }
  };

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusyId(id);
    try {
      await fn();
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !newTaskTitle.trim()) return;
    await runAction('new-task', async () => {
      await createProjectTask(detail.project.projectId, {
        title: newTaskTitle.trim(),
        milestoneId: newTaskMilestoneId || undefined,
      });
      setNewTaskTitle('');
    });
  };

  const handleCreateChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !crScope.trim()) return;
    await runAction('new-cr', async () => {
      await createProjectChangeRequest(detail.project.projectId, {
        proposedScope: crScope.trim(),
        impactCostMinor: Number(crCost) || 0,
        impactDays: Number(crDays) || 0,
      });
      setCrScope('');
      setNotice(isVn ? 'Đã tạo yêu cầu thay đổi phạm vi.' : 'Created change request.');
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1E2545]">
            {isVn ? 'Dự án, Mốc Nghiệm thu, Thay đổi & Bàn giao' : 'Projects, Milestones, Changes & Handover'}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Nghiệm thu (KH), tất toán tài chính (ACC), bàn giao (KT) và đóng hồ sơ (CS) là các cổng quyết định độc lập.'
              : 'Acceptance (KH), financial settlement (ACC), handover (KT), and close (CS) enforce independent backend gates.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadProjects()}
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

      {loading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isVn ? 'Đang tải danh sách dự án...' : 'Loading projects...'}</span>
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#1E2545]">
            {isVn ? 'Chưa có dự án nào trong phạm vi của bạn' : 'No projects in your scope'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Dự án chỉ được Admin (AD) mở sau khi báo giá được chấp thuận và đạt điều kiện đặt cọc (funding gate).'
              : 'Projects are assigned by AD once a quote is accepted and funding gate is met.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {projects.map((p) => (
              <button
                key={p.projectId}
                type="button"
                onClick={() => void selectProject(p.projectId)}
                className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold ${
                  selectedId === p.projectId
                    ? 'border-[#2E3C96] bg-[#2E3C96] text-white'
                    : 'border-slate-200 bg-white text-[#1E2545] hover:bg-slate-50'
                }`}
              >
                {p.projectCode} · {p.status} · scope v{p.scopeVersion}
              </button>
            ))}
          </div>

          {detail && (
            <div className="space-y-5">
              {/* Dual Gate Action Bar (UC-12, AT-11) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-xs">
                <div>
                  <span className="font-mono font-bold text-[#2E3C96]">{detail.project.projectCode}</span>
                  <span className="ml-2 font-semibold text-[#1E2545]">
                    {detail.project.status} · scope v{detail.project.scopeVersion}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {role === 'ACC' && (
                    <button
                      type="button"
                      disabled={busyId === 'settle'}
                      onClick={() =>
                        void runAction('settle', async () => {
                          await confirmProjectSettlement(detail.project.projectId);
                          setNotice('Kế toán (ACC) đã xác nhận tất toán đơn hàng.');
                        })
                      }
                      className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                    >
                      {isVn ? 'Xác nhận tất toán (ACC)' : 'Confirm Settlement'}
                    </button>
                  )}
                  {role === 'KT' && (
                    <button
                      type="button"
                      disabled={busyId === 'handover'}
                      onClick={() =>
                        void runAction('handover', async () => {
                          await handoverProject(detail.project.projectId, 'Bàn giao bản cuối đã được kiểm tra.');
                          setNotice('Đã bàn giao dự án (HANDED_OVER).');
                        })
                      }
                      className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 font-semibold text-white"
                    >
                      {isVn ? 'Bàn giao cuối (KT)' : 'Final Handover'}
                    </button>
                  )}
                  {role === 'CS' && (
                    <button
                      type="button"
                      disabled={busyId === 'close'}
                      onClick={() =>
                        void runAction('close', async () => {
                          await closeProject(detail.project.projectId);
                          setNotice('CS đã đóng hồ sơ dự án (CLOSED).');
                        })
                      }
                      className="cursor-pointer rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white"
                    >
                      {isVn ? 'Đóng hồ sơ (CS)' : 'Close Project'}
                    </button>
                  )}
                </div>
              </div>

              {/* Milestones & Acceptance / Rework */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
                <h2 className="font-display text-base font-bold text-[#1E2545]">
                  {isVn ? 'Các mốc Bàn giao & Nghiệm thu (Milestones)' : 'Project Milestones'}
                </h2>
                <div className="mt-3 space-y-3">
                  {detail.milestones.map((m) => (
                    <div key={m.milestoneId} className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#2E3C96]">#{m.seq} · {m.milestoneId}</span>
                          <h3 className="text-sm font-bold text-[#1E2545]">{m.title}</h3>
                          <p className="mt-0.5 text-slate-500">
                            {isVn ? 'Trạng thái:' : 'State:'} <strong>{m.status}</strong> ·{' '}
                            {isVn ? 'Vòng sửa:' : 'Rework rounds:'} {m.reworkRound ?? 0}
                          </p>
                        </div>

                        {role === 'KT' && (m.status === 'NOT_STARTED' || m.status === 'IN_PROGRESS' || m.status === 'REWORK_REQUIRED') && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              placeholder="Version ID (DOCV-...)"
                              value={submitDocIdMap[m.milestoneId] ?? ''}
                              onChange={(e) => setSubmitDocIdMap((prev) => ({ ...prev, [m.milestoneId]: e.target.value }))}
                              className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                            />
                            <input
                              type="text"
                              placeholder="Checksum SHA-256"
                              value={submitShaMap[m.milestoneId] ?? ''}
                              onChange={(e) => setSubmitShaMap((prev) => ({ ...prev, [m.milestoneId]: e.target.value }))}
                              className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={busyId === `sub-${m.milestoneId}`}
                              onClick={() =>
                                void runAction(`sub-${m.milestoneId}`, async () => {
                                  await submitMilestoneDeliverable(m.milestoneId, {
                                    deliverableVersionId: (submitDocIdMap[m.milestoneId] ?? '').trim(),
                                    checksumSha256: (submitShaMap[m.milestoneId] ?? '').trim(),
                                  });
                                  setNotice(`Đã nộp mốc ${m.title} chờ khách hàng nghiệm thu.`);
                                })
                              }
                              className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-[11px] font-semibold text-white"
                            >
                              {isVn ? 'Nộp bản giao' : 'Submit Deliverable'}
                            </button>
                          </div>
                        )}

                        {role === 'KH' && m.status === 'SUBMITTED' && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              placeholder={isVn ? 'Nhận xét (bắt buộc nếu trả lại)' : 'Feedback / rework reason'}
                              value={reworkCommentMap[m.milestoneId] ?? ''}
                              onChange={(e) => setReworkCommentMap((prev) => ({ ...prev, [m.milestoneId]: e.target.value }))}
                              className="w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(`app-${m.milestoneId}`, async () => {
                                  await decideMilestoneAcceptance(m.milestoneId, {
                                    decision: 'APPROVE',
                                    comment: (reworkCommentMap[m.milestoneId] ?? 'Đạt tiêu chí nghiệm thu.').trim(),
                                  });
                                  setNotice(`Đã nghiệm thu mốc ${m.title}.`);
                                })
                              }
                              className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                            >
                              {isVn ? 'Nghiệm thu (APPROVE)' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(`rew-${m.milestoneId}`, async () => {
                                  await decideMilestoneAcceptance(m.milestoneId, {
                                    decision: 'REWORK',
                                    comment: (reworkCommentMap[m.milestoneId] ?? '').trim(),
                                  });
                                  setNotice(`Đã yêu cầu sửa lại mốc ${m.title}.`);
                                })
                              }
                              className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700"
                            >
                              {isVn ? 'Yêu cầu sửa (REWORK)' : 'Request Rework'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tasks (KT Kanban) & Change Requests */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
                  <h2 className="font-display text-base font-bold text-[#1E2545]">
                    {isVn ? 'Công việc Thực hiện (Tasks)' : 'Project Tasks'}
                  </h2>
                  {role === 'KT' && (
                    <form onSubmit={(e) => void handleAddTask(e)} className="mt-3 flex flex-wrap gap-2">
                      <input
                        type="text"
                        required
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder={isVn ? 'Thêm công việc mới...' : 'New task title...'}
                        className="flex-1 rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs"
                      />
                      <select
                        aria-label="Mốc"
                        value={newTaskMilestoneId}
                        onChange={(e) => setNewTaskMilestoneId(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-[#F8FAFF] px-2.5 py-1.5 text-xs"
                      >
                        <option value="">{isVn ? 'Không gắn mốc' : 'General'}</option>
                        {detail.milestones.map((m) => (
                          <option key={m.milestoneId} value={m.milestoneId}>
                            #{m.seq} {m.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {isVn ? 'Thêm' : 'Add'}
                      </button>
                    </form>
                  )}

                  <ul className="mt-3 space-y-2 text-xs">
                    {detail.tasks.length === 0 ? (
                      <li className="text-slate-500">{isVn ? 'Chưa có công việc nào.' : 'No tasks yet.'}</li>
                    ) : (
                      detail.tasks.map((t) => (
                        <li key={t.taskId} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFF] px-3 py-2">
                          <span className="font-semibold text-[#1E2545]">{t.title}</span>
                          {role === 'KT' ? (
                            <select
                              aria-label={`Trạng thái ${t.title}`}
                              value={t.status}
                              onChange={(e) =>
                                void runAction(`task-${t.taskId}`, async () => {
                                  await updateTaskStatus(t.taskId, e.target.value as TaskItem['status']);
                                })
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                            >
                              <option value="TODO">TODO</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="BLOCKED">BLOCKED</option>
                              <option value="DONE">DONE</option>
                            </select>
                          ) : (
                            <span className="font-semibold text-[#2E3C96]">{t.status}</span>
                          )}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
                  <h2 className="font-display text-base font-bold text-[#1E2545]">
                    {isVn ? 'Yêu cầu Thay đổi Phạm vi (Change Requests)' : 'Change Requests'}
                  </h2>
                  {(role === 'KH' || role === 'CS' || role === 'KT') && (
                    <form onSubmit={(e) => void handleCreateChange(e)} className="mt-3 space-y-2">
                      <input
                        type="text"
                        required
                        value={crScope}
                        onChange={(e) => setCrScope(e.target.value)}
                        placeholder={isVn ? 'Nội dung thay đổi phạm vi...' : 'Proposed scope change...'}
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={crCost}
                          onChange={(e) => setCrCost(e.target.value)}
                          placeholder="Chênh lệch chi phí (VND)"
                          className="flex-1 rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          value={crDays}
                          onChange={(e) => setCrDays(e.target.value)}
                          placeholder="Số ngày thêm"
                          className="w-28 rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-1.5 text-xs tabular-nums"
                        />
                        <button
                          type="submit"
                          className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          {isVn ? 'Đề nghị' : 'Propose'}
                        </button>
                      </div>
                    </form>
                  )}

                  <ul className="mt-3 space-y-2 text-xs">
                    {detail.changes.length === 0 ? (
                      <li className="text-slate-500">{isVn ? 'Chưa có yêu cầu thay đổi nào.' : 'No change requests.'}</li>
                    ) : (
                      detail.changes.map((c) => (
                        <li key={c.changeId} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFF] p-3">
                          <div>
                            <p className="font-semibold text-[#1E2545]">{c.proposedScope}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {c.status} · {formatMoney(c.impactCostMinor, 'VND')} · +{c.impactDays}d
                            </p>
                          </div>
                          {(role === 'KH' || role === 'AD') && c.status !== 'APPLIED' && c.status !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(`cr-${c.changeId}`, async () => {
                                  await approveChangeRequest(c.changeId);
                                })
                              }
                              className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              {isVn ? 'Duyệt' : 'Approve'}
                            </button>
                          )}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
