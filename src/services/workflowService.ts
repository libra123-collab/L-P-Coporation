import {
  ApiRequestError,
  extractApiError,
  getMemorySessionToken,
} from './userStorageService';
import type { UserRoleCode } from '../utils/heroData';

async function apiRequest<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    idempotencyKey?: string;
  },
): Promise<{ data: T; meta?: Record<string, unknown> }> {
  const token = getMemorySessionToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options?.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const res = await fetch(path, {
    method: options?.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const err = extractApiError(payload, `Yêu cầu thất bại (HTTP ${res.status}).`);
    throw new ApiRequestError(res.status, err.code, err.message);
  }

  const obj = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const data = ('data' in obj && obj.data !== null && obj.data !== undefined ? obj.data : obj) as T;
  const meta =
    obj.meta && typeof obj.meta === 'object' ? (obj.meta as Record<string, unknown>) : undefined;
  return { data, meta };
}

export function formatMoney(amountMinor: number, currency: 'VND' | 'USD' = 'VND'): string {
  const safe = Number(amountMinor);
  const normalized = Number.isFinite(safe) ? safe : 0;
  if (currency === 'USD') {
    return `$${(normalized / 100).toFixed(2)} USD`;
  }
  return `${new Intl.NumberFormat('vi-VN').format(normalized)} VND`;
}

export interface ServiceCatalogItem {
  serviceId?: string;
  code: string;
  group: 'design_support' | 'management_support' | 'document_security';
  name: string;
  description: string;
  baseCurrency: 'VND' | 'USD';
  basePriceMinor: number;
  active: boolean;
  version: number;
  defaultMilestones?: Array<{ title: string }>;
  requiredFields?: string[];
  checklist?: string[];
  updatedAt?: string;
}

export interface PolicyItem {
  policyKey: string;
  version: number;
  active: boolean;
  isDemoSeed?: boolean;
  values: Record<string, unknown>;
  approvedBy?: string | null;
  approvedAt?: string | null;
  updatedBy?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface PoliciesMetaResponse {
  policies: PolicyItem[];
  availableKeys?: string[];
  defaults?: Record<string, Record<string, unknown>>;
  nodeEnv?: string;
}

export interface ServiceRequestItem {
  requestId: string;
  requestCode: string | null;
  customerId: string;
  customerEmail?: string;
  customerName?: string;
  serviceCode: string;
  serviceGroup?: string;
  title: string;
  description: string;
  scope: string;
  dueAt: string | null;
  status: string;
  csAssigneeId: string | null;
  needsInfoPrompt?: string | null;
  rejectionReason?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentItem {
  assessmentId: string;
  requestId: string;
  engineerId: string;
  engineerEmail?: string;
  feasible: boolean | null;
  proposedScope: string;
  estimatedEffortHours: number;
  riskSummary?: string;
  plannedMilestones: Array<{ title: string }>;
  status: string;
  version: number;
  updatedAt: string;
}

export interface QuoteItem {
  quoteId: string;
  requestId: string;
  customerId: string;
  assessmentId?: string | null;
  version: number;
  amountMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  depositRequiredMinor: number;
  currency: 'VND' | 'USD';
  scope: string;
  paymentTerms: string;
  expiresAt: string;
  requiresExceptionApproval: boolean;
  exceptionApprovalStatus?: string | null;
  status: string;
  createdAt: string;
}

export interface ExceptionApprovalItem {
  approvalId: string;
  targetType: string;
  targetId: string;
  reason: string;
  requesterId: string;
  requesterRole: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approverId?: string | null;
  decisionNote?: string | null;
  createdAt: string;
}

export interface OrderItem {
  orderId: string;
  orderCode: string;
  quoteId: string;
  requestId: string;
  customerId: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
  depositRequiredMinor: number;
  paidVerifiedMinor: number;
  netPaidMinor?: number;
  fundingGateMet: boolean;
  status: string;
  createdAt: string;
}

export interface PaymentItem {
  paymentId: string;
  orderId: string;
  customerId: string;
  provider: 'stripe' | 'momo' | 'manual_bank' | 'sandbox';
  amountMinor: number;
  currency: 'VND' | 'USD';
  providerTxnId: string | null;
  bankStatementRef?: string | null;
  receiptUrl?: string | null;
  status: string;
  refundedMinor?: number;
  createdAt: string;
}

export interface RefundItem {
  refundId: string;
  paymentId: string;
  orderId: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
  reason: string;
  status: string;
  createdAt: string;
}

export interface LedgerEntryItem {
  ledgerId: string;
  orderId: string;
  paymentId?: string;
  refundId?: string;
  entryType: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
  providerTxnId?: string;
  bankStatementRef?: string;
  createdBy?: string;
  note?: string;
  createdAt: string;
}

export interface ProjectItem {
  projectId: string;
  projectCode: string;
  orderId: string;
  customerId: string;
  leadId: string;
  leadEngineerId?: string;
  scopeVersion: number;
  status: string;
  dueAt?: string | null;
  createdAt: string;
}

export interface MilestoneItem {
  milestoneId: string;
  projectId: string;
  seq: number;
  title: string;
  acceptanceCriteria?: string;
  status: string;
  submittedDeliverableVersionId?: string | null;
  submittedChecksum?: string | null;
  reworkRound?: number;
  dueAt?: string | null;
}

export interface TaskItem {
  taskId: string;
  projectId: string;
  milestoneId?: string | null;
  title: string;
  assigneeId?: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'BLOCKED' | 'DONE';
  dueAt?: string | null;
}

export interface ChangeRequestItem {
  changeId: string;
  projectId: string;
  proposedScope: string;
  impactCostMinor: number;
  impactDays: number;
  customerApproved: boolean;
  adminApproved: boolean;
  status: string;
  createdAt: string;
}

export interface DocumentVersionItem {
  versionId: string;
  documentId: string;
  parentType: string;
  parentId: string;
  category: 'technical' | 'customer_input' | 'deliverable' | 'financial_voucher' | 'hr_candidate';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string | null;
  scanStatus: 'PENDING_SCAN' | 'SAFE' | 'REJECTED' | 'INFECTED' | 'FAILED';
  scanProvider?: string | null;
  version: number;
  createdAt: string;
}

export interface SupportTicketItem {
  ticketId: string;
  ticketCode: string;
  customerId: string;
  customerEmail?: string;
  projectId?: string | null;
  orderId?: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assigneeCsId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessageItem {
  messageId: string;
  ticketId: string;
  authorId: string;
  authorRole: string;
  authorName: string;
  visibility: 'public' | 'internal';
  body: string;
  createdAt: string;
}

export interface ContactTicketItem {
  ticketCode: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: string;
  convertedSupportTicketId?: string | null;
  createdAt: string;
}

export interface WorkflowNotificationItem {
  notificationId: string;
  recipientId: string;
  eventId: string;
  title: string;
  body: string;
  resourceType?: string | null;
  resourceId?: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface HrJobPostItem {
  jobId: string;
  title: string;
  department: string;
  targetRole: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface HrApplicationItem {
  applicationId: string;
  jobId: string;
  candidateName: string;
  candidateEmail: string;
  status: string;
  createdAt: string;
}

export interface HrInterviewItem {
  interviewId: string;
  applicationId: string;
  interviewerId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  status: string;
}

export interface HrOnboardingItem {
  approvalId: string;
  name: string;
  targetRole: string;
  suggestedEmail: string;
  position?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  provisionedEmail?: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  auditId?: string;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  result: string;
  beforeState?: string;
  afterState?: string;
  reason?: string;
  occurredAt?: string;
  createdAt?: string;
}

export interface AdminActionQueueItem {
  id: string;
  code: string;
  category: 'approvals' | 'pipeline';
  kind: 'exception' | 'onboarding' | 'order_assign' | 'change_request';
  title: string;
  subtitle: string;
  targetTab: string;
  createdAt: string;
}

export interface AdminRecentAuditItem {
  auditId: string;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  result: string;
  occurredAt: string;
}

export interface AdminOverviewPayload {
  generatedAt: string;
  customersCount: number;
  staffBreakdown: {
    active: number;
    disabled: number;
    mfaEnabled: number;
    passwordSelfChanged: number;
    byRole: Record<'AD' | 'ACC' | 'CS' | 'KT' | 'HR', number>;
  };
  pipeline: {
    requests: {
      total: number;
      pendingIntake: number;
      assessing: number;
      quoted: number;
    };
    quotes: {
      total: number;
      sent: number;
      accepted: number;
    };
    orders: {
      total: number;
      awaitingFunding: number;
      funded: number;
      readyForAssign: number;
    };
    projects: {
      total: number;
      active: number;
      completed: number;
      pendingChangeRequests: number;
    };
  };
  finance: {
    verifiedPaymentsCount: number;
    awaitingVerificationCount: number;
    verifiedVndMinor: number;
    verifiedUsdMinor: number;
    pendingRefundsCount: number;
  };
  securityAndDocs: {
    documentsTotal: number;
    documentsSafe: number;
    documentsPendingScan: number;
    activeGrantsCount: number;
    outboxPendingCount: number;
    activeCatalogCount: number;
  };
  actionQueue: AdminActionQueueItem[];
  recentAudits: AdminRecentAuditItem[];
}

export interface DashboardSummaryResponse {
  role: UserRoleCode;
  kpis: Record<string, unknown>;
  adminOverview?: AdminOverviewPayload;
}

// =========================================================================
// Catalog & Governance
// =========================================================================
export async function fetchServiceCatalog(): Promise<ServiceCatalogItem[]> {
  const { data } = await apiRequest<{ services: ServiceCatalogItem[] }>('/api/catalog/services');
  return data.services ?? [];
}

export async function upsertCatalogService(input: {
  code: string;
  group: 'design_support' | 'management_support' | 'document_security';
  name: string;
  description: string;
  baseCurrency: 'VND' | 'USD';
  basePriceMinor: number;
  active: boolean;
  defaultMilestones?: Array<{ title: string }>;
}): Promise<ServiceCatalogItem> {
  const { data } = await apiRequest<{ service: ServiceCatalogItem }>('/api/catalog/services', {
    method: 'POST',
    body: input,
  });
  return data.service;
}

export async function fetchPolicies(): Promise<PolicyItem[]> {
  const { data } = await apiRequest<PoliciesMetaResponse>('/api/policies');
  return data.policies ?? [];
}

export async function fetchPoliciesWithMeta(): Promise<PoliciesMetaResponse> {
  const { data } = await apiRequest<PoliciesMetaResponse>('/api/policies');
  return {
    policies: data.policies ?? [],
    availableKeys: data.availableKeys ?? [],
    defaults: data.defaults ?? {},
    nodeEnv: data.nodeEnv,
  };
}

export async function seedDemoPolicies(): Promise<void> {
  await apiRequest('/api/policies/seed-demo', { method: 'POST', body: {} });
}

export async function updatePolicyConfig(
  policyKey: string,
  values: Record<string, unknown>,
  reason: string,
): Promise<PolicyItem> {
  const { data } = await apiRequest<{ policy: PolicyItem }>(
    `/api/policies/${encodeURIComponent(policyKey)}`,
    { method: 'PUT', body: { values, reason } },
  );
  return data.policy;
}

export async function fetchDashboardSummary(): Promise<DashboardSummaryResponse> {
  const { data } = await apiRequest<DashboardSummaryResponse>('/api/dashboard/summary');
  return data;
}

export async function fetchNotifications(): Promise<WorkflowNotificationItem[]> {
  const { data } = await apiRequest<{ notifications: WorkflowNotificationItem[] }>('/api/notifications');
  return data.notifications ?? [];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiRequest(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
    body: {},
  });
}

export async function fetchAuditLogs(page = 1, limit = 25): Promise<{ logs: AuditLogItem[]; total: number }> {
  const { data, meta } = await apiRequest<{ logs: AuditLogItem[] }>(
    `/api/admin/audit-logs?page=${page}&limit=${limit}`,
  );
  return { logs: data.logs ?? [], total: Number(meta?.total ?? data.logs?.length ?? 0) };
}

export async function fetchPolicyDecisions(): Promise<Array<Record<string, unknown>>> {
  const { data } = await apiRequest<{ decisions: Array<Record<string, unknown>> }>(
    '/api/admin/policy-decisions',
  );
  return data.decisions ?? [];
}

// =========================================================================
// Service Requests, Assessments, Quotes & Exceptions
// =========================================================================
export async function fetchRequests(page = 1, limit = 20): Promise<{ requests: ServiceRequestItem[]; total: number }> {
  const { data, meta } = await apiRequest<{ requests: ServiceRequestItem[] }>(
    `/api/requests?page=${page}&limit=${limit}`,
  );
  return { requests: data.requests ?? [], total: Number(meta?.total ?? data.requests?.length ?? 0) };
}

export async function fetchRequestDetail(requestId: string): Promise<{
  request: ServiceRequestItem;
  assessments: AssessmentItem[];
  quotes: QuoteItem[];
}> {
  const { data } = await apiRequest<{
    request: ServiceRequestItem;
    assessments: AssessmentItem[];
    quotes: QuoteItem[];
  }>(`/api/requests/${encodeURIComponent(requestId)}`);
  return data;
}

export async function createServiceRequest(input: {
  serviceCode: string;
  title: string;
  description: string;
  scope: string;
  dueAt?: string;
  acceptedTerms?: boolean;
}): Promise<ServiceRequestItem> {
  const { data } = await apiRequest<{ request: ServiceRequestItem }>('/api/requests', {
    method: 'POST',
    body: input,
  });
  return data.request;
}

export async function updateRequestDraft(
  requestId: string,
  patch: Partial<{ title: string; description: string; scope: string; dueAt: string; acceptedTerms: boolean }>,
): Promise<ServiceRequestItem> {
  const { data } = await apiRequest<{ request: ServiceRequestItem }>(
    `/api/requests/${encodeURIComponent(requestId)}`,
    { method: 'PATCH', body: patch },
  );
  return data.request;
}

export async function submitServiceRequest(requestId: string): Promise<ServiceRequestItem> {
  const { data } = await apiRequest<{ request: ServiceRequestItem }>(
    `/api/requests/${encodeURIComponent(requestId)}/submit`,
    { method: 'POST', body: {} },
  );
  return data.request;
}

export async function claimServiceRequest(requestId: string): Promise<ServiceRequestItem> {
  const { data } = await apiRequest<{ request: ServiceRequestItem }>(
    `/api/requests/${encodeURIComponent(requestId)}/claim`,
    { method: 'POST', body: {} },
  );
  return data.request;
}

export async function verifyServiceRequest(
  requestId: string,
  input: {
    decision: 'SEND_TO_ASSESSMENT' | 'NEEDS_INFO' | 'REJECT';
    engineerId?: string;
    question?: string;
    reason?: string;
  },
): Promise<ServiceRequestItem> {
  const { data } = await apiRequest<{ request: ServiceRequestItem }>(
    `/api/requests/${encodeURIComponent(requestId)}/verify`,
    { method: 'POST', body: input },
  );
  return data.request;
}

export async function submitTechnicalAssessment(
  requestId: string,
  input: {
    feasible: boolean;
    proposedScope: string;
    estimatedEffortHours: number;
    riskSummary?: string;
    plannedMilestones: Array<{ title: string }>;
  },
): Promise<AssessmentItem> {
  const { data } = await apiRequest<{ assessment: AssessmentItem }>(
    `/api/requests/${encodeURIComponent(requestId)}/assessments`,
    { method: 'POST', body: input },
  );
  return data.assessment;
}

export async function fetchQuotes(): Promise<QuoteItem[]> {
  const { data } = await apiRequest<{ quotes: QuoteItem[] }>('/api/quotes');
  return data.quotes ?? [];
}

export async function createQuote(input: {
  requestId: string;
  assessmentId: string;
  scope: string;
  paymentTerms: string;
  currency: 'VND' | 'USD';
  subtotalMinor: number;
  discountMinor: number;
  expiresAt: string;
  lineItems: Array<{ label: string; amountMinor: number }>;
}): Promise<QuoteItem> {
  const { data } = await apiRequest<{ quote: QuoteItem }>('/api/quotes', {
    method: 'POST',
    body: input,
  });
  return data.quote;
}

export async function sendQuote(quoteId: string): Promise<QuoteItem> {
  const { data } = await apiRequest<{ quote: QuoteItem }>(
    `/api/quotes/${encodeURIComponent(quoteId)}/send`,
    { method: 'POST', body: {} },
  );
  return data.quote;
}

export async function acceptQuote(quoteId: string): Promise<{ quote: QuoteItem; order: OrderItem }> {
  const { data } = await apiRequest<{ quote: QuoteItem; order: OrderItem }>(
    `/api/quotes/${encodeURIComponent(quoteId)}/accept`,
    { method: 'POST', body: {}, idempotencyKey: `ui-accept-${quoteId}` },
  );
  return data;
}

export async function rejectQuote(quoteId: string, reason: string): Promise<QuoteItem> {
  const { data } = await apiRequest<{ quote: QuoteItem }>(
    `/api/quotes/${encodeURIComponent(quoteId)}/reject`,
    { method: 'POST', body: { reason } },
  );
  return data.quote;
}

export async function fetchExceptions(): Promise<ExceptionApprovalItem[]> {
  const { data } = await apiRequest<{ exceptions: ExceptionApprovalItem[] }>('/api/exceptions');
  return data.exceptions ?? [];
}

export async function requestExceptionApproval(input: {
  targetType: string;
  targetId: string;
  reason: string;
}): Promise<ExceptionApprovalItem> {
  const { data } = await apiRequest<{ exception: ExceptionApprovalItem }>('/api/exceptions', {
    method: 'POST',
    body: input,
  });
  return data.exception;
}

export async function decideExceptionApproval(
  approvalId: string,
  decision: 'APPROVE' | 'REJECT',
  note: string,
): Promise<ExceptionApprovalItem> {
  const { data } = await apiRequest<{ exception: ExceptionApprovalItem }>(
    `/api/exceptions/${encodeURIComponent(approvalId)}/decide`,
    { method: 'POST', body: { decision, note } },
  );
  return data.exception;
}

// =========================================================================
// Orders, Payments, Ledger & Refunds
// =========================================================================
export async function fetchOrders(): Promise<OrderItem[]> {
  const { data } = await apiRequest<{ orders: OrderItem[] }>('/api/orders');
  return data.orders ?? [];
}

export async function createPaymentIntent(
  orderId: string,
  input: {
    provider: 'manual_bank' | 'stripe' | 'momo' | 'sandbox';
    amountMinor: number;
    receiptUrl?: string;
  },
): Promise<PaymentItem> {
  const { data } = await apiRequest<{ payment: PaymentItem }>(
    `/api/orders/${encodeURIComponent(orderId)}/payment-intents`,
    { method: 'POST', body: input },
  );
  return data.payment;
}

export async function fetchPayments(): Promise<PaymentItem[]> {
  const { data } = await apiRequest<{ payments: PaymentItem[] }>('/api/payments');
  return data.payments ?? [];
}

export async function reconcileManualPayment(
  paymentId: string,
  input: { providerTxnId: string; bankStatementRef: string; note?: string },
): Promise<{ payment: PaymentItem; order: OrderItem }> {
  const { data } = await apiRequest<{ payment: PaymentItem; order: OrderItem }>(
    `/api/payments/${encodeURIComponent(paymentId)}/reconcile`,
    { method: 'POST', body: input },
  );
  return data;
}

export async function fetchLedger(orderId?: string): Promise<LedgerEntryItem[]> {
  const q = orderId ? `?orderId=${encodeURIComponent(orderId)}` : '';
  const { data } = await apiRequest<{ entries: LedgerEntryItem[] }>(`/api/ledger${q}`);
  return data.entries ?? [];
}

export async function createRefundRequest(input: {
  paymentId: string;
  amountMinor: number;
  reason: string;
}): Promise<RefundItem> {
  const { data } = await apiRequest<{ refund: RefundItem }>('/api/refunds', {
    method: 'POST',
    body: input,
  });
  return data.refund;
}

// =========================================================================
// Projects, Tasks, Milestones, Changes, Settlement & Handover
// =========================================================================
export async function fetchProjects(): Promise<ProjectItem[]> {
  const { data } = await apiRequest<{ projects: ProjectItem[] }>('/api/projects');
  return data.projects ?? [];
}

export async function fetchProjectDetail(projectId: string): Promise<{
  project: ProjectItem;
  members: Array<{ userId: string; memberRole: string; active: boolean }>;
  milestones: MilestoneItem[];
  tasks: TaskItem[];
  changes: ChangeRequestItem[];
}> {
  const { data } = await apiRequest<{
    project: ProjectItem;
    members: Array<{ userId: string; memberRole: string; active: boolean }>;
    milestones: MilestoneItem[];
    tasks: TaskItem[];
    changes: ChangeRequestItem[];
  }>(`/api/projects/${encodeURIComponent(projectId)}`);
  return data;
}

export async function assignProjectFromOrder(input: {
  orderId: string;
  leadId: string;
  memberIds: string[];
  dueAt?: string;
}): Promise<ProjectItem> {
  const { data } = await apiRequest<{ project: ProjectItem }>('/api/projects', {
    method: 'POST',
    body: input,
    idempotencyKey: `ui-proj-${input.orderId}`,
  });
  return data.project;
}

export async function createProjectTask(
  projectId: string,
  input: { milestoneId?: string; title: string; assigneeId?: string },
): Promise<TaskItem> {
  const { data } = await apiRequest<{ task: TaskItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/tasks`,
    { method: 'POST', body: input },
  );
  return data.task;
}

export async function updateTaskStatus(
  taskId: string,
  status: TaskItem['status'],
): Promise<TaskItem> {
  const { data } = await apiRequest<{ task: TaskItem }>(
    `/api/tasks/${encodeURIComponent(taskId)}`,
    { method: 'PATCH', body: { status } },
  );
  return data.task;
}

export async function submitMilestoneDeliverable(
  milestoneId: string,
  input: { deliverableVersionId: string; checksumSha256: string },
): Promise<MilestoneItem> {
  const { data } = await apiRequest<{ milestone: MilestoneItem }>(
    `/api/milestones/${encodeURIComponent(milestoneId)}/submit`,
    { method: 'POST', body: input },
  );
  return data.milestone;
}

export async function decideMilestoneAcceptance(
  milestoneId: string,
  input: { decision: 'APPROVE' | 'REWORK'; comment?: string },
): Promise<MilestoneItem> {
  const { data } = await apiRequest<{ milestone: MilestoneItem }>(
    `/api/milestones/${encodeURIComponent(milestoneId)}/decision`,
    { method: 'POST', body: input },
  );
  return data.milestone;
}

export async function createProjectChangeRequest(
  projectId: string,
  input: { proposedScope: string; impactCostMinor: number; impactDays: number },
): Promise<ChangeRequestItem> {
  const { data } = await apiRequest<{ changeRequest: ChangeRequestItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/changes`,
    { method: 'POST', body: input },
  );
  return data.changeRequest;
}

export async function approveChangeRequest(changeId: string): Promise<ChangeRequestItem> {
  const { data } = await apiRequest<{ changeRequest: ChangeRequestItem }>(
    `/api/changes/${encodeURIComponent(changeId)}/approve`,
    { method: 'POST', body: {} },
  );
  return data.changeRequest;
}

export async function confirmProjectSettlement(projectId: string): Promise<OrderItem> {
  const { data } = await apiRequest<{ order: OrderItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/settlement`,
    { method: 'POST', body: {} },
  );
  return data.order;
}

export async function handoverProject(projectId: string, summary: string): Promise<ProjectItem> {
  const { data } = await apiRequest<{ project: ProjectItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/handover`,
    { method: 'POST', body: { summary } },
  );
  return data.project;
}

export async function closeProject(projectId: string): Promise<ProjectItem> {
  const { data } = await apiRequest<{ project: ProjectItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/close`,
    { method: 'POST', body: {} },
  );
  return data.project;
}

// =========================================================================
// Document Security Vault
// =========================================================================
export async function fetchDocuments(): Promise<DocumentVersionItem[]> {
  const { data } = await apiRequest<{ documents: DocumentVersionItem[] }>('/api/documents');
  return data.documents ?? [];
}

export const MAX_CLIENT_DOCUMENT_BYTES = 10 * 1024 * 1024;

export async function uploadPrivateDocument(input: {
  parentType: 'project' | 'order' | 'service_request';
  parentId: string;
  category: 'technical' | 'customer_input' | 'deliverable' | 'financial_voucher';
  file: File;
  markSafeInDev?: boolean;
}): Promise<DocumentVersionItem> {
  if (input.file.size <= 0 || input.file.size > MAX_CLIENT_DOCUMENT_BYTES) {
    throw new ApiRequestError(
      422,
      'FILE_TOO_LARGE',
      'Kích thước tệp vượt giới hạn tối đa 10 MB hoặc tệp rỗng.',
    );
  }
  const initRes = await apiRequest<{ documentVersion: DocumentVersionItem }>(
    '/api/documents/upload-init',
    {
      method: 'POST',
      body: {
        parentType: input.parentType,
        parentId: input.parentId,
        category: input.category,
        filename: input.file.name,
        mimeType: input.file.type || 'application/pdf',
        sizeBytes: input.file.size,
      },
    },
  );
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const contentBase64 = btoa(binary);
  const upRes = await apiRequest<{ documentVersion: DocumentVersionItem }>(
    `/api/documents/${encodeURIComponent(initRes.data.documentVersion.versionId)}/upload-content`,
    {
      method: 'POST',
      body: {
        contentBase64,
        ...(input.markSafeInDev ? { scannerVerdict: 'SAFE' } : {}),
      },
    },
  );
  return upRes.data.documentVersion;
}

export interface DocumentGrantItem {
  grantId: string;
  documentVersionId: string;
  documentId: string;
  granteeId: string;
  actions: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export async function grantDocumentAccess(
  versionId: string,
  input: { granteeId: string; actions: Array<'view_metadata' | 'download'>; expiresAt?: string },
): Promise<DocumentGrantItem> {
  const { data } = await apiRequest<{ grant: DocumentGrantItem }>(
    `/api/documents/${encodeURIComponent(versionId)}/grants`,
    {
      method: 'POST',
      body: input,
    },
  );
  return data.grant;
}

export async function revokeDocumentGrant(grantId: string): Promise<DocumentGrantItem> {
  const { data } = await apiRequest<{ grant: DocumentGrantItem }>(
    `/api/documents/grants/${encodeURIComponent(grantId)}/revoke`,
    { method: 'POST', body: {} },
  );
  return data.grant;
}

export async function downloadDocumentSecurely(versionId: string, filename: string): Promise<void> {
  const token = getMemorySessionToken();
  const res = await fetch(`/api/documents/${encodeURIComponent(versionId)}/download`, {
    method: 'GET',
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    const err = extractApiError(payload, `Không thể tải tài liệu (HTTP ${res.status}).`);
    throw new ApiRequestError(res.status, err.code, err.message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// =========================================================================
// CRM Support Tickets & Contact Queue
// =========================================================================
export async function fetchSupportTickets(): Promise<SupportTicketItem[]> {
  const { data } = await apiRequest<{ tickets: SupportTicketItem[] }>('/api/tickets');
  return data.tickets ?? [];
}

export async function fetchTicketDetail(ticketId: string): Promise<{
  ticket: SupportTicketItem;
  messages: TicketMessageItem[];
}> {
  const { data } = await apiRequest<{ ticket: SupportTicketItem; messages: TicketMessageItem[] }>(
    `/api/tickets/${encodeURIComponent(ticketId)}`,
  );
  return data;
}

export async function createSupportTicket(input: {
  subject: string;
  message: string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  projectId?: string;
}): Promise<SupportTicketItem> {
  const { data } = await apiRequest<{ ticket: SupportTicketItem }>('/api/tickets', {
    method: 'POST',
    body: input,
  });
  return data.ticket;
}

export async function postTicketMessage(
  ticketId: string,
  input: { body: string; visibility: 'public' | 'internal' },
): Promise<TicketMessageItem> {
  const { data } = await apiRequest<{ message: TicketMessageItem }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/messages`,
    { method: 'POST', body: input },
  );
  return data.message;
}

export async function updateTicketStatus(ticketId: string, status: string): Promise<SupportTicketItem> {
  const { data } = await apiRequest<{ ticket: SupportTicketItem }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/status`,
    { method: 'PATCH', body: { status } },
  );
  return data.ticket;
}

export async function fetchContactTickets(): Promise<ContactTicketItem[]> {
  const { data } = await apiRequest<{ contactTickets: ContactTicketItem[] }>('/api/contact-tickets');
  return data.contactTickets ?? [];
}

export async function convertContactToTicket(ticketCode: string): Promise<SupportTicketItem> {
  const { data } = await apiRequest<{ ticket: SupportTicketItem }>(
    `/api/contact-tickets/${encodeURIComponent(ticketCode)}/convert`,
    { method: 'POST', body: {} },
  );
  return data.ticket;
}

// =========================================================================
// HR & Recruitment (Strictly Isolated)
// =========================================================================
export async function fetchHrJobPosts(): Promise<HrJobPostItem[]> {
  const { data } = await apiRequest<{ jobPosts: HrJobPostItem[] }>('/api/hr/job-posts');
  return data.jobPosts ?? [];
}

export async function createHrJobPost(input: {
  title: string;
  department: string;
  targetRole: string;
  description: string;
}): Promise<HrJobPostItem> {
  const { data } = await apiRequest<{ jobPost: HrJobPostItem }>('/api/hr/job-posts', {
    method: 'POST',
    body: input,
  });
  return data.jobPost;
}

export async function transitionHrJobPost(jobId: string, status: string): Promise<HrJobPostItem> {
  const { data } = await apiRequest<{ jobPost: HrJobPostItem }>(
    `/api/hr/job-posts/${encodeURIComponent(jobId)}/transition`,
    { method: 'POST', body: { status } },
  );
  return data.jobPost;
}

export async function fetchHrApplications(): Promise<HrApplicationItem[]> {
  const { data } = await apiRequest<{ applications: HrApplicationItem[] }>('/api/hr/applications');
  return data.applications ?? [];
}

export async function createHrApplication(input: {
  jobId?: string;
  candidateName: string;
  candidateEmail: string;
  targetRole: 'AD' | 'ACC' | 'CS' | 'KT' | 'HR';
  summary?: string;
}): Promise<HrApplicationItem> {
  const { data } = await apiRequest<{ application: HrApplicationItem }>('/api/hr/applications', {
    method: 'POST',
    body: input,
  });
  return data.application;
}

export async function transitionHrApplication(
  applicationId: string,
  status: 'SCREENING' | 'INTERVIEW' | 'OFFERED' | 'HIRED' | 'REJECTED',
): Promise<HrApplicationItem> {
  const { data } = await apiRequest<{ application: HrApplicationItem }>(
    `/api/hr/applications/${encodeURIComponent(applicationId)}/transition`,
    { method: 'POST', body: { status } },
  );
  return data.application;
}

export async function fetchHrInterviews(): Promise<HrInterviewItem[]> {
  const { data } = await apiRequest<{ interviews: HrInterviewItem[] }>('/api/hr/interviews');
  return data.interviews ?? [];
}

export async function createHrInterview(input: {
  applicationId: string;
  interviewerId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
}): Promise<HrInterviewItem> {
  const { data } = await apiRequest<{ interview: HrInterviewItem }>('/api/hr/interviews', {
    method: 'POST',
    body: input,
  });
  return data.interview;
}

export async function fetchHrOnboardingApprovals(): Promise<HrOnboardingItem[]> {
  const { data } = await apiRequest<{ onboardingApprovals: HrOnboardingItem[] }>(
    '/api/hr/onboarding-approvals',
  );
  return data.onboardingApprovals ?? [];
}

export async function proposeHrOnboarding(input: {
  name: string;
  targetRole: 'ACC' | 'CS' | 'KT' | 'HR';
  suggestedEmail: string;
  position?: string;
}): Promise<HrOnboardingItem> {
  const { data } = await apiRequest<{ onboardingApproval: HrOnboardingItem }>(
    '/api/hr/onboarding-approvals',
    { method: 'POST', body: input },
  );
  return data.onboardingApproval;
}

export interface HrOnboardingDecisionResponse {
  onboardingApproval: HrOnboardingItem;
  onboardingCredential?: {
    temporaryPassword: string;
    inviteToken: string;
    expiresAt: string;
    mustChangePassword: boolean;
    singleUse: boolean;
  };
}

export async function decideHrOnboarding(
  approvalId: string,
  input: { decision: 'APPROVED' | 'REJECTED'; temporaryPassword?: string; note?: string },
): Promise<HrOnboardingDecisionResponse> {
  const { data } = await apiRequest<HrOnboardingDecisionResponse>(
    `/api/hr/onboarding-approvals/${encodeURIComponent(approvalId)}/decide`,
    { method: 'POST', body: input },
  );
  return {
    onboardingApproval: data.onboardingApproval,
    onboardingCredential: data.onboardingCredential,
  };
}
