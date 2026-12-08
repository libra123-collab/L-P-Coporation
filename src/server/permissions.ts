import type { FixedRoleCode } from './dbSchema';

export interface AuthActor {
  userId: string;
  email: string;
  role: FixedRoleCode;
  authKind: 'customer' | 'staff';
  mfaVerified: boolean;
  approvalScope?: string[];
}

export type PermissionAction =
  | 'service_request:create'
  | 'service_request:read'
  | 'service_request:update_draft'
  | 'service_request:submit'
  | 'service_request:claim'
  | 'service_request:verify'
  | 'service_request:reject'
  | 'assessment:assign'
  | 'assessment:evaluate'
  | 'quote:create'
  | 'quote:send'
  | 'quote:decide'
  | 'exception:request'
  | 'exception:approve'
  | 'order:read'
  | 'payment:create_intent'
  | 'payment:read'
  | 'payment:verify_manual'
  | 'refund:approve'
  | 'project:assign'
  | 'project:read'
  | 'project:work'
  | 'project:handover'
  | 'project:close'
  | 'milestone:submit'
  | 'milestone:accept_or_rework'
  | 'change_request:create'
  | 'change_request:evaluate'
  | 'change_request:approve'
  | 'document:upload'
  | 'document:view_metadata'
  | 'document:download'
  | 'document:grant_manage'
  | 'finance_voucher:read'
  | 'ticket:create'
  | 'ticket:read'
  | 'ticket:reply_public'
  | 'ticket:reply_internal'
  | 'hr:manage'
  | 'hr:approve_onboarding'
  | 'admin:staff_manage'
  | 'admin:policy_manage'
  | 'admin:audit_read';

export interface DocumentGrantCheck {
  granteeId: string;
  actions: string[];
  expiresAt?: string | null;
  revokedAt?: string | null;
}

export interface ResourceAccessContext {
  customerId?: string;
  csAssigneeId?: string | null;
  delegatedCsIds?: string[];
  assessmentEngineerId?: string | null;
  projectLeadId?: string | null;
  activeProjectMemberIds?: string[];
  ticketHasProject?: boolean;
  requesterId?: string | null;
  documentCategory?: 'technical' | 'customer_input' | 'deliverable' | 'financial_voucher' | 'hr_candidate';
  documentScanStatus?: 'PENDING_SCAN' | 'SAFE' | 'REJECTED' | 'INFECTED' | 'FAILED';
  grant?: DocumentGrantCheck | null;
}

export interface AuthorizationDecision {
  allowed: boolean;
  statusCode: 200 | 403;
  code: string;
  reason: string;
}

function allow(): AuthorizationDecision {
  return { allowed: true, statusCode: 200, code: 'OK', reason: 'Authorized' };
}

function deny(reason: string, code = 'FORBIDDEN'): AuthorizationDecision {
  return { allowed: false, statusCode: 403, code, reason };
}

function isGrantActive(grant: DocumentGrantCheck | null | undefined, actorId: string, requiredAction: string): boolean {
  if (!grant) return false;
  if (grant.granteeId !== actorId) return false;
  if (grant.revokedAt) return false;
  if (grant.expiresAt && Date.parse(grant.expiresAt) <= Date.now()) return false;
  return grant.actions.includes(requiredAction) || grant.actions.includes('*');
}

function isCsWithinScope(userId: string, ctx: ResourceAccessContext): boolean {
  if (!ctx.csAssigneeId) return true; // Unclaimed queue
  if (ctx.csAssigneeId === userId) return true;
  if (Array.isArray(ctx.delegatedCsIds) && ctx.delegatedCsIds.includes(userId)) return true;
  return false;
}

