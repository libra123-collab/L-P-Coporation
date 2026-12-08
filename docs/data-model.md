# Mô hình Dữ liệu & Ràng buộc (MongoDB)

## 1. Identity & Governance
- `users`: `{ userId, accountType ('customer'|'staff'), email, name, role, status, provider, firebaseUid, tokenVersion }` — unique `(email, accountType)`.
- `staff_accounts`: `{ userId, code, name, email, role, status, tokenVersion, departmentId, managerId, position, approvalScope, mfaEnabled, mfaSecretEnc, mfaRecoveryHashes, lastTotpStep }` — unique `email`.
- `policies`: `{ policyKey, version, active, isDemoSeed, values, approvedBy, approvedAt }` — unique `(policyKey, version)`.
- `idempotency_keys`: `{ actorId, command, resourceKey, key, payloadHash, statusCode, responseBody, expiresAt }` — unique `(actorId, command, resourceKey, key)`, TTL index `expiresAt`.
- `audit_logs` & `outbox_events`: append-only từ logic ứng dụng.

## 2. Tiếp nhận, Đánh giá & Báo giá
- `service_catalog`: `{ code, group ('design_support'|'management_support'|'document_security'), name, inputSchema, checklist, active, version }`.
- `service_requests`: `{ requestId, requestCode, customerId, serviceCode, title, description, scope, dueAt, status, csAssigneeId, version }`.
- `technical_assessments`: `{ assessmentId, requestId, engineerId, feasibility, estimatedEffortHours, riskSummary, plannedMilestones, version, status }`.
- `quotes`: `{ quoteId, requestId, version, assessmentId, lineItems, amountMinor, currency, discountMinor, termsSnapshot, expiresAt, exceptionApprovalId, status, acceptedSnapshot }` — unique `(requestId, version)`.

## 3. Đơn hàng, Thanh toán & Sổ cái
- `orders`: `{ orderId, orderCode, quoteId, quoteVersion, requestId, customerId, termsSnapshot, amountMinor, currency, fundingStatus, status }` — unique `orderCode`, unique `quoteId`.
- `payment_intents` / `payments`: `{ paymentId, orderId, customerId, amountMinor, currency, provider, providerTxnId, verificationSource, verifiedBy, verifiedAt, refundedMinor, status }` — partial unique `(provider, providerTxnId)` khi `providerTxnId` là string.
- `ledger_entries`: append-only `{ ledgerId, orderId, paymentId, refundId, entryType ('CREDIT_PAYMENT'|'DEBIT_REFUND'|'SETTLEMENT'), amountMinor, currency, createdBy, createdAt }`.
- `refunds`: `{ refundId, paymentId, orderId, amountMinor, reason, approvalId, status }`.

## 4. Dự án, Tài liệu, CRM & Tuyển dụng
- `projects`: `{ projectId, projectCode, orderId, customerId, leadId, scopeVersion, status, dueAt, version }` — unique `orderCode`, `orderId`.
- `project_members`: `{ projectId, userId, memberRole, active, assignedAt }` — unique `(projectId, userId)`.
- `milestones`, `tasks`, `qa_checks`, `deliverables`, `change_requests`, `acceptances`, `handover_records`.
- `documents`, `document_versions` (SHA-256 checksum, `scanStatus`: `PENDING_SCAN | SAFE | REJECTED`, private `storageKey`), `document_access_grants` (granteeId, actions, expiresAt, revokedAt).
- `support_tickets`, `ticket_messages` (`visibility: 'public' | 'internal'`), `notifications`.
- `recruitment_requisitions`, `job_posts`, `applications`, `interviews`, `evaluations`, `offers`, `onboarding_approvals`.

## 5. Lưu ý Tiền tệ & Transaction
- Mọi trường tiền dùng số nguyên đơn vị nhỏ nhất (`amountMinor`) + `currency` (`VND` hoặc `USD`), tuyệt đối không dùng chuỗi hiển thị hoặc float thiếu kiểm soát.
- Các thao tác đa collection (Quote ACCEPT -> Order, Payment VERIFIED -> Ledger + Funding Gate) sử dụng cơ chế transaction khi chạy trên MongoDB Replica Set; tài liệu vận hành trong `docs/runbook.md` nêu rõ yêu cầu Replica Set.
