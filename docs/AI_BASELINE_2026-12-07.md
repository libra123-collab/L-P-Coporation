# BÁO CÁO KIỂM KÊ VÀ ĐÓNG BĂNG HIỆN TRẠNG HỆ THỐNG ASTRAAI / L&P (GIAI ĐOẠN 0)

- **Ngày lập mốc baseline:** 2026-12-07
- **Phạm vi:** Kiểm kê toàn diện, lập bản đồ chức năng 6 vai trò, đo đạc baseline build/test/lint và đóng băng hiện trạng trước Giai đoạn 1.
- **Trạng thái thay đổi mã nguồn:** **0 dòng code nghiệp vụ / UI / schema bị chỉnh sửa.** Chỉ tạo mới duy nhất tài liệu này (`/docs/AI_BASELINE_2026-12-07.md`).
- **Mốc Git / Backup:** Workspace `/app/applet` hiện **KHÔNG có thư mục `.git`** (`fatal: not a git repository`). Trước khi bắt đầu Giai đoạn 1, cần thực hiện bước tạo checkpoint thủ công (ví dụ `git init && git add -A && git commit -m "chore: baseline freeze 2026-12-07"` hoặc nén snapshot toàn bộ thư mục mã nguồn).

---

## 1. Kiến trúc hiện tại

Hệ thống vận hành theo kiến trúc **Monolith Full-Stack TypeScript (React SPA + Express REST API)** dùng **MongoDB làm nguồn chân lý vận hành hợp nhất (Single Source of Truth)** cho cả Web và hợp đồng Mobile SDK, kết hợp **Firebase Authentication** để xác thực Google OAuth cho Khách hàng (`KH`).

| Thành phần | Hiện trạng thực tế trong mã nguồn | Ghi chú đánh giá |
| :--- | :--- | :--- |
| **Frontend React** | React `19.0.1` + Vite `8.3.0` + Tailwind CSS `4.3.3` + `motion` `12.23.24` (`src/App.tsx`, `src/contexts/LanguageContext.tsx`, Landing L&P, `RoleDashboardShell.tsx` và 12 panel con). | Chạy qua `vite.middlewares` khi dev (`npm run dev`) hoặc static `dist/` khi production. Hỗ trợ song ngữ `vi`/`en` (dashboard dùng `VN`/`ENG`). |
| **Backend Express** | Express `4.21.2` khởi tạo tại `server.ts` (4.620 dòng) + 4 Express Router tách theo domain trong `src/server/routes/` (`intakeOrderRoutes.ts`, `financeProjectRoutes.ts`, `documentRoutes.ts`, `hrCrmRoutes.ts`) + 7 module lõi trong `src/server/`. | `server.ts` đang gánh cả bootstrap, HTTP security headers, cookie/JWT session, rate limit, lockout, auth (Google/GitHub/Staff/Admin/MFA), legacy routes (`role_records`, `user_settings`), AI preview, contact & mount router. |
| **MongoDB** | Driver `mongodb` `7.9.1`. `src/server/dbSchema.ts` khai báo **49 collection chuẩn** (`COLLECTIONS`) và **43 đặc tả index** (`CANONICAL_INDEX_SPECS`). Ngoài ra `server.ts` dùng thêm collection legacy/tiện ích: `user_settings`, `notification_states`, `schedule_states`, `role_records`, `legacy_role_records_archive`, `ai_preview_runs`, `workspaces`. | Nếu thiếu `MONGODB_URI` hoặc không kết nối được, các API nghiệp vụ & xác thực **fail-closed `503 DB_UNAVAILABLE`**. Trong unit/integration test chỉ dùng Mock DB trong bộ nhớ; chưa có kết nối `mongod` thật trong môi trường hiện tại. |
| **Firebase Authentication & Firestore** | Client dùng `firebase` `13.4.0` (`src/services/firebaseClient.ts`), Server dùng `firebase-admin` `14.5.1` (`verifyIdToken` tại `server.ts` cho `POST /api/auth/session`). Có `firestore.rules` và `firebase-blueprint.json`. | Firebase Auth đóng vai trò IdP Google cho `KH` (bắt buộc `emailVerified === true`, luôn gán role `KH`). `firestore.rules` khóa chặt chỉ cho `KH` ghi dữ liệu cá nhân theo UID; các helper ghi Firestore trong `firebaseClient.ts` đã đánh dấu `@deprecated`. |
| **RBAC / ABAC** | Tập trung tại `src/server/permissions.ts` (`authorizeAction` với 44 `PermissionAction`) và `enforcePermission` trong `src/server/workflowShared.ts`. Có cơ chế chặn tuyệt đối `HR` chạm dữ liệu khách hàng/dự án/tài chính (`FORBIDDEN_HR_BOUNDARY`). | Mọi quyết định phân quyền đều ghi vào collection `policy_decisions` (kèm `requestId`, `actorId`, `action`, `allowed`). Các thao tác nhạy cảm của `AD` bắt buộc qua `requireStaffMfaVerified` (hỗ trợ `REQUIRE_STAFF_MFA`). |
| **State Machines** | `src/server/stateMachines.ts` định nghĩa **16 bảng chuyển trạng thái** (`TRANSITION_TABLES`) cho: `service_request`, `technical_assessment`, `quote`, `order`, `payment`, `project`, `milestone`, `task`, `qa_check`, `acceptance`, `change_request`, `application`, `support_ticket`, `job_post`, `document_access_grant`, `exception_approval`. | Thực thi qua `assertTransition()` và ném `InvalidStateTransitionError` (`409 INVALID_STATE_TRANSITION`). |
| **Hệ thống tài liệu (Document Vault)** | `src/server/routes/documentRoutes.ts`. Upload 2 bước (`upload-init` -> `upload-content`), kiểm tra **magic bytes**, tính **SHA-256**, kiểm soát kích thước (`MAX_DOCUMENT_BINARY_BYTES = 10 MB`), cổng quét mã độc (`scanStatus`: `PENDING_SCAN`/`SAFE`/`INFECTED`/`REJECTED`/`FAILED`), cấp/thu hồi grant có thời hạn (`document_access_grants`), ghi log tải (`document_download_events`), ép header `nosniff` + `Cache-Control: no-store`. | Interface `DocumentBinaryStore` khai báo 2 backend `'local_private_disk' | 'object_store'`, nhưng thực tế **chỉ mới triển khai `LocalPrivateDiskDocumentStore`** (`storage/private-docs`). AV scanner dựa vào webhook `POST /documents/:versionId/scan-result` (`x-scanner-secret`) hoặc cờ non-prod `DEV_DEMO_SCANNER`. |
| **Thanh toán & Ledger** | `src/server/routes/financeProjectRoutes.ts`. Hỗ trợ `payment_intents`, webhook cổng thanh toán có chữ ký HMAC-SHA256 + chống replay (`webhookEventId`), đối soát thủ công bởi `ACC` (yêu cầu `providerTxnId` + `bankStatementRef`, chặn payload chỉ có ảnh biên lai với mã `RECEIPT_ONLY_INSUFFICIENT`), `ledger_entries` append-only (`CREDIT_PAYMENT`, `DEBIT_REFUND`), `refunds` (kiểm tra tổng hoàn lũy kế & phê duyệt `AD`), tự tính lại `recomputeOrderFunding`. | Chưa tích hợp API gọi trực tiếp tới Stripe/MoMo SDK thật; các luồng thanh toán online dựa vào mô phỏng/webhook nhận chữ ký HMAC. Ghi nhiều collection tuần tự, **chưa bọc MongoDB Multi-document Transaction**. |
| **Quản lý dự án (Delivery)** | `src/server/routes/financeProjectRoutes.ts`. Cổng AT-06 chặn tạo `project` nếu thiếu `quote: ACCEPTED` hoặc `order.fundingGateMet !== true`. Hỗ trợ phân công trưởng nhóm/thành viên (`project_members`), `tasks` (Kanban 4 trạng thái), `qa_checks`, `milestones` + `deliverables` + `acceptances` (chấp thuận hoặc yêu cầu `REWORK_REQUIRED` bắt buộc lý do), `change_requests` (đồng phê duyệt `KH + AD`, tạo quote version mới không ghi đè bản đã lock), dual-gate `settlement` (`ACC`) -> `handover` (`KT`) -> `close` (`CS`). | Dữ liệu tài liệu `deliverable` liên kết qua `submittedDeliverableVersionId` + `submittedChecksum` trên `document_versions`. |
| **Quản lý nhân sự (HR)** | `src/server/routes/hrCrmRoutes.ts` + `src/server/staffPasswordRule.ts`. Quản lý `recruitment_requisitions` (phê duyệt bởi `AD + MFA`), `job_posts` (publish bởi `AD`), `POST /api/careers/apply` (công khai), `applications`, `interviews` (kiểm tra trùng lịch `interviewerId` theo khoảng thời gian), `evaluations`, `offers`, `onboarding_approvals` (`HR` đề xuất -> `AD + MFA` phê duyệt tạo tài khoản trong `staff_accounts` với **0 quyền dự án** AT-12 và mật khẩu cấp **8 chữ số ngày sinh `ddmmyyyy`**). | Tồn tại tách biệt với nghiệp vụ khách hàng nhờ lớp chặn `role === 'HR'` ở permissions và route guards. |
| **Dashboard 6 vai trò** | `RoleDashboardShell.tsx` điều hướng 6 bộ sidebar cho `AD`, `ACC`, `CS`, `KT`, `HR`, `KH`. Tab `overview` render `AdminOverviewPanel.tsx` cho `AD` (dữ liệu thật `adminOverview` hoặc preview mẫu) và `DashboardOverview.tsx` cho 5 vai trò còn lại (dải KPI thật từ `/api/dashboard/summary` + biểu đồ/lịch biểu mẫu Demo Preview). Các tab chuyên môn gắn vào 7 panel nghiệp vụ thật. | Vẫn còn tab `schedule` và một số nhánh `RoleModuleView.tsx` sử dụng `role_records` / dữ liệu mẫu tham khảo song song với workflow chuẩn. |
| **Outbox & Notification** | `enqueueOutboxEvent` và `createNotificationForRecipients` (`idempotency.ts`, `workflowShared.ts`). | `notifications` được insert **đồng bộ ngay trong API handler** nên inbox `/api/notifications` chạy thật. Ngược lại, `outbox_events` chỉ ghi bản ghi `status: 'PENDING'` và **chưa có background worker/dispatcher** nào đọc hoặc gửi email/push/webhook. |
| **Thư mục `mobile/`** | Gồm `mobile/pubspec.yaml`, `mobile/lib/astraai_mobile.dart`, 3 file nguồn Dart SDK (`astra_api_client.dart`, `kh_portal_service.dart`, `models.dart`) và `mobile/test/kh_contract_test.dart` (4 test mock HTTP). | **Chỉ là thư viện Dart API contract cho `KH`**, không có ứng dụng Flutter hoàn chỉnh (`lib/main.dart`, giao diện màn hình, Firebase Android/iOS). Chưa chạy được test vì môi trường thiếu `dart`/`flutter`. |

