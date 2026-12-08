export type ServiceRequestState =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'NEEDS_INFO'
  | 'ASSESSMENT_PENDING'
  | 'ASSESSED'
  | 'REJECTED'
  | 'CANCELLED';

export type TechnicalAssessmentState =
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'FEASIBLE'
  | 'NOT_FEASIBLE';

export type QuoteState =
  | 'DRAFT'
  | 'SENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUPERSEDED';

export type OrderState =
  | 'AWAITING_PAYMENT'
  | 'FUNDED'
  | 'ACTIVE'
  | 'AWAITING_SETTLEMENT'
  | 'FULFILLED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'DISPUTED';

export type PaymentState =
  | 'PENDING'
  | 'PROCESSING'
  | 'VERIFIED'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type ProjectState =
  | 'ASSIGNED'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'REVIEW'
  | 'REWORK'
  | 'ON_HOLD'
  | 'ACCEPTED'
  | 'HANDED_OVER'
  | 'CLOSED'
  | 'CANCELLED';

export type MilestoneState =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'REWORK_REQUIRED'
  | 'BLOCKED'
  | 'APPROVED';

export type TaskState = 'TODO' | 'IN_PROGRESS' | 'BLOCKED' | 'DONE';

export type QaCheckState = 'PENDING' | 'PASSED' | 'FAILED';

export type AcceptanceDecisionState = 'PENDING' | 'APPROVED' | 'REWORK_REQUIRED';

export type ChangeRequestState =
  | 'DRAFT'
  | 'EVALUATING'
  | 'PROPOSED'
  | 'APPROVED'
  | 'APPLIED'
  | 'REJECTED'
  | 'CANCELLED';

export type ApplicationState =
  | 'RECEIVED'
  | 'SCREENING'
  | 'INTERVIEW'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type SupportTicketState = 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';

export type JobPostState = 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'PAUSED' | 'CLOSED';

export type GrantState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export type ExceptionApprovalState = 'PENDING' | 'APPROVED' | 'REJECTED';

export type EntityTypeName =
  | 'service_request'
  | 'technical_assessment'
  | 'quote'
  | 'order'
  | 'payment'
  | 'project'
  | 'milestone'
  | 'task'
  | 'qa_check'
  | 'acceptance'
  | 'change_request'
  | 'application'
  | 'support_ticket'
  | 'job_post'
  | 'document_access_grant'
  | 'exception_approval';

