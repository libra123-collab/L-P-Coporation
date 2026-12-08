import type {
  CreatorAvatar,
  ExploreTemplate,
  FeatureCardItem,
  NavItem,
  PageId,
  PricingTier,
  ServiceOffering,
  UserRoleCode,
} from './heroData';

export type AppLanguage = 'en' | 'vi';

export const LANGUAGE_STORAGE_KEY = 'astraai_language';

export function normalizeAppLanguage(value: unknown): AppLanguage {
  if (typeof value !== 'string') return 'en';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'vi' || normalized === 'vn' || normalized.startsWith('vi-')) {
    return 'vi';
  }
  return 'en';
}

export function resolveInitialLanguage(search?: string, stored?: string | null): AppLanguage {
  if (typeof search === 'string' && search.trim()) {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const paramLang = params.get('lang');
    if (paramLang) return normalizeAppLanguage(paramLang);
  }
  if (typeof stored === 'string' && stored.trim()) {
    return normalizeAppLanguage(stored);
  }
  return 'vi';
}

export function toDashboardLang(lang: AppLanguage): 'ENG' | 'VN' {
  return lang === 'vi' ? 'VN' : 'ENG';
}

export function fromDashboardLang(lang: 'ENG' | 'VN'): AppLanguage {
  return lang === 'VN' ? 'vi' : 'en';
}

export interface LocalizedNavItem extends NavItem {
  sectionId?: string;
}

const NAV_ITEMS_BY_LANG: Record<AppLanguage, LocalizedNavItem[]> = {
  en: [
    { id: 'home', label: 'Home', href: '#home' },
    { id: 'about', label: 'About', href: '#about' },
    { id: 'services', label: 'Services', href: '#services' },
    { id: 'features', label: 'Solutions', href: '#features' },
    { id: 'home', label: 'Workflow', href: '#home-workflow', sectionId: 'home-workflow' },
    { id: 'contact', label: 'Contact', href: '#contact' },
  ],
  vi: [
    { id: 'home', label: 'Trang chủ', href: '#home' },
    { id: 'about', label: 'Giới thiệu', href: '#about' },
    { id: 'services', label: 'Dịch vụ', href: '#services' },
    { id: 'features', label: 'Giải pháp', href: '#features' },
    { id: 'home', label: 'Quy trình', href: '#home-workflow', sectionId: 'home-workflow' },
    { id: 'contact', label: 'Liên hệ', href: '#contact' },
  ],
};

export function getLocalizedNavItems(lang: AppLanguage): LocalizedNavItem[] {
  return NAV_ITEMS_BY_LANG[lang];
}

const PAGE_LABELS_BY_LANG: Record<AppLanguage, Record<PageId, string>> = {
  en: {
    home: 'Home',
    features: 'Solutions',
    about: 'About L&P',
    services: 'Services',
    contact: 'Contact',
    explore: 'Project Studio',
    dashboard: 'Workspace Dashboard',
  },
  vi: {
    home: 'Trang chủ',
    features: 'Giải pháp',
    about: 'Giới thiệu L&P',
    services: 'Dịch vụ',
    contact: 'Liên hệ',
    explore: 'Không gian Khởi tạo',
    dashboard: 'Bảng điều khiển',
  },
};

export function getLocalizedPageDisplayName(page: PageId, lang: AppLanguage): string {
  return PAGE_LABELS_BY_LANG[lang][page];
}

const ROLE_LABELS_BY_LANG: Record<AppLanguage, Record<UserRoleCode, string>> = {
  en: {
    AD: 'Admin',
    ACC: 'Accounting',
    CS: 'Customer Service',
    KT: 'Engineering',
    HR: 'Human Resources',
    KH: 'Customer',
  },
  vi: {
    AD: 'Quản trị',
    ACC: 'Kế toán',
    CS: 'Chăm sóc khách hàng',
    KT: 'Kỹ thuật',
    HR: 'Nhân sự',
    KH: 'Khách hàng',
  },
};

export function getLocalizedRoleLabel(code: UserRoleCode, lang: AppLanguage): string {
  return ROLE_LABELS_BY_LANG[lang][code] ?? code;
}

const FEATURE_CARDS_BY_LANG: Record<AppLanguage, FeatureCardItem[]> = {
  en: [
    {
      id: 'creative',
      title: 'Design Support',
      subtitle: 'Requirement scoping, feasibility & acceptance.',
      description:
        'Move from initial project requirements to clear technical direction, agreed quotation, milestone execution, and structured deliverable acceptance.',
      highlights: [
        'Requirement intake and technical feasibility assessment',
        'Solution consulting and transparent scope agreement',
        'Milestone implementation tracking and deliverable review',
      ],
      accentTheme: 'purple',
      tiltDeg: -4.2,
    },
    {
      id: 'productivity',
      title: 'Management Support',
      subtitle: 'Milestones, Kanban tasks, QA & closeout.',
      description:
        'Coordinate requests, orders, project timelines, Kanban workflows, QA reviews, change requests, and final handover in one connected system.',
      highlights: [
        'Order tracking paired with milestone and Kanban coordination',
        'Built-in QA verification and bounded change requests',
        'Structured handover and dual-gate project closure',
      ],
      accentTheme: 'blue',
      tiltDeg: -1.6,
    },
    {
      id: 'security',
      title: 'Document Security',
      subtitle: 'Private vault, scan status & scoped grants.',
      description:
        'Protect project files in private storage with security scan checks, SHA-256 checksum verification, expiring download grants, and instant access revocation.',
      highlights: [
        'Private document storage with file scan verification',
        'SHA-256 integrity checks and safe-status gating',
        'Time-bound download grants with instant revocation',
      ],
      accentTheme: 'cyan',
      tiltDeg: 0.6,
    },
  ],
  vi: [
    {
      id: 'creative',
      title: 'Hỗ trợ thiết kế',
      subtitle: 'Làm rõ yêu cầu, thẩm định & nghiệm thu.',
      description:
        'Đồng hành từ yêu cầu ban đầu đến phương án kỹ thuật rõ ràng, thống nhất báo giá, triển khai theo từng giai đoạn và rà soát nghiệm thu bàn giao.',
      highlights: [
        'Tiếp nhận, làm rõ yêu cầu và đánh giá tính khả thi kỹ thuật',
        'Tư vấn giải pháp phù hợp, thống nhất phạm vi và báo giá',
        'Theo dõi thực hiện và rà soát nghiệm thu sản phẩm bàn giao',
      ],
      accentTheme: 'purple',
      tiltDeg: -4.2,
    },
    {
      id: 'productivity',
      title: 'Hỗ trợ quản lý',
      subtitle: 'Milestones, Kanban, QA & quy trình bàn giao.',
      description:
        'Kiểm soát đơn hàng, tiến độ cột mốc, bảng công việc Kanban, kiểm tra chất lượng QA, yêu cầu thay đổi và quy trình đóng hồ sơ dự án thống nhất.',
      highlights: [
        'Quản lý yêu cầu, đơn hàng, milestone và điều phối Kanban',
        'Kiểm tra chất lượng QA và quản lý yêu cầu thay đổi (CR)',
        'Quy trình nghiệm thu, tất toán và bàn giao hoàn chỉnh',
      ],
      accentTheme: 'blue',
      tiltDeg: -1.6,
    },
    {
      id: 'security',
      title: 'Bảo mật tài liệu',
      subtitle: 'Kho riêng tư, SHA-256 & cấp quyền có hạn.',
      description:
        'Bảo vệ tài liệu dự án trong kho lưu trữ riêng tư với cơ chế kiểm tra tệp, xác minh toàn vẹn SHA-256, quản lý trạng thái an toàn và quyền tải có thời hạn.',
      highlights: [
        'Kho lưu trữ riêng tư và kiểm duyệt tệp trước khi sử dụng',
        'Kiểm tra tính toàn vẹn SHA-256 và trạng thái an toàn',
        'Cấp quyền tải tài liệu có thời hạn và thu hồi tức thì',
      ],
      accentTheme: 'cyan',
      tiltDeg: 0.6,
    },
  ],
};

export function getLocalizedFeatureCards(lang: AppLanguage): FeatureCardItem[] {
  return FEATURE_CARDS_BY_LANG[lang];
}

const CREATOR_AVATARS_BY_LANG: Record<AppLanguage, CreatorAvatar[]> = {
  en: [
    {
      id: 'avatar-1',
      name: 'Customer Portal',
      role: 'KH · Intake & Acceptance',
      src: '/src/assets/images/avatar_creator_one_1795406406687.jpg',
      initials: 'KH',
    },
    {
      id: 'avatar-2',
      name: 'Customer Care',
      role: 'CS · Triage & Quotes',
      src: '/src/assets/images/avatar_creator_two_1795406406553.jpg',
      initials: 'CS',
    },
    {
      id: 'avatar-3',
      name: 'Engineering Ops',
      role: 'KT · Delivery & Docs',
      src: '/src/assets/images/avatar_creator_three_1795406406353.jpg',
      initials: 'KT',
    },
    {
      id: 'avatar-4',
      name: 'Finance & Admin',
      role: 'ACC · AD · Governance',
      src: '/src/assets/images/avatar_creator_four_1795406406179.jpg',
      initials: 'AD',
    },
  ],
  vi: [
    {
      id: 'avatar-1',
      name: 'Cổng Khách hàng',
      role: 'KH · Gửi yêu cầu & Nghiệm thu',
      src: '/src/assets/images/avatar_creator_one_1795406406687.jpg',
      initials: 'KH',
    },
    {
      id: 'avatar-2',
      name: 'Chăm sóc khách hàng',
      role: 'CS · Phân loại & Báo giá',
      src: '/src/assets/images/avatar_creator_two_1795406406553.jpg',
      initials: 'CS',
    },
    {
      id: 'avatar-3',
      name: 'Vận hành Kỹ thuật',
      role: 'KT · Triển khai & Tài liệu',
      src: '/src/assets/images/avatar_creator_three_1795406406353.jpg',
      initials: 'KT',
    },
    {
      id: 'avatar-4',
      name: 'Tài chính & Quản trị',
      role: 'ACC · AD · Kiểm soát',
      src: '/src/assets/images/avatar_creator_four_1795406406179.jpg',
      initials: 'AD',
    },
  ],
};

export function getLocalizedCreatorAvatars(lang: AppLanguage): CreatorAvatar[] {
  return CREATOR_AVATARS_BY_LANG[lang];
}

const VIDEO_CHAPTERS_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; title: string; duration: string; summary: string }>
> = {
  en: [
    {
      id: 'workflows',
      title: '01. Service Intake & Quotes',
      duration: '0:42',
      summary:
        'Submit a structured service request, receive technical scoping, and approve a versioned quote.',
    },
    {
      id: 'synthesis',
      title: '02. Milestone Delivery',
      duration: '1:15',
      summary:
        'Track engineering milestones, approve deliverables, or request bounded scope changes.',
    },
    {
      id: 'vault',
      title: '03. Scoped Document Gateway',
      duration: '0:58',
      summary:
        'Share verified deliverables through policy-checked downloads and time-bound grants.',
    },
  ],
  vi: [
    {
      id: 'workflows',
      title: '01. Tiếp nhận & Báo giá',
      duration: '0:42',
      summary:
        'Gửi yêu cầu dịch vụ chuẩn hóa, nhận đánh giá kỹ thuật và phê duyệt báo giá theo phiên bản.',
    },
    {
      id: 'synthesis',
      title: '02. Triển khai theo cột mốc',
      duration: '1:15',
      summary:
        'Theo dõi tiến độ kỹ thuật, nghiệm thu sản phẩm bàn giao hoặc đề xuất điều chỉnh phạm vi.',
    },
    {
      id: 'vault',
      title: '03. Cổng tài liệu bảo mật',
      duration: '0:58',
      summary:
        'Chia sẻ sản phẩm đã kiểm duyệt qua cổng tải xuống kiểm tra chính sách và quyền có thời hạn.',
    },
  ],
};

export function getLocalizedVideoChapters(lang: AppLanguage) {
  return VIDEO_CHAPTERS_BY_LANG[lang];
}

const HOW_IT_WORKS_BY_LANG: Record<
  AppLanguage,
  Array<{ step: string; title: string; detail: string; owner: string; output: string }>
> = {
  en: [
    {
      step: '01',
      title: 'Submit Request',
      detail:
        'Customers submit project context, objectives, and reference briefs through the centralized portal.',
      owner: 'Customer (KH)',
      output: 'Structured Service Request',
    },
    {
      step: '02',
      title: 'Review & Consultation',
      detail:
        'Customer Service verifies request details and coordinates with Engineering to assess technical feasibility.',
      owner: 'CS & Engineering (KT)',
      output: 'Technical Feasibility Review',
    },
    {
      step: '03',
      title: 'Quotation & Confirmation',
      detail:
        'Align on work scope, review a versioned quotation (VND / USD), and confirm the active order.',
      owner: 'CS · KH · Accounting',
      output: 'Confirmed Order & Verified Deposit',
    },
    {
      step: '04',
      title: 'Project Execution',
      detail:
        'Project leads assign personnel and track implementation through Kanban tasks and sequenced milestones.',
      owner: 'Engineering (KT)',
      output: 'Kanban Tasks & Milestone Builds',
    },
    {
      step: '05',
      title: 'Monitoring & Quality Assurance',
      detail:
        'Customers monitor progress, verify QA deliverables, approve each milestone, or submit Change Requests.',
      owner: 'Customer (KH) & KT',
      output: 'Milestone Acceptance or Change Request',
    },
    {
      step: '06',
      title: 'Final Handover',
      detail:
        'Accounting confirms payment settlement terms before final deliverables and scoped document grants unlock.',
      owner: 'ACC · KT · CS',
      output: 'Settlement, Handover & Access Grants',
    },
  ],
  vi: [
    {
      step: '01',
      title: 'Gửi yêu cầu',
      detail:
        'Khách hàng gửi thông tin, mục tiêu và mô tả nhu cầu dự án qua cổng tiếp nhận tập trung.',
      owner: 'Khách hàng (KH)',
      output: 'Hồ sơ yêu cầu dịch vụ',
    },
    {
      step: '02',
      title: 'Tiếp nhận và tư vấn',
      detail:
        'Bộ phận CS tiếp nhận, xác minh thông tin và phối hợp bộ phận KT đánh giá tính khả thi.',
      owner: 'CSKH (CS) & Kỹ thuật (KT)',
      output: 'Báo cáo đánh giá khả thi kỹ thuật',
    },
    {
      step: '03',
      title: 'Báo giá và xác nhận',
      detail:
        'Thống nhất phạm vi công việc, báo giá theo phiên bản (VND / USD) và xác nhận đơn hàng.',
      owner: 'CS · KH · Kế toán (ACC)',
      output: 'Đơn hàng xác nhận & Đối soát đặt cọc',
    },
    {
      step: '04',
      title: 'Triển khai dự án',
      detail:
        'Nhân sự được phân công và công việc được quản lý chặt chẽ theo bảng Kanban và các milestone.',
      owner: 'Đội ngũ Kỹ thuật (KT)',
      output: 'Bảng công việc Kanban & Sản phẩm cột mốc',
    },
    {
      step: '05',
      title: 'Theo dõi và kiểm tra',
      detail:
        'Khách hàng theo dõi tiến độ, kiểm tra QA, nghiệm thu từng mốc hoặc gửi yêu cầu chỉnh sửa.',
      owner: 'Khách hàng (KH) & Kỹ thuật',
      output: 'Nghiệm thu cột mốc hoặc Change Request',
    },
    {
      step: '06',
      title: 'Nghiệm thu và bàn giao',
      detail:
        'Đối soát điều kiện thanh toán, hoàn tất yêu cầu bàn giao và cấp quyền truy cập tài liệu phù hợp.',
      owner: 'ACC · KT · CSKH',
      output: 'Tất toán, Bàn giao & Quyền tải tài liệu',
    },
  ],
};