---

## 2. Chức năng hiện tại của sáu vai trò

### 2.1. Vai trò Quản trị viên (`AD` – Admin)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Claim quyền Admin đầu tiên (`admin-claim`), khôi phục khẩn cấp (`admin-recovery`), đăng nhập nhân sự + TOTP MFA + đổi mật khẩu tự phục vụ.<br>- Quản lý nhân sự nội bộ (tạo tài khoản `AD/ACC/CS/KT/HR` với ràng buộc mật khẩu 8 số theo ngày sinh, khóa/mở khóa, reset MFA, khóa không cho vô hiệu hóa AD hoạt động cuối cùng).<br>- Tổng quan điều hành `AdminOverviewPanel`: KPI toàn hệ thống, phân bổ nhân sự, hàng đợi phê duyệt, kiểm toán gần đây.<br>- Quản trị danh mục 3 nhóm dịch vụ (`service_catalog`) và 8 nhóm chính sách (`policies` + seed demo non-prod).<br>- Phê duyệt/từ chối ngoại lệ (`exception_approvals`, chặn tự duyệt chính mình), phê duyệt đơn hoàn tiền, đồng duyệt `change_requests`, duyệt đề xuất nhân sự `hr_onboarding`, phê duyệt `requisitions` & xuất bản `job_posts`.<br>- Phân công dự án sau khi đơn hàng đạt funding gate (AT-06), xem toàn bộ request/quote/order/project/document/ticket/audit logs/policy decisions/DB diagnostics.<br>- *Legacy/phụ:* Tạo/xử lý `role_records` gán `assignedRole` trong `RoleModuleView`, lịch mẫu `schedule`. |
| **API đang sử dụng** | `GET /api/auth/admin-bootstrap-status`, `POST /api/auth/admin-claim`, `POST /api/auth/admin-recovery`, `POST /api/auth/staff-login`, `GET/POST /api/auth/mfa/*`, `POST /api/auth/change-password`, `GET /api/admin/db-diagnostics`, `GET/POST /api/admin/staff-accounts`, `PATCH /api/admin/staff-accounts/:email`, `POST /api/admin/staff-accounts/:email/mfa-reset`, `GET/POST /api/catalog/services`, `GET/PUT/POST /api/policies*`, `GET/POST /api/exceptions/:approvalId/decide`, `POST /api/projects`, `POST /api/changes/:changeId/approve`, `POST /api/refunds`, `GET /api/admin/audit-logs`, `GET /api/admin/policy-decisions`, `POST /api/hr/requisitions/:requisitionId/approve`, `POST /api/hr/job-posts/:jobId/transition`, `POST /api/hr/onboarding-approvals/:approvalId/decide`, `GET /api/dashboard/summary`, cùng quyền đọc/điều hành trên `/requests`, `/quotes`, `/orders`, `/payments`, `/documents`, `/tickets`, `/contact-tickets`, `/notifications`. |
| **Collection MongoDB liên quan** | `staff_accounts`, `system_locks`, `revoked_sessions`, `policies`, `policy_decisions`, `audit_logs`, `service_catalog`, `exception_approvals`, `projects`, `project_members`, `milestones`, `change_requests`, `refunds`, `recruitment_requisitions`, `job_posts`, `onboarding_approvals`, `outbox_events`, `idempotency_keys`, `notifications` (+ toàn bộ collection nghiệp vụ khi đọc). |
| **Middleware phân quyền** | `requireSession` -> `requireStaffMfaVerified` (trên các route nhạy cảm: `staff-accounts`, `catalog/services` POST, `policies` PUT/seed-demo, `exceptions/:id/decide`, `projects` POST, `admin/audit-logs`, `admin/policy-decisions`, `hr/requisitions/:id/approve`, `hr/onboarding-approvals/:id/decide`) -> `enforcePermission(req, res, deps, action)` (`authorizeAction` role `AD`, chặn `CONFLICT_OF_INTEREST` khi tự duyệt ngoại lệ). |
| **Trạng thái nghiệp vụ** | `exception_approval` (`PENDING -> APPROVED | REJECTED`), `job_post` (`PENDING_APPROVAL -> PUBLISHED | DRAFT | CLOSED`), `change_request` (`PROPOSED -> APPROVED -> APPLIED`), `onboarding_approval` (`PENDING -> APPROVED | REJECTED`), `project` (`ASSIGNED`), `policies` (versioned immutable `active: true/false`). |
| **Các chức năng phụ thuộc** | `requireMongoDb()`, `mfa.ts` (`MFA_ENCRYPTION_KEY`, `REQUIRE_STAFF_MFA`), `staffPasswordRule.ts`, `policies.ts`, `idempotency.ts`, `ADMIN_BOOTSTRAP_SECRET` / `ADMIN_RECOVERY_SECRET` / `ADMIN_PASSCODE`. |
| **Test đang bảo vệ** | `server.test.ts` (bootstrap, claim race, recovery, staff CRUD, last-active-AD lock, MFA enroll/challenge/reset, change password, DB diagnostics); `src/server/mfa.test.ts`; `src/server/workflow.test.ts` (policy versioning, catalog, exception no-self-approval, project assignment AT-06, audit logs, HR onboarding gate AT-12); `src/utils/staffProvisioning.test.ts`; `src/utils/adminOverviewHelpers.test.ts`; `src/utils/adminPoliciesHelpers.test.ts`. |

---

### 2.2. Vai trò Kế toán (`ACC` – Accounting)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Đăng nhập nhân sự + TOTP MFA + đổi mật khẩu.<br>- Xem danh sách đơn hàng (`Orders`), giao dịch thanh toán (`Payments`), chi tiết sổ cái (`Ledger`) và KPI tài chính (`DashboardSummary` cho `ACC`).<br>- Đối soát thủ công tiền thực nhận (nhập `providerTxnId` + `bankStatementRef`, ghi bút toán `CREDIT_PAYMENT` vào `ledger_entries`, cập nhật `paidVerifiedMinor` và `fundingGateMet`).<br>- Xác nhận tất toán 100% giá trị đơn hàng (`settlement`: chuyển đơn sang `FULFILLED` để `KT` được bàn giao).<br>- Quản lý chứng từ tài chính (`category === 'financial_voucher'` trong `DocumentVaultPanel`), bị **chặn tuyệt đối** xem/tải tài liệu kỹ thuật/đồ án của dự án.<br>- Đề xuất ngoại lệ tài chính (`POST /api/exceptions`), xử lý hoàn tiền (`POST /api/refunds` khi chính sách không bắt buộc `AD`), gửi ghi chú nội bộ trên ticket (`ticket:reply_internal` — *chỉ ở mức permission, `SupportTicketsPanel` chưa mở tab tickets cho ACC*).<br>- *Mẫu/Legacy:* `DashboardOverview` phần biểu đồ/lịch, tab `schedule` ("Lịch thuế"). |
| **API đang sử dụng** | `GET /api/orders`, `GET /api/payments`, `GET /api/ledger`, `POST /api/payments/:paymentId/reconcile`, `POST /api/refunds`, `POST /api/projects/:projectId/settlement`, `GET /api/projects`, `GET /api/projects/:projectId`, `POST /api/documents/upload-init`, `POST /api/documents/:versionId/upload-content`, `GET /api/documents` (chỉ trả `financial_voucher`), `GET /api/documents/:versionId/download`, `POST /api/exceptions`, `GET /api/exceptions`, `GET /api/dashboard/summary`, `GET /api/notifications`, `PATCH /api/notifications/:notificationId/read`. |
| **Collection MongoDB liên quan** | `orders`, `payments`, `payment_intents`, `ledger_entries`, `refunds`, `documents`, `document_versions`, `document_download_events`, `exception_approvals`, `projects` (read-only để quyết toán), `audit_logs`, `outbox_events`, `notifications`. |
| **Middleware phân quyền** | `requireSession` + `enforcePermission`: `payment:verify_manual` (chỉ `ACC`), `refund:approve` (`ACC/AD` + kiểm tra policy `requireAdApprovalForAllRefunds`), `order:read`, `payment:read`, `project:read`, `finance_voucher:read`, `document:upload`/`view_metadata`/`download` (ép `documentCategory === 'financial_voucher'`, chặn `technical`/`deliverable`/`customer_input`). |
| **Trạng thái nghiệp vụ** | `payment`: `PENDING | PROCESSING -> VERIFIED -> REFUNDED`; `order`: `AWAITING_PAYMENT -> FUNDED -> ACTIVE | AWAITING_SETTLEMENT -> FULFILLED`; `ledger_entries`: bất biến chỉ ghi thêm (`CREDIT_PAYMENT`, `DEBIT_REFUND`). |
| **Các chức năng phụ thuộc** | `recomputeOrderFunding` (`financeProjectRoutes.ts`), policy `deposit_funding_rule`, `discount_refund_threshold`, `settlement_release_rule`; chặn `RECEIPT_ONLY_INSUFFICIENT` khi thiếu chứng từ ngân hàng. |
| **Test đang bảo vệ** | `src/server/workflow.test.ts` (AT-04 ACC bị chặn tải deliverable kỹ thuật và chỉ xem/tải `financial_voucher`; CS bị chặn gọi `/reconcile`; ACC đối soát với bank ref hợp lệ mở khóa funding gate; receipt-only bị 422 `RECEIPT_ONLY_INSUFFICIENT`; refund vượt số dư bị 409; settlement gate AT-11); `src/server/contracts.test.ts`. |

