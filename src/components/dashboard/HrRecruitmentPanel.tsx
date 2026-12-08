import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import type { DashboardLang } from '../../utils/dashboardLocale';
import type { StaffRoleCode, UserRoleCode } from '../../utils/heroData';
import { formatProvisionedCredentialsNote } from '../../utils/staffProvisioning';
import {
  HrApplicationItem,
  HrInterviewItem,
  HrJobPostItem,
  HrOnboardingItem,
  createHrApplication,
  createHrInterview,
  createHrJobPost,
  decideHrOnboarding,
  fetchHrApplications,
  fetchHrInterviews,
  fetchHrJobPosts,
  fetchHrOnboardingApprovals,
  proposeHrOnboarding,
  transitionHrApplication,
  transitionHrJobPost,
} from '../../services/workflowService';

interface HrRecruitmentPanelProps {
  role: UserRoleCode;
  lang: DashboardLang;
  mode: 'jobs' | 'candidates' | 'onboarding';
}

export function HrRecruitmentPanel({ role, lang, mode }: HrRecruitmentPanelProps) {
  const isVn = lang === 'VN';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [jobPosts, setJobPosts] = useState<HrJobPostItem[]>([]);
  const [applications, setApplications] = useState<HrApplicationItem[]>([]);
  const [interviews, setInterviews] = useState<HrInterviewItem[]>([]);
  const [onboardings, setOnboardings] = useState<HrOnboardingItem[]>([]);

  // New Job Post
  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('Engineering');
  const [jobRole, setJobRole] = useState<'KT' | 'ACC' | 'CS' | 'HR'>('KT');
  const [jobDesc, setJobDesc] = useState('');

  // New Candidate Application
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candRole, setCandRole] = useState<'KT' | 'ACC' | 'CS' | 'HR'>('KT');

  // Schedule Interview (AT-05 conflict check)
  const [ivAppId, setIvAppId] = useState('');
  const [ivInterviewerId, setIvInterviewerId] = useState('');
  const [ivStart, setIvStart] = useState('');
  const [ivEnd, setIvEnd] = useState('');

  // Onboarding Proposal (HR) & One-Time Approval Credential (AD)
  const [onbName, setOnbName] = useState('');
  const [onbRole, setOnbRole] = useState<'ACC' | 'CS' | 'KT' | 'HR'>('KT');
  const [onbEmail, setOnbEmail] = useState('');
  const [onbPos, setOnbPos] = useState('Kỹ sư hệ thống');
  const [adTempPasswords, setAdTempPasswords] = useState<Record<string, string>>({});
  const [issuedHandoff, setIssuedHandoff] = useState<{
    approvalId: string;
    name: string;
    email: string;
    role: StaffRoleCode;
    temporaryPassword: string;
    inviteToken: string;
    expiresAt: string;
  } | null>(null);

  const loadHr = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobs, apps, ivs, onbs] = await Promise.all([
        mode === 'jobs' || role === 'HR' ? fetchHrJobPosts() : Promise.resolve([]),
        mode === 'candidates' ? fetchHrApplications() : Promise.resolve([]),
        mode === 'candidates' ? fetchHrInterviews() : Promise.resolve([]),
        fetchHrOnboardingApprovals(),
      ]);
      setJobPosts(jobs);
      setApplications(apps);
      setInterviews(ivs);
      setOnboardings(onbs);
      if (apps[0] && !ivAppId) {
        setIvAppId(apps[0].applicationId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu tuyển dụng HR.');
    } finally {
      setLoading(false);
    }
  }, [ivAppId, mode, role]);

  useEffect(() => {
    void loadHr();
  }, [loadHr]);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusyId(id);
    try {
      await fn();
      await loadHr();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác HR thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateJob = async (e: FormEvent) => {
    e.preventDefault();
    await runAction('new-job', async () => {
      const jp = await createHrJobPost({
        title: jobTitle.trim(),
        department: jobDept.trim(),
        targetRole: jobRole,
        description: jobDesc.trim(),
      });
      setJobTitle('');
      setJobDesc('');
      setNotice(isVn ? `Đã tạo tin tuyển dụng ${jp.jobId} (${jp.status}).` : `Created job ${jp.jobId}.`);
    });
  };

  const handleCreateCandidate = async (e: FormEvent) => {
    e.preventDefault();
    await runAction('new-cand', async () => {
      const app = await createHrApplication({
        candidateName: candName.trim(),
        candidateEmail: candEmail.trim(),
        targetRole: candRole,
      });
      setCandName('');
      setCandEmail('');
      setNotice(isVn ? `Đã lưu hồ sơ ứng viên ${app.applicationId}.` : `Added candidate ${app.applicationId}.`);
    });
  };

  const handleScheduleInterview = async (e: FormEvent) => {
    e.preventDefault();
    await runAction('new-iv', async () => {
      const iv = await createHrInterview({
        applicationId: ivAppId.trim(),
        interviewerId: ivInterviewerId.trim(),
        scheduledStartAt: new Date(ivStart).toISOString(),
        scheduledEndAt: new Date(ivEnd).toISOString(),
      });
      setNotice(
        isVn
          ? `Đã đặt lịch phỏng vấn ${iv.interviewId}.`
          : `Scheduled interview ${iv.interviewId}.`,
      );
    });
  };

  const handleProposeOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    await runAction('new-onb', async () => {
      const item = await proposeHrOnboarding({
        name: onbName.trim(),
        targetRole: onbRole,
        suggestedEmail: onbEmail.trim().toLowerCase(),
        position: onbPos.trim() || undefined,
      });
      setOnbName('');
      setOnbEmail('');
      setNotice(
        isVn
          ? `Đã gửi đề xuất onboarding ${item.approvalId} chờ Admin (AD) phê duyệt.`
          : `Submitted onboarding proposal ${item.approvalId} for AD approval.`,
      );
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div>
          <h1 className="font-display flex items-center gap-2 text-xl font-bold text-[#1E2545]">
            <Users className="h-5 w-5 text-[#2E3C96]" aria-hidden="true" />
            <span>
              {mode === 'jobs'
                ? isVn
                  ? 'Tuyển dụng & Tin Đăng Tuyển (HR)'
                  : 'HR Job Requisitions & Posts'
                : mode === 'candidates'
                  ? isVn
                    ? 'Hồ sơ Ứng viên & Lịch Phỏng vấn'
                    : 'Candidates & Interviews'
                  : isVn
                    ? 'Đề xuất & Phê duyệt Onboarding Nhân sự'
                    : 'Staff Onboarding Approvals'}
            </span>
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isVn
              ? 'Miền HR tách biệt hoàn toàn khỏi yêu cầu khách hàng, báo giá, đơn hàng và tài liệu dự án. Phê duyệt onboarding KHÔNG tự động cấp quyền dự án.'
              : 'HR is strictly isolated from customer requests, orders, and project documents. Onboarding approval grants zero project access.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHr()}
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

      {issuedHandoff && (
        <div
          role="status"
          data-testid="hr-issued-credential-card"
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-xs text-emerald-950"
        >
          <p className="font-bold">
            {isVn
              ? `Thông tin kích hoạt 1 lần cho ${issuedHandoff.name} (${issuedHandoff.approvalId})`
              : `One-Time Activation Credential for ${issuedHandoff.name}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className="rounded border border-emerald-200 bg-white px-2 py-1 font-mono">
              Email: <strong>{issuedHandoff.email}</strong>
            </span>
            <span className="rounded border border-emerald-200 bg-white px-2 py-1 font-mono">
              {isVn ? 'MK tạm:' : 'Temp PW:'} <strong>{issuedHandoff.temporaryPassword}</strong>
            </span>
            <span className="rounded border border-emerald-200 bg-white px-2 py-1 font-mono break-all">
              {isVn ? 'Mã mời 1 lần:' : 'Invite Token:'} <strong>{issuedHandoff.inviteToken}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const text = formatProvisionedCredentialsNote(
                {
                  name: issuedHandoff.name,
                  email: issuedHandoff.email,
                  role: issuedHandoff.role,
                  inviteExpiresAt: issuedHandoff.expiresAt,
                },
                {
                  temporaryPassword: issuedHandoff.temporaryPassword,
                  inviteToken: issuedHandoff.inviteToken,
                },
                lang,
              );
              void navigator.clipboard?.writeText(text);
            }}
            className="mt-2.5 cursor-pointer rounded-lg border border-emerald-300 bg-white px-3 py-1 font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            {isVn ? 'Sao chép thông tin 1 lần' : 'Copy One-Time Credentials'}
          </button>
        </div>
      )}

      {/* Jobs Mode */}
      {mode === 'jobs' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateJob(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Tạo Tin Tuyển dụng Mới' : 'Create Job Post'}
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder={isVn ? 'Vị trí tuyển dụng' : 'Job title'}
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={jobDept}
                onChange={(e) => setJobDept(e.target.value)}
                placeholder={isVn ? 'Phòng ban' : 'Department'}
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <select
                aria-label={isVn ? 'Vai trò mục tiêu' : 'Target role'}
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value as 'KT' | 'ACC' | 'CS' | 'HR')}
                className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              >
                <option value="KT">KT — Kỹ thuật</option>
                <option value="CS">CS — Chăm sóc KH</option>
                <option value="ACC">ACC — Kế toán</option>
                <option value="HR">HR — Nhân sự</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder={isVn ? 'Mô tả yêu cầu công việc (>= 10 ký tự)...' : 'Role description...'}
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busyId === 'new-job'}
              className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
            >
              {isVn ? 'Lưu Nháp Tin Tuyển dụng' : 'Create Draft Job'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Danh sách Tin Tuyển dụng' : 'Job Posts'} ({jobPosts.length})
            </h2>
            {loading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isVn ? 'Đang tải...' : 'Loading...'}</span>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {jobPosts.map((jp) => (
                  <div key={jp.jobId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs">
                    <div>
                      <span className="font-mono font-bold text-[#2E3C96]">{jp.jobId}</span>
                      <span className="ml-2 font-semibold text-[#1E2545]">{jp.title}</span>
                      <span className="ml-2 rounded bg-white px-2 py-0.5 text-[11px] font-semibold border border-slate-200">
                        {jp.status} · {jp.targetRole}
                      </span>
                      <p className="mt-1 text-slate-600">{jp.description}</p>
                    </div>
                    <div className="flex gap-2">
                      {jp.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(jp.jobId, async () => {
                              await transitionHrJobPost(jp.jobId, 'PENDING_APPROVAL');
                            })
                          }
                          className="cursor-pointer rounded-lg bg-[#2E3C96] px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          {isVn ? 'Gửi AD duyệt' : 'Submit for AD'}
                        </button>
                      )}
                      {jp.status === 'PENDING_APPROVAL' && role === 'AD' && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(jp.jobId, async () => {
                              await transitionHrJobPost(jp.jobId, 'PUBLISHED');
                            })
                          }
                          className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          {isVn ? 'AD Xuất bản' : 'Publish'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Candidates & Interviews Mode */}
      {mode === 'candidates' && (
        <div className="space-y-4">
          <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={(e) => void handleCreateCandidate(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
              <h2 className="font-display text-base font-bold text-[#1E2545]">
                {isVn ? 'Thêm Hồ sơ Ứng viên' : 'Add Candidate Application'}
              </h2>
              <input
                type="text"
                required
                value={candName}
                onChange={(e) => setCandName(e.target.value)}
                placeholder={isVn ? 'Họ và tên ứng viên' : 'Candidate name'}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  required
                  value={candEmail}
                  onChange={(e) => setCandEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <select
                  aria-label={isVn ? 'Vị trí ứng tuyển' : 'Target role'}
                  value={candRole}
                  onChange={(e) => setCandRole(e.target.value as 'KT' | 'ACC' | 'CS' | 'HR')}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                >
                  <option value="KT">KT — Kỹ thuật</option>
                  <option value="CS">CS — Chăm sóc KH</option>
                  <option value="ACC">ACC — Kế toán</option>
                  <option value="HR">HR — Nhân sự</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busyId === 'new-cand'}
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
              >
                {isVn ? 'Thêm ứng viên' : 'Add Candidate'}
              </button>
            </form>

            <form onSubmit={(e) => void handleScheduleInterview(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#1E2545]">
                <CalendarClock className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                <span>{isVn ? 'Đặt lịch Phỏng vấn (Kiểm tra trùng lịch)' : 'Schedule Interview (Conflict Guard)'}</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={ivAppId}
                  onChange={(e) => setIvAppId(e.target.value)}
                  placeholder="APP-..."
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="text"
                  required
                  value={ivInterviewerId}
                  onChange={(e) => setIvInterviewerId(e.target.value)}
                  placeholder={isVn ? 'Mã người phỏng vấn (STF-...)' : 'Interviewer ID (STF-...)'}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="datetime-local"
                  required
                  value={ivStart}
                  onChange={(e) => setIvStart(e.target.value)}
                  aria-label={isVn ? 'Bắt đầu' : 'Start time'}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <input
                  type="datetime-local"
                  required
                  value={ivEnd}
                  onChange={(e) => setIvEnd(e.target.value)}
                  aria-label={isVn ? 'Kết thúc' : 'End time'}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'new-iv'}
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
              >
                {isVn ? 'Đặt lịch Phỏng vấn' : 'Schedule Interview'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#1E2545]">
              {isVn ? 'Danh sách Ứng viên' : 'Applications'} ({applications.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {applications.map((app) => (
                <div key={app.applicationId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#2E3C96]">{app.applicationId}</span>
                    <span className="ml-2 font-semibold text-[#1E2545]">{app.candidateName}</span>
                    <span className="ml-2 text-slate-500">({app.candidateEmail})</span>
                    <span className="ml-2 rounded bg-white px-2 py-0.5 font-semibold border border-slate-200">
                      {app.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {app.status === 'RECEIVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(app.applicationId, async () => {
                            await transitionHrApplication(app.applicationId, 'SCREENING');
                          })
                        }
                        className="cursor-pointer rounded-lg bg-[#2E3C96] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Screening
                      </button>
                    )}
                    {(app.status === 'SCREENING' || app.status === 'INTERVIEW') && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(app.applicationId, async () => {
                            await transitionHrApplication(app.applicationId, 'OFFERED');
                          })
                        }
                        className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Offer
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {interviews.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold text-slate-600">
                  {isVn ? 'Lịch Phỏng vấn Đã đặt' : 'Scheduled Interviews'} ({interviews.length})
                </h3>
                <div className="mt-2 space-y-2">
                  {interviews.map((iv) => (
                    <div key={iv.interviewId} className="rounded-lg border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs tabular-nums">
                      <span className="font-mono font-bold text-[#2E3C96]">{iv.interviewId}</span> · App {iv.applicationId} · Interviewer {iv.interviewerId} · {new Date(iv.scheduledStartAt).toLocaleString('vi-VN')} → {new Date(iv.scheduledEndAt).toLocaleTimeString('vi-VN')}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Onboarding Mode (HR proposes -> AD approves with password, AT-12 zero project access) */}
      {mode === 'onboarding' && (
        <div className="space-y-4">
          {role === 'HR' && (
            <form onSubmit={(e) => void handleProposeOnboarding(e)} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5">
              <h2 className="font-display flex items-center gap-2 text-base font-bold text-[#1E2545]">
                <UserCheck className="h-4 w-4 text-[#2E3C96]" aria-hidden="true" />
                <span>{isVn ? 'Đề xuất Onboarding Nhân sự Mới (Chờ AD Cấp Tài khoản)' : 'Propose Staff Onboarding'}</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={onbName}
                  onChange={(e) => setOnbName(e.target.value)}
                  placeholder={isVn ? 'Họ tên nhân sự' : 'Full name'}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <select
                  aria-label={isVn ? 'Vai trò đề xuất' : 'Target role'}
                  value={onbRole}
                  onChange={(e) => setOnbRole(e.target.value as 'ACC' | 'CS' | 'KT' | 'HR')}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                >
                  <option value="KT">KT — Kỹ thuật</option>
                  <option value="CS">CS — Chăm sóc KH</option>
                  <option value="ACC">ACC — Kế toán</option>
                  <option value="HR">HR — Tuyển dụng</option>
                </select>
                <input
                  type="email"
                  required
                  value={onbEmail}
                  onChange={(e) => setOnbEmail(e.target.value)}
                  placeholder="tencuoi.kt@lsstudio.com"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={onbPos}
                  onChange={(e) => setOnbPos(e.target.value)}
                  placeholder={isVn ? 'Chức danh' : 'Position'}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'new-onb'}
                className="cursor-pointer rounded-xl bg-[#2E3C96] px-4 py-2 text-xs font-semibold text-white"
              >
                {isVn ? 'Gửi đề xuất Onboarding cho Admin' : 'Submit Proposal to AD'}
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#1E2545]">
                {isVn ? 'Hàng đợi Phê duyệt Onboarding' : 'Onboarding Approvals'} ({onboardings.length})
              </h2>
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVn ? 'AT-12: Duyệt onboarding cấp 0 quyền dự án' : 'AT-12: Zero project access granted'}</span>
              </span>
            </div>

            {onboardings.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isVn ? 'Chưa có hồ sơ đề xuất onboarding nào.' : 'No onboarding approvals found.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {onboardings.map((onb) => (
                  <div key={onb.approvalId} className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-[#2E3C96]">{onb.approvalId}</span>
                        <span className="ml-2 font-semibold text-[#1E2545]">
                          {onb.name} ({onb.targetRole})
                        </span>
                        <span className="ml-2 text-slate-500">· {onb.suggestedEmail}</span>
                      </div>
                      <span className="rounded bg-white px-2 py-0.5 font-semibold border border-slate-200">
                        {onb.status}
                      </span>
                    </div>

                    {onb.provisionedEmail && (
                      <p className="mt-1 text-emerald-700">
                        {isVn ? 'Đã cấp tài khoản:' : 'Provisioned:'}{' '}
                        <span className="font-mono font-semibold">{onb.provisionedEmail}</span>
                      </p>
                    )}

                    {role === 'AD' && onb.status === 'PENDING' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
                        <input
                          type="text"
                          value={adTempPasswords[onb.approvalId] ?? ''}
                          onChange={(e) =>
                            setAdTempPasswords((prev) => ({
                              ...prev,
                              [onb.approvalId]: e.target.value,
                            }))
                          }
                          placeholder={
                            isVn
                              ? 'MK tạm CSPRNG (bỏ trống để tự sinh + mã mời 1 lần)'
                              : 'Optional temp password (blank = auto-CSPRNG)'
                          }
                          className="min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === onb.approvalId}
                          onClick={() =>
                            void runAction(onb.approvalId, async () => {
                              const customPw = (adTempPasswords[onb.approvalId] ?? '').trim();
                              const res = await decideHrOnboarding(onb.approvalId, {
                                decision: 'APPROVED',
                                ...(customPw ? { temporaryPassword: customPw } : {}),
                              });
                              if (res.onboardingCredential) {
                                const resolvedRole: StaffRoleCode =
                                  onb.targetRole === 'AD' ||
                                  onb.targetRole === 'ACC' ||
                                  onb.targetRole === 'CS' ||
                                  onb.targetRole === 'KT' ||
                                  onb.targetRole === 'HR'
                                    ? onb.targetRole
                                    : 'KT';
                                setIssuedHandoff({
                                  approvalId: onb.approvalId,
                                  name: onb.name,
                                  email: res.onboardingApproval.provisionedEmail || onb.suggestedEmail,
                                  role: resolvedRole,
                                  temporaryPassword: res.onboardingCredential.temporaryPassword,
                                  inviteToken: res.onboardingCredential.inviteToken,
                                  expiresAt: res.onboardingCredential.expiresAt,
                                });
                              }
                              setNotice(
                                isVn
                                  ? `Admin đã duyệt onboarding ${onb.approvalId} và tạo tài khoản ${onb.suggestedEmail} (chưa gán dự án, bắt buộc đổi mật khẩu lần đầu).`
                                  : `Approved onboarding ${onb.approvalId}.`,
                              );
                            })
                          }
                          className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                        >
                          {isVn ? 'AD Phê duyệt & Cấp mã mời 1 lần' : 'Approve & Issue Invite'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === onb.approvalId}
                          onClick={() =>
                            void runAction(onb.approvalId, async () => {
                              await decideHrOnboarding(onb.approvalId, {
                                decision: 'REJECTED',
                                note: 'Từ chối từ bảng quản trị AD.',
                              });
                            })
                          }
                          className="cursor-pointer rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700"
                        >
                          {isVn ? 'Từ chối' : 'Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