export function getLocalizedHowItWorksSteps(lang: AppLanguage) {
  return HOW_IT_WORKS_BY_LANG[lang];
}

const IMPACT_METRICS_BY_LANG: Record<AppLanguage, Array<{ value: string; label: string }>> = {
  en: [
    { value: '3 Services', label: 'Design · Management · Document Security' },
    { value: '6 Roles', label: 'Connected AD · ACC · CS · KT · HR · KH' },
    { value: '6 Stages', label: 'Clear Flow from Request to Handover' },
    { value: 'MongoDB + API', label: 'Unified Web & Mobile SDK Contract' },
  ],
  vi: [
    { value: '3 Dịch vụ', label: 'Thiết kế · Quản lý · Bảo mật tài liệu' },
    { value: '6 Vai trò', label: 'Liên kết AD · ACC · CS · KT · HR · KH' },
    { value: '6 Giai đoạn', label: 'Quy trình rõ ràng đến bàn giao' },
    { value: 'MongoDB + API', label: 'Đồng bộ Web & lớp tích hợp Mobile SDK' },
  ],
};

export function getLocalizedImpactMetrics(lang: AppLanguage) {
  return IMPACT_METRICS_BY_LANG[lang];
}

export interface HomeFeatureBannerItem {
  id: 'design-support' | 'project-management' | 'document-security' | 'connected-platform';
  title: string;
  description: string;
}

const HOME_FEATURE_BANNER_BY_LANG: Record<AppLanguage, HomeFeatureBannerItem[]> = {
  en: [
    {
      id: 'design-support',
      title: 'Design & Technical Support',
      description:
        'Clarify requirements, assess feasibility, and shape practical solutions for your projects.',
    },
    {
      id: 'project-management',
      title: 'Transparent Project Management',
      description:
        'Track quotations, tasks, milestones, and progress from execution to acceptance.',
    },
    {
      id: 'document-security',
      title: 'Document Security',
      description:
        'Private storage, controlled access, and document integrity verification.',
    },
    {
      id: 'connected-platform',
      title: 'Connected Web & Mobile',
      description:
        'A connected platform for customers to access and follow their projects across Web and Mobile.',
    },
  ],
  vi: [
    {
      id: 'design-support',
      title: 'Hỗ trợ thiết kế & kỹ thuật',
      description:
        'Làm rõ yêu cầu, đánh giá tính khả thi và định hướng giải pháp phù hợp cho dự án.',
    },
    {
      id: 'project-management',
      title: 'Quản lý dự án minh bạch',
      description:
        'Theo dõi báo giá, công việc, tiến độ và các cột mốc từ triển khai đến nghiệm thu.',
    },
    {
      id: 'document-security',
      title: 'Bảo mật tài liệu',
      description:
        'Lưu trữ riêng tư, kiểm soát quyền truy cập và kiểm tra tính toàn vẹn của tài liệu.',
    },
    {
      id: 'connected-platform',
      title: 'Kết nối Web & Mobile',
      description:
        'Kết nối trải nghiệm khách hàng trên Web và ứng dụng Mobile qua nền tảng API dùng chung.',
    },
  ],
};

export function getLocalizedHomeFeatureBanner(lang: AppLanguage): HomeFeatureBannerItem[] {
  return HOME_FEATURE_BANNER_BY_LANG[lang];
}

const HOME_BRAND_VALUES_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; tag: string; title: string; description: string }>
> = {
  en: [
    {
      id: 'opportunity',
      tag: 'Lucky',
      title: 'Opportunity',
      description:
        'Encourage new ideas and give customers a clear starting point to launch and shape their projects.',
    },
    {
      id: 'empowerment',
      tag: 'Power',
      title: 'Empowerment',
      description:
        'Provide structured workflows, engineering guidance, and coordinated tools that turn ideas into directed work.',
    },
    {
      id: 'progress',
      tag: 'Lucky & Power',
      title: 'Progress',
      description:
        'Track, review, and refine every milestone so projects move forward with clarity from start to handover.',
    },
  ],
  vi: [
    {
      id: 'opportunity',
      tag: 'Lucky · Cơ hội',
      title: 'Opportunity — Cơ hội',
      description:
        'Khuyến khích những ý tưởng mới và tạo điều kiện thuận lợi để khách hàng bắt đầu hành trình phát triển dự án.',
    },
    {
      id: 'empowerment',
      tag: 'Power · Trao quyền',
      title: 'Empowerment — Trao quyền',
      description:
        'Cung cấp quy trình, công cụ và sự phối hợp cần thiết để biến ý tưởng thành công việc có định hướng rõ ràng.',
    },
    {
      id: 'progress',
      tag: 'L&P · Tiến bộ',
      title: 'Progress — Tiến bộ',
      description:
        'Theo dõi, quản lý và cải thiện từng giai đoạn để dự án luôn được triển khai có tổ chức đến khi bàn giao.',
    },
  ],
};

export function getLocalizedHomeBrandValues(lang: AppLanguage) {
  return HOME_BRAND_VALUES_BY_LANG[lang];
}

const HOME_ABOUT_AUDIENCES_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; number: string; tag: string; title: string; summary: string; points: string[] }>
> = {
  en: [
    {
      id: 'students',
      number: '01',
      tag: 'Students & Academic Projects',
      title: 'Students & Academic Delivery',
      summary:
        'L&P helps clarify requirements, structure technical direction, define work scope, and track milestone progress step by step.',
      points: [
        'Turn rough topics into clear scope and deliverables',
        'Track milestone reviews and store academic files privately',
      ],
    },
    {
      id: 'individuals',
      number: '02',
      tag: 'Individuals & Startup Teams',
      title: 'Individuals & Early Teams',
      summary:
        'Transform early ideas into actionable plans with clear scope boundaries, resource coordination, and milestone visibility.',
      points: [
        'Versioned VND / USD quotes before kickoff',
        'Direct support tickets and milestone change requests',
      ],
    },
    {
      id: 'enterprises',
      number: '03',
      tag: 'Businesses & Organizations',
      title: 'Businesses & Organizations',
      summary:
        'Manage service requests, tasks, protected documents, staffing proposals, and financial transactions in one centralized workflow.',
      points: [
        'Clear separation of intake, finance, engineering & HR duties',
        'Private document access grants with full audit trails',
      ],
    },
  ],
  vi: [
    {
      id: 'students',
      number: '01',
      tag: 'Students & Academic Projects',
      title: 'Sinh viên & Dự án học thuật',
      summary:
        'L&P hỗ trợ làm rõ yêu cầu, định hướng giải pháp kỹ thuật, xác định phạm vi công việc và theo dõi tiến độ các mốc dự án.',
      points: [
        'Chuẩn hóa đề bài thành phạm vi và các cột mốc dễ theo dõi',
        'Lưu trữ báo cáo, tài liệu kỹ thuật trong kho riêng tư an toàn',
      ],
    },
    {
      id: 'individuals',
      number: '02',
      tag: 'Individuals & Startup Teams',
      title: 'Cá nhân & Nhóm khởi nghiệp',
      summary:
        'Giúp chuyển ý tưởng thành kế hoạch thực hiện, xác định phạm vi rõ ràng, phối hợp nguồn lực và theo dõi kết quả triển khai.',
      points: [
        'Báo giá theo phiên bản (VND / USD) trước khi triển khai',
        'Trao đổi qua phiếu hỗ trợ và yêu cầu chỉnh sửa có kiểm soát',
      ],
    },
    {
      id: 'enterprises',
      number: '03',
      tag: 'Businesses & Organizations',
      title: 'Doanh nghiệp & Tổ chức',
      summary:
        'Hỗ trợ quản lý yêu cầu, công việc, tài liệu, nhân sự và giao dịch tài chính trong một quy trình vận hành tập trung.',
      points: [
        'Phối hợp nhịp nhàng giữa tiếp nhận, kế toán, kỹ thuật & nhân sự',
        'Kiểm soát quyền tải tài liệu có thời hạn và lưu vết kiểm toán',
      ],
    },
  ],
};

export function getLocalizedHomeAboutAudiences(lang: AppLanguage) {
  return HOME_ABOUT_AUDIENCES_BY_LANG[lang];
}

const HOME_SERVICES_BY_LANG: Record<
  AppLanguage,
  Array<{
    number: string;
    category: FeatureCardItem['id'];
    codeLabel: string;
    title: string;
    tagline: string;
    bullets: string[];
    ctaLabel: string;
  }>
> = {
  en: [
    {
      number: '01',
      category: 'creative',
      codeLabel: 'Service 01 · Design Support',
      title: 'Design & Technical Support',
      tagline: 'From initial requirements to a clear, actionable technical direction.',
      bullets: [
        'Intake and clarify project requirements',
        'Assess technical feasibility & advise solutions',
        'Align on versioned quotes & work scope',
        'Track execution and deliverable acceptance',
      ],
      ctaLabel: 'Explore Design Support',
    },
    {
      number: '02',
      category: 'productivity',
      codeLabel: 'Service 02 · Management Support',
      title: 'Project Management & Delivery',
      tagline: 'Control tasks, milestones, and execution stages within a single unified workflow.',
      bullets: [
        'Manage service requests and active orders',
        'Coordinate milestones and Kanban work boards',
        'Enforce QA checks and Change Requests',
        'Execute structured acceptance and handover',
      ],
      ctaLabel: 'Explore Management Flow',
    },
    {
      number: '03',
      category: 'security',
      codeLabel: 'Service 03 · Document Security',
      title: 'Document Security & Control',
      tagline: 'Protect project files through scoped access controls and integrity verification.',
      bullets: [
        'Store project deliverables in private storage',
        'Verify file scan status & SHA-256 checksums',
        'Issue time-limited download access grants',
        'Revoke document access immediately when needed',
      ],
      ctaLabel: 'Inspect Document Security',
    },
  ],
  vi: [
    {
      number: '01',
      category: 'creative',
      codeLabel: 'Dịch vụ 01 · Design Support',
      title: 'Hỗ trợ thiết kế và kỹ thuật',
      tagline: 'Từ yêu cầu ban đầu đến giải pháp kỹ thuật có định hướng rõ ràng.',
      bullets: [
        'Tiếp nhận, làm rõ yêu cầu & đánh giá tính khả thi kỹ thuật',
        'Tư vấn phương án phù hợp, thống nhất báo giá & phạm vi',
        'Theo dõi quá trình triển khai theo từng giai đoạn',
        'Rà soát chất lượng và nghiệm thu sản phẩm bàn giao',
      ],
      ctaLabel: 'Khám phá Hỗ trợ thiết kế',
    },
    {
      number: '02',
      category: 'productivity',
      codeLabel: 'Dịch vụ 02 · Management Support',
      title: 'Hỗ trợ quản lý và triển khai dự án',
      tagline: 'Kiểm soát từng công việc, cột mốc và giai đoạn triển khai trong một quy trình thống nhất.',
      bullets: [
        'Quản lý yêu cầu, đơn hàng & tiến độ dự án tập trung',
        'Điều phối milestone và bảng công việc Kanban',
        'Kiểm tra chất lượng QA & quản lý yêu cầu thay đổi',
        'Hoàn tất nghiệm thu, bàn giao và đóng hồ sơ',
      ],
      ctaLabel: 'Xem quy trình Quản lý',
    },
    {
      number: '03',
      category: 'security',
      codeLabel: 'Dịch vụ 03 · Document Security',
      title: 'Bảo mật và quản lý tài liệu',
      tagline: 'Bảo vệ tài liệu dự án bằng cơ chế kiểm soát truy cập và theo dõi tính toàn vẹn.',
      bullets: [
        'Kho lưu trữ riêng tư & kiểm tra tệp trước khi sử dụng',
        'Quản lý trạng thái quét an toàn & mã băm SHA-256',
        'Cấp quyền truy cập tải tài liệu có giới hạn thời gian',
        'Thu hồi quyền truy cập ngay lập tức khi cần thiết',
      ],
      ctaLabel: 'Tìm hiểu Bảo mật tài liệu',
    },
  ],
};

export function getLocalizedHomeServices(lang: AppLanguage) {
  return HOME_SERVICES_BY_LANG[lang];
}

const HOME_PLATFORM_FEATURES_BY_LANG: Record<
  AppLanguage,
  Array<{
    id: string;
    code: string;
    groupLabel: string;
    title: string;
    items: string[];
    benefit: string;
    audience: string;
  }>
> = {
  en: [
    {
      id: 'project-management',
      code: '01',
      groupLabel: 'Project Management',
      title: 'Structured Intake to Delivery',
      items: [
        'Service requests, quotes & snapshot orders',
        'Milestone tracking, Kanban tasks & QA checks',
        'Bounded Change Request evaluation & approval',
      ],
      benefit: 'Keeps scope, deadlines, and deliverable reviews organized without scattered spreadsheets.',
      audience: 'Customers, CS, Engineering & Admin',
    },
    {
      id: 'financial-management',
      code: '02',
      groupLabel: 'Financial Management',
      title: 'Transparent Quotes & Ledger',
      items: [
        'Payment transaction & deposit verification tracking',
        'Append-only financial ledger reconciliation',
        'Pre-handover financial settlement gate checks',
      ],
      benefit: 'Ensures clear financial status before project kickoff and prior to final handover.',
      audience: 'Customers & Accounting (ACC)',
    },
    {
      id: 'document-management',
      code: '03',
      groupLabel: 'Document Management',
      title: 'Controlled File & Integrity Vault',
      items: [
        'Private storage outside public folders',
        'File scan gating (PENDING_SCAN → SAFE) & SHA-256 verification',
        'Time-bound document access grants & revocation',
      ],
      benefit: 'Prevents unauthorized file sharing while preserving verifiable file integrity.',
      audience: 'Customers, Engineering & Admin',
    },
    {
      id: 'customer-experience',
      code: '04',
      groupLabel: 'Customer Experience',
      title: 'Guided Customer Portal',
      items: [
        'Dedicated customer account & live project status',
        'Milestone acceptance or rework feedback flow',
        'Tracked support tickets & Change Requests',
      ],
      benefit: 'Gives clients clear visibility and one portal to review work or reach support.',
      audience: 'Students, Creators & Business Clients',
    },
    {
      id: 'connected-platform',
      code: '05',
      groupLabel: 'Connected Platform',
      title: 'Role Workspaces & Shared API',
      items: [
        'Web workspaces tailored for 6 operational roles',
        'Shared REST /api/* contract & MongoDB source of truth',
        'Flutter/Dart customer SDK aligned with Web endpoints',
      ],
      benefit: 'Eliminates siloed data so every department and client stays in sync on one backend.',
      audience: 'All 6 Ecosystem Roles',
    },
  ],
  vi: [
    {
      id: 'project-management',
      code: '01',
      groupLabel: 'Project Management',
      title: 'Quản lý dự án toàn trình',
      items: [
        'Tiếp nhận yêu cầu, báo giá theo phiên bản & đơn hàng',
        'Theo dõi tiến độ, milestone, Kanban & kiểm tra QA',
        'Tiếp nhận, thẩm định & duyệt yêu cầu thay đổi (CR)',
      ],
      benefit: 'Giữ phạm vi, tiến độ và phản hồi nghiệm thu minh bạch, tránh thất lạc thông tin.',
      audience: 'Khách hàng, CSKH, Kỹ thuật & Quản trị',
    },
    {
      id: 'financial-management',
      code: '02',
      groupLabel: 'Financial Management',
      title: 'Quản lý và đối soát tài chính',
      items: [
        'Theo dõi giao dịch & đối soát thanh toán đặt cọc',
        'Ghi nhận hồ sơ sổ cái tài chính chỉ-thêm minh bạch',
        'Kiểm soát điều kiện tất toán trước bàn giao cuối',
      ],
      benefit: 'Rõ ràng trạng thái thanh toán trước khi khởi chạy và trước khi bàn giao dự án.',
      audience: 'Khách hàng & Bộ phận Kế toán',
    },
    {
      id: 'document-management',
      code: '03',
      groupLabel: 'Document Management',
      title: 'Quản lý & bảo vệ tài liệu',
      items: [
        'Kho lưu trữ riêng tư tách biệt khỏi thư mục công khai',
        'Kiểm tra tệp (PENDING_SCAN → SAFE) & mã băm SHA-256',
        'Cấp quyền tải có thời hạn & thu hồi quyền truy cập',
      ],
      benefit: 'Hạn chế rò rỉ tài liệu dự án và đảm bảo tính toàn vẹn cho từng phiên bản bàn giao.',
      audience: 'Khách hàng, Kỹ thuật & Quản trị',
    },
    {
      id: 'customer-experience',
      code: '04',
      groupLabel: 'Customer Experience',
      title: 'Trải nghiệm khách hàng tập trung',
      items: [
        'Tài khoản khách hàng riêng để theo dõi từng dự án',
        'Nghiệm thu từng cột mốc hoặc gửi yêu cầu chỉnh sửa',
        'Theo dõi phiếu hỗ trợ (Support Ticket) xuyên suốt',
      ],
      benefit: 'Khách hàng luôn chủ động nắm bắt tiến độ và làm việc tập trung qua một cổng duy nhất.',
      audience: 'Sinh viên, Cá nhân & Doanh nghiệp',
    },
    {
      id: 'connected-platform',
      code: '05',
      groupLabel: 'Connected Platform',
      title: 'Nền tảng kết nối Web & API',
      items: [
        'Không gian làm việc Web phân tách cho 6 vai trò vận hành',
        'Hợp đồng REST API /api/* và dữ liệu MongoDB dùng chung',
        'Gói kết nối Mobile SDK (Flutter/Dart) hướng đến khách hàng',
      ],
      benefit: 'Loại bỏ tình trạng dữ liệu phân mảnh giữa các phòng ban và kênh truy cập.',
      audience: 'Toàn bộ 6 vai trò trong hệ sinh thái',
    },
  ],
};