---

### 2.3. Vai trò Chăm sóc khách hàng (`CS` – Customer Care)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Tiếp nhận yêu cầu dịch vụ (`claim`), xác minh hồ sơ (`verify`: gửi `KT` đánh giá `SEND_TO_ASSESSMENT`, yêu cầu bổ sung `NEEDS_INFO` [*đang có bug UI payload*], hoặc từ chối `REJECT`).<br>- Lập báo giá (`create` từ `TechnicalAssessment` `FEASIBLE`), gửi báo giá cho `KH` (`send`, bị chặn nếu chiết khấu vượt ngưỡng policy `discount_refund_threshold` mà chưa có `exception_approval` từ `AD`), đề xuất ngoại lệ (`POST /api/exceptions`).<br>- Xem đơn hàng (`Orders`), giao dịch thanh toán (`Payments`), dự án (`Projects`), đề xuất Change Request (`change_request:create`), thực hiện đóng dự án & đơn hàng sau khi đã `HANDED_OVER` (`POST /api/projects/:projectId/close`).<br>- Quản lý CRM Support Tickets (`tickets`: xem toàn bộ, phản hồi công khai + ghi chú nội bộ) và chuyển đổi Contact Form (`contact-tickets/:ticketCode/convert` -> Support Ticket).<br>- Tải lên tài liệu đầu vào thay khách (`customer_input`), xem metadata nếu có grant (`document:view_metadata`). |
| **API đang sử dụng** | `GET /api/requests`, `GET /api/requests/:requestId`, `POST /api/requests/:requestId/claim`, `POST /api/requests/:requestId/verify`, `GET/POST /api/quotes`, `POST /api/quotes/:quoteId/send`, `GET/POST /api/exceptions`, `GET /api/orders`, `GET /api/payments`, `GET /api/projects`, `GET /api/projects/:projectId`, `POST /api/projects/:projectId/changes`, `POST /api/projects/:projectId/close`, `GET/POST /api/tickets`, `GET /api/tickets/:ticketId`, `POST /api/tickets/:ticketId/messages`, `PATCH /api/tickets/:ticketId/status`, `GET /api/contact-tickets`, `POST /api/contact-tickets/:ticketCode/convert`, `POST /api/documents/upload-init`, `GET /api/dashboard/summary`, `GET /api/notifications`. |
| **Collection MongoDB liên quan** | `service_requests`, `technical_assessments`, `quotes`, `exception_approvals`, `orders`, `payments`, `projects`, `milestones`, `change_requests`, `support_tickets`, `ticket_messages`, `contact_tickets`, `documents`, `document_versions`, `audit_logs`, `outbox_events`, `notifications`. |
| **Middleware phân quyền** | `requireSession` + `enforcePermission`: `service_request:claim/verify/reject` (khóa `csAssigneeId` sau khi claim, CS khác không được verify đè), `assessment:assign`, `quote:create/send`, `project:close`, `ticket:read/reply_public/reply_internal`, bị chặn gọi `payment:verify_manual` (`403`). |
| **Trạng thái nghiệp vụ** | `service_request`: `SUBMITTED -> UNDER_REVIEW -> NEEDS_INFO | ASSESSMENT_PENDING | REJECTED`; `quote`: `DRAFT -> SENT`; `project`: `HANDED_OVER -> CLOSED` (đồng thời đóng `order -> CLOSED`); `support_ticket`: `OPEN -> IN_PROGRESS -> WAITING_CUSTOMER -> RESOLVED -> CLOSED`. |
| **Các chức năng phụ thuộc** | Bắt buộc có `TechnicalAssessment` `FEASIBLE` trước khi lập `quote`; kiểm tra policy `discount_refund_threshold` trước khi gửi `quote`; kiểm tra `project.status === 'HANDED_OVER'` và `order.status === 'FULFILLED'` trước khi `close`. |
| **Test đang bảo vệ** | `src/server/workflow.test.ts` (claim nguyên tử chặn double-claim 409; discount vượt ngưỡng bị chặn nếu chưa có AD exception; CS bị chặn đối soát tài chính; CS đóng dự án dual-gate AT-11; CS xem `internal` note còn `KH` bị lọc ẩn; convert contact ticket). |

---

### 2.4. Vai trò Kỹ thuật (`KT` – Engineering / Technical)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Đánh giá khả thi kỹ thuật (`assessments`) cho các `service_request` được CS phân công (`engineerId === actor.userId`), đề xuất phạm vi, ước lượng giờ công, rủi ro và milestone dự kiến.<br>- Xem danh sách và chi tiết **chỉ các dự án mình là thành viên active** (`project_members`).<br>- Tạo & cập nhật trạng thái Kanban `tasks` (`TODO -> IN_PROGRESS -> BLOCKED -> DONE`), ghi nhận `qa_checks` (`PASSED/FAILED`), nộp sản phẩm bàn giao vào `milestones/:milestoneId/submit` (yêu cầu tài liệu `deliverable` có `scanStatus === 'SAFE'` + SHA-256).<br>- Đề xuất `change_requests` cho dự án thuộc phạm vi, ghi nhận bàn giao cuối `handover` (AT-11: chỉ được phép khi `project.status === 'ACCEPTED'` và `order.status === 'FULFILLED'` nếu policy yêu cầu).<br>- Quản lý kho tài liệu kỹ thuật/bàn giao (`DocumentVaultPanel`): upload tài liệu, cấp/thu hồi `document_access_grants` có `expiresAt`, tải tài liệu trong phạm vi.<br>- Tham gia trả lời ticket hỗ trợ gắn với dự án (`ticket:read/reply_public/reply_internal`, *UI chưa bật tab `tickets` riêng cho `KT`*). |
| **API đang sử dụng** | `GET /api/requests` (lọc theo assessment được giao), `GET /api/requests/:requestId`, `POST /api/requests/:requestId/assessments`, `GET /api/projects`, `GET /api/projects/:projectId`, `POST /api/projects/:projectId/tasks`, `PATCH /api/tasks/:taskId`, `POST /api/projects/:projectId/qa-checks`, `POST /api/milestones/:milestoneId/submit`, `POST /api/projects/:projectId/changes`, `POST /api/projects/:projectId/handover`, `GET /api/documents`, `POST /api/documents/upload-init`, `POST /api/documents/:versionId/upload-content`, `POST /api/documents/:versionId/grants`, `POST /api/documents/grants/:grantId/revoke`, `GET /api/documents/:versionId/download`, `POST /api/exceptions`, `GET /api/dashboard/summary`, `GET /api/notifications`. |
| **Collection MongoDB liên quan** | `technical_assessments`, `service_requests` (read scoped), `projects`, `project_members`, `milestones`, `tasks`, `qa_checks`, `deliverables`, `change_requests`, `handover_records`, `documents`, `document_versions`, `document_access_grants`, `document_download_events`, `audit_logs`, `outbox_events`, `notifications`. |
| **Middleware phân quyền** | `requireSession` + `enforcePermission`: `assessment:evaluate` (chỉ KT được chỉ định), `project:read`/`project:work`/`milestone:submit`/`project:handover`/`document:grant_manage` kiểm tra `project_members` (`active: true`) từ DB (AT-08: KT ngoài dự án bị 403 ngay cả trên `PATCH /api/tasks/:taskId`). |
| **Trạng thái nghiệp vụ** | `technical_assessment`: `ASSIGNED | IN_PROGRESS -> FEASIBLE | NOT_FEASIBLE`; `task`: `TODO <-> IN_PROGRESS <-> BLOCKED / DONE`; `milestone`: `NOT_STARTED -> IN_PROGRESS -> SUBMITTED` (hoặc từ `REWORK_REQUIRED -> SUBMITTED`); `project`: `ASSIGNED -> IN_PROGRESS -> REVIEW -> HANDED_OVER`. |
| **Các chức năng phụ thuộc** | Nộp milestone yêu cầu `document_version` đã upload binary, `scanStatus === 'SAFE'`, có `checksumSha256`. Handover phụ thuộc `acceptance` tất cả milestone của `KH` và `settlement` của `ACC`. |
| **Test đang bảo vệ** | `src/server/workflow.test.ts` (KT ngoài dự án bị chặn `403` trên project & task AT-08; KT tạo task, QA, submit deliverable `SAFE`; handover bị chặn `409 SETTLEMENT_GATE_UNMET` nếu ACC chưa settlement AT-11). |

