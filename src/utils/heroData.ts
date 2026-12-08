export type NavSectionId = 'home' | 'features' | 'about' | 'services' | 'contact';
export type PageId = NavSectionId | 'explore' | 'dashboard';

export interface NavItem {
  id: NavSectionId;
  label: string;
  href: string;
}

export interface FeatureCardItem {
  id: 'productivity' | 'creative' | 'security';
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  accentTheme: 'blue' | 'purple' | 'cyan';
  tiltDeg: number;
}

export interface CreatorAvatar {
  id: string;
  name: string;
  role: string;
  src: string;
  initials: string;
}

export interface ExploreTemplate {
  id: string;
  category: FeatureCardItem['id'];
  title: string;
  summary: string;
  estimatedTime: string;
  defaultPrompt: string;
  sampleOutput: {
    heading: string;
    bullets: string[];
    nextStep: string;
  };
}

export interface ServiceOffering {
  number: string;
  title: string;
  summary: string;
  deliverables: string[];
  turnaround: string;
}

export interface PricingTier {
  id: 'creator' | 'pro' | 'enterprise';
  name: string;
  tagline: string;
  monthlyPrice: number | null;
  features: string[];
  ctaLabel: string;
  featured?: boolean;
}

export interface ContactFormInput {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface OnboardingFormState {
  email: string;
  focusArea: FeatureCardItem['id'];
}

export type StaffRoleCode = 'AD' | 'ACC' | 'CS' | 'KT' | 'HR';
export type UserRoleCode = StaffRoleCode | 'KH';

export interface UserRoleOption {
  code: UserRoleCode;
  label: string;
}

export interface StaffRoleOption {
  code: StaffRoleCode;
  label: string;
}

export const USER_ROLES: UserRoleOption[] = [
  { code: 'AD', label: 'Admin' },
  { code: 'ACC', label: 'Kế toán' },
  { code: 'CS', label: 'Chăm sóc khách hàng' },
  { code: 'KT', label: 'Kỹ thuật' },
  { code: 'HR', label: 'Tuyển dụng' },
  { code: 'KH', label: 'Khách hàng' },
];

export const SIGN_IN_ROLES: StaffRoleOption[] = [
  { code: 'AD', label: 'Admin' },
  { code: 'ACC', label: 'Kế toán' },
  { code: 'CS', label: 'Chăm sóc khách hàng' },
  { code: 'KT', label: 'Kỹ thuật' },
  { code: 'HR', label: 'Tuyển dụng' },
];

export interface AuthUser {
  userId?: string;
  name: string;
  email: string;
  role: UserRoleCode;
  provider?: 'google' | 'github' | 'password';
  platform?: 'website' | 'mobile';
  mfaEnabled?: boolean;
  mfaVerified?: boolean;
  mustChangePassword?: boolean;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface SignInInput {
  email: string;
  password: string;
  role?: UserRoleCode | null;
}

export const HERO_BACKGROUND_VIDEO_URL =
  'https://res.cloudinary.com/lnkfxcts/video/upload/v1795408813/videoedittor.mp4';

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'features', label: 'Features', href: '#features' },
  { id: 'about', label: 'About', href: '#about' },
  { id: 'services', label: 'Services', href: '#services' },
  { id: 'contact', label: 'Contact', href: '#contact' },
];

export const FEATURE_CARDS: FeatureCardItem[] = [
  {
    id: 'productivity',
    title: 'Management Support',
    subtitle: 'Intake, quotes & milestone governance.',
    description:
      'Coordinate service requests across Customer Care, Engineering, Finance, and Admin with transparent state transitions, versioned quotes, and milestone tracking.',
    highlights: [
      'Structured request intake from draft to technical assessment',
      'Versioned VND / USD quoting with deposit policy checks',
      'Dual-gate project settlement, handover, and closure workflow',
    ],
    accentTheme: 'blue',
    tiltDeg: -4.2,
  },
  {
    id: 'creative',
    title: 'Design Support',
    subtitle: 'Concept sprints & deliverable reviews.',
    description:
      'Move from client requirements to structured design briefs, multi-milestone deliverable submissions, and guided acceptance or rework loops.',
    highlights: [
      'Configurable design briefs linked to service orders',
      'Milestone-by-milestone deliverable review and feedback',
      'Clear change-request tracking for scope or timeline updates',
    ],
    accentTheme: 'purple',
    tiltDeg: -1.6,
  },
  {
    id: 'security',
    title: 'Document Security',
    subtitle: 'Scoped access & private vault gateway.',
    description:
      'Protect project artifacts and sensitive documents behind role-based permissions, scan-status verification, SHA-256 checksums, and expiring access grants.',
    highlights: [
      'Private document uploads gated by scan status verification',
      'Explicit scoped grants with revocation and expiry timestamps',
      'Append-only audit logging for sensitive access and approvals',
    ],
    accentTheme: 'cyan',
    tiltDeg: 0.6,
  },
];

export const CREATOR_AVATARS: CreatorAvatar[] = [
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
];