export function getLocalizedHomePlatformFeatures(lang: AppLanguage) {
  return HOME_PLATFORM_FEATURES_BY_LANG[lang];
}

const HOME_ROLE_ECOSYSTEM_BY_LANG: Record<
  AppLanguage,
  Array<{ code: UserRoleCode; title: string; scope: string; responsibility: string }>
> = {
  en: [
    {
      code: 'AD',
      title: 'Admin',
      scope: 'Platform Operations',
      responsibility:
        'Coordinates system operations, project assignments, service policies, and governance oversight.',
    },
    {
      code: 'ACC',
      title: 'Accounting',
      scope: 'Financial Reconciliation',
      responsibility:
        'Verifies deposits, reconciles payment transactions, and confirms settlement readiness before handover.',
    },
    {
      code: 'CS',
      title: 'Customer Service',
      scope: 'Intake & Coordination',
      responsibility:
        'Receives initial requests, guides quotations, coordinates support tickets, and assists through closure.',
    },
    {
      code: 'KT',
      title: 'Engineering',
      scope: 'Feasibility, Build & QA',
      responsibility:
        'Evaluates technical feasibility, executes Kanban tasks and milestones, runs QA checks, and prepares deliverables.',
    },
    {
      code: 'HR',
      title: 'Human Resources',
      scope: 'Talent & Team Capacity',
      responsibility:
        'Manages recruitment pipelines and staffing workflows to keep engineering capacity aligned with demand.',
    },
    {
      code: 'KH',
      title: 'Customer',
      scope: 'Project Ownership',
      responsibility:
        'Submits requests, approves quotes, tracks milestone progress, reviews deliverables, and accesses scoped documents.',
    },
  ],
  vi: [
    {
      code: 'AD',
      title: 'AD – Quản trị hệ thống',
      scope: 'Điều phối & Vận hành',
      responsibility:
        'Quản trị vận hành tổng thể, điều phối phân công dự án và đảm bảo quy trình xuyên suốt.',
    },
    {
      code: 'ACC',
      title: 'ACC – Kế toán',
      scope: 'Tài chính & Đối soát',
      responsibility:
        'Quản lý, đối soát giao dịch thanh toán và xác nhận điều kiện tất toán trước bàn giao.',
    },
    {
      code: 'CS',
      title: 'CS – Chăm sóc khách hàng',
      scope: 'Tiếp nhận & Điều phối',
      responsibility:
        'Tiếp nhận yêu cầu, tư vấn quy trình, hỗ trợ báo giá và đồng hành qua phiếu hỗ trợ.',
    },
    {
      code: 'KT',
      title: 'KT – Kỹ thuật',
      scope: 'Thẩm định & Triển khai',
      responsibility:
        'Đánh giá khả thi kỹ thuật, triển khai theo Kanban & cột mốc, kiểm tra QA và chuẩn bị bản giao.',
    },
    {
      code: 'HR',
      title: 'HR – Nhân sự',
      scope: 'Tuyển dụng & Đội ngũ',
      responsibility:
        'Phụ trách tuyển dụng và quản lý nguồn lực nhân sự đáp ứng nhu cầu triển khai dự án.',
    },
    {
      code: 'KH',
      title: 'KH – Khách hàng',
      scope: 'Theo dõi & Nghiệm thu',
      responsibility:
        'Gửi yêu cầu dịch vụ, xác nhận báo giá, theo dõi tiến độ, nghiệm thu cột mốc và truy cập tài liệu.',
    },
  ],
};

export function getLocalizedHomeRoleEcosystem(lang: AppLanguage) {
  return HOME_ROLE_ECOSYSTEM_BY_LANG[lang];
}

const HOME_SECURITY_CONTROLS_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; badge: string; title: string; detail: string }>
> = {
  en: [
    {
      id: 'auth-mfa',
      badge: 'Identity & MFA',
      title: 'OAuth Authentication & Staff TOTP MFA',
      detail:
        'Customers sign in through Google or GitHub OAuth, while staff operations support TOTP two-factor authentication and session revocation.',
    },
    {
      id: 'server-rbac',
      badge: 'Access Control',
      title: 'Role & Attribute Access Checks (RBAC / ABAC)',
      detail:
        'Every workflow step, order update, and document request is checked against caller role and project assignment before processing.',
    },
    {
      id: 'document-vault',
      badge: 'Document Vault',
      title: 'Private Storage, File Scan & SHA-256 Verification',
      detail:
        'Uploaded files remain outside public folders, pass security scan status verification, and include SHA-256 integrity checksums.',
    },
    {
      id: 'audit-persistence',
      badge: 'Grants & Auditability',
      title: 'Expiring Grants, Revocation & Audit Logs',
      detail:
        'Download access is issued via time-bound grants that can be revoked immediately, alongside recorded audit logs and policy decisions.',
    },
  ],
  vi: [
    {
      id: 'auth-mfa',
      badge: 'Xác thực danh tính',
      title: 'Xác thực OAuth & MFA TOTP cho nhân sự',
      detail:
        'Khách hàng đăng nhập qua Google hoặc GitHub OAuth; các thao tác nhạy cảm của nhân sự hỗ trợ xác thực hai lớp TOTP MFA và thu hồi phiên.',
    },
    {
      id: 'server-rbac',
      badge: 'Kiểm soát truy cập',
      title: 'Phân quyền theo vai trò & thuộc tính (RBAC / ABAC)',
      detail:
        'Mọi thao tác nghiệp vụ, cập nhật đơn hàng và truy cập dự án đều được kiểm tra đúng vai trò và phạm vi phụ trách trên máy chủ.',
    },
    {
      id: 'document-vault',
      badge: 'Kho tài liệu riêng tư',
      title: 'Lưu trữ riêng tư, quét an toàn & SHA-256',
      detail:
        'Tệp dự án được lưu tách biệt khỏi thư mục công khai, đi qua kiểm duyệt trạng thái quét an toàn và kèm mã kiểm tra toàn vẹn SHA-256.',
    },
    {
      id: 'audit-persistence',
      badge: 'Cấp quyền & Nhật ký',
      title: 'Cấp quyền có hạn, thu hồi & Audit Logs',
      detail:
        'Quyền tải tài liệu luôn gắn thời hạn, hỗ trợ thu hồi khi cần và ghi nhận nhật ký hoạt động cùng quyết định chính sách trên hệ thống.',
    },
  ],
};

export function getLocalizedHomeSecurityControls(lang: AppLanguage) {
  return HOME_SECURITY_CONTROLS_BY_LANG[lang];
}

const HOME_PLATFORMS_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; badge: string; title: string; summary: string; points: string[] }>
> = {
  en: [
    {
      id: 'web',
      badge: 'Web Platform · Active',
      title: 'Operations & Project Delivery Web App',
      summary:
        'Full browser workspace supporting customer intake, service quoting, multi-role coordination, and document governance.',
      points: [
        'Manage operational workflows across all 6 platform roles',
        'Coordinate Kanban tasks, milestones, QA, and handover',
        'Control private document uploads, scan status, and access grants',
      ],
    },
    {
      id: 'mobile',
      badge: 'Mobile SDK · Shared /api/* Architecture',
      title: 'Customer Mobile Integration Layer (Flutter / Dart)',
      summary:
        'Built on shared REST /api/* contracts and unified MongoDB persistence, preparing the customer mobile experience around live backend data.',
      points: [
        'Customer authentication & session flow via shared API gateway',
        'Data models for requests, orders, projects, and notifications',
        'Authorized document retrieval aligned with server access grants',
      ],
    },
  ],
  vi: [
    {
      id: 'web',
      badge: 'Nền tảng Web · Đang vận hành',
      title: 'Ứng dụng Web Vận hành & Quản lý Dự án',
      summary:
        'Không gian làm việc trực tuyến đầy đủ cho tiếp nhận yêu cầu, báo giá, điều phối công việc theo vai trò và quản trị tài liệu.',
      points: [
        'Quản lý hoạt động nghiệp vụ trên đầy đủ 6 vai trò của hệ thống',
        'Điều phối công việc Kanban, milestone, kiểm tra QA và bàn giao',
        'Kiểm soát tài liệu riêng tư, trạng thái quét và cấp quyền truy cập',
      ],
    },
    {
      id: 'mobile',
      badge: 'Lớp tích hợp Mobile SDK · Dùng chung /api/*',
      title: 'Tích hợp Di động Khách hàng (Flutter / Dart)',
      summary:
        'Xây dựng dưới dạng bộ SDK giao tiếp trực tiếp cùng hợp đồng REST /api/* và dữ liệu MongoDB tập trung, sẵn sàng cho ứng dụng khách hàng.',
      points: [
        'Mô hình dữ liệu yêu cầu, đơn hàng, tiến độ dự án và thông báo',
        'Luồng xác thực và lưu trữ phiên an toàn dùng chung API với Web',
        'Truy cập tài liệu được cấp quyền theo đúng kiểm soát từ máy chủ',
      ],
    },
  ],
};

export function getLocalizedHomePlatforms(lang: AppLanguage) {
  return HOME_PLATFORMS_BY_LANG[lang];
}

const TESTIMONIALS_BY_LANG: Record<
  AppLanguage,
  Array<{ quote: string; author: string; role: string }>
> = {
  en: [
    {
      quote:
        'Customer Care claims incoming requests, routes feasibility to Engineering, and prepares versioned quotes without losing audit context.',
      author: 'Service Intake & Quoting',
      role: 'KH → CS → KT Workflow',
    },
    {
      quote:
        'Accounting reconciles bank transfers and records append-only ledger entries independently while enforcing deposit gates before project kickoff.',
      author: 'Verified Financial Ledger',
      role: 'ACC Reconciliation & Settlement',
    },
    {
      quote:
        'Document downloads pass role, membership, grant expiry, and scan-status checks on the server before delivering any payload.',
      author: 'Protected Document Gateway',
      role: 'Document Security Architecture',
    },
  ],
  vi: [
    {
      quote:
        'CSKH tiếp nhận yêu cầu mới, chuyển Kỹ thuật thẩm định khả thi và lập báo giá theo phiên bản mà không mất ngữ cảnh kiểm toán.',
      author: 'Tiếp nhận & Báo giá dịch vụ',
      role: 'Quy trình KH → CS → KT',
    },
    {
      quote:
        'Kế toán đối soát chuyển khoản ngân hàng và ghi sổ cái chỉ-thêm độc lập, đồng thời kiểm soát cổng đặt cọc trước khi khởi chạy dự án.',
      author: 'Sổ cái tài chính xác thực',
      role: 'Đối soát & Tất toán ACC',
    },
    {
      quote:
        'Mọi lượt tải tài liệu đều đi qua kiểm tra vai trò, thành viên dự án, thời hạn cấp quyền và trạng thái quét an toàn trên máy chủ.',
      author: 'Cổng bảo mật tài liệu',
      role: 'Kiến trúc an toàn tài liệu',
    },
  ],
};

export function getLocalizedTestimonials(lang: AppLanguage) {
  return TESTIMONIALS_BY_LANG[lang];
}