---

### 2.5. Vai trò Nhân sự (`HR` – Human Resources)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Tạo và xem yêu cầu tuyển dụng (`recruitment_requisitions`).<br>- Tạo và chuyển trạng thái tin tuyển dụng (`job_posts`: `DRAFT -> PENDING_APPROVAL`, tạm dừng/đóng sau khi `AD` publish).<br>- Quản lý hồ sơ ứng viên (`applications` từ `/api/careers/apply` hoặc tạo nội bộ), chuyển vòng (`RECEIVED -> SCREENING -> INTERVIEW -> OFFERED -> HIRED | REJECTED | WITHDRAWN`).<br>- Đặt lịch phỏng vấn (`interviews` kèm kiểm tra xung đột giờ của người phỏng vấn) và chấm điểm đánh giá (`evaluations`).<br>- Phát hành & ghi nhận phản hồi thư mời nhận việc (`offers`).<br>- Đề xuất cấp tài khoản nhân viên mới cho ứng viên đã `HIRED` (`onboarding_approvals`: gửi thông tin họ tên, vai trò, email đề xuất lên `AD + MFA` duyệt — **không tự tạo được tài khoản staff** AT-12).<br>- **Biên giới cô lập (HR Boundary AT-05):** Bị chặn 100% truy cập vào requests, quotes, orders, payments, projects, documents, support tickets của khách hàng. |
| **API đang sử dụng** | `GET/POST /api/hr/requisitions`, `GET/POST /api/hr/job-posts`, `POST /api/hr/job-posts/:jobId/transition`, `GET/POST /api/hr/applications`, `POST /api/hr/applications/:applicationId/transition`, `GET/POST /api/hr/interviews`, `POST /api/hr/applications/:applicationId/evaluations`, `GET/POST /api/hr/offers`, `POST /api/hr/offers/:offerId/decision`, `GET/POST /api/hr/onboarding-approvals`, `GET /api/dashboard/summary`, `GET /api/notifications`, `PATCH /api/notifications/:notificationId/read`. |
| **Collection MongoDB liên quan** | `recruitment_requisitions`, `job_posts`, `applications`, `interviews`, `evaluations`, `offers`, `onboarding_approvals`, `audit_logs`, `outbox_events`, `notifications`. |
| **Middleware phân quyền** | `requireSession` + `enforcePermission`: `hr:manage` (`HR/AD`). Mọi action ngoài `hr:*` bị chặn ngay đầu `authorizeAction` (`permissions.ts` lines 114-120) và tại đầu các route (`/requests`, `/orders`, `/payments`, `/projects`, `/documents`, `/tickets`) với `403 FORBIDDEN_HR_BOUNDARY`. |
| **Trạng thái nghiệp vụ** | `job_post`: `DRAFT -> PENDING_APPROVAL -> PUBLISHED -> PAUSED -> CLOSED`; `application`: `RECEIVED -> SCREENING -> INTERVIEW -> OFFERED -> HIRED` (hoặc `REJECTED`/`WITHDRAWN`); `onboarding_approval`: `PENDING` (chờ `AD` duyệt). |
| **Các chức năng phụ thuộc** | Đăng tin công khai cần `AD` chuyển từ `PENDING_APPROVAL -> PUBLISHED`; `onboarding` chỉ đề xuất khi ứng viên đạt `HIRED` (hoặc nhập tên/role/email hợp lệ) và cần `AD + MFA` phê duyệt để tạo `staff_accounts`. |
| **Test đang bảo vệ** | `src/server/workflow.test.ts` (AT-05 HR bị chặn `403 FORBIDDEN_HR_BOUNDARY` ở mọi endpoint nghiệp vụ khách hàng/tài chính/tài liệu; AT-12 HR đề xuất onboarding thành công nhưng không tự cấp tài khoản được, sau khi AD duyệt thì tài khoản mới có 0 quyền dự án; kiểm tra trùng lịch phỏng vấn 409). |

---

### 2.6. Vai trò Khách hàng (`KH` – Customer)

| Hạng mục | Chi tiết kiểm kê thực tế |
| :--- | :--- |
| **Chức năng đang có** | - Đăng nhập / Đăng ký qua Google OAuth (Firebase ID token) hoặc GitHub OAuth — luôn ép role `KH`, cô lập email trùng với nhân sự (`STAFF_ACCOUNT_COLLISION` / tách biệt `accountType: 'customer'`).<br>- Xem danh mục 3 nhóm dịch vụ (`service_catalog`).<br>- Tạo bản nháp yêu cầu dịch vụ (`requests`), chỉnh sửa khi ở `DRAFT` hoặc `NEEDS_INFO`, gửi yêu cầu (`submit`, kiểm tra đủ trường + đồng ý điều khoản `acceptedTerms`).<br>- Xem báo giá (`quotes`), chấp thuận (`accept` idempotent -> khóa snapshot điều khoản và tạo 1 `order` duy nhất AT-02) hoặc từ chối (`reject`).<br>- Xem đơn hàng (`orders`), khởi tạo ý định thanh toán (`payment-intents` với `manual_bank`, `stripe`, `momo`, `sandbox`), theo dõi tiến độ đặt cọc/tất toán (`payments`).<br>- Theo dõi dự án (`projects` của riêng mình), kiểm tra milestone, phê duyệt nghiệm thu (`APPROVE`) hoặc yêu cầu làm lại (`REWORK` bắt buộc nhập lý do >= 5 ký tự, AT-09), đồng duyệt `change_requests`.<br>- Tải lên tài liệu đầu vào (`customer_input`), tải về tài liệu bàn giao khi được cấp grant còn hiệu lực và `scanStatus === 'SAFE'` (AT-01, AT-10).<br>- Tạo & trao đổi trên `support_tickets` (chỉ thấy `visibility === 'public'`, ghi chú `internal` bị ẩn hoàn toàn). |
| **API đang sử dụng** | `POST /api/auth/session`, `GET /api/auth/github/url`, `POST /api/auth/github/exchange`, `GET /api/catalog/services`, `GET/POST /api/requests`, `GET/PATCH /api/requests/:requestId`, `POST /api/requests/:requestId/submit`, `GET /api/quotes`, `POST /api/quotes/:quoteId/accept`, `POST /api/quotes/:quoteId/reject`, `GET /api/orders`, `POST /api/orders/:orderId/payment-intents`, `GET /api/payments`, `GET /api/projects`, `GET /api/projects/:projectId`, `POST /api/milestones/:milestoneId/decision`, `POST /api/projects/:projectId/changes`, `POST /api/changes/:changeId/approve`, `GET /api/documents`, `POST /api/documents/upload-init`, `POST /api/documents/:versionId/upload-content`, `GET /api/documents/:versionId/download`, `GET/POST /api/tickets`, `GET /api/tickets/:ticketId`, `POST /api/tickets/:ticketId/messages`, `GET /api/dashboard/summary`, `GET /api/notifications`, `PATCH /api/notifications/:notificationId/read`. |
| **Collection MongoDB liên quan** | `users`, `oauth_states`, `oauth_exchange_codes`, `service_requests`, `quotes`, `orders`, `payment_intents`, `payments`, `projects`, `milestones`, `acceptances`, `change_requests`, `documents`, `document_versions`, `document_access_grants` (đọc kiểm tra), `document_download_events`, `support_tickets`, `ticket_messages`, `notifications`. |
| **Middleware phân quyền** | `requireSession` + `enforcePermission`: Kiểm tra sở hữu `ctx.customerId === actor.userId` (IDOR protection — KH không xem/sửa được request/order/project/document/ticket của KH khác). Bị chặn hoàn toàn khỏi `/api/ledger`, `/api/payments/:id/reconcile`, `/api/admin/*`, `/api/hr/*`, `/api/documents/:id/grants`. |
| **Trạng thái nghiệp vụ** | `service_request`: `DRAFT -> SUBMITTED` (hoặc `NEEDS_INFO -> SUBMITTED`); `quote`: `SENT -> ACCEPTED | REJECTED`; `order`: `AWAITING_PAYMENT -> FUNDED -> ... -> CLOSED`; `milestone`: `SUBMITTED -> APPROVED | REWORK_REQUIRED`. |
| **Các chức năng phụ thuộc** | `Idempotency-Key` trên `quotes/:quoteId/accept` (tránh nhân đôi order AT-02); Firebase Admin (`verifyIdToken`) hoặc GitHub OAuth credentials; `document_security_policy` & `academic_integrity_and_ip_terms`. |
| **Test đang bảo vệ** | `server.test.ts` (Google session, GitHub OAuth, email collision isolation, `KH` luôn là role mặc định, chặn leo thang quyền); `src/server/workflow.test.ts` (KH IDOR isolation, AT-01/AT-10 document scan & grant expiry/revoke, AT-02 idempotent quote accept, AT-09 milestone rework reason + project -> REWORK, internal ticket messages hidden from KH); `mobile/test/kh_contract_test.dart` (chưa chạy được do thiếu Dart SDK). |