export const VIDEO_CHAPTERS = [
  {
    id: 'workflows',
    title: '01. Service Intake & Quotes',
    duration: '0:42',
    summary: 'Submit a structured service request, receive technical scoping, and approve a versioned quote.',
  },
  {
    id: 'synthesis',
    title: '02. Milestone Delivery',
    duration: '1:15',
    summary: 'Track engineering milestones, approve deliverables, or request bounded scope changes.',
  },
  {
    id: 'vault',
    title: '03. Scoped Document Gateway',
    duration: '0:58',
    summary: 'Share verified deliverables through policy-checked downloads and time-bound grants.',
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Submit & Scope Request',
    detail:
      'Customers choose from Design Support, Management Support, or Document Security, then Customer Care and Engineering assess feasibility.',
  },
  {
    step: '02',
    title: 'Approve Quote & Fund Order',
    detail:
      'Review a versioned quote snapshot in VND or USD, accept terms to lock the order, and complete deposit verification with Accounting.',
  },
  {
    step: '03',
    title: 'Deliver, Accept & Handover',
    detail:
      'Assigned engineers submit deliverables per milestone for customer acceptance before final financial settlement and handover.',
  },
];

export const IMPACT_METRICS = [
  { value: '3 Groups', label: 'Configurable Service Catalog' },
  { value: '6 Roles', label: 'Scoped RBAC Workspaces' },
  { value: 'MongoDB', label: 'Unified Operational Ledger' },
  { value: 'Web + App', label: 'Shared API Architecture' },
];

export const TESTIMONIALS = [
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
];

export const EXPLORE_TEMPLATES: ExploreTemplate[] = [
  {
    id: 'exec-brief',
    category: 'productivity',
    title: 'Management Support Brief',
    summary: 'Structure operational goals, stakeholder owners, and milestone checkpoints into a scannable execution plan.',
    estimatedTime: 'Draft template',
    defaultPrompt: 'Outline an operational rollout plan covering intake, milestone QA, and stakeholder sign-off.',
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
    summary: 'Break service deliverables into sequenced milestones with acceptance criteria and owner assignments.',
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
    summary: 'Capture visual goals, target audience tone, and deliverable formats for UI/UX and creative sprints.',
    estimatedTime: 'Draft template',
    defaultPrompt: 'Draft a structured creative brief for a responsive web and mobile portal redesign.',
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
    defaultPrompt: 'Outline a clear multi-step product walkthrough showing customer intake through handover.',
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
    summary: 'Prepare an access-control checklist covering role scopes, grant expiry, and audit trail visibility.',
    estimatedTime: 'Draft template',
    defaultPrompt: 'Checklist for protecting sensitive project files with scoped grants and scan checks.',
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
    summary: 'Review draft post-mortems and shared engineering docs for tokens or customer identifiers before sharing.',
    estimatedTime: 'Draft template',
    defaultPrompt: 'Checklist for sanitizing shared technical documents prior to cross-team access.',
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
];

export const SERVICE_OFFERINGS: ServiceOffering[] = [
  {
    number: '01',
    title: 'Design Support (Hỗ trợ thiết kế)',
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
    title: 'Management Support (Hỗ trợ quản lý)',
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
    title: 'Document Security (Bảo mật tài liệu)',
    summary:
      'Private document management with server-side RBAC enforcement, scan-status gating, expiring access grants, and immutable audit trails.',
    deliverables: [
      'Versioned private document uploads & scan checks',
      'Scoped view/download grants with instant revocation',
      'Policy-checked download gateway & audit trail logs',
    ],
    turnaround: 'Configurable policy rules',
  },
];

export const PRICING_TIERS: PricingTier[] = [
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
];

export const COMPANY_PRINCIPLES = [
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
];

export const COMPANY_MILESTONES = [
  {
    year: 'Phase 1',
    title: 'Unified Auth & RBAC Foundation',
    detail: 'Separated customer Google OAuth (KH) from Admin-provisioned staff accounts with TOTP MFA support.',
  },
  {
    year: 'Phase 2',
    title: 'End-to-End Service Operations',
    detail: 'Built state-machine workflows across service catalog, quotes, orders, ledger reconciliation, and milestone delivery.',
  },
  {
    year: 'Phase 3',
    title: 'Document Vault, HR & OpenAPI',
    detail: 'Added scan-gated document grants, isolated HR hiring pipelines, and shared OpenAPI contracts for web and Flutter mobile.',
  },
];

export const CONTACT_FAQS = [
  {
    question: 'How does AstraAI protect private project documents?',
    answer:
      'Documents enter in PENDING_SCAN status, require server-side role/membership/grant checks before download, and record access and revocations in audit logs.',
  },
  {
    question: 'How do customer quotes and payments work?',
    answer:
      'After Customer Care and Engineering scope your request, you review a versioned quote in VND or USD. Accepting locks a snapshot order, and Accounting verifies deposits before kickoff.',
  },
  {
    question: 'Can we try interactive templates before signing in?',
    answer:
      'Yes—click Start Exploring to preview structured briefs across Management Support, Design Support, and Document Security right in your browser.',
  },
];

export function validateOnboardingForm(
  input: OnboardingFormState,
  lang: 'en' | 'vi' = 'en',
): ValidationResult {
  const trimmedEmail = input.email.trim();
  if (!trimmedEmail) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ email để tiếp tục.'
          : 'Please enter your email address to continue.',
    };
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(trimmedEmail)) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ email hợp lệ.'
          : 'Please enter a valid email address.',
    };
  }
  return { valid: true };
}