const EXPLORE_TEMPLATES_BY_LANG: Record<AppLanguage, ExploreTemplate[]> = {
  en: [
    {
      id: 'exec-brief',
      category: 'productivity',
      title: 'Management Support Brief',
      summary:
        'Structure operational goals, stakeholder owners, and milestone checkpoints into a scannable execution plan.',
      estimatedTime: 'Draft template',
      defaultPrompt:
        'Outline an operational rollout plan covering intake, milestone QA, and stakeholder sign-off.',
      sampleOutput: {
        heading: 'Operational Workflow Brief',
        bullets: [
          'Intake validation: verify scope, target deadline, and assigned Customer Care owner.',
          'Technical review: capture feasibility notes, effort estimate, and planned milestones.',
          'Settlement gate: confirm financial clearance and technical handover prior to closure.',
        ],
        nextStep: 'Submit a Management Support request in your Customer Workspace.',
      },
    },
    {
      id: 'sprint-planner',
      category: 'productivity',
      title: 'Milestone & Dependency Plan',
      summary:
        'Break service deliverables into sequenced milestones with acceptance criteria and owner assignments.',
      estimatedTime: 'Draft template',
      defaultPrompt: 'Create a phased milestone checklist for a service delivery engagement.',
      sampleOutput: {
        heading: 'Phased Delivery Sequence',
        bullets: [
          'Milestone 1: Technical assessment sign-off and kickoff configuration.',
          'Milestone 2: Core implementation deliverable submission and checksum verification.',
          'Milestone 3: Customer acceptance review and formal handover completion.',
        ],
        nextStep: 'Convert the scoped plan into a formal service request.',
      },
    },
    {
      id: 'brand-narrative',
      category: 'creative',
      title: 'Design Support Direction',
      summary:
        'Capture visual goals, target audience tone, and deliverable formats for UI/UX and creative sprints.',
      estimatedTime: 'Draft template',
      defaultPrompt:
        'Draft a structured creative brief for a responsive web and mobile portal redesign.',
      sampleOutput: {
        heading: 'Design Support Brief',
        bullets: [
          'Scope: responsive web dashboard and mobile customer portal views.',
          'Deliverables: component tokens, interactive flow screens, and accessibility checklist.',
          'Review loop: milestone deliverable upload with explicit accept or rework feedback.',
        ],
        nextStep: 'Select Design Support in the Service Catalog to request a quote.',
      },
    },
    {
      id: 'story-board',
      category: 'creative',
      title: 'Product Concept Storyboard',
      summary: 'Organize scene-by-scene product walkthrough scripts and visual handoff notes.',
      estimatedTime: 'Draft template',
      defaultPrompt:
        'Outline a clear multi-step product walkthrough showing customer intake through handover.',
      sampleOutput: {
        heading: 'Concept Walkthrough Outline',
        bullets: [
          'Step 1: Customer picks a configurable service group and submits project scope.',
          'Step 2: Engineering delivers milestone artifacts inside the project workspace.',
          'Step 3: Scoped documents and final deliverables unlock after acceptance.',
        ],
        nextStep: 'Attach your draft notes to a Design Support service request.',
      },
    },
    {
      id: 'security-audit',
      category: 'security',
      title: 'Document Security Review',
      summary:
        'Prepare an access-control checklist covering role scopes, grant expiry, and audit trail visibility.',
      estimatedTime: 'Draft template',
      defaultPrompt:
        'Checklist for protecting sensitive project files with scoped grants and scan checks.',
      sampleOutput: {
        heading: 'Document Access Checklist',
        bullets: [
          'Verify uploaded file metadata registers in PENDING_SCAN before release.',
          'Issue time-limited scoped grants only to required reviewers.',
          'Confirm revocation and immutable audit entries on policy changes.',
        ],
        nextStep: 'Open Document Security services to request a formal security setup.',
      },
    },
    {
      id: 'redaction-guard',
      category: 'security',
      title: 'Credential & PII Sanitization Checklist',
      summary:
        'Review draft post-mortems and shared engineering docs for tokens or customer identifiers before sharing.',
      estimatedTime: 'Draft template',
      defaultPrompt:
        'Checklist for sanitizing shared technical documents prior to cross-team access.',
      sampleOutput: {
        heading: 'Sanitization Review Guide',
        bullets: [
          'Separate public customer ticket replies from internal engineering notes.',
          'Verify no session tokens, webhook secrets, or raw credentials appear in attachments.',
          'Route sensitive downloads exclusively through the authenticated gateway.',
        ],
        nextStep: 'Store sanitized versions in the private Document Vault.',
      },
    },
  ],
  vi: [
    {
      id: 'exec-brief',
      category: 'productivity',
      title: 'Bản tóm tắt Hỗ trợ quản lý',
      summary:
        'Chuẩn hóa mục tiêu vận hành, đầu mối phụ trách và các mốc kiểm tra thành kế hoạch thực thi rõ ràng.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt:
        'Lập kế hoạch triển khai vận hành gồm bước tiếp nhận, QA cột mốc và ký nghiệm thu.',
      sampleOutput: {
        heading: 'Kế hoạch quy trình vận hành',
        bullets: [
          'Xác thực đầu vào: kiểm tra phạm vi, hạn mục tiêu và nhân sự CSKH phụ trách.',
          'Rà soát kỹ thuật: ghi nhận đánh giá khả thi, ước lượng công sức và các cột mốc.',
          'Cổng tất toán: xác nhận hoàn tất tài chính và bàn giao kỹ thuật trước khi đóng.',
        ],
        nextStep: 'Gửi yêu cầu Hỗ trợ quản lý tại không gian Khách hàng của bạn.',
      },
    },
    {
      id: 'sprint-planner',
      category: 'productivity',
      title: 'Kế hoạch cột mốc & phụ thuộc',
      summary:
        'Chia nhỏ sản phẩm bàn giao thành các cột mốc tuần tự kèm tiêu chí nghiệm thu và người phụ trách.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt: 'Tạo bảng kiểm các cột mốc theo giai đoạn cho một dự án cung cấp dịch vụ.',
      sampleOutput: {
        heading: 'Trình tự bàn giao theo giai đoạn',
        bullets: [
          'Cột mốc 1: Ký duyệt đánh giá kỹ thuật và cấu hình khởi chạy dự án.',
          'Cột mốc 2: Nộp sản phẩm triển khai chính kèm xác minh mã băm SHA-256.',
          'Cột mốc 3: Khách hàng nghiệm thu và hoàn tất biên bản bàn giao chính thức.',
        ],
        nextStep: 'Chuyển kế hoạch đã rà soát thành yêu cầu dịch vụ chính thức.',
      },
    },
    {
      id: 'brand-narrative',
      category: 'creative',
      title: 'Định hướng Hỗ trợ thiết kế',
      summary:
        'Ghi nhận mục tiêu thị giác, giọng điệu người dùng mục tiêu và định dạng bàn giao cho sprint UI/UX.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt:
        'Soạn bản mô tả thiết kế cho việc nâng cấp cổng web responsive và ứng dụng di động.',
      sampleOutput: {
        heading: 'Bản mô tả Hỗ trợ thiết kế',
        bullets: [
          'Phạm vi: bảng điều khiển web responsive và giao diện cổng khách hàng di động.',
          'Sản phẩm: bộ token giao diện, màn hình luồng tương tác và kiểm tra khả năng tiếp cận.',
          'Vòng duyệt: tải sản phẩm theo cột mốc kèm phản hồi chấp nhận hoặc chỉnh sửa.',
        ],
        nextStep: 'Chọn nhóm Hỗ trợ thiết kế trong Danh mục dịch vụ để yêu cầu báo giá.',
      },
    },
    {
      id: 'story-board',
      category: 'creative',
      title: 'Kịch bản luồng sản phẩm',
      summary:
        'Sắp xếp kịch bản trình bày sản phẩm theo từng bước và ghi chú bàn giao thiết kế trực quan.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt:
        'Phác thảo kịch bản trình bày sản phẩm từ lúc khách hàng gửi yêu cầu đến khi bàn giao.',
      sampleOutput: {
        heading: 'Đề cương kịch bản sản phẩm',
        bullets: [
          'Bước 1: Khách hàng chọn nhóm dịch vụ cấu hình sẵn và gửi phạm vi dự án.',
          'Bước 2: Kỹ thuật bàn giao kết quả từng cột mốc ngay trong không gian dự án.',
          'Bước 3: Tài liệu phân quyền và sản phẩm cuối được mở khóa sau nghiệm thu.',
        ],
        nextStep: 'Đính kèm ghi chú nháp vào yêu cầu dịch vụ Hỗ trợ thiết kế.',
      },
    },
    {
      id: 'security-audit',
      category: 'security',
      title: 'Rà soát Bảo mật tài liệu',
      summary:
        'Chuẩn bị danh sách kiểm tra kiểm soát truy cập theo vai trò, thời hạn cấp quyền và nhật ký kiểm toán.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt:
        'Danh sách kiểm tra bảo vệ tệp dự án nhạy cảm bằng cấp quyền phạm vi và quét an toàn.',
      sampleOutput: {
        heading: 'Bảng kiểm truy cập tài liệu',
        bullets: [
          'Đảm bảo tệp tải lên đăng ký ở trạng thái PENDING_SCAN trước khi cho phép tải.',
          'Chỉ cấp quyền xem/tải có giới hạn thời gian cho đúng người phê duyệt.',
          'Xác nhận thu hồi quyền và ghi nhật ký bất biến khi chính sách thay đổi.',
        ],
        nextStep: 'Mở dịch vụ Bảo mật tài liệu để yêu cầu thiết lập bảo mật chính thức.',
      },
    },
    {
      id: 'redaction-guard',
      category: 'security',
      title: 'Kiểm tra làm sạch thông tin nhạy cảm',
      summary:
        'Rà soát tài liệu kỹ thuật chia sẻ liên nhóm để loại bỏ token hoặc dữ liệu định danh khách hàng.',
      estimatedTime: 'Mẫu nháp',
      defaultPrompt:
        'Danh sách kiểm tra làm sạch tài liệu kỹ thuật trước khi chia sẻ giữa các bộ phận.',
      sampleOutput: {
        heading: 'Hướng dẫn rà soát làm sạch tệp',
        bullets: [
          'Tách biệt phản hồi công khai cho khách hàng và ghi chú kỹ thuật nội bộ.',
          'Kiểm tra không để lộ token phiên, khóa webhook hoặc thông tin đăng nhập trong tệp đính kèm.',
          'Định tuyến mọi lượt tải tài liệu nhạy cảm qua cổng xác thực chính thức.',
        ],
        nextStep: 'Lưu trữ phiên bản đã làm sạch trong Kho tài liệu riêng tư.',
      },
    },
  ],
};

export function getLocalizedExploreTemplates(lang: AppLanguage): ExploreTemplate[] {
  return EXPLORE_TEMPLATES_BY_LANG[lang];
}

const SERVICE_OFFERINGS_BY_LANG: Record<AppLanguage, ServiceOffering[]> = {
  en: [
    {
      number: '01',
      title: 'Design Support',
      summary:
        'Structured UI/UX systems, visual assets, and interactive design sprints managed through milestone reviews and clear scope tracking.',
      deliverables: [
        'Scoping brief & technical feasibility review',
        'Milestone deliverable uploads with SHA-256 checksums',
        'Structured acceptance or rework feedback cycle',
      ],
      turnaround: 'Quoted per scope (VND / USD)',
    },
    {
      number: '02',
      title: 'Management Support',
      summary:
        'End-to-end operational coordination from customer intake and quote versioning to multi-role task execution and project closeout.',
      deliverables: [
        'CS intake verification & KT engineering assessment',
        'ACC payment reconciliation & append-only financial ledger',
        'Dual-gate financial settlement & technical handover',
      ],
      turnaround: 'Milestone-based delivery',
    },
    {
      number: '03',
      title: 'Document Security',
      summary:
        'Private document management with server-side RBAC enforcement, scan-status gating, expiring access grants, and immutable audit trails.',
      deliverables: [
        'Versioned private document uploads & scan checks',
        'Scoped view/download grants with instant revocation',
        'Policy-checked download gateway & audit trail logs',
      ],
      turnaround: 'Configurable policy rules',
    },
  ],
  vi: [
    {
      number: '01',
      title: 'Hỗ trợ thiết kế (Design Support)',
      summary:
        'Hệ thống UI/UX chuẩn hóa, tài nguyên thị giác và các sprint thiết kế tương tác được quản lý qua đánh giá cột mốc rõ ràng.',
      deliverables: [
        'Bản tóm tắt phạm vi & đánh giá khả thi kỹ thuật',
        'Tải lên sản phẩm cột mốc kèm mã kiểm tra SHA-256',
        'Chu trình nghiệm thu hoặc yêu cầu chỉnh sửa chuẩn hóa',
      ],
      turnaround: 'Báo giá theo phạm vi (VND / USD)',
    },
    {
      number: '02',
      title: 'Hỗ trợ quản lý (Management Support)',
      summary:
        'Điều phối vận hành trọn quy trình từ tiếp nhận yêu cầu, lập báo giá đến phân công đa vai trò và đóng dự án.',
      deliverables: [
        'Xác minh đầu vào CSKH & thẩm định kỹ thuật KT',
        'Đối soát thanh toán ACC & sổ cái tài chính chỉ-thêm',
        'Nghiệm thu tài chính & bàn giao kỹ thuật hai cổng',
      ],
      turnaround: 'Bàn giao theo cột mốc',
    },
    {
      number: '03',
      title: 'Bảo mật tài liệu (Document Security)',
      summary:
        'Quản lý tài liệu riêng tư với phân quyền RBAC phía máy chủ, cổng quét an toàn, cấp quyền có thời hạn và nhật ký bất biến.',
      deliverables: [
        'Tải lên tài liệu riêng tư theo phiên bản & kiểm tra quét',
        'Cấp quyền xem/tải theo phạm vi kèm thu hồi tức thì',
        'Cổng tải xuống kiểm tra chính sách & nhật ký kiểm toán',
      ],
      turnaround: 'Quy tắc chính sách tùy chỉnh',
    },
  ],
};

export function getLocalizedServiceOfferings(lang: AppLanguage): ServiceOffering[] {
  return SERVICE_OFFERINGS_BY_LANG[lang];
}

const PRICING_TIERS_BY_LANG: Record<AppLanguage, PricingTier[]> = {
  en: [
    {
      id: 'creator',
      name: 'Design Support',
      tagline: 'Configurable design & UX deliverable packages',
      monthlyPrice: 0,
      features: [
        'Browse live service catalog & submit request drafts',
        'Interactive milestone review & acceptance tracking',
        'Direct support ticket thread with Customer Care',
      ],
      ctaLabel: 'Explore Catalog',
    },
    {
      id: 'pro',
      name: 'Management Support',
      tagline: 'Full intake-to-handover service engagements',
      monthlyPrice: 24,
      features: [
        'Technical feasibility assessment & custom quote',
        'Versioned VND / USD quote snapshots & order tracking',
        'ACC-verified payment ledger & milestone closeout',
      ],
      ctaLabel: 'Request Quote',
      featured: true,
    },
    {
      id: 'enterprise',
      name: 'Document Security',
      tagline: 'Protected document governance & custom controls',
      monthlyPrice: null,
      features: [
        'Scan-gated private vault & expiring scoped grants',
        'TOTP MFA & Admin exception approval workflows',
        'Immutable audit logs & custom policy versions',
      ],
      ctaLabel: 'Contact Team',
    },
  ],
  vi: [
    {
      id: 'creator',
      name: 'Hỗ trợ thiết kế',
      tagline: 'Gói dịch vụ thiết kế & UX cấu hình theo nhu cầu',
      monthlyPrice: 0,
      features: [
        'Duyệt danh mục dịch vụ trực tiếp & gửi bản nháp yêu cầu',
        'Theo dõi đánh giá và nghiệm thu từng cột mốc tương tác',
        'Luồng hỗ trợ trực tiếp với bộ phận Chăm sóc khách hàng',
      ],
      ctaLabel: 'Khám phá danh mục',
    },
    {
      id: 'pro',
      name: 'Hỗ trợ quản lý',
      tagline: 'Triển khai trọn gói từ tiếp nhận đến bàn giao',
      monthlyPrice: 24,
      features: [
        'Thẩm định khả thi kỹ thuật & báo giá riêng theo phạm vi',
        'Lưu ảnh chụp báo giá VND / USD & theo dõi đơn hàng',
        'Sổ cái thanh toán đối soát bởi Kế toán & đóng dự án',
      ],
      ctaLabel: 'Yêu cầu báo giá',
      featured: true,
    },
    {
      id: 'enterprise',
      name: 'Bảo mật tài liệu',
      tagline: 'Quản trị tài liệu riêng tư & kiểm soát tùy chỉnh',
      monthlyPrice: null,
      features: [
        'Kho riêng tư kiểm tra quét an toàn & cấp quyền có thời hạn',
        'Xác thực 2 bước TOTP MFA & quy trình duyệt ngoại lệ Admin',
        'Nhật ký kiểm toán bất biến & phiên bản chính sách riêng',
      ],
      ctaLabel: 'Liên hệ đội ngũ',
    },
  ],
};

export function getLocalizedPricingTiers(lang: AppLanguage): PricingTier[] {
  return PRICING_TIERS_BY_LANG[lang];
}

const COMPANY_PRINCIPLES_BY_LANG: Record<
  AppLanguage,
  Array<{ number: string; title: string; description: string }>
> = {
  en: [
    {
      number: '01',
      title: 'Single Source of Truth',
      description:
        'Every request, quote snapshot, payment ledger entry, milestone, and audit log lives in unified MongoDB collections across web and mobile.',
    },
    {
      number: '02',
      title: 'Explicit Role Boundaries',
      description:
        'Fixed operational roles (KH, CS, KT, ACC, HR, AD) enforce clear separation of duties across intake, accounting, engineering, and hiring.',
    },
    {
      number: '03',
      title: 'Server-Verified Transitions',
      description:
        'Critical workflows validate permissions, state-machine transitions, deposit gates, and TOTP MFA on the backend before persisting changes.',
    },
  ],
  vi: [
    {
      number: '01',
      title: 'Nguồn dữ liệu duy nhất',
      description:
        'Mọi yêu cầu, bản chụp báo giá, bút toán sổ cái, cột mốc và nhật ký kiểm toán đều lưu tập trung trong MongoDB cho cả Web và Mobile.',
    },
    {
      number: '02',
      title: 'Ranh giới vai trò rõ ràng',
      description:
        'Sáu vai trò cố định (KH, CS, KT, ACC, HR, AD) đảm bảo tách bạch nhiệm vụ xuyên suốt từ tiếp nhận, kế toán, kỹ thuật đến tuyển dụng.',
    },
    {
      number: '03',
      title: 'Xác thực chặt trên máy chủ',
      description:
        'Các luồng nghiệp vụ trọng yếu đều kiểm tra quyền, máy trạng thái, cổng đặt cọc và TOTP MFA ở backend trước khi ghi nhận thay đổi.',
    },
  ],
};