---

## 3. Danh sách API và module trọng yếu

### 3.1. Danh sách toàn bộ API Routes (Kiểm kê trực tiếp từ `server.ts` và `src/server/routes/*.ts`)

#### A. Nhóm Health, Auth, MFA & Admin trong `server.ts`

| Method & Path | Quyền yêu cầu | Trạng thái triển khai | Ghi chú |
| :--- | :--- | :--- | :--- |
| `GET /api/db/health` | Public | **Đã triển khai thực** | Kiểm tra kết nối MongoDB (sanitized, không lộ URI). |
| `GET /api/admin/db-diagnostics` | `AD` + MFA | **Đã triển khai thực** | Đếm bản ghi, tình trạng index, migration status. |
| `GET /api/auth/admin-bootstrap-status` | Public | **Đã triển khai thực** | Kiểm tra đã có Admin hay chưa, env bootstrap/passcode. |
| `POST /api/auth/admin-claim` | Bootstrap Secret | **Đã triển khai thực** | Claim `AD` đầu tiên, dùng mutex + `system_locks`. |
| `POST /api/auth/admin-recovery` | Recovery Secret | **Đã triển khai thực** | Chỉ chạy khi số `AD` active == 0. |
| `POST /api/auth/staff-login` | Public (Rate-limited) | **Đã triển khai thực** | Kiểm tra lockout, PBKDF2, kích hoạt MFA challenge nếu enrolled. |
| `GET /api/auth/mfa/status` | Staff Session | **Đã triển khai thực** | Trạng thái TOTP MFA + số mã khôi phục còn lại. |
| `POST /api/auth/mfa/enroll` | Staff Session | **Đã triển khai thực** | Sinh TOTP secret mã hóa AES-256-GCM + `otpauthUri`. |
| `POST /api/auth/mfa/verify-enroll` | Staff Session | **Đã triển khai thực** | Xác thực mã 6 số, phát hành 8 mã khôi phục 1 lần. |
| `POST /api/auth/mfa/challenge` | `mfaChallengeToken` | **Đã triển khai thực** | Xác minh TOTP hoặc recovery code, cấp session verified. |
| `GET /api/auth/me` | Any Session | **Đã triển khai thực** | Kiểm tra `revoked_sessions` & `tokenVersion`. |
| `POST /api/auth/logout` | Optional Session | **Đã triển khai thực** | Đưa `jti` vào `revoked_sessions`, xóa cookie. |
| `POST /api/auth/change-password` | Staff Session | **Đã triển khai thực** | Nhân sự tự đổi mật khẩu cấp DOB 8 số sang mật khẩu mạnh. |
| `GET /api/admin/staff-accounts` | `AD` + MFA | **Đã triển khai thực** | Liệt kê nhân sự (không trả hash/salt). |
| `POST /api/admin/staff-accounts` | `AD` + MFA | **Đã triển khai thực** | Tạo nhân sự, bắt buộc mật khẩu == 8 số `ddmmyyyy` của `birthDate`. |
| `PATCH /api/admin/staff-accounts/:email` | `AD` + MFA | **Đã triển khai thực** | Cập nhật role/status/tên/mật khẩu DOB; khóa vô hiệu hóa AD cuối cùng. |
| `POST /api/admin/staff-accounts/:email/mfa-reset` | `AD` + MFA | **Đã triển khai thực** | Reset MFA và tăng `tokenVersion` thu hồi token cũ. |
| `POST /api/auth/session` | Public (Rate-limited) | **Đã triển khai thực** | Đổi Firebase Google ID token -> Session `KH`. Chặn `provider !== 'google'`. |
| `GET /api/auth/github/url`, `GET /auth/callback`, `POST /api/auth/github/exchange` | Public | **Đã triển khai thực** | Luồng GitHub OAuth cho `KH` dùng `oauth_states` & `oauth_exchange_codes` TTL. |
| `GET /api/dashboard/state`, `POST /api/users/records`, `PATCH /api/users/records/:recordId`, `PUT /api/users/settings`, `PATCH /api/users/notifications/read`, `PUT /api/users/schedule/:slotId`, `GET /api/users/profile` | Any Session | **Legacy / Phụ trợ** | Phục vụ `user_settings`, bảng ghi cũ `role_records`, `schedule_states`. Cùng tồn tại với hệ workflow chuẩn. |
| `POST /api/ai/preview`, `POST /api/workspaces`, `POST /api/contact` | Public (Rate-limited) | **Đã triển khai thực** | `ai/preview` gọi Gemini hoặc `demo_preview`; `contact` lưu `contact_tickets` (`emailSent: false` - chưa gửi email thật). |

#### B. Router Nghiệp vụ (`src/server/routes/*.ts` mount dưới `/api`)

| File Router | Endpoints | Trạng thái triển khai |
| :--- | :--- | :--- |
| **`intakeOrderRoutes.ts`** | `GET/POST /catalog/services`; `GET /policies`, `PUT /policies/:policyKey`, `POST /policies/seed-demo`; `GET /requests`, `GET /requests/:requestId`, `POST /requests`, `PATCH /requests/:requestId`, `POST /requests/:requestId/submit`, `POST /requests/:requestId/claim`, `POST /requests/:requestId/verify`, `POST /requests/:requestId/assessments`; `GET/POST /quotes`, `POST /quotes/:quoteId/send`, `POST /quotes/:quoteId/accept`, `POST /quotes/:quoteId/reject`; `GET/POST /exceptions`, `POST /exceptions/:approvalId/decide`. | **Đã triển khai thực** *(Ghi chú: `verify` `NEEDS_INFO` nhận `note`, nhưng UI `IntakeOrderPanel.tsx` đang gửi `question` — lỗi tồn đọng)*. |
| **`financeProjectRoutes.ts`** | `GET /orders`, `POST /orders/:orderId/payment-intents`; `GET /payments`, `GET /ledger`, `POST /payments/webhook/:provider`, `POST /payments/:paymentId/reconcile`, `POST /refunds`; `GET/POST /projects`, `GET /projects/:projectId`, `POST /projects/:projectId/tasks`, `PATCH /tasks/:taskId`, `POST /projects/:projectId/qa-checks`, `POST /milestones/:milestoneId/submit`, `POST /milestones/:milestoneId/decision`, `POST /projects/:projectId/changes`, `POST /changes/:changeId/approve`, `POST /projects/:projectId/settlement`, `POST /projects/:projectId/handover`, `POST /projects/:projectId/close`. | **Đã triển khai thực** *(Ghi chú: `GET /ledger` mới thêm ở lượt trước chưa có trong `docs/openapi.yaml`; thanh toán online chưa gọi SDK cổng thật mà nhận webhook/intent)*. |
| **`documentRoutes.ts`** | `POST /documents/upload-init`, `POST /documents/:versionId/upload-content`, `POST /documents/:versionId/scan-result`, `GET /documents`, `POST /documents/:versionId/grants`, `POST /documents/grants/:grantId/revoke`, `GET /documents/:versionId/download`. | **Đã triển khai thực** với `local_private_disk`; backend **`object_store` mới chỉ có interface**; AV scanner phụ thuộc callback ngoài. |
| **`hrCrmRoutes.ts`** | `GET/POST /tickets`, `GET /tickets/:ticketId`, `POST /tickets/:ticketId/messages`, `PATCH /tickets/:ticketId/status`, `GET /contact-tickets`, `POST /contact-tickets/:ticketCode/convert`; `GET /notifications`, `PATCH /notifications/:notificationId/read`; `GET /dashboard/summary`; `GET /admin/audit-logs`, `GET /admin/policy-decisions`; `GET/POST /hr/requisitions`, `POST /hr/requisitions/:requisitionId/approve`; `GET/POST /hr/job-posts`, `POST /hr/job-posts/:jobId/transition`; `POST /careers/apply`, `GET/POST /hr/applications`, `POST /hr/applications/:applicationId/transition`; `GET/POST /hr/interviews`, `POST /hr/applications/:applicationId/evaluations`; `GET/POST /hr/offers`, `POST /hr/offers/:offerId/decision`; `GET/POST /hr/onboarding-approvals`, `POST /hr/onboarding-approvals/:approvalId/decide`. | **Đã triển khai thực** *(Ghi chú: `GET /dashboard/summary` cho `AD` đang lọc sai một số enum trạng thái trong `adminOverview.pipeline` và `finance` — xem Mục 5)*. |

### 3.2. Phân loại Module Trọng yếu (Thực tế vs Interface/Doc-only vs Chưa hoàn thiện)