export function validateContactForm(
  input: ContactFormInput,
  lang: 'en' | 'vi' = 'en',
): ValidationResult {
  if (!input.name.trim()) {
    return {
      valid: false,
      error: lang === 'vi' ? 'Vui lòng nhập họ và tên của bạn.' : 'Please enter your full name.',
    };
  }
  const trimmedEmail = input.email.trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập email công việc hoặc cá nhân hợp lệ.'
          : 'Please enter a valid work or personal email.',
    };
  }
  if (input.message.trim().length < 10) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng mô tả nhu cầu của bạn tối thiểu 10 ký tự.'
          : 'Please share at least 10 characters about how we can help.',
    };
  }
  return { valid: true };
}

export function filterExploreTemplates(
  templates: ExploreTemplate[],
  category: 'all' | FeatureCardItem['id'],
  query: string,
): ExploreTemplate[] {
  const normalizedQuery = query.trim().toLowerCase();
  return templates.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function computeTierPrice(monthlyPrice: number | null, billing: 'monthly' | 'annual'): string {
  if (monthlyPrice === null) return 'Custom';
  if (monthlyPrice === 0) return '$0';
  const finalPrice = billing === 'annual' ? Math.round(monthlyPrice * 0.8) : monthlyPrice;
  return `$${finalPrice}`;
}

export function getFeatureById(id: FeatureCardItem['id']): FeatureCardItem {
  return FEATURE_CARDS.find((card) => card.id === id) ?? FEATURE_CARDS[0];
}

export function isValidUserRole(code: string): code is UserRoleCode {
  return USER_ROLES.some((role) => role.code === code);
}

export function isValidSignInRole(code: string): code is StaffRoleCode {
  return SIGN_IN_ROLES.some((role) => role.code === code);
}

export function getUserRoleByCode(code: UserRoleCode): UserRoleOption {
  return USER_ROLES.find((role) => role.code === code) ?? USER_ROLES[5];
}

export function getRemainingUserRoles(selectedCode: UserRoleCode): UserRoleOption[] {
  return USER_ROLES.filter((role) => role.code !== selectedCode);
}

export function getRemainingSignInRoles(selectedCode: StaffRoleCode | null): StaffRoleOption[] {
  if (!selectedCode) return SIGN_IN_ROLES;
  return SIGN_IN_ROLES.filter((role) => role.code !== selectedCode);
}

export function validateSignUpForm(input: SignUpInput): ValidationResult {
  if (input.name.trim().length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  const trimmedEmail = input.email.trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}

export function validateSignInForm(
  input: SignInInput,
  lang: 'en' | 'vi' = 'en',
): ValidationResult {
  const trimmedEmail = input.email.trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ email hợp lệ.'
          : 'Please enter a valid email address.',
    };
  }
  if (input.password.length < 6) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập mật khẩu (tối thiểu 6 ký tự).'
          : 'Please enter your password (at least 6 characters).',
    };
  }
  if (input.role !== undefined && input.role !== null && !isValidUserRole(input.role)) {
    return {
      valid: false,
      error: lang === 'vi' ? 'Vui lòng chọn vai trò hợp lệ.' : 'Please select a valid role.',
    };
  }
  return { valid: true };
}

export function validatePasswordResetEmail(
  email: string,
  lang: 'en' | 'vi' = 'en',
): ValidationResult {
  const trimmedEmail = email.trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
    return {
      valid: false,
      error:
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ email hợp lệ trước khi yêu cầu đặt lại.'
          : 'Enter a valid email address to receive a reset link.',
    };
  }
  return { valid: true };
}

export function parsePageFromHash(hash: string): PageId {
  const clean = hash.replace(/^#/, '').toLowerCase();
  if (
    clean === 'home' ||
    clean === 'features' ||
    clean === 'about' ||
    clean === 'services' ||
    clean === 'contact' ||
    clean === 'explore' ||
    clean === 'dashboard'
  ) {
    return clean;
  }
  return 'home';
}

export const LOADING_DURATION_MS = 680;
export const LOADING_COMPLETE_HOLD_MS = 120;
export const LOADING_FADE_OUT_MS = 280;

export function computeLoadingProgress(
  elapsedMs: number,
  durationMs: number = LOADING_DURATION_MS,
): number {
  if (durationMs <= 0) return 100;
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return 100;
  const ratio = elapsedMs / durationMs;
  const eased = 1 - Math.pow(1 - ratio, 2.1);
  return Math.min(99, Math.max(0, Math.round(eased * 100)));
}

const PAGE_LABELS: Record<PageId, string> = {
  home: 'Home',
  features: 'Features',
  about: 'About',
  services: 'Services',
  contact: 'Contact',
  explore: 'Explore Studio',
  dashboard: 'Workspace Dashboard',
};

export function getPageDisplayName(page: PageId): string {
  return PAGE_LABELS[page];
}