export function getLocalizedCompanyPrinciples(lang: AppLanguage) {
  return COMPANY_PRINCIPLES_BY_LANG[lang];
}

const COMPANY_MILESTONES_BY_LANG: Record<
  AppLanguage,
  Array<{ year: string; title: string; detail: string }>
> = {
  en: [
    {
      year: 'Phase 1',
      title: 'Unified Auth & RBAC Foundation',
      detail:
        'Separated customer Google OAuth (KH) from Admin-provisioned staff accounts with TOTP MFA support.',
    },
    {
      year: 'Phase 2',
      title: 'End-to-End Service Operations',
      detail:
        'Built state-machine workflows across service catalog, quotes, orders, ledger reconciliation, and milestone delivery.',
    },
    {
      year: 'Phase 3',
      title: 'Document Vault, HR & OpenAPI',
      detail:
        'Added scan-gated document grants, isolated HR hiring pipelines, and shared OpenAPI contracts for web and Flutter mobile.',
    },
  ],
  vi: [
    {
      year: 'Giai đoạn 1',
      title: 'Nền tảng xác thực & phân quyền RBAC',
      detail:
        'Tách bạch Google/GitHub OAuth cho Khách hàng (KH) và tài khoản nhân sự do Admin cấp kèm TOTP MFA.',
    },
    {
      year: 'Giai đoạn 2',
      title: 'Vận hành dịch vụ khép kín',
      detail:
        'Xây dựng máy trạng thái cho danh mục dịch vụ, báo giá, đơn hàng, đối soát sổ cái và bàn giao cột mốc.',
    },
    {
      year: 'Giai đoạn 3',
      title: 'Kho tài liệu, HR & OpenAPI',
      detail:
        'Bổ sung cấp quyền tài liệu qua cổng quét, luồng tuyển dụng HR tách biệt và chuẩn OpenAPI dùng chung Web + Mobile.',
    },
  ],
};

export function getLocalizedCompanyMilestones(lang: AppLanguage) {
  return COMPANY_MILESTONES_BY_LANG[lang];
}

const CONTACT_FAQS_BY_LANG: Record<AppLanguage, Array<{ question: string; answer: string }>> = {
  en: [
    {
      question: 'How does L&P protect private project documents?',
      answer:
        'Documents enter in PENDING_SCAN status, pass server-side role, project membership, and expiring grant checks before download, and record access events in audit logs.',
    },
    {
      question: 'How do customer quotes and payments work?',
      answer:
        'After Customer Service and Engineering scope your request, you review a versioned quote in VND or USD. Accepting locks a snapshot order, and Accounting verifies deposits before kickoff.',
    },
    {
      question: 'Can we preview project briefs before signing in?',
      answer:
        'Yes—click Start a Project to preview structured planning templates across Design Support, Management Support, and Document Security right in your browser.',
    },
  ],
  vi: [
    {
      question: 'L&P bảo vệ tài liệu dự án riêng tư như thế nào?',
      answer:
        'Tài liệu tải lên đi qua trạng thái kiểm duyệt an toàn, bắt buộc kiểm tra vai trò, phạm vi dự án và thời hạn cấp quyền trên máy chủ trước khi tải, đồng thời ghi vết kiểm toán.',
    },
    {
      question: 'Quy trình báo giá và thanh toán hoạt động ra sao?',
      answer:
        'Sau khi CSKH và Kỹ thuật thẩm định yêu cầu, bạn xem báo giá theo phiên bản (VND hoặc USD). Khi xác nhận, đơn hàng được khởi tạo và Kế toán đối soát thanh toán trước khi triển khai.',
    },
    {
      question: 'Có thể xem thử mẫu kế hoạch trước khi đăng nhập không?',
      answer:
        'Có — nhấn Bắt đầu dự án để xem trước các mẫu kế hoạch cho Hỗ trợ thiết kế, Hỗ trợ quản lý và Bảo mật tài liệu ngay trên trình duyệt.',
    },
  ],
};

export function getLocalizedContactFaqs(lang: AppLanguage) {
  return CONTACT_FAQS_BY_LANG[lang];
}

const FEATURES_MATRIX_BY_LANG: Record<
  AppLanguage,
  Array<{
    id: FeatureCardItem['id'];
    headline: string;
    metrics: string[];
    shortcuts: Array<{ keys: string; action: string }>;
  }>
> = {
  en: [
    {
      id: 'productivity',
      headline: 'Management Support: Intake, Quoting & Milestone Delivery',
      metrics: [
        'CS claim & intake verification',
        'Versioned VND / USD quote snapshots',
        'Dual-gate settlement & handover',
      ],
      shortcuts: [
        { keys: 'KH → CS', action: 'Submit request draft and assign Customer Care owner' },
        { keys: 'CS → KT', action: 'Route request for technical feasibility assessment' },
        { keys: 'AD → KT', action: 'Assign project after quote acceptance & deposit check' },
      ],
    },
    {
      id: 'creative',
      headline: 'Design Support: Structured Briefs & Acceptance Loops',
      metrics: [
        'Configurable service group catalog',
        'Deliverable checksum verification',
        'Bounded change-request approvals',
      ],
      shortcuts: [
        { keys: 'KT → KH', action: 'Submit milestone deliverable artifact for review' },
        { keys: 'KH Accept', action: 'Approve milestone or send structured rework notes' },
        { keys: 'Change Req', action: 'Track scope & timeline adjustments with AD + KH sign-off' },
      ],
    },
    {
      id: 'security',
      headline: 'Document Security: Private Vault & Scoped Access',
      metrics: [
        'PENDING_SCAN → SAFE gating',
        'Time-bound grants & revocation',
        'Append-only RBAC audit logs',
      ],
      shortcuts: [
        { keys: 'Upload Init', action: 'Register private document metadata with SHA-256 checksum' },
        { keys: 'Grant Scope', action: 'Authorize specific roles/users with expiry timestamps' },
        { keys: 'Gateway DL', action: 'Verify policy, grant, and scan status before download' },
      ],
    },
  ],
  vi: [
    {
      id: 'productivity',
      headline: 'Hỗ trợ quản lý: Tiếp nhận, Báo giá & Bàn giao cột mốc',
      metrics: [
        'CSKH tiếp nhận & xác minh yêu cầu',
        'Bản chụp báo giá VND / USD theo phiên bản',
        'Tất toán tài chính & bàn giao hai cổng',
      ],
      shortcuts: [
        { keys: 'KH → CS', action: 'Gửi bản nháp yêu cầu và phân công nhân sự CSKH' },
        { keys: 'CS → KT', action: 'Chuyển yêu cầu sang bộ phận Kỹ thuật đánh giá khả thi' },
        { keys: 'AD → KT', action: 'Giao dự án sau khi duyệt báo giá & kiểm tra đặt cọc' },
      ],
    },
    {
      id: 'creative',
      headline: 'Hỗ trợ thiết kế: Bản mô tả chuẩn & Vòng nghiệm thu',
      metrics: [
        'Danh mục nhóm dịch vụ cấu hình linh hoạt',
        'Xác minh mã băm checksum sản phẩm bàn giao',
        'Phê duyệt yêu cầu thay đổi phạm vi có giới hạn',
      ],
      shortcuts: [
        { keys: 'KT → KH', action: 'Nộp sản phẩm cột mốc để khách hàng đánh giá' },
        { keys: 'KH Duyệt', action: 'Nghiệm thu cột mốc hoặc gửi phản hồi chỉnh sửa cụ thể' },
        { keys: 'Đổi phạm vi', action: 'Theo dõi điều chỉnh phạm vi với xác nhận AD + KH' },
      ],
    },
    {
      id: 'security',
      headline: 'Bảo mật tài liệu: Kho riêng tư & Quyền theo phạm vi',
      metrics: [
        'Kiểm soát cổng PENDING_SCAN → SAFE',
        'Cấp quyền có thời hạn & thu hồi tức thì',
        'Nhật ký kiểm toán RBAC chỉ-thêm bất biến',
      ],
      shortcuts: [
        { keys: 'Tải lên', action: 'Đăng ký siêu dữ liệu tài liệu riêng tư kèm SHA-256' },
        { keys: 'Cấp quyền', action: 'Ủy quyền đúng vai trò/tài khoản kèm mốc hết hạn' },
        { keys: 'Cổng tải', action: 'Xác minh chính sách, quyền và trạng thái quét trước khi tải' },
      ],
    },
  ],
};

export function getLocalizedFeaturesMatrix(lang: AppLanguage) {
  return FEATURES_MATRIX_BY_LANG[lang];
}

export interface SiteUiCopy {
  nav: {
    brandAria: string;
    mainNavAria: string;
    mobileNavAria: string;
    signIn: string;
    getStarted: string;
    openMenu: string;
    closeMenu: string;
    languageGroupAria: string;
    switchToEnAria: string;
    switchToViAria: string;
  };
  app: {
    errorBoundaryTitle: string;
    errorBoundaryRecover: string;
    loadingWorkspace: string;
    loadingPage: string;
    sessionExpiredNotice: string;
    signInAgain: string;
    dismiss: string;
    sessionVerifiedMsg: string;
  };
  loadingOverlay: {
    loadingPrefix: string;
  };
  hero: {
    kicker: string;
    headlinePrefix: string;
    headlineAi: string;
    headlineMiddle: string;
    headlineEnd: string;
    description: string;
    startExploring: string;
    watchVideo: string;
    capabilitiesAria: string;
    trustLine1: string;
    trustLine2: string;
    avatarsAria: string;
    trustDescLine1: string;
    trustDescLine2: string;
  };
  homeSections: {
    aboutBadge: string;
    aboutHeading: string;
    aboutSubtitle: string;
    learnMoreAbout: string;
    audienceBadge: string;
    audienceHeading: string;
    audienceSubtitle: string;
    servicesBadge: string;
    servicesHeading: string;
    servicesSubtitle: string;
    servicesCoordinationNote: string;
    viewAllServices: string;
    coreBadge: string;
    coreHeading: string;
    coreSubtitle: string;
    benefitLabel: string;
    beneficiaryLabel: string;
    viewAllFeatures: string;
    exploreCapability: string;
    workflowBadge: string;
    workflowHeading: string;
    workflowSubtitle: string;
    workflowOwnerLabel: string;
    workflowOutputLabel: string;
    ecosystemBadge: string;
    ecosystemHeading: string;
    ecosystemSubtitle: string;
    securityBadge: string;
    securityHeading: string;
    securitySubtitle: string;
    platformsBadge: string;
    platformsHeading: string;
    platformsSubtitle: string;
    ctaHeading: string;
    ctaDescription: string;
    startProject: string;
    exploreServices: string;
    contactTeam: string;
  };
  footer: {
    fullName: string;
    tagline: string;
    description: string;
    quickLinksHeading: string;
    capabilitiesHeading: string;
    contactHeading: string;
    addressLine1: string;
    addressLine2: string;
    contactPortalLink: string;
    copyright: string;
    legalNavAria: string;
    terms: string;
    privacy: string;
    cookies: string;
    sitemap: string;
    closeDialog: string;
    sitemapKicker: string;
    sitemapDesc: string;
    done: string;
    quickLinks: Array<{ label: string; page: PageId; href: string; sectionId?: string }>;
    capabilityLinks: Array<{ label: string; page: PageId; category?: FeatureCardItem['id']; sectionId?: string }>;
    legalDocs: {
      terms: { title: string; updated: string; points: string[] };
      privacy: { title: string; updated: string; points: string[] };
      cookies: { title: string; updated: string; points: string[] };
    };
  };
  featuresPage: {
    badge: string;
    title: string;
    subtitle: string;
    tablistAria: string;
    tryPrefix: string;
    seeServices: string;
    workflowStages: string;
    implementedControls: string;
    highlights: Array<{ title: string; description: string }>;
  };
  aboutPage: {
    badge: string;
    title: string;
    subtitle: string;
    principlesHeading: string;
    teamHeading: string;
    milestonesHeading: string;
    ctaHeading: string;
    ctaSubtitle: string;
    startExploring: string;
    contactUs: string;
  };
  servicesPage: {
    badge: string;
    title: string;
    subtitle: string;
    serviceLabel: string;
    requestScope: string;
    groupsBadge: string;
    groupsHeading: string;
    cadenceAria: string;
    perMilestone: string;
    scopedRetainer: string;
    catalogScope: string;
    policyCustomQuote: string;
    sampleRefPrefix: string;
  };
  contactPage: {
    badge: string;
    title: string;
    subtitle: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    topicLabel: string;
    topics: Array<{ value: string; label: string }>;
    messageLabel: string;
    messagePlaceholder: string;
    websiteLabel: string;
    sending: string;
    sendMessage: string;
    ticketSavedPrefix: string;
    thankYouPrefix: string;
    thankYouMiddle: string;
    thankYouFrom: string;
    thankYouEnd: string;
    emailDispatched: string;
    sendAnother: string;
    directChannels: string;
    portalChannelTitle: string;
    portalChannelDesc: string;
    trackedTitle: string;
    trackedDesc: string;
    unifiedOpsTitle: string;
    unifiedOpsDesc: string;
    quickAnswers: string;
    fallbackError: string;
  };
  explorePage: {
    backToHome: string;
    badge: string;
    title: string;
    subtitle: string;
    showingPrefix: string;
    showingOf: string;
    showingSuffix: string;
    categoriesAria: string;
    categories: Array<{ id: 'all' | FeatureCardItem['id']; label: string }>;
    searchSrLabel: string;
    searchPlaceholder: string;
    templatesAria: string;
    noMatchesPrefix: string;
    noMatchesSuffix: string;
    resetFilters: string;
    activeWorkbench: string;
    tones: Record<'Concise' | 'Detailed' | 'Executive', string>;
    instructionLabel: string;
    stylePrefix: string;
    runsPrefix: string;
    runningAi: string;
    runPreview: string;
    promptTooShortError: string;
    previewErrorFallback: string;
    liveGeminiPrefix: string;
    demoPreviewBadge: string;
    sampleTemplateBadge: string;
    copied: string;
    copy: string;
    tailoredFor: string;
    recommendedNext: string;
    activateHeading: string;
    activateSubtitle: string;
    emailSrLabel: string;
    emailPlaceholder: string;
    activating: string;
    activateBtn: string;
    workspaceRequestedPrefix: string;
    workspaceRequestedFor: string;
    useAnotherEmail: string;
    workspaceErrorFallback: string;
  };
  modals: {
    closeSignInAria: string;
    welcomePrefix: string;
    signedInAs: string;
    roleLabel: string;
    openDashboard: string;
    signOut: string;
    customerSignUpTitle: string;
    staffSignInTitle: string;
    customerSignUpDesc: string;
    staffSignInDesc: string;
    authModeAria: string;
    signUpTab: string;
    signInTab: string;
    continueGoogle: string;
    continueGitHub: string;
    customerHintBefore: string;
    customerHintMiddle: string;
    customerHintAfter: string;
    alreadyStaffPrompt: string;
    signInNow: string;
    mfaTitle: string;
    mfaDescPrefix: string;
    mfaDescSuffix: string;
    mfaRecoveryLabel: string;
    mfaTotpLabel: string;
    mfaRecoveryPlaceholder: string;
    useTotp: string;
    useRecovery: string;
    backToSignIn: string;
    verifyingMfa: string;
    confirmMfaSignIn: string;
    mfaEmptyRecovery: string;
    mfaEmptyTotp: string;
    mfaFailedFallback: string;
    adminClaimTitle: string;
    adminClaimDescBefore: string;
    adminClaimDescMiddle: string;
    adminClaimPlaceholderSecret: string;
    adminClaimAriaSecret: string;
    adminClaimPlaceholderPassword: string;
    adminClaimAriaPassword: string;
    activateAdmin: string;
    adminClaimNoSecretNotice: string;
    adminClaimInvalidEmail: string;
    adminClaimMissingSecret: string;
    adminClaimInvalidPassword: string;
    adminClaimFailed: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    showPasswordAria: string;
    hidePasswordAria: string;
    staffHintBefore: string;
    staffHintAfter: string;
    rememberMe: string;
    forgotPassword: string;
    forgotPasswordPrefix: string;
    signingIn: string;
    signInBtn: string;
    customerAccountPrompt: string;
    signUpOAuthLink: string;
    routeLabel: string;
    testingDb: string;
    testDbBtn: string;
    connected: string;
    needsMongoUri: string;
    errorLabel: string;
    closeWalkthroughAria: string;
    walkthroughTitle: string;
    pausePreview: string;
    playPreview: string;
    closeFeatureAria: string;
    closeBtn: string;
    tryFeaturePrefix: string;
  };
}