- **Đã triển khai thực & kiểm chứng qua test:**
  - `server.ts`, `src/server/{permissions,stateMachines,policies,idempotency,mfa,dbSchema,staffPasswordRule,legacyMigration,workflowShared}.ts`, `src/server/routes/*.ts`.
  - Frontend: `RoleDashboardShell.tsx`, `AdminOverviewPanel.tsx`, `AdminGovernancePanel.tsx`, `AdminPoliciesCatalogPanel.tsx`, `AdminProvisioningPanel.tsx`, `IntakeOrderPanel.tsx`, `FinanceLedgerPanel.tsx`, `DeliveryProjectPanel.tsx`, `DocumentVaultPanel.tsx`, `SupportTicketsPanel.tsx`, `HrRecruitmentPanel.tsx`, `src/services/{userStorageService,workflowService}.ts`, `src/utils/{adminOverviewHelpers,adminPoliciesHelpers,staffProvisioning,i18n,storageRouting,heroData}.ts`.
- **Mới chỉ có Interface hoặc Tài liệu (Chưa triển khai runtime):**
  - `DocumentBinaryStore` backend `'object_store'` (khai báo type tại `workflowShared.ts`; `docs/architecture.md` mô tả lưu trữ object storage riêng tư; code chỉ mới có `LocalPrivateDiskDocumentStore`).
  - **MongoDB Multi-Document ACID Transactions:** `docs/data-model.md` mô tả dùng `withTransaction` / Replica Set session; code hoàn toàn chưa dùng `startSession`/`withTransaction`.
  - **Outbox Worker / Email & Push Dispatcher:** `outbox_events` có schema + index + lệnh enqueue, chưa có tiến trình background xử lý gửi sự kiện (`PENDING` nằm chờ vĩnh viễn) và `POST /api/contact` ghi rõ `emailSent: false`.
  - **Antivirus Engine nội bộ:** Chưa có trình quét ClamAV/VirusTotal tích hợp sẵn; production cần webhook ngoài gọi `/scan-result` kèm `DOCUMENT_SCANNER_SECRET`.
- **Chưa hoàn thiện / Còn pha trộn cũ-mới:**
  - **`mobile/`:** Chỉ là Dart client SDK (`astraai_mobile`), chưa có ứng dụng Flutter hoàn chỉnh và tồn tại sai lệch contract API với `server.ts`.
  - **`DashboardOverview.tsx` (ngoài `AD`):** Biểu đồ hiệu suất, donut rings, danh bạ liên kết, lịch làm việc ngày vẫn dùng dữ liệu mẫu từ `src/utils/dashboardData.ts` (có gắn nhãn Demo Preview).
  - **`RoleModuleView.tsx` & `role_records`:** Giữ bảng CRUD legacy song song với workflow chuẩn.
  - **`src/services/firebaseClient.ts`:** Giữ các hàm Firestore đã đánh dấu `@deprecated`.

---

## 4. Kết quả kiểm thử ban đầu

Tất cả các lệnh kiểm tra dưới đây được chạy trực tiếp tại `/app/applet` trên hiện trạng đóng băng:

| Lệnh kiểm tra | Trạng thái & Exit Code | Kết quả đo đạc thực tế | Phân loại môi trường / Mock vs Thật |
| :--- | :--- | :--- | :--- |
| `npm test` (`tsx --test src/utils/*.test.ts src/server/*.test.ts firestore.rules.test.ts server.test.ts`) | **THẤT BẠI (Exit Code `1`)** | **74 tests tổng cộng: 73 Passed, 1 FAILED, 0 Skipped, 0 Cancelled, 0 Todo.** (Thời gian ~23.6s–34.9s). | Toàn bộ chạy bằng **In-memory Mock DB** (`createMockDb`, `createWorkflowMockDb`) + HTTP server cục bộ `127.0.0.1:0` + file tạm `os.tmpdir()`. **0 test chạy trên MongoDB thật.** |
| `npm run lint` (`tsc --noEmit`) | **ĐẠT (Exit Code `0`)** | Không có lỗi biên dịch TypeScript toàn project. | Lưu ý `tsconfig.json` (client) **không bật `"strict": true`**. |
| `npm run build:server` (`tsc --noEmit -p tsconfig.server.json && esbuild ...`) | **ĐẠT (Exit Code `0`)** | Strict typecheck backend (`strict: true`) đạt; bundle `dist-server/server.mjs` `395.5kb` (64ms). | Kiểm tra kiểu nghiêm ngặt cho `server.ts` và `src/server/**/*.ts`. |
| `npm run lint:rules` (`eslint firestore.rules`) | **ĐẠT (Exit Code `0`)** | 0 lỗi, 0 cảnh báo từ `@firebase/eslint-plugin-security-rules`. | Kiểm tra tĩnh cú pháp/bảo mật `firestore.rules`. |
| `npm run build` (`vite build && npm run build:server`) | **ĐẠT (Exit Code `0`)** | 1.719 modules transformed (4.89s). Bundle chính `dist/assets/index-*.js` (`1,239.28 kB`), `RoleDashboardShell-*.js` (`488.64 kB`). Server bundle `395.5kb`. | Có cảnh báo Vite chunk > `500 kB` và cảnh báo `__dirname` trong `vite.config.ts`. |
| Mobile Dart tests (`mobile/test/kh_contract_test.dart`) | **KHÔNG THỂ CHẠY (Blocked)** | 4 unit test trong `kh_contract_test.dart` chưa được thực thi. | Bị chặn do thiếu binary `dart` và `flutter` (`NOT_FOUND`). File này cũng chỉ dùng `MockClient`. |
| Firebase Emulator Rules test | **KHÔNG THỂ CHẠY (Blocked)** | `firestore.rules.test.ts` chỉ kiểm tra tĩnh bằng regex (1 test). | Bị chặn chạy emulator thật do thiếu `java` (`NOT_FOUND`) và `@firebase/rules-unit-testing`. |

### Phân bổ 13 file test trong `npm test` (74 top-level tests)

