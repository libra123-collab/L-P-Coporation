import type { PolicyItem, ServiceCatalogItem } from '../services/workflowService';
import type { DashboardLang } from './dashboardLocale';

export type PolicyCategory = 'finance' | 'workflow' | 'security';
export type PolicyViewFilter = 'all' | 'services' | PolicyCategory;

export interface ServiceGroupDisplayMeta {
  group: ServiceCatalogItem['group'];
  labelVn: string;
  labelEn: string;
  scopeNoteVn: string;
  scopeNoteEn: string;
  defaultPriceVnd: number;
}

export const SERVICE_GROUP_METADATA: Record<
  ServiceCatalogItem['group'],
  ServiceGroupDisplayMeta
> = {
  design_support: {
    group: 'design_support',
    labelVn: 'Hỗ trợ Thiết kế & Kiến trúc',
    labelEn: 'Design & Architecture Support',
    scopeNoteVn: 'Wireframe, UI/UX, kiến trúc kỹ thuật và hồ sơ đặc tả',
    scopeNoteEn: 'Wireframes, UI/UX, architecture design, and functional specs',
    defaultPriceVnd: 8_000_000,
  },
  management_support: {
    group: 'management_support',
    labelVn: 'Hỗ trợ Quản lý & Nghiệm thu Dự án',
    labelEn: 'Project Management & Handover',
    scopeNoteVn: 'Kế hoạch mốc milestone, điều phối KT, QA và nghiệm thu',
    scopeNoteEn: 'Milestone tracking, KT allocation, QA review, and acceptance',
    defaultPriceVnd: 12_000_000,
  },
  document_security: {
    group: 'document_security',
    labelVn: 'Bảo mật & Kiểm soát Tài liệu',
    labelEn: 'Document Vault & Security',
    scopeNoteVn: 'Kho lưu trữ riêng tư, quét an toàn tệp và cấp quyền tải có thời hạn',
    scopeNoteEn: 'Private document vault, safe scanning, and time-limited access grants',
    defaultPriceVnd: 6_000_000,
  },
};

export interface PolicyFieldDefinition {
  key: string;
  kind: 'number' | 'boolean' | 'bytes_mb' | 'select' | 'string_list';
  labelVn: string;
  labelEn: string;
  unitVn?: string;
  unitEn?: string;
  hintVn?: string;
  hintEn?: string;
  min?: number;
  max?: number;
  options?: Array<{ value: string; labelVn: string; labelEn: string }>;
}

export interface PolicyDefinitionMeta {
  policyKey: string;
  category: PolicyCategory;
  titleVn: string;
  titleEn: string;
  affectedRoles: string;
  purposeVn: string;
  purposeEn: string;
  defaultValues: Record<string, unknown>;
  fields: PolicyFieldDefinition[];
}