export const SITE_COPY: Record<AppLanguage, SiteUiCopy> = {
  en: {
    nav: {
      brandAria: 'L&P – Lucky & Power Home',
      mainNavAria: 'Main navigation',
      mobileNavAria: 'Mobile navigation',
      signIn: 'Sign In',
      getStarted: 'Get Started',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      languageGroupAria: 'Language switcher',
      switchToEnAria: 'Switch language to English',
      switchToViAria: 'Chuyển ngôn ngữ sang Tiếng Việt',
    },
    app: {
      errorBoundaryTitle: 'Workspace Notice',
      errorBoundaryRecover: 'Recover View',
      loadingWorkspace: 'Loading workspace...',
      loadingPage: 'Loading page...',
      sessionExpiredNotice: 'Your session expired or is no longer valid. Please sign in again.',
      signInAgain: 'Sign In Again',
      dismiss: 'Dismiss',
      sessionVerifiedMsg: 'Session authenticated.',
    },
    loadingOverlay: {
      loadingPrefix: 'Loading',
    },
    hero: {
      kicker: 'EMPOWERING IDEAS. POWERING PROJECTS.',
      headlinePrefix: 'Turn',
      headlineAi: 'Ideas',
      headlineMiddle: 'into Projects with a',
      headlineEnd: 'Clear, Connected Workflow.',
      description:
        'L&P brings design and technical support, project management, and document security together in one connected platform. From initial requirements to execution and final delivery, every stage is organized to give you greater visibility and control over your project.',
      startExploring: 'Start a Project',
      watchVideo: 'Explore Services',
      capabilitiesAria: 'L&P Core Service Groups',
      trustLine1: 'L&P – Lucky & Power',
      trustLine2: 'Unified Delivery',
      avatarsAria: 'Connected operational roles',
      trustDescLine1: '6 Operational Roles Connected in',
      trustDescLine2: 'One Unified Workflow',
    },
    homeSections: {
      aboutBadge: 'L&P – Lucky & Power',
      aboutHeading: 'Empowering Ideas. Powering Projects.',
      aboutSubtitle:
        'L&P is built to bring ideas, people, technology, and structured project execution together inside one unified platform.',
      learnMoreAbout: 'About L&P',
      audienceBadge: 'Who L&P Serves',
      audienceHeading: 'Tailored support for every project journey.',
      audienceSubtitle:
        'Practical structure and technical coordination designed for academic projects, startup initiatives, and organizational delivery.',
      servicesBadge: 'Core Services',
      servicesHeading: 'Three core service groups for complete project delivery.',
      servicesSubtitle:
        'Structured around Design Support, Management Support, and Document Security to guide your project from idea to handover.',
      servicesCoordinationNote:
        'Customer Care & Coordination operates across all stages to intake requests, align teams, and keep delivery moving smoothly.',
      viewAllServices: 'Explore Services',
      coreBadge: 'Platform Capabilities',
      coreHeading: 'Practical tools across the entire project lifecycle.',
      coreSubtitle:
        'Organized by real implemented modules across project execution, financial tracking, document vaulting, and customer collaboration.',
      benefitLabel: 'Practical benefit',
      beneficiaryLabel: 'Who benefits',
      viewAllFeatures: 'Explore Solutions',
      exploreCapability: 'Open template',
      workflowBadge: 'How L&P Works',
      workflowHeading: 'Six structured stages from request to handover.',
      workflowSubtitle:
        'Every project follows a clear sequence with defined ownership, versioned quotes, milestone QA, and verified settlement.',
      workflowOwnerLabel: 'Primary ownership',
      workflowOutputLabel: 'Key output',
      ecosystemBadge: 'Operational Ecosystem',
      ecosystemHeading: 'One Platform. Multiple Roles. One Connected Workflow.',
      ecosystemSubtitle:
        'Six specialized roles work seamlessly on a single system so customers track everything in one place without fragmented handoffs.',
      securityBadge: 'Security & Trust',
      securityHeading: 'Your Projects. Your Data. Managed with Confidence.',
      securitySubtitle:
        'Built-in authentication, server-side role checks, private document storage, and audit logging protecting active projects.',
      platformsBadge: 'Web & Mobile Architecture',
      platformsHeading: 'One Connected Platform. Wherever Your Projects Take You.',
      platformsSubtitle:
        'Full operational workflows run live on Web, backed by a shared /api/* contract and Flutter/Dart SDK ready for connected customer mobile access.',
      ctaHeading: 'Ready to Power Your Next Project with L&P?',
      ctaDescription:
        'Start with L&P to access structured support, organized project management, and a clearer path from initial ideas to final delivery.',
      startProject: 'Start a Project',
      exploreServices: 'Explore Services',
      contactTeam: 'Request Consultation',
    },
    footer: {
      fullName: 'L&P – Lucky & Power',
      tagline: 'Empowering Ideas. Powering Projects.',
      description:
        'Unified Operations & Project Delivery Platform connecting design support, project management, and document security.',
      quickLinksHeading: 'Navigation',
      capabilitiesHeading: 'Three Core Services',
      contactHeading: 'Connect & Policies',
      addressLine1: 'L&P Unified Web Platform',
      addressLine2: 'MongoDB & Shared REST API /api/*',
      contactPortalLink: 'Online Consultation & Support Form',
      copyright: '© 2026 L&P – Lucky & Power. All rights reserved.',
      legalNavAria: 'Legal and sitemap links',
      terms: 'Terms of Service',
      privacy: 'Privacy Policy',
      cookies: 'Cookie Policy',
      sitemap: 'Sitemap',
      closeDialog: 'Close dialog',
      sitemapKicker: 'L&P Navigation',
      sitemapDesc: 'Navigate directly to any section of the L&P – Lucky & Power platform:',
      done: 'Done',
      quickLinks: [
        { label: 'Home', page: 'home', href: '#home' },
        { label: 'About', page: 'about', href: '#about' },
        { label: 'Services', page: 'services', href: '#services' },
        { label: 'Solutions', page: 'features', href: '#features' },
        { label: 'Workflow', page: 'home', href: '#home-workflow', sectionId: 'home-workflow' },
        { label: 'Contact', page: 'contact', href: '#contact' },
      ],
      capabilityLinks: [
        { label: '01. Design Support', page: 'explore', category: 'creative' },
        { label: '02. Management Support', page: 'explore', category: 'productivity' },
        { label: '03. Document Security', page: 'explore', category: 'security' },
        { label: 'Service Catalog & Plans', page: 'services' },
        { label: 'Platform Solutions', page: 'features' },
      ],
      legalDocs: {
        terms: {
          title: 'Terms of Service',
          updated: 'Effective 2026',
          points: [
            'Service engagements proceed through explicit quote acceptance, order creation, and verified deposit milestones.',
            'Project deliverables remain scoped to authorized project members and valid document grants.',
            'Acceptable use prohibits automated abuse, credential sharing, or bypassing role boundaries.',
          ],
        },
        privacy: {
          title: 'Privacy Policy',
          updated: 'Effective 2026',
          points: [
            'Operational records are stored in unified MongoDB collections with server-side RBAC enforcement.',
            'Private document downloads require verified session identity, SAFE scan status, and active grant checks.',
            'Sensitive approvals, grant changes, and access decisions are recorded in append-only audit logs.',
          ],
        },
        cookies: {
          title: 'Cookie Policy',
          updated: 'Effective 2026',
          points: [
            'HttpOnly session cookies are used strictly to authenticate signed-in Web sessions securely.',
            'L&P does not embed third-party ad-tracking pixels or sell behavioral telemetry.',
            'You can sign out at any time to revoke active session tokens on the server.',
          ],
        },
      },
    },
    featuresPage: {
      badge: 'Solutions & Architecture',
      title: 'Three core service groups backed by server-enforced RBAC workflows.',
      subtitle:
        'Explore how L&P (Lucky & Power) coordinates Design Support, Management Support, and Document Security with unified MongoDB persistence.',
      tablistAria: 'Core service groups',
      tryPrefix: 'Explore',
      seeServices: 'Explore Services',
      workflowStages: 'Workflow Stages',
      implementedControls: 'Implemented Controls',
      highlights: [
        {
          title: 'State-Machine Enforcement',
          description:
            'Every request, quote, payment, milestone, and ticket transition is validated on the backend for role authorization and conflict safety.',
        },
        {
          title: 'Dual-Gate Delivery Closeout',
          description:
            'Projects require both ACC financial settlement verification and KT technical handover completion before Customer Service closes the engagement.',
        },
        {
          title: 'Scoped Vault & TOTP MFA',
          description:
            'Staff operations support RFC 6238 TOTP MFA while document downloads validate project membership, expiring grants, and scan status.',
        },
      ],
    },
    aboutPage: {
      badge: 'About L&P – Lucky & Power',
      title: 'Empowering Ideas. Powering Projects.',
      subtitle:
        'L&P – Lucky & Power unifies design support, structured project management, financial controls, and private document security on one connected platform.',
      principlesHeading: 'Core Brand Values & Principles',
      teamHeading: 'Connected Operational Roles',
      milestonesHeading: 'Platform Architecture Evolution',
      ctaHeading: 'Ready to power your next project with L&P?',
      ctaSubtitle: 'Preview interactive project templates or request a consultation directly.',
      startExploring: 'Start a Project',
      contactUs: 'Request Consultation',
    },
    servicesPage: {
      badge: 'L&P Core Services',
      title: 'Design Support, Management Support & Document Security.',
      subtitle:
        'Submit a scoped service request, review technical feasibility with Engineering, and approve versioned quotes in VND or USD before milestone delivery begins.',
      serviceLabel: 'Core Service',
      requestScope: 'Request consultation',
      groupsBadge: 'Three Service Pillars',
      groupsHeading: 'Transparent quoting per scoped engagement (VND & USD)',
      cadenceAria: 'Quote cadence view',
      perMilestone: 'Per Milestone',
      scopedRetainer: 'Scoped Retainer',
      catalogScope: 'Configurable Scope',
      policyCustomQuote: 'Policy & Custom Quote',
      sampleRefPrefix: 'Reference Tier',
    },
    contactPage: {
      badge: 'Contact L&P – Lucky & Power',
      title: 'Let’s bring structure and momentum to your project.',
      subtitle:
        'Submit an inquiry for project support, service consultation, or tailored document security workflows.',
      fullNameLabel: 'Full name',
      fullNamePlaceholder: 'Alex Nguyen',
      emailLabel: 'Email address',
      emailPlaceholder: 'you@example.com',
      topicLabel: 'Inquiry topic',
      topics: [
        { value: 'General Inquiry', label: 'General Consultation' },
        { value: 'Custom Workflow Services', label: 'Design & Management Support' },
        { value: 'Enterprise Deployment', label: 'Organization & Document Security' },
        { value: 'Partnership', label: 'Academic / Startup Initiative' },
      ],
      messageLabel: 'How can L&P help?',
      messagePlaceholder: 'Share your project goals, target timeline, or service questions...',
      websiteLabel: 'Website',
      sending: 'Sending...',
      sendMessage: 'Send Request',
      ticketSavedPrefix: 'Inquiry Saved',
      thankYouPrefix: 'Thank you,',
      thankYouMiddle: 'Your',
      thankYouFrom: 'inquiry from',
      thankYouEnd: 'has been recorded in the L&P database.',
      emailDispatched: 'Your request is logged for Customer Service review.',
      sendAnother: 'Send Another Inquiry',
      directChannels: 'Official Connection Channels',
      portalChannelTitle: 'L&P Online Intake & Support',
      portalChannelDesc: 'Submit inquiries directly via this portal for tracked follow-up',
      trackedTitle: 'Tracked via Customer Service',
      trackedDesc: 'Saved in MongoDB & convertible into structured Support Tickets',
      unifiedOpsTitle: 'Web & Shared /api/* Architecture',
      unifiedOpsDesc: 'Unified operational workflows across all 6 platform roles',
      quickAnswers: 'Frequently Asked Questions',
      fallbackError: 'Unable to submit your contact request.',
    },
    explorePage: {
      backToHome: 'Back to Home',
      badge: 'L&P Project Studio',
      title: 'Plan & test L&P workflows in real time.',
      subtitle:
        'Preview structured templates across Design Support, Management Support, and Document Security—then tailor your brief or launch a workspace request.',
      showingPrefix: 'Showing',
      showingOf: 'of',
      showingSuffix: 'templates',
      categoriesAria: 'Filter service templates',
      categories: [
        { id: 'all', label: 'All Services' },
        { id: 'creative', label: 'Design Support' },
        { id: 'productivity', label: 'Management Support' },
        { id: 'security', label: 'Document Security' },
      ],
      searchSrLabel: 'Search templates',
      searchPlaceholder: 'Search project briefs...',
      templatesAria: 'Service workflow templates',
      noMatchesPrefix: 'No templates match “',
      noMatchesSuffix: '”.',
      resetFilters: 'Reset filters',
      activeWorkbench: 'Selected Brief',
      tones: {
        Concise: 'Concise',
        Detailed: 'Detailed',
        Executive: 'Executive',
      },
      instructionLabel: 'Project brief or requirement prompt',
      stylePrefix: 'Output style',
      runsPrefix: 'Preview runs',
      runningAi: 'Generating brief...',
      runPreview: 'Run Brief Preview',
      promptTooShortError: 'Please enter a brief instruction of at least 4 characters.',
      previewErrorFallback: 'Unable to run brief preview.',
      liveGeminiPrefix: 'Live Assist',
      demoPreviewBadge: 'Template Preview',
      sampleTemplateBadge: 'Sample Brief',
      copied: 'Copied',
      copy: 'Copy',
      tailoredFor: 'Tailored for:',
      recommendedNext: 'Recommended next step:',
      activateHeading: 'Start your project workspace with L&P',
      activateSubtitle:
        'Register your email or sign in with Google/GitHub to submit requests across our 3 core service groups.',
      emailSrLabel: 'Work or personal email',
      emailPlaceholder: 'you@example.com',
      activating: 'Submitting...',
      activateBtn: 'Start a Project',
      workspaceRequestedPrefix: 'Workspace Request Logged',
      workspaceRequestedFor: 'for',
      useAnotherEmail: 'Use another email',
      workspaceErrorFallback: 'Unable to save workspace request.',
    },
    modals: {
      closeSignInAria: 'Close sign in dialog',
      welcomePrefix: 'Welcome,',
      signedInAs: 'Signed in as',
      roleLabel: 'Role:',
      openDashboard: 'Open Role Dashboard',
      signOut: 'Sign Out',
      customerSignUpTitle: 'Customer Portal Sign Up',
      staffSignInTitle: 'L&P Team & Admin Sign In',
      customerSignUpDesc:
        'Sign up or log in instantly as Customer (KH) using Google or GitHub.',
      staffSignInDesc:
        'Sign in with your issued credentials to open your role-scoped L&P workspace.',
      authModeAria: 'Authentication mode',
      signUpTab: 'Sign Up (KH)',
      signInTab: 'Sign In',
      continueGoogle: 'Continue with Google',
      continueGitHub: 'Continue with GitHub',
      customerHintBefore: 'Customers (',
      customerHintMiddle: ') sign up instantly with Google or GitHub. Internal operational accounts (KT, ACC, CS, HR) are provisioned directly by ',
      customerHintAfter: '—no self-registration needed.',
      alreadyStaffPrompt: 'Have an issued operational account?',
      signInNow: 'Sign in now',
      mfaTitle: 'Two-Factor Authentication (MFA) Required',
      mfaDescPrefix: 'Account',
      mfaDescSuffix: 'has TOTP enabled. Enter your verification code to start your session.',
      mfaRecoveryLabel: 'Recovery Code',
      mfaTotpLabel: '6-digit TOTP Code',
      mfaRecoveryPlaceholder: 'e.g. ABCD-EF12',
      useTotp: 'Use 6-digit TOTP code',
      useRecovery: 'Use one-time recovery code',
      backToSignIn: 'Back to Sign In',
      verifyingMfa: 'Verifying MFA...',
      confirmMfaSignIn: 'Verify & Sign In',
      mfaEmptyRecovery: 'Please enter a one-time recovery code.',
      mfaEmptyTotp: 'Please enter the 6-digit TOTP code from your authenticator app.',
      mfaFailedFallback: 'Two-factor authentication (MFA) failed.',
      adminClaimTitle: 'First-Run Admin (AD) Activation',
      adminClaimDescBefore: 'Enter the server',
      adminClaimDescMiddle: 'and create a strong password for',
      adminClaimPlaceholderSecret: 'ADMIN_BOOTSTRAP_SECRET code',
      adminClaimAriaSecret: 'Admin Bootstrap Secret',
      adminClaimPlaceholderPassword: 'Admin password (≥ 8 chars, letters & numbers)',
      adminClaimAriaPassword: 'Initial Admin password',
      activateAdmin: 'Activate Admin',
      adminClaimNoSecretNotice:
        'Neither ADMIN_PASSCODE nor ADMIN_BOOTSTRAP_SECRET is configured on the server. Set one in environment secrets to protect first-run Admin (AD) activation.',
      adminClaimInvalidEmail: 'Please enter a valid Admin email.',
      adminClaimMissingSecret: 'Please enter the ADMIN_BOOTSTRAP_SECRET configured on the server.',
      adminClaimInvalidPassword: 'Initial Admin password must be 8–128 characters with letters and digits.',
      adminClaimFailed: 'Unable to initialize Admin account.',
      emailLabel: 'Email Address',
      emailPlaceholder: 'you@example.com',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter your issued password',
      showPasswordAria: 'Show password',
      hidePasswordAria: 'Hide password',
      staffHintBefore: 'No role picker needed. L&P automatically opens your assigned workspace (',
      staffHintAfter: ') based on your account.',
      rememberMe: 'Remember me',
      forgotPassword: 'Forgot password?',
      forgotPasswordPrefix: 'Please contact Admin to reset the password for',
      signingIn: 'Signing in...',
      signInBtn: 'Sign In',
      customerAccountPrompt: 'Customer account?',
      signUpOAuthLink: 'Sign up with Google or GitHub',
      routeLabel: 'Route:',
      testingDb: 'Testing...',
      testDbBtn: 'Test MongoDB & Firebase',
      connected: 'Connected',
      needsMongoUri: 'Needs MONGODB_URI',
      errorLabel: 'Error',
      closeWalkthroughAria: 'Close product walkthrough',
      walkthroughTitle: 'L&P Platform Walkthrough',
      pausePreview: 'Pause Preview',
      playPreview: 'Play Preview',
      closeFeatureAria: 'Close service details',
      closeBtn: 'Close',
      tryFeaturePrefix: 'Explore',
    },
  },
  vi: {
    nav: {
      brandAria: 'Trang chủ L&P – Lucky & Power',
      mainNavAria: 'Điều hướng chính',
      mobileNavAria: 'Điều hướng di động',
      signIn: 'Đăng nhập',
      getStarted: 'Bắt đầu ngay',
      openMenu: 'Mở menu điều hướng',
      closeMenu: 'Đóng menu điều hướng',
      languageGroupAria: 'Chuyển đổi ngôn ngữ',
      switchToEnAria: 'Switch language to English',
      switchToViAria: 'Chuyển ngôn ngữ sang Tiếng Việt',
    },
    app: {
      errorBoundaryTitle: 'Thông báo không gian làm việc',
      errorBoundaryRecover: 'Khôi phục giao diện',
      loadingWorkspace: 'Đang tải không gian làm việc...',
      loadingPage: 'Đang tải trang...',
      sessionExpiredNotice: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      signInAgain: 'Đăng nhập lại',
      dismiss: 'Đóng',
      sessionVerifiedMsg: 'Phiên đăng nhập đã được xác thực.',
    },
    loadingOverlay: {
      loadingPrefix: 'Đang tải',
    },
    hero: {
      kicker: 'EMPOWERING IDEAS. POWERING PROJECTS.',
      headlinePrefix: 'Đưa',
      headlineAi: 'ý tưởng',
      headlineMiddle: 'thành dự án với một',
      headlineEnd: 'quy trình triển khai rõ ràng.',
      description:
        'L&P kết nối hỗ trợ thiết kế và kỹ thuật, quản lý tiến độ cùng bảo mật tài liệu trên một nền tảng thống nhất. Từ yêu cầu ban đầu đến triển khai và bàn giao, mọi giai đoạn đều được tổ chức rõ ràng để bạn chủ động theo dõi hành trình dự án.',
      startExploring: 'Bắt đầu dự án',
      watchVideo: 'Khám phá dịch vụ',
      capabilitiesAria: 'Ba nhóm dịch vụ cốt lõi L&P',
      trustLine1: 'L&P – Lucky & Power',
      trustLine2: 'Trao quyền · Tiếp sức',
      avatarsAria: 'Các vai trò trong hệ sinh thái vận hành',
      trustDescLine1: 'Một nền tảng · Nhiều vai trò ·',
      trustDescLine2: 'Một quy trình được kết nối',
    },
    homeSections: {
      aboutBadge: 'L&P – Lucky & Power',
      aboutHeading: 'Trao quyền cho ý tưởng. Tiếp sức cho dự án.',
      aboutSubtitle:
        'L&P được định hướng xây dựng nhằm kết nối ý tưởng, con người, công nghệ và quy trình triển khai dự án trong một hệ sinh thái thống nhất.',
      learnMoreAbout: 'Tìm hiểu L&P',
      audienceBadge: 'Đối tượng phục vụ',
      audienceHeading: 'Đồng hành thiết thực cho từng nhóm khách hàng.',
      audienceSubtitle:
        'Quy trình linh hoạt giúp sinh viên, cá nhân khởi nghiệp và doanh nghiệp hiện thực hóa dự án có định hướng và kiểm soát.',
      servicesBadge: 'Dịch vụ cốt lõi',
      servicesHeading: 'Ba nhóm dịch vụ cốt lõi cho một vòng đời dự án hoàn chỉnh.',
      servicesSubtitle:
        'Hợp nhất Hỗ trợ thiết kế, Hỗ trợ quản lý và Bảo mật tài liệu trên cùng một nền tảng vận hành đồng bộ.',
      servicesCoordinationNote:
        'Hoạt động Chăm sóc khách hàng & Điều phối (CSKH) đồng hành xuyên suốt mọi giai đoạn để tiếp nhận, tư vấn và kết nối đúng bộ phận phụ trách.',
      viewAllServices: 'Khám phá dịch vụ',
      coreBadge: 'Tính năng nền tảng',
      coreHeading: 'Kiểm soát dự án, tài chính và tài liệu trên một hệ thống.',
      coreSubtitle:
        'Tổng hợp các phân hệ đã triển khai thực tế, mang lại giá trị rõ ràng cho từng vai trò tham gia dự án.',
      benefitLabel: 'Lợi ích thực tế',
      beneficiaryLabel: 'Đối tượng hưởng lợi',
      viewAllFeatures: 'Xem giải pháp chi tiết',
      exploreCapability: 'Trải nghiệm mẫu',
      workflowBadge: 'Quy trình hoạt động',
      workflowHeading: 'Sáu giai đoạn minh bạch từ gửi yêu cầu đến bàn giao.',
      workflowSubtitle:
        'Mỗi bước đều xác định rõ vai trò chịu trách nhiệm, trạng thái xử lý và kết quả đầu ra theo đúng quy trình hệ thống.',
      workflowOwnerLabel: 'Trách nhiệm chính',
      workflowOutputLabel: 'Kết quả đầu ra',
      ecosystemBadge: 'Hệ sinh thái vận hành',
      ecosystemHeading: 'Một nền tảng. Nhiều vai trò. Một quy trình được kết nối.',
      ecosystemSubtitle:
        'Khách hàng không phải làm việc rời rạc với nhiều đầu mối mà theo dõi toàn bộ trạng thái và thông tin dự án ngay trên một hệ thống.',
      securityBadge: 'Bảo mật và độ tin cậy',
      securityHeading: 'Dự án của bạn. Dữ liệu của bạn. Quản lý với sự tin cậy.',
      securitySubtitle:
        'Áp dụng các cơ chế xác thực, phân quyền máy chủ, kho tài liệu riêng tư và nhật ký kiểm toán đang vận hành thực tế.',
      platformsBadge: 'Nền tảng đa thiết bị',
      platformsHeading: 'Một nền tảng kết nối. Đồng hành cùng dự án của bạn ở mọi nơi.',
      platformsSubtitle:
        'Ứng dụng Web vận hành đầy đủ toàn bộ quy trình nghiệp vụ, kết hợp lớp tích hợp Mobile SDK (Flutter/Dart) dùng chung hợp đồng API /api/*.',
      ctaHeading: 'Sẵn sàng đưa ý tưởng của bạn tiến xa hơn cùng L&P?',
      ctaDescription:
        'Bắt đầu với L&P để được hỗ trợ định hướng, quản lý tiến độ và theo dõi hành trình dự án trong một quy trình rõ ràng, minh bạch.',
      startProject: 'Bắt đầu dự án',
      exploreServices: 'Khám phá dịch vụ',
      contactTeam: 'Liên hệ tư vấn',
    },
    footer: {
      fullName: 'L&P – Lucky & Power',
      tagline: 'Empowering Ideas. Powering Projects.',
      description:
        'Nền tảng hợp nhất hỗ trợ thiết kế và kỹ thuật, quản lý triển khai dự án và bảo mật tài liệu.',
      quickLinksHeading: 'Điều hướng',
      capabilitiesHeading: 'Ba nhóm dịch vụ cốt lõi',
      contactHeading: 'Kết nối & Chính sách',
      addressLine1: 'Nền tảng Web L&P thống nhất',
      addressLine2: 'Dữ liệu MongoDB & API /api/* dùng chung',
      contactPortalLink: 'Biểu mẫu Liên hệ & Tư vấn trực tuyến',
      copyright: '© 2026 L&P – Lucky & Power. Bảo lưu mọi quyền.',
      legalNavAria: 'Chính sách, điều khoản và sơ đồ trang',
      terms: 'Điều khoản sử dụng',
      privacy: 'Chính sách bảo mật',
      cookies: 'Chính sách Cookie',
      sitemap: 'Sơ đồ trang',
      closeDialog: 'Đóng hộp thoại',
      sitemapKicker: 'Điều hướng L&P',
      sitemapDesc: 'Truy cập nhanh đến các phân khu của nền tảng L&P – Lucky & Power:',
      done: 'Hoàn tất',
      quickLinks: [
        { label: 'Trang chủ', page: 'home', href: '#home' },
        { label: 'Giới thiệu', page: 'about', href: '#about' },
        { label: 'Dịch vụ', page: 'services', href: '#services' },
        { label: 'Giải pháp', page: 'features', href: '#features' },
        { label: 'Quy trình', page: 'home', href: '#home-workflow', sectionId: 'home-workflow' },
        { label: 'Liên hệ', page: 'contact', href: '#contact' },
      ],
      capabilityLinks: [
        { label: '01. Hỗ trợ thiết kế', page: 'explore', category: 'creative' },
        { label: '02. Hỗ trợ quản lý', page: 'explore', category: 'productivity' },
        { label: '03. Bảo mật tài liệu', page: 'explore', category: 'security' },
        { label: 'Danh mục & Quy trình dịch vụ', page: 'services' },
        { label: 'Giải pháp nền tảng', page: 'features' },
      ],
      legalDocs: {
        terms: {
          title: 'Điều khoản sử dụng',
          updated: 'Hiệu lực từ 2026',
          points: [
            'Mọi dự án dịch vụ được triển khai qua bước duyệt báo giá, xác nhận đơn hàng và đối soát đặt cọc rõ ràng.',
            'Sản phẩm bàn giao luôn giới hạn trong phạm vi thành viên dự án được ủy quyền và quyền tài liệu hợp lệ.',
            'Nghiêm cấm lạm dụng tự động, chia sẻ tài khoản hoặc vượt rào phân quyền vai trò.',
          ],
        },
        privacy: {
          title: 'Chính sách bảo mật',
          updated: 'Hiệu lực từ 2026',
          points: [
            'Dữ liệu vận hành được lưu tập trung trong MongoDB kèm kiểm soát phân quyền RBAC/ABAC phía máy chủ.',
            'Mọi lượt tải tài liệu riêng tư đều yêu cầu xác thực phiên, trạng thái quét SAFE và quyền truy cập còn hiệu lực.',
            'Các phê duyệt quan trọng, cấp/thu hồi quyền và quyết định truy cập đều lưu trong nhật ký kiểm toán.',
          ],
        },
        cookies: {
          title: 'Chính sách Cookie',
          updated: 'Hiệu lực từ 2026',
          points: [
            'Cookie phiên HttpOnly chỉ dùng để duy trì xác thực đăng nhập Web an toàn.',
            'L&P không gắn mã theo dõi quảng cáo bên thứ ba và không mua bán dữ liệu hành vi.',
            'Bạn có thể đăng xuất bất cứ lúc nào để thu hồi token phiên hiện tại trên máy chủ.',
          ],
        },
      },
    },
    featuresPage: {
      badge: 'Giải pháp & Kiến trúc L&P',
      title: 'Ba nhóm dịch vụ cốt lõi trên nền tảng quy trình phân quyền chặt chẽ.',
      subtitle:
        'Khám phá cách L&P (Lucky & Power) điều phối Hỗ trợ thiết kế, Hỗ trợ quản lý và Bảo mật tài liệu trên nguồn dữ liệu MongoDB thống nhất.',
      tablistAria: 'Các nhóm giải pháp cốt lõi',
      tryPrefix: 'Khám phá',
      seeServices: 'Khám phá dịch vụ',
      workflowStages: 'Các giai đoạn quy trình',
      implementedControls: 'Cơ chế kiểm soát đang áp dụng',
      highlights: [
        {
          title: 'Kiểm soát máy trạng thái',
          description:
            'Mọi chuyển đổi yêu cầu, báo giá, thanh toán, cột mốc và phiếu hỗ trợ đều được máy chủ kiểm tra quyền và xung đột trạng thái.',
        },
        {
          title: 'Đóng dự án hai cổng',
          description:
            'Dự án bắt buộc hoàn tất đối soát tài chính (ACC) và bàn giao kỹ thuật (KT) trước khi CSKH thực hiện đóng hồ sơ.',
        },
        {
          title: 'Kho riêng tư & TOTP MFA',
          description:
            'Thao tác nhân sự hỗ trợ xác thực 2 bước TOTP MFA; lượt tải tài liệu kiểm tra thành viên dự án, thời hạn và trạng thái quét.',
        },
      ],
    },
    aboutPage: {
      badge: 'Về L&P – Lucky & Power',
      title: 'Trao quyền cho ý tưởng. Tiếp sức cho dự án.',
      subtitle:
        'L&P – Lucky & Power kết nối hỗ trợ thiết kế, quản lý tiến độ dự án, kiểm soát tài chính và bảo mật tài liệu trong một hệ sinh thái đồng nhất.',
      principlesHeading: 'Giá trị thương hiệu & Nguyên tắc',
      teamHeading: 'Hệ sinh thái các vai trò vận hành',
      milestonesHeading: 'Lộ trình kiến trúc nền tảng',
      ctaHeading: 'Sẵn sàng bắt đầu dự án cùng L&P?',
      ctaSubtitle: 'Xem thử mẫu kế hoạch hoặc gửi yêu cầu tư vấn trực tiếp với đội ngũ.',
      startExploring: 'Bắt đầu dự án',
      contactUs: 'Liên hệ tư vấn',
    },
    servicesPage: {
      badge: 'Dịch vụ cốt lõi L&P',
      title: 'Hỗ trợ thiết kế, Hỗ trợ quản lý & Bảo mật tài liệu.',
      subtitle:
        'Gửi yêu cầu dịch vụ theo phạm vi, thẩm định khả thi cùng Kỹ thuật và duyệt báo giá phiên bản (VND hoặc USD) trước khi triển khai từng cột mốc.',
      serviceLabel: 'Dịch vụ',
      requestScope: 'Liên hệ tư vấn',
      groupsBadge: 'Ba nhóm dịch vụ chính',
      groupsHeading: 'Báo giá minh bạch theo từng phạm vi dự án (VND & USD)',
      cadenceAria: 'Chế độ xem báo giá',
      perMilestone: 'Theo cột mốc',
      scopedRetainer: 'Gói duy trì định kỳ',
      catalogScope: 'Cấu hình theo phạm vi',
      policyCustomQuote: 'Chính sách & Báo giá riêng',
      sampleRefPrefix: 'Mức tham chiếu',
    },
    contactPage: {
      badge: 'Liên hệ L&P – Lucky & Power',
      title: 'Đồng hành biến ý tưởng thành dự án rõ ràng.',
      subtitle:
        'Gửi thông tin liên hệ để được tư vấn giải pháp, định hướng đồ án hoặc thiết lập quy trình quản lý & bảo mật tài liệu.',
      fullNameLabel: 'Họ và tên',
      fullNamePlaceholder: 'Nguyễn Minh Anh',
      emailLabel: 'Địa chỉ email',
      emailPlaceholder: 'ban@example.com',
      topicLabel: 'Chủ đề liên hệ',
      topics: [
        { value: 'General Inquiry', label: 'Tư vấn chung' },
        { value: 'Custom Workflow Services', label: 'Hỗ trợ thiết kế & Quản lý' },
        { value: 'Enterprise Deployment', label: 'Bảo mật tài liệu & Tổ chức' },
        { value: 'Partnership', label: 'Đồ án học thuật / Khởi nghiệp' },
      ],
      messageLabel: 'L&P có thể hỗ trợ gì cho bạn?',
      messagePlaceholder: 'Chia sẻ mục tiêu dự án, thời gian dự kiến hoặc câu hỏi của bạn...',
      websiteLabel: 'Website',
      sending: 'Đang gửi...',
      sendMessage: 'Gửi yêu cầu liên hệ',
      ticketSavedPrefix: 'Đã lưu phiếu liên hệ',
      thankYouPrefix: 'Cảm ơn,',
      thankYouMiddle: 'Yêu cầu chủ đề',
      thankYouFrom: 'từ email',
      thankYouEnd: 'đã được ghi nhận vào hệ thống L&P.',
      emailDispatched: 'Phiếu liên hệ đã được chuyển tới bộ phận CSKH.',
      sendAnother: 'Gửi yêu cầu khác',
      directChannels: 'Kênh tiếp nhận chính thức',
      portalChannelTitle: 'Cổng tiếp nhận trực tuyến L&P',
      portalChannelDesc: 'Gửi yêu cầu trực tiếp qua biểu mẫu để được lưu mã theo dõi',
      trackedTitle: 'Theo dõi qua Chăm sóc khách hàng',
      trackedDesc: 'Lưu vào MongoDB & có thể chuyển đổi thành Phiếu hỗ trợ',
      unifiedOpsTitle: 'Kiến trúc Web & API dùng chung',
      unifiedOpsDesc: 'Kết nối đồng bộ 6 vai trò qua hệ thống /api/*',
      quickAnswers: 'Câu hỏi thường gặp',
      fallbackError: 'Không thể gửi yêu cầu liên hệ.',
    },
    explorePage: {
      backToHome: 'Về trang chủ',
      badge: 'Không gian Khởi tạo L&P',
      title: 'Khám phá & lập kế hoạch quy trình L&P.',
      subtitle:
        'Xem trước các mẫu kế hoạch cho Hỗ trợ thiết kế, Hỗ trợ quản lý và Bảo mật tài liệu — sau đó tùy chỉnh nội dung hoặc đăng ký khởi tạo dự án.',
      showingPrefix: 'Đang hiển thị',
      showingOf: 'trên',
      showingSuffix: 'mẫu',
      categoriesAria: 'Lọc mẫu theo nhóm dịch vụ',
      categories: [
        { id: 'all', label: 'Tất cả dịch vụ' },
        { id: 'creative', label: 'Hỗ trợ thiết kế' },
        { id: 'productivity', label: 'Hỗ trợ quản lý' },
        { id: 'security', label: 'Bảo mật tài liệu' },
      ],
      searchSrLabel: 'Tìm mẫu quy trình',
      searchPlaceholder: 'Tìm mẫu kế hoạch...',
      templatesAria: 'Danh sách mẫu quy trình',
      noMatchesPrefix: 'Không có mẫu nào khớp với “',
      noMatchesSuffix: '”.',
      resetFilters: 'Đặt lại bộ lọc',
      activeWorkbench: 'Mẫu đang chọn',
      tones: {
        Concise: 'Ngắn gọn',
        Detailed: 'Chi tiết',
        Executive: 'Tổng quan',
      },
      instructionLabel: 'Mô tả ngắn nhu cầu hoặc đề bài dự án',
      stylePrefix: 'Phong cách đầu ra',
      runsPrefix: 'Số lượt chạy thử',
      runningAi: 'Đang tạo bản nháp...',
      runPreview: 'Chạy xem trước',
      promptTooShortError: 'Vui lòng nhập mô tả tối thiểu 4 ký tự.',
      previewErrorFallback: 'Không thể tạo bản xem trước.',
      liveGeminiPrefix: 'Gợi ý trực tiếp',
      demoPreviewBadge: 'Xem thử mẫu',
      sampleTemplateBadge: 'Mẫu minh họa',
      copied: 'Đã sao chép',
      copy: 'Sao chép',
      tailoredFor: 'Tùy chỉnh cho:',
      recommendedNext: 'Bước tiếp theo đề xuất:',
      activateHeading: 'Khởi tạo không gian dự án cùng L&P',
      activateSubtitle:
        'Đăng ký email hoặc đăng nhập qua Google/GitHub để gửi yêu cầu trên 3 nhóm dịch vụ cốt lõi.',
      emailSrLabel: 'Email công việc hoặc cá nhân',
      emailPlaceholder: 'ban@example.com',
      activating: 'Đang gửi yêu cầu...',
      activateBtn: 'Bắt đầu dự án',
      workspaceRequestedPrefix: 'Đã ghi nhận yêu cầu',
      workspaceRequestedFor: 'cho',
      useAnotherEmail: 'Dùng email khác',
      workspaceErrorFallback: 'Không thể lưu yêu cầu khởi tạo dự án.',
    },
    modals: {
      closeSignInAria: 'Đóng hộp thoại đăng nhập',
      welcomePrefix: 'Xin chào,',
      signedInAs: 'Đang đăng nhập với',
      roleLabel: 'Vai trò:',
      openDashboard: 'Mở Bảng điều khiển',
      signOut: 'Đăng xuất',
      customerSignUpTitle: 'Đăng ký Khách hàng L&P',
      staffSignInTitle: 'Đăng nhập Hệ thống L&P',
      customerSignUpDesc:
        'Đăng ký hoặc đăng nhập nhanh với tư cách Khách hàng (KH) qua Google hoặc GitHub.',
      staffSignInDesc:
        'Đăng nhập bằng Email và Mật khẩu đã được cấp để vào đúng không gian làm việc theo vai trò.',
      authModeAria: 'Chế độ xác thực',
      signUpTab: 'Đăng ký (KH)',
      signInTab: 'Đăng nhập',
      continueGoogle: 'Tiếp tục với Google',
      continueGitHub: 'Tiếp tục với GitHub',
      customerHintBefore: 'Khách hàng (',
      customerHintMiddle: ') đăng ký nhanh bằng Google/GitHub. Tài khoản vận hành (KT, ACC, CS, HR) do ',
      customerHintAfter: ' cấp phát trực tiếp, không cần tự đăng ký.',
      alreadyStaffPrompt: 'Đã có tài khoản vận hành do quản trị viên cấp?',
      signInNow: 'Đăng nhập ngay',
      mfaTitle: 'Xác thực 2 bước (MFA) bắt buộc',
      mfaDescPrefix: 'Tài khoản',
      mfaDescSuffix: 'đã bật TOTP. Nhập mã xác thực để mở phiên làm việc.',
      mfaRecoveryLabel: 'Mã khôi phục (Recovery Code)',
      mfaTotpLabel: 'Mã TOTP 6 chữ số',
      mfaRecoveryPlaceholder: 'VD: ABCD-EF12',
      useTotp: 'Dùng mã TOTP 6 số',
      useRecovery: 'Dùng mã khôi phục một lần',
      backToSignIn: 'Quay lại đăng nhập',
      verifyingMfa: 'Đang xác thực MFA...',
      confirmMfaSignIn: 'Xác nhận & Đăng nhập',
      mfaEmptyRecovery: 'Vui lòng nhập mã khôi phục một lần.',
      mfaEmptyTotp: 'Vui lòng nhập mã TOTP 6 chữ số từ ứng dụng xác thực.',
      mfaFailedFallback: 'Xác thực 2 bước (MFA) không thành công.',
      adminClaimTitle: 'Khởi tạo tài khoản Quản trị (AD) lần đầu',
      adminClaimDescBefore: 'Nhập',
      adminClaimDescMiddle: 'trong biến môi trường và tạo mật khẩu mạnh cho',
      adminClaimPlaceholderSecret: 'Mã ADMIN_BOOTSTRAP_SECRET',
      adminClaimAriaSecret: 'Mã Bootstrap Secret khởi tạo Admin',
      adminClaimPlaceholderPassword: 'Mật khẩu Admin (≥ 8 ký tự, chữ & số)',
      adminClaimAriaPassword: 'Mật khẩu Admin khởi tạo',
      activateAdmin: 'Kích hoạt Admin',
      adminClaimNoSecretNotice:
        'Chưa phát hiện ADMIN_PASSCODE hoặc ADMIN_BOOTSTRAP_SECRET trong Secrets máy chủ. Vui lòng thiết lập biến môi trường để bảo vệ bước kích hoạt Quản trị viên (AD) đầu tiên.',
      adminClaimInvalidEmail: 'Vui lòng nhập email Admin hợp lệ.',
      adminClaimMissingSecret: 'Vui lòng nhập mã ADMIN_BOOTSTRAP_SECRET do quản trị hạ tầng cấp.',
      adminClaimInvalidPassword: 'Mật khẩu Admin khởi tạo phải từ 8–128 ký tự, gồm chữ và số.',
      adminClaimFailed: 'Không thể khởi tạo tài khoản Admin.',
      emailLabel: 'Địa chỉ Email',
      emailPlaceholder: 'ban@example.com',
      passwordLabel: 'Mật khẩu',
      passwordPlaceholder: 'Nhập mật khẩu của bạn',
      showPasswordAria: 'Hiện mật khẩu',
      hidePasswordAria: 'Ẩn mật khẩu',
      staffHintBefore: 'Hệ thống L&P tự động điều hướng vào đúng không gian làm việc (',
      staffHintAfter: ') theo tài khoản đã cấp cho bạn.',
      rememberMe: 'Ghi nhớ đăng nhập',
      forgotPassword: 'Quên mật khẩu?',
      forgotPasswordPrefix: 'Vui lòng liên hệ quản trị viên để đặt lại mật khẩu cho',
      signingIn: 'Đang đăng nhập...',
      signInBtn: 'Đăng nhập',
      customerAccountPrompt: 'Tài khoản khách hàng?',
      signUpOAuthLink: 'Đăng ký qua Google hoặc GitHub',
      routeLabel: 'Định tuyến:',
      testingDb: 'Đang kiểm tra...',
      testDbBtn: 'Kiểm tra MongoDB & Firebase',
      connected: 'Đã kết nối',
      needsMongoUri: 'Cần cấu hình MONGODB_URI',
      errorLabel: 'Lỗi',
      closeWalkthroughAria: 'Đóng giới thiệu nền tảng',
      walkthroughTitle: 'Giới thiệu nền tảng L&P – Lucky & Power',
      pausePreview: 'Tạm dừng',
      playPreview: 'Phát tiếp',
      closeFeatureAria: 'Đóng chi tiết dịch vụ',
      closeBtn: 'Đóng',
      tryFeaturePrefix: 'Khám phá',
    },
  },
};