export const TRANSITION_TABLES: Record<EntityTypeName, Record<string, readonly string[]>> = {
  service_request: {
    DRAFT: ['SUBMITTED', 'CANCELLED'],
    SUBMITTED: ['UNDER_REVIEW', 'NEEDS_INFO', 'REJECTED', 'CANCELLED'],
    UNDER_REVIEW: ['ASSESSMENT_PENDING', 'NEEDS_INFO', 'REJECTED', 'CANCELLED'],
    NEEDS_INFO: ['UNDER_REVIEW', 'SUBMITTED', 'REJECTED', 'CANCELLED'],
    ASSESSMENT_PENDING: ['ASSESSED', 'UNDER_REVIEW', 'REJECTED', 'CANCELLED'],
    ASSESSED: ['REJECTED', 'CANCELLED'],
    REJECTED: [],
    CANCELLED: [],
  },
  technical_assessment: {
    ASSIGNED: ['IN_PROGRESS', 'FEASIBLE', 'NOT_FEASIBLE'],
    IN_PROGRESS: ['FEASIBLE', 'NOT_FEASIBLE'],
    FEASIBLE: [],
    NOT_FEASIBLE: [],
  },
  quote: {
    DRAFT: ['SENT', 'SUPERSEDED'],
    SENT: ['ACCEPTED', 'REJECTED', 'EXPIRED', 'SUPERSEDED'],
    ACCEPTED: ['SUPERSEDED'],
    REJECTED: [],
    EXPIRED: [],
    SUPERSEDED: [],
  },
  order: {
    AWAITING_PAYMENT: ['FUNDED', 'CANCELLED', 'DISPUTED'],
    FUNDED: ['ACTIVE', 'AWAITING_SETTLEMENT', 'DISPUTED', 'CANCELLED'],
    ACTIVE: ['AWAITING_SETTLEMENT', 'DISPUTED', 'CANCELLED'],
    AWAITING_SETTLEMENT: ['FULFILLED', 'DISPUTED'],
    FULFILLED: ['CLOSED', 'DISPUTED'],
    CLOSED: [],
    CANCELLED: [],
    DISPUTED: ['ACTIVE', 'AWAITING_SETTLEMENT', 'CANCELLED'],
  },
  payment: {
    PENDING: ['PROCESSING', 'VERIFIED', 'FAILED'],
    PROCESSING: ['VERIFIED', 'FAILED'],
    VERIFIED: ['REFUND_PENDING', 'REFUNDED'],
    FAILED: [],
    REFUND_PENDING: ['REFUNDED', 'VERIFIED'],
    REFUNDED: [],
  },
  project: {
    ASSIGNED: ['PLANNED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
    PLANNED: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
    IN_PROGRESS: ['REVIEW', 'ON_HOLD', 'CANCELLED'],
    REVIEW: ['ACCEPTED', 'REWORK', 'ON_HOLD'],
    REWORK: ['IN_PROGRESS', 'REVIEW', 'ON_HOLD', 'CANCELLED'],
    ON_HOLD: ['PLANNED', 'IN_PROGRESS', 'REWORK', 'CANCELLED'],
    ACCEPTED: ['HANDED_OVER'],
    HANDED_OVER: ['CLOSED'],
    CLOSED: [],
    CANCELLED: [],
  },
  milestone: {
    NOT_STARTED: ['IN_PROGRESS', 'BLOCKED'],
    IN_PROGRESS: ['SUBMITTED', 'BLOCKED'],
    SUBMITTED: ['APPROVED', 'REWORK_REQUIRED'],
    REWORK_REQUIRED: ['IN_PROGRESS', 'SUBMITTED', 'BLOCKED'],
    BLOCKED: ['IN_PROGRESS', 'REWORK_REQUIRED'],
    APPROVED: [],
  },
  task: {
    TODO: ['IN_PROGRESS', 'BLOCKED'],
    IN_PROGRESS: ['BLOCKED', 'DONE', 'TODO'],
    BLOCKED: ['TODO', 'IN_PROGRESS'],
    DONE: ['IN_PROGRESS'],
  },
  qa_check: {
    PENDING: ['PASSED', 'FAILED'],
    PASSED: [],
    FAILED: ['PENDING'],
  },
  acceptance: {
    PENDING: ['APPROVED', 'REWORK_REQUIRED'],
    APPROVED: [],
    REWORK_REQUIRED: [],
  },
  change_request: {
    DRAFT: ['EVALUATING', 'CANCELLED'],
    EVALUATING: ['PROPOSED', 'REJECTED', 'CANCELLED'],
    PROPOSED: ['APPROVED', 'REJECTED', 'CANCELLED'],
    APPROVED: ['APPLIED', 'CANCELLED'],
    APPLIED: [],
    REJECTED: [],
    CANCELLED: [],
  },
  application: {
    RECEIVED: ['SCREENING', 'REJECTED', 'WITHDRAWN'],
    SCREENING: ['INTERVIEW', 'REJECTED', 'WITHDRAWN'],
    INTERVIEW: ['OFFERED', 'REJECTED', 'WITHDRAWN'],
    OFFERED: ['HIRED', 'REJECTED', 'WITHDRAWN'],
    HIRED: [],
    REJECTED: [],
    WITHDRAWN: [],
  },
  support_ticket: {
    OPEN: ['IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
    IN_PROGRESS: ['WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
    WAITING_CUSTOMER: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
    RESOLVED: ['CLOSED', 'IN_PROGRESS'],
    CLOSED: [],
  },
  job_post: {
    DRAFT: ['PENDING_APPROVAL', 'CLOSED'],
    PENDING_APPROVAL: ['PUBLISHED', 'DRAFT', 'CLOSED'],
    PUBLISHED: ['PAUSED', 'CLOSED'],
    PAUSED: ['PUBLISHED', 'CLOSED'],
    CLOSED: [],
  },
  document_access_grant: {
    ACTIVE: ['REVOKED', 'EXPIRED'],
    EXPIRED: [],
    REVOKED: [],
  },
  exception_approval: {
    PENDING: ['APPROVED', 'REJECTED'],
    APPROVED: [],
    REJECTED: [],
  },
};

export class InvalidStateTransitionError extends Error {
  statusCode = 409;
  code = 'INVALID_STATE_TRANSITION';
  entity: EntityTypeName;
  fromState: string;
  toState: string;

  constructor(entity: EntityTypeName, fromState: string, toState: string, reason?: string) {
    super(
      reason ||
        `Không thể chuyển trạng thái ${entity} từ ${fromState} sang ${toState}.`,
    );
    this.name = 'InvalidStateTransitionError';
    this.entity = entity;
    this.fromState = fromState;
    this.toState = toState;
  }
}

export function canTransition(
  entity: EntityTypeName,
  fromState: string,
  toState: string,
): boolean {
  const table = TRANSITION_TABLES[entity];
  if (!table) return false;
  const allowed = table[fromState];
  if (!allowed) return false;
  return allowed.includes(toState);
}

export function assertTransition(
  entity: EntityTypeName,
  fromState: string,
  toState: string,
  reason?: string,
): void {
  if (!canTransition(entity, fromState, toState)) {
    throw new InvalidStateTransitionError(entity, fromState, toState, reason);
  }
}
