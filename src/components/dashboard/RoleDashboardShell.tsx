import { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LayoutGrid,
  ListChecks,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AuthUser, UserRoleCode } from '../../utils/heroData';
import {
  DashboardNavItem,
  DashboardNotification,
  RoleRecord,
  addRoleRecord,
  getRoleDashboardConfig,
  processRoleRecordAction,
} from '../../utils/dashboardData';
import {
  DashboardLang,
  localizeDashboardConfig,
  localizeRoleRecords,
} from '../../utils/dashboardLocale';
import { fromDashboardLang, toDashboardLang } from '../../utils/i18n';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  StorageSyncStatus,
  detectCurrentClientPlatform,
  formatStorageTargetLabel,
} from '../../utils/storageRouting';
import {
  DashboardSettingsState,
  PersistedRoleRecord,
  changeStaffPassword,
  fetchDashboardState,
  markDashboardNotificationsRead,
  saveDashboardSettings,
  syncWorkspaceRecordToTargetDb,
  toggleScheduleSlotState,
  updateWorkspaceRecordStatus,
} from '../../services/userStorageService';
import { validateStaffSelfPasswordChange } from '../../utils/staffProvisioning';
import {
  DashboardSummaryResponse,
  WorkflowNotificationItem,
  fetchDashboardSummary,
  fetchNotifications,
  markNotificationRead,
} from '../../services/workflowService';
import { DashboardOverview } from './DashboardOverview';
import { RoleModuleView } from './RoleModuleView';

interface RoleDashboardShellProps {
  user: AuthUser;
  storageStatus: StorageSyncStatus | null;
  onUpdateUserName: (nextName: string) => void;
  onUpdateMfaStatus?: (mfaEnabled: boolean, mfaVerified: boolean) => void;
  onPasswordRotated?: (updatedUser?: AuthUser) => void;
  onRequestAdminSignIn?: () => void;
  onBackToWebsite: () => void;
  onSignOut: () => void;
}

function mapPersistedRecord(rec: PersistedRoleRecord, fallbackOwner: string): RoleRecord {
  const updatedLabel = rec.updatedAt
    ? new Date(rec.updatedAt).toLocaleDateString('vi-VN')
    : 'Hôm nay';
  return {
    id: rec.recordId,
    moduleId: rec.moduleId,
    code: rec.code || rec.recordId,
    title: rec.title,
    subtitle: rec.subtitle || '',
    owner: rec.owner || fallbackOwner,
    metricValue: rec.metricValue || 'Active',
    date: updatedLabel,
    status: rec.status,
    actionLabel: rec.actionLabel || 'Xử lý',
    completedLabel: rec.completedLabel || 'Hoàn tất',
    assignedRole: rec.assignedRole,
  };
}