| File test | Số test top-level | Cơ chế Mock / Thật | Kết quả |
| :--- | :---: | :--- | :--- |
| `server.test.ts` | 16 | Express HTTP thật trên `127.0.0.1:0` + `createMockDb` / `Proxy` (Test #15 test thuần `resolveMongoConnectionConfig`). | **15 Passed, 1 FAILED** (Test #7 tại `server.test.ts:677:12`) |
| `src/server/workflow.test.ts` | 1 *(chứa nhiều subtest `await t.test(...)` bên trong)* | Express HTTP thật trên `127.0.0.1:0` + `createWorkflowMockDb` + thư mục tạm `os.tmpdir()`. | **1 Passed** |
| `src/server/contracts.test.ts` | 8 | Unit test thuần cho state machine, permissions, ledger invariants, idempotency mock. | **8 Passed** |
| `src/server/mfa.test.ts` | 3 | Unit test thuần TOTP RFC 6238, AES-256-GCM, recovery codes. | **3 Passed** |
| `firestore.rules.test.ts` | 1 | Đọc tĩnh nội dung `firestore.rules` (không dùng Firebase Emulator). | **1 Passed** |
| `src/utils/heroData.test.ts` | 14 | Unit test thuần dữ liệu vai trò, auth helpers. | **14 Passed** |
| `src/utils/staffProvisioning.test.ts` | 7 | Unit test thuần kiểm tra mật khẩu cấp 8 số DOB & self-change password. | **7 Passed** |
| `src/utils/dashboardLocale.test.ts` | 5 | Unit test thuần bản địa hóa VN/ENG dashboard. | **5 Passed** |
| `src/utils/dashboardData.test.ts` | 4 | Unit test thuần cấu hình 6 vai trò & records. | **4 Passed** |
| `src/utils/i18n.test.ts` | 4 | Unit test thuần i18n helper. | **4 Passed** |
| `src/utils/adminOverviewHelpers.test.ts` | 4 | Unit test thuần tính toán model & filter cho Admin Overview. | **4 Passed** |
| `src/utils/adminPoliciesHelpers.test.ts` | 4 | Unit test thuần helper chính sách & danh mục dịch vụ. | **4 Passed** |
| `src/utils/storageRouting.test.ts` | 3 | Unit test thuần phân tuyến platform Web/Mobile. | **3 Passed** |

**Chi tiết Test #7 thất bại (`server.test.ts:677:12`):**
- Tên test: `"Unified persistence fail-closes 503 without DB, handles mid-session DB throws cleanly (500 + X-Request-Id), syncs across channels with DB, and checks AI preview & contact honeypot"`.
- Lỗi: `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: expected false, actual true` tại `assert.equal(aiDemoJson.configured, false)`.
- Nguyên nhân gốc: `noDbSrv` (`server.test.ts:599`) gọi `startTestServer({ dbOverride: null, ... })` nhưng không truyền `geminiApiKey: ''`. Khi môi trường AI Studio có biến môi trường `GEMINI_API_KEY`, server lấy `process.env.GEMINI_API_KEY`, gọi Gemini thật và trả `configured: true` thay vì `demo_preview`.

---

## 5. Những lỗi đã tồn tại trước khi cải thiện

Các lỗi và độ vênh (drift) dưới đây đã tồn tại sẵn trong mã nguồn trước khi tiến hành Giai đoạn 1 (đã đối chiếu trực tiếp từ code và kết quả chạy lệnh):

1. **Test suite baseline bị đỏ (`server.test.ts:677:12`):** `npm test` thoát mã `1` do Test #7 phụ thuộc ngầm vào việc `process.env.GEMINI_API_KEY` phải rỗng khi chạy test.
2. **Lỗi gãy luồng `NEEDS_INFO` trên UI (`src/components/dashboard/IntakeOrderPanel.tsx:603` vs `src/server/routes/intakeOrderRoutes.ts:869`):**
   - Giao diện CS bấm *"Trả về NEEDS_INFO"* gọi `verifyServiceRequest` với field `{ decision: 'NEEDS_INFO', question: ... }`.
   - Backend `POST /api/requests/:requestId/verify` chỉ đọc `body?.note` (`const note = typeof body?.note === 'string' ? body.note.trim() : '';`) và trả về lỗi `422 MISSING_INFO_NOTE`. Do đó thao tác `NEEDS_INFO` từ UI luôn thất bại.
3. **Sai lệch tên trạng thái trong `GET /api/dashboard/summary` cho `AD` (`src/server/routes/hrCrmRoutes.ts:1034, 1077, 1167-1190` vs `stateMachines.ts`):**
   - `adminOverview.pipeline.requests.assessing` lọc `status === 'ASSESSING'` (trong `ServiceRequestState` thực tế là `'ASSESSMENT_PENDING'`).
   - `adminOverview.pipeline.requests.quoted` lọc `['QUOTED', 'ACCEPTED', 'CONVERTED']` (không tồn tại trong `ServiceRequestState`; trạng thái sau đánh giá là `'ASSESSED'`).
   - `adminOverview.pipeline.projects.active` và `completed` lần lượt kiểm tra `'ACTIVE'` và `'COMPLETED'` (trong `ProjectState` thực tế là `'ASSIGNED' | 'PLANNED' | 'IN_PROGRESS' | 'REVIEW' | 'REWORK' | 'ON_HOLD'` và `'ACCEPTED' | 'HANDED_OVER' | 'CLOSED'`).
   - `adminOverview.finance.awaitingVerificationCount` lọc `status === 'AWAITING_VERIFICATION'` trong khi `PaymentState` dùng `'PENDING' | 'PROCESSING'`.
   - `adminOverview.finance.pendingRefundsCount` lọc `status` thuộc `['REQUESTED', 'APPROVED']`, trong khi `financeProjectRoutes.ts:640` ghi `status: 'EXECUTED'` (và KPI của `ACC` lại lọc `['PENDING', 'REFUND_PENDING']`).
4. **Lỗi hợp đồng API của Mobile Dart SDK (`mobile/lib/src/kh_portal_service.dart` & `mobile/lib/src/models.dart` vs `server.ts`):**
   - `KhPortalService.exchangeGoogleIdToken` gửi `{ idToken, clientPlatform: 'mobile' }` nhưng không gửi `'provider': 'google'` và dùng sai tên field `clientPlatform` thay vì `platform`. Khi gọi `POST /api/auth/session` thật (`server.ts:3425-3439`), server sẽ từ chối `403 GOOGLE_PROVIDER_REQUIRED`.
   - `AuthSessionResponse.fromJson` đọc `json['sessionToken']` (`models.dart:65`) trong khi `server.ts` trả về `token`.
   - `NotificationItem.fromJson` đọc `json['read'] == true` (`models.dart:409`), trong khi backend `notifications` lưu `readAt: string | null`, khiến thông báo đã đọc trên mobile luôn hiển thị chưa đọc.
5. **Độ vênh tài liệu OpenAPI (`docs/openapi.yaml`):**
   - Thiếu các endpoint thực tế đang chạy: `GET /api/ledger`, `POST /api/documents/:versionId/scan-result`, và toàn bộ nhóm route quản trị/xác thực/legacy trong `server.ts` (`/api/auth/admin-bootstrap-status`, `/api/auth/admin-claim`, `/api/auth/admin-recovery`, `/api/auth/change-password`, `/api/auth/mfa/status`, `PATCH /api/admin/staff-accounts/:email`, `/api/admin/staff-accounts/:email/mfa-reset`, `/api/admin/db-diagnostics`, `/api/dashboard/state`, `/api/users/*`, `/api/auth/github/*`, `/api/ai/preview`, `/api/workspaces`, `/api/contact`).
6. **Dữ liệu mẫu (Mock) và Legacy song song trong Dashboard:**
   - `DashboardOverview.tsx` (áp dụng cho 5 vai trò `ACC`, `CS`, `KT`, `HR`, `KH`) vẫn render biểu đồ, donut rings, danh bạ và lịch trình từ mock tĩnh trong `src/utils/dashboardData.ts` thay vì tổng hợp từ MongoDB.
   - `RoleModuleView.tsx` vẫn duy trì nhánh thao tác `role_records` song song với workflow chuẩn.
7. **Không nhất quán thương hiệu (Branding Split):**
   - Landing page & shell dashboard đã chuyển sang **L&P – Lucky & Power**, nhưng vẫn sót tên **AstraAI**, email `@astraai.io`, `@lsstudio.com`, package name `astraai`, `astraai_session`, `TOTP issuer: AstraAI` trong `RoleModuleView.tsx:397`, `dashboardData.ts`, `mfa.ts`, `server.ts`, `.env.example`, `package.json`, `docs/*`.
8. **Chênh lệch tài liệu `docs/test-report.md` & `docs/architecture.md`:**
   - `docs/test-report.md` ghi số liệu cũ ở thời điểm phát hành trước (không còn khớp tổng 74 test và lỗi Test #7 hiện tại). `docs/architecture.md` và `docs/data-model.md` mô tả `object_store` và MongoDB transaction như đã có, trong khi mã nguồn chưa cài đặt.

---

## 6. Những rủi ro cần xử lý

1. **Không có hệ thống quản lý phiên bản Git (`.git` chưa tồn tại):** Mọi thao tác chỉnh sửa ở Giai đoạn 1 chưa có khả năng rollback nhanh bằng Git commit/diff cho tới khi khởi tạo repo hoặc backup.
2. **Thiếu MongoDB Multi-Document Transaction:** Các luồng cập nhật nhiều collection liên tiếp (như `quote:accept` -> `orders`, `reconcile` -> `payments` + `ledger_entries` + `orders`, `milestone:decision` -> `acceptances` + `milestones` + `projects`, `refunds` -> `refunds` + `payments` + `ledger_entries` + `orders`) mới chỉ có guard tuần tự hoặc conditional `updateOne`, có nguy cơ lệch trạng thái cục bộ nếu DB rớt giữa chừng.
3. **`outbox_events` tích tụ không được tiêu thụ:** Mọi sự kiện đều được ghi vào `outbox_events` ở trạng thái `PENDING` nhưng không có worker xử lý/đánh dấu `PROCESSED`/`DEAD_LETTER`, khiến collection phình to và không gửi được thông báo ngoài kênh (email/webhook).
4. **Kiến trúc `server.ts` quá lớn (4.620 dòng):** Tập trung cả cấu hình hạ tầng, auth, rate limit, legacy CRUD và khởi tạo router khiến việc bảo trì, tách test và kiểm soát regression khó khăn.
5. **Lưu trữ nhị phân cục bộ (`local_private_disk`):** Không phù hợp khi triển khai nhiều replica / Cloud Run stateless nếu `DOCUMENT_STORAGE_DIR` nằm trên ephemeral filesystem; adapter `object_store` mới chỉ là interface.
6. **Frontend `tsconfig.json` tắt `strict: true`:** Có thể bỏ sót lỗi `null`/`undefined` ở tầng UI và service gọi API.
7. **Kích thước bundle frontend lớn (`dist/assets/index-*.js` ~1.24 MB):** Gây cảnh báo Vite > 500 kB, làm chậm thời gian tải đầu trang.
8. **Toàn bộ `npm test` chỉ kiểm thử trên Mock DB:** Chưa có bài test tự động xác thực truy vấn MongoDB Driver thực tế (`aggregate`, TTL index, partial index, duplicate key E11000 thật trên WiredTiger).

---

## 7. Những phần tuyệt đối không nên tự ý thay đổi

Các bất biến kiến trúc và bảo mật sau đây đang bảo vệ toàn vẹn dữ liệu và phân quyền; **không được phép làm suy yếu hoặc tự ý thay đổi** trong quá trình cải thiện trừ khi có yêu cầu nghiệp vụ tường minh từ chủ sở hữu:

1. **Tách biệt 6 vai trò cố định (`AD`, `ACC`, `CS`, `KT`, `HR`, `KH`):** Không mở rộng tự do tạo role động hoặc cho phép tự nâng quyền từ phía client.
2. **Cô lập tuyệt đối vai trò `HR` (`FORBIDDEN_HR_BOUNDARY`):** `HR` không bao giờ được truy cập yêu cầu dịch vụ, báo giá, đơn hàng, thanh toán, dự án, tài liệu khách hàng hay support ticket.
3. **Biên giới tài chính của `ACC` & chống gian lận biên lai:** Chỉ `ACC` được đối soát thủ công (`payment:verify_manual`), `CS` bị chặn vĩnh viễn; mọi đối soát bắt buộc có `providerTxnId` + `bankStatementRef` (tuyệt đối giữ quy tắc `RECEIPT_ONLY_INSUFFICIENT`).
4. **Tính bất biến của `ledger_entries`, `audit_logs`, `acceptedSnapshot`:** `ledger_entries` và `audit_logs` chỉ ghi thêm (append-only), không sửa/xóa; `quote` đã `ACCEPTED` không bao giờ bị ghi đè khi phát sinh `change_request` (AT-07).
5. **Cổng thanh toán trước khi mở dự án (AT-06):** Cấm `AD` tạo `project` nếu thiếu `quote: ACCEPTED` hoặc `order.fundingGateMet !== true`.
6. **Cổng nghiệm thu & tất toán kép khi bàn giao/đóng dự án (AT-11):** `KT` chỉ được `handover` khi mọi milestone bắt buộc đã được `KH` nghiệm thu (`project.status === 'ACCEPTED'`) và `ACC` đã xác nhận tất toán (`order.status === 'FULFILLED'` theo policy). `CS` chỉ được `close` sau khi `HANDED_OVER`.
7. **Quy tắc bảo mật `AD` & MFA:** Khóa không cho vô hiệu hóa/giáng cấp tài khoản `AD` active cuối cùng; giữ `requireStaffMfaVerified` trên các endpoint quản trị nhạy cảm; giữ cơ chế `tokenVersion` + `revoked_sessions` và chống tự duyệt ngoại lệ (`CONFLICT_OF_INTEREST`).
8. **Quy tắc onboarding & mật khẩu cấp 8 số theo ngày sinh (`staffPasswordRule.ts`):** Khi `AD` cấp tài khoản nhân viên mới (trực tiếp hoặc qua duyệt `onboarding_approval`), mật khẩu khởi tạo bắt buộc khớp đúng 8 chữ số `ddmmyyyy` của `birthDate`, sau đó nhân viên tự đổi mật khẩu mạnh qua `/api/auth/change-password`; tài khoản nhân sự tạo từ `HR` onboarding luôn khởi tạo với **0 quyền dự án** (AT-12).
9. **Cổng an toàn tài liệu (`documentRoutes.ts`):** Không cho phép tải file khi `scanStatus !== 'SAFE'`, thiếu grant còn hiệu lực, đã thu hồi hoặc hết hạn; giữ bảo vệ path traversal và header `X-Content-Type-Options: nosniff`.
10. **Cô lập danh tính khách hàng (`KH`):** Đăng nhập Google/GitHub luôn ép role `KH`, kiểm tra `emailVerified`, từ chối va chạm email với `staff_accounts`, không tin bất kỳ `role` hay `uid` nào gửi từ body client.
11. **An toàn hạ tầng HTTP & `firestore.rules`:** Giữ fail-closed `503 DB_UNAVAILABLE` khi mất MongoDB, origin/CSRF guard, `trustProxy` logic, rate limiter/login lockout và giới hạn quyền `firestore.rules`.

---

## 8. Danh sách chính sách nghiệp vụ còn chờ quyết định

| Hạng mục cần chốt | Hiện trạng trong code | Câu hỏi nghiệp vụ cần quyết định trước/trong Giai đoạn 1 |
| :--- | :--- | :--- |
| **8 nhóm Policy (`src/server/policies.ts`)** | Ở non-prod fallback về `DEMO_SEED_POLICIES` (đặt cọc 50%, giảm giá CS tối đa 5%, rework tối đa 2 vòng, file tối đa 10 MB, SLA 24h/48h). Ở `production` nếu chưa cấu hình trong DB sẽ chặn `409 POLICY_NOT_CONFIGURED`. | Giá trị chính thức áp dụng khi vận hành thực tế cho tỷ lệ đặt cọc tối thiểu, ngưỡng giảm giá CS, số vòng rework miễn phí và có cho phép review trước khi tất toán 100% hay không? |
| **Bắt buộc MFA cho Staff/Admin ở Production** | `REQUIRE_STAFF_MFA` mặc định là `false` trong `.env.example`; chỉ bắt buộc `mfaVerified` khi tài khoản đã enroll hoặc khi bật biến môi trường này. | Có bắt buộc 100% `AD` (và toàn bộ nhân sự) phải bật TOTP MFA ngay khi chạy production hay vẫn cho phép tùy chọn? |
| **Đích xử lý `outbox_events` & Email thực** | `outbox_events` đang chỉ lưu queue; `POST /api/contact` trả `emailSent: false`. | Hệ thống sẽ tích hợp nhà cung cấp gửi email/thông báo nào (SMTP/SendGrid/SES/FCM) cho worker tiêu thụ outbox, hay tạm thời chỉ giữ thông báo in-app? |
| **Dịch vụ quét virus & Lưu trữ Object Storage** | `documentRoutes.ts` dùng ổ đĩa cục bộ `storage/private-docs` và chờ webhook `/scan-result`. | Production dùng nhà cung cấp lưu trữ nào (S3/GCS/R2) để hiện thực adapter `object_store`, và dùng engine quét mã độc nào (ClamAV sidecar hay Cloud AV webhook)? |
| **Phạm vi ứng dụng Mobile (`mobile/`)** | Mới có Dart SDK cho `KH`, đang sai lệch nhẹ với `server.ts` và chưa có UI Flutter. | Có kế hoạch giữ/sửa contract Dart SDK này làm nền cho app mobile hay phát triển đầy đủ Flutter app? |
| **Thống nhất thương hiệu (`L&P` vs `AstraAI`)** | Landing dùng `L&P – Lucky & Power`, staff email `@lsstudio.com`, còn log/docs/TOTP issuer/tên gói là `AstraAI`. | Có chuẩn hóa đồng bộ toàn bộ mã nguồn, TOTP issuer, tên cookie/domain email về **L&P** (hay giữ tên nội bộ `AstraAI`)? |
| **Dọn dẹp `role_records` & `DashboardOverview` mẫu** | `role_records` và biểu đồ mẫu trong `DashboardOverview` vẫn tồn tại song song với dữ liệu workflow thật. | Có thay thế toàn bộ biểu đồ/lịch mẫu của 5 vai trò còn lại bằng số liệu MongoDB thật như `AD` và cho nghỉ hưu hẳn luồng `role_records` (sau khi chạy `legacyMigration.ts`)? |
| **Bật `strict: true` cho Frontend TypeScript** | `tsconfig.json` chưa bật `strict`, trong khi `tsconfig.server.json` đã bật `strict: true`. | Xác nhận kế hoạch bật `strict: true` dần ở Giai đoạn 1 để phát hiện lỗi null/type phía React. |

---

## 9. Các vấn đề môi trường và dependency

- **Runtime hiện có:**
  - `node`: `v22.23.5` (khớp `engines.node >= 22.12.0`).
  - `npm`: `10.9.9`.
  - Công cụ hệ thống có sẵn: `git` (`/usr/bin/git`), `tsx` (`/usr/local/bin/tsx`); `tsc`, `eslint`, `vite`, `esbuild` cài cục bộ trong `node_modules/.bin`.
- **Công cụ hệ thống đang THIẾU trong container hiện tại:**
  - `dart`: `NOT_FOUND` -> không thể chạy `dart test` cho `mobile/`.
  - `flutter`: `NOT_FOUND` -> không thể build/test Flutter mobile.
  - `java`: `NOT_FOUND` -> không thể chạy Firebase Firestore Emulator để kiểm thử động `firestore.rules`.
  - `mongod`: `NOT_FOUND` -> không có MongoDB cục bộ để chạy integration test với WiredTiger/Replica Set thật.
  - `.git`: chưa khởi tạo repository Git tại `/app/applet`.
- **Dependencies chính (`package.json`):**
  - Runtime: `react` `^19.0.1`, `react-dom` `^19.0.1`, `express` `^4.21.2`, `mongodb` `^7.9.1`, `firebase` `^13.4.0`, `firebase-admin` `^14.5.1`, `@google/genai` `^2.4.0`, `lucide-react` `^0.546.0`, `motion` `^12.23.24`, `dotenv` `^17.2.3`, `vite` `^8.3.0`, `@tailwindcss/vite` `^4.3.3`, `@vitejs/plugin-react` `^6.1.1`.
  - Dev / Quality: `typescript` `^5.9.3`, `tsx` `^4.21.0`, `esbuild` `^0.28.2`, `eslint` `^10.15.0`, `@firebase/eslint-plugin-security-rules` `^0.0.2`.
  - Mobile (`mobile/pubspec.yaml`): SDK Dart `>=3.3.0 <4.0.0`, `http` `^1.2.2`, dev `test` `^1.25.8` (chưa resolve được nếu không có Dart SDK).
- **Biến môi trường phụ thuộc (tham chiếu `.env.example`, không lưu giá trị bí mật):**
  - Bắt buộc cho vận hành thực: `MONGODB_URI`, `MONGODB_DB_NAME`, `SESSION_SECRET` (>= 32 ký tự ở prod), `MFA_ENCRYPTION_KEY` (>= 16 ký tự ở prod).
  - Xác thực & tích hợp: `GEMINI_API_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `APP_URL`, `ALLOWED_ORIGINS`, `TRUST_PROXY`.
  - Admin & Bảo mật tài liệu: `ADMIN_EMAIL`, `ADMIN_PASSCODE`, `ADMIN_BOOTSTRAP_SECRET`, `ADMIN_BOOTSTRAP_EXPIRES_AT`, `ADMIN_RECOVERY_SECRET`, `REQUIRE_STAFF_MFA`, `POLICY_MODE`, `DOCUMENT_STORAGE_DIR`, `DOCUMENT_SCANNER_SECRET`.
- **Lưu ý cảnh báo build hiện tại:**
  - `vite.config.ts` dùng `__dirname` trong môi trường ESM (khuyến nghị chuyển sang `import.meta.dirname` ở giai đoạn dọn kỹ thuật).
  - Chunk JS chính vượt `500 kB` (`1,239.28 kB`) do chưa tách code-splitting theo route/portal.