export function authorizeAction(
  actor: AuthActor,
  action: PermissionAction,
  ctx: ResourceAccessContext = {},
): AuthorizationDecision {
  const { role, userId } = actor;
  const isCustomerOwner = role === 'KH' && ctx.customerId === userId;
  const isAssignedOrUnclaimedCs = role === 'CS' && isCsWithinScope(userId, ctx);
  const isAssignedEngineer = role === 'KT' && ctx.assessmentEngineerId === userId;
  const isActiveProjectMember =
    role === 'KT' &&
    (ctx.projectLeadId === userId ||
      Boolean(ctx.activeProjectMemberIds && ctx.activeProjectMemberIds.includes(userId)));

  // HR absolute boundary against customer & technical project data (Section B & AT-05)
  if (role === 'HR' && !action.startsWith('hr:')) {
    return deny(
      'Vai trò Nhân sự (HR) không được phép truy cập yêu cầu, đơn hàng, tài chính, ticket hoặc tài liệu khách hàng.',
      'FORBIDDEN_HR_BOUNDARY',
    );
  }

  switch (action) {
    case 'service_request:create':
      return role === 'KH' ? allow() : deny('Chỉ Khách hàng (KH) mới tạo yêu cầu dịch vụ mới.');

    case 'service_request:read':
      if (role === 'AD') return allow();
      if (isCustomerOwner) return allow();
      if (role === 'CS') {
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Hồ sơ yêu cầu này đang thuộc phạm vi xử lý của CS khác.');
      }
      if (isAssignedEngineer) return allow();
      return deny('Bạn không có quyền xem hồ sơ yêu cầu này.');

    case 'service_request:update_draft':
    case 'service_request:submit':
      return isCustomerOwner ? allow() : deny('Chỉ Khách hàng sở hữu yêu cầu mới được chỉnh sửa hoặc gửi.');

    case 'service_request:claim':
    case 'service_request:verify':
    case 'service_request:reject':
      if (role === 'AD') return allow();
      if (role === 'CS') {
        if (action === 'service_request:claim') {
          return !ctx.csAssigneeId || ctx.csAssigneeId === userId
            ? allow()
            : deny('Yêu cầu này đã được CS khác tiếp nhận xử lý.');
        }
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Yêu cầu này đã được CS khác tiếp nhận xử lý.');
      }
      return deny('Chỉ CS hoặc AD được phép tiếp nhận/xác minh yêu cầu.');

    case 'assessment:assign':
      if (role === 'AD') return allow();
      if (role === 'CS') {
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Yêu cầu này đang thuộc phạm vi phụ trách của CS khác.');
      }
      return deny('Chỉ AD hoặc CS phụ trách được phép phân công Kỹ thuật đánh giá.');

    case 'assessment:evaluate':
      if (role === 'KT' && isAssignedEngineer) return allow();
      return deny('Chỉ Kỹ thuật viên (KT) được phân công đánh giá mới có quyền cập nhật assessment.');

    case 'quote:create':
    case 'quote:send':
      if (role === 'AD') return allow();
      if (role === 'CS') {
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Chỉ CS được giao hoặc Admin mới được lập và gửi báo giá cho hồ sơ này.');
      }
      return deny('Chỉ CS phụ trách hoặc AD được phép lập và gửi báo giá.');

    case 'quote:decide':
      return isCustomerOwner
        ? allow()
        : deny('Chỉ Khách hàng sở hữu báo giá mới được chấp thuận hoặc từ chối.');

    case 'exception:request':
      return role === 'CS' || role === 'KT' || role === 'ACC'
        ? allow()
        : deny('Chỉ nhân sự nghiệp vụ mới được đề xuất ngoại lệ.');

    case 'exception:approve':
      if (role !== 'AD') return deny('Chỉ Admin (AD) mới được phê duyệt ngoại lệ.');
      if (ctx.requesterId && ctx.requesterId === userId) {
        return deny('Người đề xuất ngoại lệ không được tự phê duyệt do xung đột lợi ích.', 'CONFLICT_OF_INTEREST');
      }
      return allow();

    case 'order:read':
      if (role === 'AD' || role === 'ACC' || role === 'CS') return allow();
      if (isCustomerOwner) return allow();
      return deny('Bạn không có quyền xem đơn hàng này.');

    case 'payment:create_intent':
      return isCustomerOwner
        ? allow()
        : deny('Chỉ Khách hàng sở hữu đơn hàng mới được khởi tạo thanh toán.');

    case 'payment:read':
      if (role === 'AD' || role === 'ACC' || role === 'CS') return allow();
      if (isCustomerOwner) return allow();
      return deny('Bạn không có quyền xem giao dịch thanh toán này.');

    case 'payment:verify_manual':
      return role === 'ACC'
        ? allow()
        : deny('Chỉ Kế toán (ACC) mới có quyền đối soát và xác minh tiền thực nhận.');

    case 'refund:approve':
      return role === 'AD' || role === 'ACC'
        ? allow()
        : deny('Chỉ ACC hoặc AD mới được xử lý hoàn tiền.');

    case 'project:assign':
      return role === 'AD'
        ? allow()
        : deny('Chỉ Admin (AD) mới có quyền phân công và khởi tạo dự án.');

    case 'project:read':
      if (role === 'AD' || role === 'CS' || role === 'ACC') return allow();
      if (isCustomerOwner) return allow();
      if (isActiveProjectMember) return allow();
      return deny('Bạn không thuộc phạm vi dự án này.');

    case 'project:work':
    case 'milestone:submit':
      return isActiveProjectMember
        ? allow()
        : deny('Chỉ thành viên Kỹ thuật (KT) đang active trong dự án mới được thao tác.');

    case 'milestone:accept_or_rework':
      return isCustomerOwner
        ? allow()
        : deny('Chỉ Khách hàng sở hữu dự án mới được quyền nghiệm thu hoặc yêu cầu làm lại.');

    case 'change_request:create':
      if (role === 'CS' || isCustomerOwner || isActiveProjectMember) return allow();
      return deny('Bạn không có quyền đề xuất thay đổi cho dự án này.');

    case 'change_request:evaluate':
      return isActiveProjectMember
        ? allow()
        : deny('Chỉ thành viên Kỹ thuật (KT) thuộc dự án mới được đánh giá tác động thay đổi.');

    case 'change_request:approve':
      return isCustomerOwner || role === 'AD'
        ? allow()
        : deny('Chỉ Khách hàng hoặc Admin mới có quyền phê duyệt thay đổi.');

    case 'project:handover':
      return isActiveProjectMember || role === 'AD'
        ? allow()
        : deny('Chỉ thành viên Kỹ thuật (KT) của dự án mới được chuẩn bị bàn giao.');

    case 'project:close':
      return role === 'CS' || role === 'AD'
        ? allow()
        : deny('Chỉ CS hoặc AD được phép đóng hồ sơ sau khi đủ điều kiện.');

    case 'finance_voucher:read':
      if (role === 'ACC' || role === 'AD' || isCustomerOwner) return allow();
      return deny('Bạn không có quyền xem chứng từ tài chính.');

    case 'document:upload':
      if (isCustomerOwner) return allow();
      if (role === 'CS' && ctx.documentCategory === 'customer_input') return allow();
      if ((isAssignedEngineer || isActiveProjectMember) && ctx.documentCategory !== 'financial_voucher') {
        return allow();
      }
      if (role === 'ACC' && ctx.documentCategory === 'financial_voucher') return allow();
      return deny('Bạn không có quyền tải tệp vào tài nguyên này.');

    case 'document:view_metadata':
      if (ctx.documentCategory === 'financial_voucher') {
        return role === 'ACC' || role === 'AD' || isCustomerOwner
          ? allow()
          : deny('Chỉ ACC, AD hoặc chủ sở hữu được xem chứng từ tài chính.');
      }
      // ACC NEVER inspects technical project files (AT-04)
      if (role === 'ACC') {
        return deny('Kế toán (ACC) không có quyền truy cập tài liệu kỹ thuật/đồ án.');
      }
      if (role === 'CS') {
        if (ctx.documentCategory === 'customer_input' || !ctx.documentCategory) return allow();
        return isGrantActive(ctx.grant, userId, 'view_metadata')
          ? allow()
          : deny('CS cần được cấp grant hợp lệ mới xem metadata tệp kỹ thuật nhạy cảm.');
      }
      if (role === 'AD') return allow();
      if (isCustomerOwner && (ctx.documentCategory === 'customer_input' || isGrantActive(ctx.grant, userId, 'view_metadata') || isGrantActive(ctx.grant, userId, 'download'))) {
        return allow();
      }
      if (isAssignedEngineer || isActiveProjectMember) return allow();
      if (isGrantActive(ctx.grant, userId, 'view_metadata') || isGrantActive(ctx.grant, userId, 'download')) {
        return allow();
      }
      return deny('Không có quyền xem thông tin tài liệu này.');

    case 'document:download':
      if (ctx.documentCategory === 'financial_voucher') {
        return role === 'ACC' || role === 'AD' || isCustomerOwner
          ? allow()
          : deny('Chỉ ACC, AD hoặc chủ sở hữu được tải chứng từ tài chính.');
      }
      // ACC cannot download technical files (AT-04)
      if (role === 'ACC') {
        return deny('Kế toán (ACC) bị chặn tải tệp kỹ thuật/đồ án.');
      }
      if (isCustomerOwner && ctx.documentCategory === 'customer_input') return allow();
      if (isGrantActive(ctx.grant, userId, 'download')) {
        return allow();
      }
      if (isAssignedEngineer && ctx.documentCategory === 'customer_input') return allow();
      if (isActiveProjectMember && (ctx.documentCategory === 'customer_input' || ctx.documentCategory === 'technical' || ctx.documentCategory === 'deliverable')) {
        return allow();
      }
      return deny('Thiếu quyền tải hoặc grant đã hết hạn/bị thu hồi trên phiên bản tài liệu này.');

    case 'document:grant_manage':
      if (role === 'AD' || isActiveProjectMember) return allow();
      return deny('Chỉ thành viên KT được ủy quyền trong dự án hoặc AD mới được cấp/thu hồi grant.');

    case 'ticket:create':
      return role === 'KH' ? allow() : deny('Chỉ Khách hàng (KH) mới tạo ticket hỗ trợ mới.');

    case 'ticket:read':
    case 'ticket:reply_public':
      if (role === 'AD') return allow();
      if (role === 'CS') {
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Ticket hỗ trợ này đang được nhân viên CS khác phụ trách.');
      }
      if (isCustomerOwner) return allow();
      if (ctx.ticketHasProject && isActiveProjectMember) return allow();
      if (role === 'ACC') {
        return deny('Kế toán (ACC) không thuộc phạm vi xử lý ticket hỗ trợ khách hàng.');
      }
      return deny('Bạn không có quyền truy cập ticket hỗ trợ này.');

    case 'ticket:reply_internal':
      if (role === 'AD') return allow();
      if (role === 'CS') {
        return isAssignedOrUnclaimedCs
          ? allow()
          : deny('Ticket hỗ trợ này đang được nhân viên CS khác phụ trách.');
      }
      if (role === 'KT') {
        return ctx.ticketHasProject && isActiveProjectMember
          ? allow()
          : deny('Kỹ thuật (KT) chỉ được ghi chú nội bộ trên ticket liên kết với dự án đang tham gia.');
      }
      if (role === 'ACC') {
        return deny('Kế toán (ACC) không có quyền ghi chú nội bộ trên ticket hỗ trợ.');
      }
      return deny('Chỉ nhân sự thuộc phạm vi xử lý hợp lệ mới được ghi chú nội bộ.');

    case 'hr:manage':
      return role === 'HR' || role === 'AD'
        ? allow()
        : deny('Chỉ HR hoặc AD mới có quyền thao tác phân hệ tuyển dụng.');

    case 'hr:approve_onboarding':
      return role === 'AD'
        ? allow()
        : deny('Chỉ Admin (AD) mới được phê duyệt đề xuất onboarding và cấp tài khoản nhân viên.');

    case 'admin:staff_manage':
    case 'admin:policy_manage':
    case 'admin:audit_read':
      return role === 'AD' ? allow() : deny('Chỉ Admin (AD) mới có quyền quản trị hệ thống.');

    default:
      return deny('Hành động không được cấp phép.');
  }
}