function SidebarGlyph({ iconKey }: { iconKey: DashboardNavItem['iconKey'] }) {
  switch (iconKey) {
    case 'grid':
      return <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'list':
      return <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'calendar':
      return <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'book':
      return <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'chat':
      return <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'award':
      return <Award className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'settings':
      return <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function RoleDashboardShell({
  user,
  storageStatus,
  onUpdateUserName,
  onUpdateMfaStatus,
  onPasswordRotated,
  onRequestAdminSignIn,
  onBackToWebsite,
  onSignOut,
}: RoleDashboardShellProps) {
  const { language, setLanguage, toggleLanguage } = useLanguage();
  const lang: DashboardLang = toDashboardLang(language);
  const baseConfig = getRoleDashboardConfig(user.role);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [records, setRecords] = useState<RoleRecord[]>([]);
  const [notifications, setNotifications] = useState<DashboardNotification[]>(
    () => baseConfig.initialNotifications,
  );
  const [completedScheduleIds, setCompletedScheduleIds] = useState<string[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isLiveDb, setIsLiveDb] = useState(false);
  const [usingSampleData, setUsingSampleData] = useState(false);
  const [liveSummary, setLiveSummary] = useState<DashboardSummaryResponse | null>(null);
  const [refreshingSummary, setRefreshingSummary] = useState(false);
  const [liveNotifications, setLiveNotifications] = useState<WorkflowNotificationItem[]>([]);

  // Forced first-login password rotation gate state
  const [gateCurrentPassword, setGateCurrentPassword] = useState('');
  const [gateNewPassword, setGateNewPassword] = useState('');
  const [gateConfirmPassword, setGateConfirmPassword] = useState('');
  const [gateShowPasswords, setGateShowPasswords] = useState(false);
  const [gateSubmitting, setGateSubmitting] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Hydrate unified dashboard state from MongoDB whenever authenticated user/role changes
  useEffect(() => {
    const nextConfig = getRoleDashboardConfig(user.role);
    let cancelled = false;

    setActiveTab('overview');
    setSearchQuery('');
    setActionError(null);
    setDashboardError(null);
    setLiveSummary(null);
    setLiveNotifications([]);

    if (user.mustChangePassword) {
      setDashboardLoading(false);
      return;
    }

    setDashboardLoading(true);

    void fetchDashboardState()
      .then(async (state) => {
        if (cancelled) return;
        if (state.dbConnected) {
          setIsLiveDb(true);
          setUsingSampleData(false);
          setRecords(state.records.map((r) => mapPersistedRecord(r, user.name)));
          setCompletedScheduleIds(state.completedScheduleIds);
          setNotifications(
            nextConfig.initialNotifications.map((n) => ({
              ...n,
              unread: n.unread && !state.notificationsReadIds.includes(n.id),
            })),
          );
          if (state.settings) {
            setEmailAlerts(state.settings.emailAlerts);
            if (state.settings.displayName && state.settings.displayName !== user.name) {
              onUpdateUserName(state.settings.displayName);
            }
          }
          const [summaryRes, notifRes] = await Promise.all([
            fetchDashboardSummary().catch(() => null),
            fetchNotifications().catch(() => [] as WorkflowNotificationItem[]),
          ]);
          if (cancelled) return;
          if (summaryRes) setLiveSummary(summaryRes);
          setLiveNotifications(notifRes);
        } else {
          setIsLiveDb(false);
          setUsingSampleData(true);
          setRecords(nextConfig.initialRecords);
          setNotifications(nextConfig.initialNotifications);
          setCompletedScheduleIds([]);
          setDashboardError(
            state.error || 'MongoDB chưa kết nối — đang hiển thị dữ liệu mẫu (Demo Preview).',
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setIsLiveDb(false);
        setUsingSampleData(true);
        setRecords(nextConfig.initialRecords);
        setNotifications(nextConfig.initialNotifications);
        setCompletedScheduleIds([]);
        setDashboardError(
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu thực — đang hiển thị dữ liệu mẫu.',
        );
      })
      .finally(() => {
        if (!cancelled) {
          setDashboardLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user.email, user.role, user.mustChangePassword]);

  const isVn = lang === 'VN';
  const config = localizeDashboardConfig(baseConfig, lang);
  const localizedRecords = localizeRoleRecords(records, user.role, lang);
  const isLiveWorkflowMode = isLiveDb && !usingSampleData;
  const localizedNotifications: DashboardNotification[] = isLiveWorkflowMode
    ? liveNotifications.map((n) => ({
        id: n.notificationId,
        title: n.body ? `${n.title} — ${n.body}` : n.title,
        time: new Date(n.createdAt).toLocaleString(isVn ? 'vi-VN' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
        }),
        unread: !n.readAt,
      }))
    : notifications.map((notif, idx) => ({
        ...notif,
        title: config.initialNotifications[idx]?.title ?? notif.title,
        time: config.initialNotifications[idx]?.time ?? notif.time,
      }));

  const activeNavItem = config.sidebarItems.find((item) => item.id === activeTab);
  const activeSectionTitle = activeNavItem
    ? isVn
      ? activeNavItem.viLabel
      : activeNavItem.label
    : config.portalLabel;

  const unreadCount = localizedNotifications.filter((n) => n.unread).length;
  const initials =
    user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || user.role;

  const activePlatform = storageStatus?.platform ?? user.platform ?? detectCurrentClientPlatform();

  const handleLoadSamplePreview = () => {
    setActionError(null);
    setUsingSampleData(true);
    setRecords(baseConfig.initialRecords);
  };

  const handleExitSamplePreview = async () => {
    setActionError(null);
    setDashboardLoading(true);
    try {
      const state = await fetchDashboardState();
      if (state.dbConnected) {
        setIsLiveDb(true);
        setUsingSampleData(false);
        setRecords(state.records.map((r) => mapPersistedRecord(r, user.name)));
        setCompletedScheduleIds(state.completedScheduleIds);
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể tải lại dữ liệu thực MongoDB.'
            : 'Unable to reload live MongoDB records.',
      );
    } finally {
      setDashboardLoading(false);
    }
  };

  const handleProcessRecord = async (recordId: string, nextRole?: UserRoleCode) => {
    setActionError(null);
    if (!isLiveDb || usingSampleData) {
      setActionError(
        isVn
          ? 'Đang ở chế độ Xem thử (Chỉ đọc) hoặc MongoDB chưa kết nối — không thể ghi vào cơ sở dữ liệu thực.'
          : 'Demo Preview is read-only — cannot save record updates to live MongoDB.',
      );
      return;
    }

    const currentItem = records.find((item) => item.id === recordId);
    const updatedItem = processRoleRecordAction(records, recordId, nextRole).find(
      (item) => item.id === recordId,
    );
    if (!updatedItem || !currentItem) return;

    try {
      await updateWorkspaceRecordStatus(recordId, {
        status: updatedItem.status,
        metricValue: updatedItem.metricValue,
        title: updatedItem.title,
        subtitle: updatedItem.subtitle,
        assignedRole: updatedItem.assignedRole,
      });
      setRecords((prev) => processRoleRecordAction(prev, recordId, nextRole));
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể cập nhật bản ghi trong MongoDB.'
            : 'Unable to update record in MongoDB.',
      );
    }
  };

  const handleAddRecord = async (input: {
    moduleId: string;
    title: string;
    subtitle: string;
    metricValue: string;
    actionLabel: string;
    completedLabel: string;
    assignedRole?: UserRoleCode;
  }) => {
    setActionError(null);
    if (!isLiveDb || usingSampleData) {
      setActionError(
        isVn
          ? 'Đang ở chế độ Xem thử (Chỉ đọc) hoặc MongoDB chưa kết nối — không thể tạo bản ghi mới vào DB thực.'
          : 'Demo Preview is read-only — cannot create live records.',
      );
      return;
    }

    const [createdItem] = addRoleRecord(records, input);
    if (!createdItem) return;

    try {
      await syncWorkspaceRecordToTargetDb({
        recordId: createdItem.id,
        moduleId: createdItem.moduleId,
        code: createdItem.code,
        title: createdItem.title,
        subtitle: createdItem.subtitle,
        metricValue: createdItem.metricValue,
        status: createdItem.status,
        actionLabel: createdItem.actionLabel,
        completedLabel: createdItem.completedLabel,
        assignedRole: createdItem.assignedRole,
      });
      setRecords((prev) => [createdItem, ...prev]);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể lưu bản ghi mới vào MongoDB.'
            : 'Unable to save record to MongoDB.',
      );
    }
  };

  const handleToggleScheduleSlot = async (slotId: string) => {
    setActionError(null);
    if (!isLiveDb || usingSampleData) {
      setActionError(
        isVn
          ? 'Đang ở chế độ Xem thử (Chỉ đọc) hoặc MongoDB chưa kết nối — không thể lưu trạng thái lịch.'
          : 'Demo Preview is read-only — cannot save schedule state.',
      );
      return;
    }
    const nextCompleted = !completedScheduleIds.includes(slotId);
    try {
      const updatedIds = await toggleScheduleSlotState(slotId, nextCompleted);
      setCompletedScheduleIds(updatedIds);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể cập nhật trạng thái lịch.'
            : 'Unable to save schedule item.',
      );
    }
  };

  const handleRefreshSummary = async () => {
    if (!isLiveDb || usingSampleData) return;
    setRefreshingSummary(true);
    setActionError(null);
    try {
      const [summaryRes, notifRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchNotifications().catch(() => liveNotifications),
      ]);
      setLiveSummary(summaryRes);
      setLiveNotifications(notifRes);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isVn
            ? 'Không thể làm mới dữ liệu tổng quan từ MongoDB.'
            : 'Unable to refresh summary metrics.',
      );
    } finally {
      setRefreshingSummary(false);
    }
  };

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setActionError(null);
    setMobileDrawerOpen(false);
    if (tabId === 'overview' && isLiveDb && !usingSampleData) {
      void fetchDashboardSummary().then(setLiveSummary).catch(() => {});
      void fetchNotifications().then(setLiveNotifications).catch(() => {});
    }
  };

  const markSingleNotificationRead = async (notificationId: string) => {
    if (!isLiveWorkflowMode) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, unread: false } : n)),
      );
      return;
    }
    const nowIso = new Date().toISOString();
    setLiveNotifications((prev) =>
      prev.map((n) =>
        n.notificationId === notificationId ? { ...n, readAt: n.readAt ?? nowIso } : n,
      ),
    );
    try {
      await markNotificationRead(notificationId);
    } catch {
      // Ignore error on background read ack
    }
  };

  const markAllNotificationsRead = async () => {
    if (isLiveWorkflowMode) {
      const unreadIds = liveNotifications.filter((n) => !n.readAt).map((n) => n.notificationId);
      const nowIso = new Date().toISOString();
      setLiveNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
      try {
        await Promise.all(unreadIds.map((id) => markNotificationRead(id)));
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Không thể lưu trạng thái đã đọc thông báo.',
        );
      }
      return;
    }
    const readIds = notifications.map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (!isLiveDb) return;
    try {
      await markDashboardNotificationsRead(readIds);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể lưu trạng thái đã đọc thông báo.',
      );
    }
  };

  const handleSaveSettings = async (next: DashboardSettingsState) => {
    const res = await saveDashboardSettings(next);
    onUpdateUserName(res.settings.displayName);
    setEmailAlerts(res.settings.emailAlerts);
    setLanguage(fromDashboardLang(res.settings.preferredLang));
    return res;
  };

  return (
    <div
      data-testid="role-dashboard-shell"
      data-role={user.role}
      className="min-h-screen w-full bg-[#18204B] p-0 sm:p-3 lg:p-4"
    >
      <div className="mx-auto flex min-h-screen max-w-[1440px] overflow-hidden bg-[#F4F6FB] text-[#1E2545] shadow-[0_24px_70px_rgba(15,23,42,0.4)] sm:min-h-[calc(100vh-2rem)] sm:rounded-3xl">
        {/* Unified Modern Sidebar (Desktop) */}
        <aside
          aria-label={isVn ? 'Thanh điều hướng quản trị' : 'Role navigation'}
          className="hidden w-[244px] shrink-0 flex-col justify-between border-r border-white/10 bg-[#1E2659] px-4 py-6 text-white lg:flex"
        >
          <div>
            {/* Brand & Active Role Portal */}
            <div className="border-b border-white/10 px-2 pb-5">
              <div className="flex items-center gap-2.5">
                <svg viewBox="0 0 36 36" className="h-6 w-6 shrink-0" aria-hidden="true">
                  <defs>
                    <linearGradient id="dash-brand-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#38BDF8" />
                      <stop offset="100%" stopColor="#C4B5FD" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M18 2C19.6 11.4 24.6 16.4 34 18C24.6 19.6 19.6 24.6 18 34C16.4 24.6 11.4 19.6 2 18C11.4 16.4 16.4 11.4 18 2Z"
                    fill="url(#dash-brand-grad)"
                  />
                </svg>
                <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap text-white">
                  L&P
                </span>
              </div>
              <p className="mt-1.5 pl-8.5 text-xs font-medium text-indigo-200/90">
                {config.portalLabel} · {config.roleCode}
              </p>
            </div>

            {/* Clean Single-Line Navigation Links */}
            <nav className="mt-5 space-y-1" aria-label={isVn ? 'Danh mục chức năng' : 'Dashboard sections'}>
              {config.sidebarItems.map((item) => {
                const isActive = activeTab === item.id;
                const labelText = isVn ? item.viLabel : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13px] transition-colors ${
                      isActive
                        ? 'bg-white font-semibold text-[#1E2659] shadow-xs'
                        : 'font-medium text-indigo-100/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <SidebarGlyph iconKey={item.iconKey} />
                    <span className="truncate whitespace-nowrap">{labelText}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-1 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onBackToWebsite}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-medium text-indigo-200 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{isVn ? 'Trang chủ Web' : 'L&P Site'}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{isVn ? 'Đăng xuất' : 'Log Out'}</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileDrawerOpen && (
          <div
            className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileDrawerOpen(false);
            }}
          >
            <aside className="flex h-full w-64 flex-col justify-between bg-[#1E2659] p-5 text-white shadow-2xl">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-5">
                  <div>
                    <span className="font-display text-lg font-bold text-white">L&P</span>
                    <p className="text-xs text-indigo-200">
                      {config.roleTitle} ({config.roleCode})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label={isVn ? 'Đóng menu điều hướng' : 'Close dashboard menu'}
                    className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/10"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="mt-4 space-y-1">
                  {config.sidebarItems.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm ${
                          isActive
                            ? 'bg-white font-semibold text-[#1E2659]'
                            : 'font-medium text-indigo-100 hover:bg-white/10'
                        }`}
                      >
                        <SidebarGlyph iconKey={item.iconKey} />
                        <span>{isVn ? item.viLabel : item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="space-y-1.5 border-t border-white/15 pt-4">
                <button
                  type="button"
                  onClick={onBackToWebsite}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-indigo-100 hover:bg-white/10"
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  <span>{isVn ? 'Trang chủ Web' : 'L&P Site'}</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isVn ? 'Đăng xuất' : 'Log Out'}</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Right Main Content Canvas */}
        <div className="flex min-w-0 flex-1 flex-col bg-[#F4F6FB]">
          {/* Dashboard Top Bar */}
          <header className="relative z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-b border-slate-200/80 bg-white/80 px-4 py-3.5 backdrop-blur-xs sm:flex-nowrap sm:px-7">
            <div className="flex items-center gap-3 sm:min-w-0 sm:flex-1">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label={isVn ? 'Mở menu quản trị' : 'Open dashboard menu'}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E2659] shadow-xs lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="hidden items-center gap-2 text-xs font-medium whitespace-nowrap text-slate-500 xl:flex">
                <span>{config.portalLabel}</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[#1E2545]">{activeSectionTitle}</span>
              </div>

              <div className="relative hidden w-full max-w-[320px] sm:block xl:ml-3">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isVn ? 'Tìm tài khoản, sự kiện, nhật ký...' : 'Search workspace...'}
                  aria-label={isVn ? 'Tìm kiếm trong bảng điều khiển' : 'Search workspace'}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2 pr-9 pl-3.5 text-xs text-[#1E2545] placeholder:text-slate-400 focus:border-[#4353C9] focus:bg-white focus:outline-none"
                />
                <Search
                  className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Right Utility Controls: Lang, Messages, Bell, Profile */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={toggleLanguage}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[#1E2545] transition-colors hover:bg-white sm:px-3"
                aria-label={isVn ? 'Chuyển đổi ngôn ngữ' : 'Switch dashboard language'}
              >
                <span className="sm:hidden">{lang}</span>
                <span className="hidden sm:inline">{lang === 'VN' ? 'Tiếng Việt' : 'English'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </button>

              {/* Messages Popover Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMessagesOpen((prev) => !prev);
                    setNotifOpen(false);
                    setProfileMenuOpen(false);
                  }}
                  aria-label={isVn ? 'Mở tin nhắn nội bộ' : 'Open messages'}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E2545] transition-colors hover:bg-[#F4F6FB]"
                >
                  <Mail className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
                {messagesOpen && (
                  <div className="absolute top-full right-0 z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#1E2545]">
                        {isVn ? 'Tin nhắn bộ phận' : 'Team Messages'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setMessagesOpen(false)}
                        className="cursor-pointer text-[11px] font-semibold text-[#2E3C96]"
                      >
                        {isVn ? 'Đóng' : 'Close'}
                      </button>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {config.linkedContacts.map((c) => (
                        <div key={c.id} className="rounded-xl bg-[#F8FAFF] p-2.5 text-xs">
                          <p className="font-semibold text-[#1E2545]">{c.name}</p>
                          <p className="mt-0.5 text-slate-500">{c.department}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Notifications Popover Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setMessagesOpen(false);
                    setProfileMenuOpen(false);
                  }}
                  aria-label={
                    isVn
                      ? `Thông báo (${unreadCount} chưa đọc)`
                      : `Notifications (${unreadCount} unread)`
                  }
                  className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E2545] transition-colors hover:bg-[#F4F6FB]"
                >
                  <Bell className="h-4.5 w-4.5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#2E3C96] px-1 text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute top-full right-0 z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#1E2545]">
                        {isVn ? 'Thông báo hệ thống' : 'Notifications'}
                      </p>
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="cursor-pointer text-[11px] font-semibold text-[#2E3C96]"
                      >
                        {isVn ? 'Đánh dấu đã đọc' : 'Mark all read'}
                      </button>
                    </div>
                    <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                      {localizedNotifications.length === 0 ? (
                        <li className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                          {isVn ? 'Chưa có thông báo mới.' : 'No notifications yet.'}
                        </li>
                      ) : (
                        localizedNotifications.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => void markSingleNotificationRead(item.id)}
                              className={`w-full cursor-pointer rounded-xl p-2.5 text-left text-xs transition-colors ${
                                item.unread
                                  ? 'bg-[#EEF2FA] font-medium text-[#1E2545] hover:bg-[#E1E8F8]'
                                  : 'bg-slate-50 text-slate-600'
                              }`}
                            >
                              <p>{item.title}</p>
                              <p className="mt-1 text-[10px] text-slate-400">{item.time}</p>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                )}
              </div>

              {/* User Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((prev) => !prev);
                    setNotifOpen(false);
                    setMessagesOpen(false);
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl py-1 pr-2 pl-1 transition-colors hover:bg-[#F4F6FB]"
                  aria-expanded={profileMenuOpen}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2E3C96] text-xs font-bold text-white">
                    {initials}
                  </div>
                  <div className="hidden text-left sm:block">
                    <p className="max-w-[130px] truncate text-xs font-bold text-[#1E2545]">
                      {user.name}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {config.roleTitle} ({user.role})
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute top-full right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="truncate text-xs font-bold text-[#1E2545]">{user.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                      <p className="mt-1 text-[11px] font-semibold text-[#2E3C96]">
                        {formatStorageTargetLabel(activePlatform, lang)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleSelectTab('settings');
                      }}
                      className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-[#F4F6FB]"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVn ? 'Cài đặt & Kết nối DB' : 'Settings & DB Check'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onBackToWebsite}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-[#F4F6FB]"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVn ? 'Trang chủ L&P' : 'L&P Website'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVn ? 'Đăng xuất' : 'Log Out'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="relative w-full basis-full sm:hidden">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isVn ? 'Tìm tài khoản, sự kiện, nhật ký...' : 'Search workspace...'}
                aria-label={isVn ? 'Tìm kiếm nhanh trên di động' : 'Mobile workspace search'}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFF] py-2 pr-9 pl-3.5 text-xs text-[#1E2545] placeholder:text-slate-400 focus:border-[#4353C9] focus:bg-white focus:outline-none"
              />
              <Search
                className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </header>

          {/* Main Scrollable Dashboard Content */}
          <main className="flex-1 overflow-y-auto px-4 pt-5 pb-8 sm:px-7">
            {user.mustChangePassword ? (
              <div
                data-testid="forced-password-change-gate"
                className="mx-auto mt-6 max-w-xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#1E2545]">
                      {isVn
                        ? 'Bắt buộc đổi mật khẩu tạm trước khi sử dụng'
                        : 'Mandatory Password Rotation Required'}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {isVn
                        ? 'Tài khoản nhân sự của bạn đang dùng mật khẩu cấp tạm thời. Vui lòng thiết lập mật khẩu cá nhân mạnh (tối thiểu 8 ký tự, gồm chữ cái và chữ số, không trùng ngày sinh hoặc chỉ 8 chữ số) để mở khóa cổng làm việc.'
                        : 'Your staff account is using a temporary issued password. Set a strong personal password (at least 8 characters with letters and digits, not derived from birth date or 8 digits only) to unlock your workspace.'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setGateError(null);
                    const check = validateStaffSelfPasswordChange({
                      currentPassword: gateCurrentPassword,
                      newPassword: gateNewPassword,
                      confirmPassword: gateConfirmPassword,
                      email: user.email,
                      lang,
                    });
                    if (!check.valid) {
                      setGateError(
                        check.error ??
                          (isVn
                            ? 'Thông tin mật khẩu chưa đạt chuẩn bảo mật.'
                            : 'Password does not meet security requirements.'),
                      );
                      return;
                    }
                    setGateSubmitting(true);
                    try {
                      const res = await changeStaffPassword({
                        currentPassword: gateCurrentPassword,
                        newPassword: gateNewPassword,
                        confirmPassword: gateConfirmPassword,
                      });
                      setGateCurrentPassword('');
                      setGateNewPassword('');
                      setGateConfirmPassword('');
                      onPasswordRotated?.(
                        res.user ?? {
                          ...user,
                          mustChangePassword: false,
                        },
                      );
                    } catch (err) {
                      setGateError(
                        err instanceof Error
                          ? err.message
                          : isVn
                            ? 'Không thể đổi mật khẩu.'
                            : 'Unable to rotate password.',
                      );
                    } finally {
                      setGateSubmitting(false);
                    }
                  }}
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="gate-current-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {isVn ? 'Mật khẩu tạm hiện tại' : 'Current Temporary Password'}
                    </label>
                    <input
                      id="gate-current-password"
                      type={gateShowPasswords ? 'text' : 'password'}
                      required
                      value={gateCurrentPassword}
                      onChange={(e) => {
                        setGateCurrentPassword(e.target.value);
                        setGateError(null);
                      }}
                      placeholder={
                        isVn ? 'Nhập mật khẩu tạm Admin/HR đã cấp' : 'Enter issued temporary password'
                      }
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="gate-new-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {isVn ? 'Mật khẩu mới' : 'New Personal Password'}
                      </label>
                      <input
                        id="gate-new-password"
                        type={gateShowPasswords ? 'text' : 'password'}
                        required
                        value={gateNewPassword}
                        onChange={(e) => {
                          setGateNewPassword(e.target.value);
                          setGateError(null);
                        }}
                        placeholder={isVn ? '≥8 ký tự (chữ + số)' : '8+ chars (letter + digit)'}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="gate-confirm-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {isVn ? 'Xác nhận mật khẩu mới' : 'Confirm New Password'}
                      </label>
                      <input
                        id="gate-confirm-password"
                        type={gateShowPasswords ? 'text' : 'password'}
                        required
                        value={gateConfirmPassword}
                        onChange={(e) => {
                          setGateConfirmPassword(e.target.value);
                          setGateError(null);
                        }}
                        placeholder={isVn ? 'Nhập lại mật khẩu mới' : 'Re-enter new password'}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#1E2545] focus:border-[#4353C9] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setGateShowPasswords((prev) => !prev)}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1E2545]"
                    >
                      {gateShowPasswords ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {gateShowPasswords
                          ? isVn
                            ? 'Ẩn mật khẩu'
                            : 'Hide passwords'
                          : isVn
                            ? 'Hiện mật khẩu'
                            : 'Show passwords'}
                      </span>
                    </button>
                  </div>

                  {gateError && (
                    <p role="alert" className="text-xs font-semibold text-rose-700">
                      {gateError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={gateSubmitting}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2E3C96] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#222D75] disabled:opacity-60"
                    >
                      {gateSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {gateSubmitting
                          ? isVn
                            ? 'Đang cập nhật...'
                            : 'Updating...'
                          : isVn
                            ? 'Đổi mật khẩu & Mở khóa'
                            : 'Rotate Password & Unlock'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onSignOut}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isVn ? 'Đăng xuất' : 'Log Out'}
                    </button>
                  </div>
                </form>
              </div>
            ) : activeTab === 'overview' ? (
              <DashboardOverview
                userName={user.name}
                lang={lang}
                config={config}
                records={localizedRecords}
                liveSummary={liveSummary}
                searchQuery={searchQuery}
                isLiveDb={isLiveDb}
                usingSampleData={usingSampleData}
                loading={dashboardLoading}
                refreshingSummary={refreshingSummary}
                loadError={dashboardError}
                actionError={actionError}
                completedScheduleIds={completedScheduleIds}
                onRefreshSummary={() => void handleRefreshSummary()}
                onToggleScheduleSlot={(slotId) => void handleToggleScheduleSlot(slotId)}
                onLoadSamplePreview={handleLoadSamplePreview}
                onDismissActionError={() => setActionError(null)}
                onNavigateTab={handleSelectTab}
                onQuickProcessRecord={(id) => void handleProcessRecord(id)}
              />
            ) : (
              <RoleModuleView
                activeTab={activeTab}
                userName={user.name}
                userEmail={user.email}
                lang={lang}
                emailAlerts={emailAlerts}
                config={config}
                records={localizedRecords}
                storageStatus={storageStatus}
                searchQuery={searchQuery}
                isLiveDb={isLiveDb}
                usingSampleData={usingSampleData}
                actionError={actionError}
                onSearchChange={setSearchQuery}
                onProcessRecord={(id, nextRole) => void handleProcessRecord(id, nextRole)}
                onAddRecord={(input) => void handleAddRecord(input)}
                onSaveSettings={handleSaveSettings}
                onUpdateMfaStatus={onUpdateMfaStatus}
                onPasswordRotated={onPasswordRotated}
                onLoadSamplePreview={handleLoadSamplePreview}
                onExitSamplePreview={() => void handleExitSamplePreview()}
                onRequestAdminSignIn={onRequestAdminSignIn}
                onNavigateTab={handleSelectTab}
                onToggleLang={toggleLanguage}
                onBackToWebsite={onBackToWebsite}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