export function getSiteCopy(lang: AppLanguage): SiteUiCopy {
  return SITE_COPY[lang];
}

export function getLocalizedValidationError(
  code:
    | 'onboarding_empty_email'
    | 'onboarding_invalid_email'
    | 'contact_empty_name'
    | 'contact_invalid_email'
    | 'contact_short_message'
    | 'signin_invalid_email'
    | 'signin_short_password'
    | 'signin_invalid_role'
    | 'reset_invalid_email',
  lang: AppLanguage,
): string {
  const dict: Record<typeof code, { en: string; vi: string }> = {
    onboarding_empty_email: {
      en: 'Please enter your email address to continue.',
      vi: 'Vui lòng nhập địa chỉ email để tiếp tục.',
    },
    onboarding_invalid_email: {
      en: 'Please enter a valid email address.',
      vi: 'Vui lòng nhập địa chỉ email hợp lệ.',
    },
    contact_empty_name: {
      en: 'Please enter your full name.',
      vi: 'Vui lòng nhập họ và tên của bạn.',
    },
    contact_invalid_email: {
      en: 'Please enter a valid work or personal email.',
      vi: 'Vui lòng nhập email công việc hoặc cá nhân hợp lệ.',
    },
    contact_short_message: {
      en: 'Please share at least 10 characters about how we can help.',
      vi: 'Vui lòng mô tả nhu cầu của bạn tối thiểu 10 ký tự.',
    },
    signin_invalid_email: {
      en: 'Please enter a valid email address.',
      vi: 'Vui lòng nhập địa chỉ email hợp lệ.',
    },
    signin_short_password: {
      en: 'Please enter your password (at least 6 characters).',
      vi: 'Vui lòng nhập mật khẩu (tối thiểu 6 ký tự).',
    },
    signin_invalid_role: {
      en: 'Please select a valid role.',
      vi: 'Vui lòng chọn vai trò hợp lệ.',
    },
    reset_invalid_email: {
      en: 'Enter a valid email address to receive a reset link.',
      vi: 'Vui lòng nhập địa chỉ email hợp lệ trước khi yêu cầu đặt lại.',
    },
  };
  return dict[code][lang];
}