export const POLICY_DEFINITIONS: PolicyDefinitionMeta[] = [
  {
    policyKey: 'deposit_funding_rule',
    category: 'finance',
    titleVn: 'Quy tắc Đặt cọc & Mở khóa Triển khai',
    titleEn: 'Deposit & Funding Gate Rule',
    affectedRoles: 'KH · ACC · AD',
    purposeVn:
      'Xác định tỷ lệ đặt cọc tối thiểu trước khi đơn hàng được Kế toán xác nhận đạt điều kiện để Admin giao cho đội Kỹ thuật.',
    purposeEn:
      'Sets the minimum deposit ratio required before an order unlocks KT technical team assignment.',
    defaultValues: {
      minimumDepositPercent: 50,
      allowZeroDepositException: true,
      requireAdminExceptionForBelowPercent: true,
    },
    fields: [
      {
        key: 'minimumDepositPercent',
        kind: 'number',
        labelVn: 'Tỷ lệ đặt cọc tối thiểu',
        labelEn: 'Minimum deposit percent',
        unitVn: '%',
        unitEn: '%',
        min: 0,
        max: 100,
      },
      {
        key: 'allowZeroDepositException',
        kind: 'boolean',
        labelVn: 'Cho phép xin ngoại lệ 0% đặt cọc',
        labelEn: 'Allow 0% deposit exception requests',
      },
      {
        key: 'requireAdminExceptionForBelowPercent',
        kind: 'boolean',
        labelVn: 'Bắt buộc Admin duyệt nếu cọc thấp hơn ngưỡng',
        labelEn: 'Require Admin approval when deposit is below threshold',
      },
    ],
  },
  {
    policyKey: 'discount_refund_threshold',
    category: 'finance',
    titleVn: 'Hạn mức Chiết khấu & Hoàn tiền',
    titleEn: 'Discount & Refund Thresholds',
    affectedRoles: 'CS · ACC · AD',
    purposeVn:
      'Giới hạn phần trăm giảm giá tối đa CS được phép tự áp dụng trong báo giá; mọi mức vượt trần hoặc yêu cầu hoàn tiền đều phải qua Admin.',
    purposeEn:
      'Caps CS self-approved quote discounts and controls Admin approval requirements for refunds.',
    defaultValues: {
      maxCsDiscountPercentWithoutAdApproval: 5,
      requireAdApprovalForAllRefunds: true,
    },
    fields: [
      {
        key: 'maxCsDiscountPercentWithoutAdApproval',
        kind: 'number',
        labelVn: 'Mức chiết khấu tối đa CS tự quyết',
        labelEn: 'Max CS discount without AD approval',
        unitVn: '%',
        unitEn: '%',
        min: 0,
        max: 100,
      },
      {
        key: 'requireAdApprovalForAllRefunds',
        kind: 'boolean',
        labelVn: 'Mọi yêu cầu hoàn tiền phải có Admin phê duyệt',
        labelEn: 'Require Admin approval for all refunds',
      },
    ],
  },
  {
    policyKey: 'settlement_release_rule',
    category: 'finance',
    titleVn: 'Điều kiện Thanh toán Cuối kỳ & Bàn giao',
    titleEn: 'Final Settlement & Handover Release',
    affectedRoles: 'KH · ACC · KT',
    purposeVn:
      'Kiểm soát việc khách hàng thanh toán đủ 100% trước khi mở tải bản bàn giao chính thức, đồng thời cho phép xem trước bản review nếu cần.',
    purposeEn:
      'Enforces full payment settlement before final handover while optionally allowing watermarked review access.',
    defaultValues: {
      requireFullSettlementBeforeFinalHandover: true,
      allowReviewGrantBeforeFullSettlement: true,
    },
    fields: [
      {
        key: 'requireFullSettlementBeforeFinalHandover',
        kind: 'boolean',
        labelVn: 'Yêu cầu thanh toán đủ 100% mới bàn giao bản chính thức',
        labelEn: 'Require full settlement before final handover',
      },
      {
        key: 'allowReviewGrantBeforeFullSettlement',
        kind: 'boolean',
        labelVn: 'Cho phép cấp quyền xem trước (Review) khi chưa tất toán',
        labelEn: 'Allow review-only grant prior to full settlement',
      },
    ],
  },
  {
    policyKey: 'sla_escalation',
    category: 'workflow',
    titleVn: 'Cam kết Thời gian Phản hồi (SLA)',
    titleEn: 'SLA & Escalation Timelines',
    affectedRoles: 'CS · KT · AD',
    purposeVn:
      'Quy định thời hạn tối đa CS tiếp nhận yêu cầu đầu tiên và Kỹ thuật hoàn tất thẩm định khả thi trước khi hệ thống cảnh báo lên cấp quản trị.',
    purposeEn:
      'Defines response and technical assessment turnaround limits before escalating overdue requests.',
    defaultValues: {
      firstResponseHours: 24,
      assessmentTurnaroundHours: 48,
      escalateToRole: 'AD',
    },
    fields: [
      {
        key: 'firstResponseHours',
        kind: 'number',
        labelVn: 'Thời hạn phản hồi đầu tiên (CS)',
        labelEn: 'First response SLA',
        unitVn: 'giờ',
        unitEn: 'hours',
        min: 1,
        max: 720,
      },
      {
        key: 'assessmentTurnaroundHours',
        kind: 'number',
        labelVn: 'Thời hạn thẩm định kỹ thuật (KT)',
        labelEn: 'Technical assessment SLA',
        unitVn: 'giờ',
        unitEn: 'hours',
        min: 1,
        max: 720,
      },
      {
        key: 'escalateToRole',
        kind: 'select',
        labelVn: 'Vai trò nhận cảnh báo quá hạn',
        labelEn: 'Escalation target role',
        options: [
          { value: 'AD', labelVn: 'AD · Quản trị hệ thống', labelEn: 'AD · System Admin' },
          { value: 'CS', labelVn: 'CS · Chăm sóc khách hàng', labelEn: 'CS · Customer Care' },
          { value: 'KT', labelVn: 'KT · Kỹ thuật trưởng', labelEn: 'KT · Engineering Lead' },
        ],
      },
    ],
  },
  {
    policyKey: 'rework_limit',
    category: 'workflow',
    titleVn: 'Giới hạn Vòng Chỉnh sửa & Thay đổi Phạm vi',
    titleEn: 'Rework Rounds & Change Requests',
    affectedRoles: 'KT · KH · AD',
    purposeVn:
      'Số vòng chỉnh sửa miễn phí nằm trong phạm vi hợp đồng ban đầu; nếu vượt quá sẽ tự động yêu cầu lập Yêu cầu thay đổi (Change Request).',
    purposeEn:
      'Sets included QA rework rounds before extra revisions require a formal Change Request.',
    defaultValues: {
      maxIncludedReworkRounds: 2,
      extraRoundRequiresChangeRequest: true,
    },
    fields: [
      {
        key: 'maxIncludedReworkRounds',
        kind: 'number',
        labelVn: 'Số vòng chỉnh sửa miễn phí tối đa',
        labelEn: 'Max included rework rounds',
        unitVn: 'vòng',
        unitEn: 'rounds',
        min: 0,
        max: 20,
      },
      {
        key: 'extraRoundRequiresChangeRequest',
        kind: 'boolean',
        labelVn: 'Vượt giới hạn phải tạo Change Request (CR)',
        labelEn: 'Extra rounds require Change Request',
      },
    ],
  },
  {
    policyKey: 'approval_hierarchy',
    category: 'workflow',
    titleVn: 'Thẩm quyền Phê duyệt Nội bộ',
    titleEn: 'Approval Hierarchy',
    affectedRoles: 'AD · HR · CS',
    purposeVn:
      'Chỉ định các vai trò có quyền phê duyệt cuối cùng đối với ngoại lệ nghiệp vụ, hồ sơ nhân sự mới từ HR và yêu cầu cấp tài khoản.',
    purposeEn:
      'Controls which governance roles can approve business exceptions, HR onboarding, and requisitions.',
    defaultValues: {
      exceptionApproverRoles: ['AD'],
      onboardingApproverRoles: ['AD'],
      requisitionApproverRoles: ['AD'],
    },
    fields: [
      {
        key: 'exceptionApproverRoles',
        kind: 'string_list',
        labelVn: 'Vai trò duyệt ngoại lệ',
        labelEn: 'Exception approvers',
        hintVn: 'Phân tách bằng dấu phẩy (vd: AD)',
        hintEn: 'Comma-separated (e.g. AD)',
      },
      {
        key: 'onboardingApproverRoles',
        kind: 'string_list',
        labelVn: 'Vai trò duyệt nhân sự Onboarding',
        labelEn: 'Onboarding approvers',
        hintVn: 'Phân tách bằng dấu phẩy (vd: AD)',
        hintEn: 'Comma-separated (e.g. AD)',
      },
      {
        key: 'requisitionApproverRoles',
        kind: 'string_list',
        labelVn: 'Vai trò duyệt yêu cầu tuyển dụng',
        labelEn: 'Requisition approvers',
        hintVn: 'Phân tách bằng dấu phẩy (vd: AD)',
        hintEn: 'Comma-separated (e.g. AD)',
      },
    ],
  },
  {
    policyKey: 'document_security_policy',
    category: 'security',
    titleVn: 'Bảo mật Kho Tài liệu & Liên kết Tải',
    titleEn: 'Private Document Security & Links',
    affectedRoles: 'KT · KH · AD',
    purposeVn:
      'Giới hạn dung lượng tệp tải lên, thời hạn hiệu lực liên kết tải riêng tư và bắt buộc kiểm tra an toàn trước khi cho phép tải xuống.',
    purposeEn:
      'Governs max upload size, signed download URL expiry, and mandatory safe-scan gating.',
    defaultValues: {
      maxFileSizeBytes: 10 * 1024 * 1024,
      allowedMimeTypes: [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'text/plain',
        'application/zip',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      signedUrlTtlSec: 120,
      requireSafeScanBeforeDownload: true,
      allowDevDemoScanner: false,
    },
    fields: [
      {
        key: 'maxFileSizeBytes',
        kind: 'bytes_mb',
        labelVn: 'Dung lượng tệp tải lên tối đa',
        labelEn: 'Max upload file size',
        unitVn: 'MB',
        unitEn: 'MB',
        min: 1,
        max: 100,
      },
      {
        key: 'signedUrlTtlSec',
        kind: 'number',
        labelVn: 'Thời hạn link tải riêng tư (TTL)',
        labelEn: 'Signed URL expiry (TTL)',
        unitVn: 'giây',
        unitEn: 'sec',
        min: 30,
        max: 3600,
      },
      {
        key: 'requireSafeScanBeforeDownload',
        kind: 'boolean',
        labelVn: 'Chỉ cho phép tải tệp đã quét đạt SAFE',
        labelEn: 'Require SAFE scan before download',
      },
      {
        key: 'allowDevDemoScanner',
        kind: 'boolean',
        labelVn: 'Cho phép mô phỏng bộ quét ở môi trường thử nghiệm',
        labelEn: 'Allow dev/demo scanner mode',
      },
    ],
  },
  {
    policyKey: 'academic_integrity_and_ip_terms',
    category: 'security',
    titleVn: 'Cam kết Sở hữu Trí tuệ & Phạm vi Tư vấn',
    titleEn: 'IP Ownership & Advisory Scope Terms',
    affectedRoles: 'KH · CS · AD',
    purposeVn:
      'Xác lập rõ dịch vụ của L&P là hỗ trợ tư vấn, thiết kế, quản lý và bảo mật đồ án/dự án, đồng thời yêu cầu khách hàng xác nhận điều khoản.',
    purposeEn:
      'Establishes consulting/support scope and enforces client acceptance of IP terms on request submission.',
    defaultValues: {
      positioning: 'consulting_and_support_only',
      requireClientAcceptanceOfTerms: true,
    },
    fields: [
      {
        key: 'positioning',
        kind: 'select',
        labelVn: 'Định vị phạm vi dịch vụ',
        labelEn: 'Service positioning',
        options: [
          {
            value: 'consulting_and_support_only',
            labelVn: 'Hỗ trợ tư vấn, quản lý & bảo mật đồ án/dự án',
            labelEn: 'Consulting, management & project security support only',
          },
          {
            value: 'full_delivery_contract',
            labelVn: 'Triển khai theo hợp đồng doanh nghiệp đầy đủ',
            labelEn: 'Full enterprise delivery contract',
          },
        ],
      },
      {
        key: 'requireClientAcceptanceOfTerms',
        kind: 'boolean',
        labelVn: 'Bắt buộc khách hàng đồng ý điều khoản khi gửi yêu cầu',
        labelEn: 'Require customer terms acceptance before submission',
      },
    ],
  },
];

export interface PolicyViewModel {
  meta: PolicyDefinitionMeta;
  configured: boolean;
  version: number;
  isDemoSeed: boolean;
  effectiveValues: Record<string, unknown>;
  approvedAt: string | null;
  ruleBullets: string[];
}

export function normalizeCatalogServiceItem(item: ServiceCatalogItem): ServiceCatalogItem {
  const meta = SERVICE_GROUP_METADATA[item.group] ?? SERVICE_GROUP_METADATA.design_support;
  const currency: 'VND' | 'USD' = item.baseCurrency === 'USD' ? 'USD' : 'VND';
  const rawPrice = Number(item.basePriceMinor);
  const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : meta.defaultPriceVnd;

  return {
    ...item,
    baseCurrency: currency,
    basePriceMinor: price,
    defaultMilestones: Array.isArray(item.defaultMilestones) ? item.defaultMilestones : [],
    checklist: Array.isArray(item.checklist) ? item.checklist : [],
    requiredFields: Array.isArray(item.requiredFields) ? item.requiredFields : [],
  };
}

export function getServiceGroupLabel(
  group: ServiceCatalogItem['group'],
  lang: DashboardLang,
): string {
  const meta = SERVICE_GROUP_METADATA[group] ?? SERVICE_GROUP_METADATA.design_support;
  return lang === 'VN' ? meta.labelVn : meta.labelEn;
}

export function parseCatalogPriceInput(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function numVal(values: Record<string, unknown>, key: string, fallback: number): number {
  const n = Number(values[key]);
  return Number.isFinite(n) ? n : fallback;
}

function boolVal(values: Record<string, unknown>, key: string, fallback: boolean): boolean {
  if (typeof values[key] === 'boolean') return values[key] as boolean;
  return fallback;
}

function listVal(values: Record<string, unknown>, key: string, fallback: string[]): string[] {
  const raw = values[key];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  return fallback;
}

export function summarizePolicyRule(
  policyKey: string,
  values: Record<string, unknown>,
  lang: DashboardLang,
): string[] {
  const isVn = lang === 'VN';
  switch (policyKey) {
    case 'deposit_funding_rule': {
      const pct = numVal(values, 'minimumDepositPercent', 50);
      const allowZero = boolVal(values, 'allowZeroDepositException', true);
      return isVn
        ? [
            `Khách hàng cần đặt cọc tối thiểu ${pct}% giá trị đơn hàng để mở khóa bước giao Kỹ thuật.`,
            allowZero
              ? 'Cho phép đề xuất ngoại lệ cọc 0% nhưng phải có Admin phê duyệt.'
              : 'Không áp dụng ngoại lệ 0% đặt cọc.',
          ]
        : [
            `Minimum ${pct}% deposit required before KT assignment unlocks.`,
            allowZero
              ? '0% deposit exceptions allowed with Admin approval.'
              : '0% deposit exceptions are disabled.',
          ];
    }
    case 'discount_refund_threshold': {
      const maxDisc = numVal(values, 'maxCsDiscountPercentWithoutAdApproval', 5);
      const refundAd = boolVal(values, 'requireAdApprovalForAllRefunds', true);
      return isVn
        ? [
            `CS tự duyệt chiết khấu tối đa ${maxDisc}%; vượt ${maxDisc}% phải gửi Admin duyệt ngoại lệ.`,
            refundAd
              ? 'Mọi yêu cầu hoàn tiền bắt buộc có Admin phê duyệt.'
              : 'Hoàn tiền theo quy trình Kế toán tiêu chuẩn.',
          ]
        : [
            `CS can apply up to ${maxDisc}% discount; above ${maxDisc}% requires Admin exception approval.`,
            refundAd
              ? 'All refund requests require Admin approval.'
              : 'Standard accounting refund workflow.',
          ];
    }
    case 'settlement_release_rule': {
      const fullPay = boolVal(values, 'requireFullSettlementBeforeFinalHandover', true);
      const reviewGrant = boolVal(values, 'allowReviewGrantBeforeFullSettlement', true);
      return isVn
        ? [
            fullPay
              ? 'Chỉ mở bàn giao bản chính thức khi Kế toán xác nhận đã tất toán 100%.'
              : 'Cho phép bàn giao trước khi tất toán toàn bộ.',
            reviewGrant
              ? 'Cho phép cấp quyền xem thử (Review Grant) trước khi thanh toán đủ.'
              : 'Chỉ cấp quyền xem sau khi thanh toán đủ 100%.',
          ]
        : [
            fullPay
              ? 'Full 100% settlement required prior to final handover.'
              : 'Handover permitted prior to full settlement.',
            reviewGrant
              ? 'Review-only grants allowed before full settlement.'
              : 'Document viewing blocked until full settlement.',
          ];
    }
    case 'sla_escalation': {
      const firstH = numVal(values, 'firstResponseHours', 24);
      const assessH = numVal(values, 'assessmentTurnaroundHours', 48);
      const role = String(values.escalateToRole || 'AD');
      return isVn
        ? [
            `CS phản hồi yêu cầu đầu tiên trong ${firstH} giờ · KT thẩm định trong ${assessH} giờ.`,
            `Quá hạn tự động cảnh báo lên vai trò ${role}.`,
          ]
        : [
            `First CS response within ${firstH}h · Technical assessment within ${assessH}h.`,
            `Overdue requests escalate to ${role}.`,
          ];
    }
    case 'rework_limit': {
      const rounds = numVal(values, 'maxIncludedReworkRounds', 2);
      const crRequired = boolVal(values, 'extraRoundRequiresChangeRequest', true);
      return isVn
        ? [
            `Bao gồm tối đa ${rounds} vòng chỉnh sửa theo phản hồi QA trong phạm vi báo giá.`,
            crRequired
              ? 'Phát sinh thêm vòng sửa sẽ yêu cầu tạo Change Request.'
              : 'Không bắt buộc tạo CR cho vòng chỉnh sửa bổ sung.',
          ]
        : [
            `Includes up to ${rounds} QA rework rounds in base quote scope.`,
            crRequired
              ? 'Additional rework rounds require a Change Request.'
              : 'Extra rework rounds permitted without CR.',
          ];
    }
    case 'approval_hierarchy': {
      const excRoles = listVal(values, 'exceptionApproverRoles', ['AD']).join(', ');
      const onbRoles = listVal(values, 'onboardingApproverRoles', ['AD']).join(', ');
      return isVn
        ? [
            `Thẩm quyền duyệt ngoại lệ: ${excRoles}.`,
            `Thẩm quyền duyệt tiếp nhận nhân sự mới (Onboarding): ${onbRoles}.`,
          ]
        : [
            `Exception approvers: ${excRoles}.`,
            `Staff onboarding approvers: ${onbRoles}.`,
          ];
    }
    case 'document_security_policy': {
      const mb = Math.max(1, Math.round(numVal(values, 'maxFileSizeBytes', 10 * 1024 * 1024) / (1024 * 1024)));
      const ttl = numVal(values, 'signedUrlTtlSec', 120);
      const safeScan = boolVal(values, 'requireSafeScanBeforeDownload', true);
      return isVn
        ? [
            `Giới hạn tệp ${mb} MB · Liên kết tải riêng tư hết hạn sau ${ttl} giây.`,
            safeScan
              ? 'Bắt buộc kiểm tra trạng thái an toàn SAFE trước khi mở tải.'
              : 'Cho phép tải không cần quét an toàn trước.',
          ]
        : [
            `Max upload ${mb} MB · Signed download link expires in ${ttl} seconds.`,
            safeScan
              ? 'Files must pass SAFE scan before download.'
              : 'Pre-download safe scan check disabled.',
          ];
    }
    case 'academic_integrity_and_ip_terms': {
      const requireTerms = boolVal(values, 'requireClientAcceptanceOfTerms', true);
      const pos = String(values.positioning || 'consulting_and_support_only');
      return isVn
        ? [
            pos === 'consulting_and_support_only'
              ? 'Phạm vi: Tư vấn, hỗ trợ thiết kế, quản lý tiến độ & bảo mật đồ án/dự án.'
              : 'Phạm vi: Triển khai trọn gói theo hợp đồng doanh nghiệp.',
            requireTerms
              ? 'Khách hàng phải xác nhận đồng ý điều khoản IP trước khi gửi yêu cầu.'
              : 'Không bắt buộc tick điều khoản khi gửi yêu cầu.',
          ]
        : [
            pos === 'consulting_and_support_only'
              ? 'Scope: Consulting, design support, project management & security.'
              : 'Scope: Full enterprise delivery contract.',
            requireTerms
              ? 'Client must accept IP & integrity terms before submitting requests.'
              : 'Terms checkbox optional.',
          ];
    }
    default:
      return [];
  }
}

export function buildPolicyViewModels(
  configuredPolicies: PolicyItem[],
  defaultsMap: Record<string, Record<string, unknown>> | undefined,
  lang: DashboardLang,
): PolicyViewModel[] {
  const byKey = new Map<string, PolicyItem>();
  for (const pol of configuredPolicies) {
    byKey.set(pol.policyKey, pol);
  }

  return POLICY_DEFINITIONS.map((meta) => {
    const found = byKey.get(meta.policyKey);
    const baseDefaults = defaultsMap?.[meta.policyKey] ?? meta.defaultValues;
    const effectiveValues: Record<string, unknown> = found?.values
      ? { ...baseDefaults, ...found.values }
      : { ...baseDefaults };

    return {
      meta,
      configured: Boolean(found),
      version: found?.version ?? 0,
      isDemoSeed: Boolean(found?.isDemoSeed),
      effectiveValues,
      approvedAt: found?.approvedAt ?? found?.updatedAt ?? found?.createdAt ?? null,
      ruleBullets: summarizePolicyRule(meta.policyKey, effectiveValues, lang),
    };
  });
}

export function applyPolicyFieldUpdate(
  currentValues: Record<string, unknown>,
  field: PolicyFieldDefinition,
  rawValue: string | boolean,
): Record<string, unknown> {
  const next = { ...currentValues };
  if (field.kind === 'boolean') {
    next[field.key] = Boolean(rawValue);
  } else if (field.kind === 'number') {
    const parsed = Number(rawValue);
    const min = field.min ?? 0;
    const max = field.max ?? 100_000;
    next[field.key] = Number.isFinite(parsed)
      ? Math.min(max, Math.max(min, Math.round(parsed)))
      : min;
  } else if (field.kind === 'bytes_mb') {
    const parsedMb = Number(rawValue);
    const min = field.min ?? 1;
    const max = field.max ?? 100;
    const clampedMb = Number.isFinite(parsedMb) ? Math.min(max, Math.max(min, parsedMb)) : min;
    next[field.key] = Math.round(clampedMb * 1024 * 1024);
  } else if (field.kind === 'string_list') {
    const items = String(rawValue)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    next[field.key] = items.length > 0 ? items : ['AD'];
  } else {
    next[field.key] = String(rawValue).trim();
  }
  return next;
}
