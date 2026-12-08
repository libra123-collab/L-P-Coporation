# Tài liệu Di trú & Chuẩn hóa Dữ liệu MongoDB (`/docs/migration.md`)

## 1. Mục tiêu
Chuẩn hóa từ mô hình tài khoản/bản ghi tổng quát ban đầu sang mô hình nghiệp vụ liên thông trên **MongoDB** làm nguồn dữ liệu duy nhất cho cả Web và Mobile:
- Bỏ trạng thái `localStorage`/RAM làm nguồn sự thật; bỏ fallback bộ nhớ tạm cho danh tính và phiên (`fail-closed 503 DB_UNAVAILABLE`).
- Tách riêng `users` (tài khoản khách hàng `KH` đăng nhập Google/GitHub có `provider` + `providerUid`) và `staff_accounts` (tài khoản nghiệp vụ `AD`, `ACC`, `CS`, `KT`, `HR` do `AD` cấp phát).

## 2. Chỉ mục bắt buộc (`ensureMongoSchema` + `ensureWorkflowSchema`)
- `users`:
  - Unique index `{ email: 1 }`
  - Compound unique index `{ provider: 1, providerUid: 1 }`
- `staff_accounts`:
  - Unique index `{ email: 1 }`, unique index `{ code: 1 }`
  - Hỗ trợ chống trùng tên đăng nhập theo định dạng `<lastName><index>.<role>@lsstudio.com` (qua `buildConstrainedStaffEmail`).
- `policies`: Unique compound `{ policyKey: 1, version: 1 }`; non-production có `POST /api/policies/seed-demo` với cờ `isDemoSeed: true`, production yêu cầu `AD` cấu hình tường minh trước khi mở khóa workflow.
- Nghiệp vụ chính (`service_requests`, `technical_assessments`, `quotes`, `orders`, `payments`, `ledger_entries`, `projects`, `project_members`, `tasks`, `milestones`, `change_requests`, `documents`, `document_versions`, `document_access_grants`, `support_tickets`, `ticket_messages`, `notifications`, `audit_logs`, `outbox_events`, `idempotency_keys`): đều được index theo mã định danh chính, `customerId`/`projectId`, trạng thái và thời gian cập nhật.

## 3. Chiến lược nâng cấp không phá vỡ dữ liệu cũ
1. **Giữ tương thích ngược trường cũ**:
   - Đọc `paidVerifiedMinor ?? paidTotalMinor` trên `orders` và chuẩn hóa field mới `paidVerifiedMinor` khi đối soát thanh toán.
   - Tài khoản khách hàng cũ đăng nhập lại qua Google/GitHub sẽ tự động gắn `provider` + `providerUid` và chuẩn hóa `role: 'KH'` (chỉ ghi `staff_accounts` từ `AD` hoặc `HR onboarding -> AD approve`).
2. **Dữ liệu mẫu Demo (`isSample`)**:
   - Chỉ phục vụ chế độ Demo Preview read-only trên UI khi chưa bật live workspace hoặc không có phiên xác thực; mọi lệnh `POST`/`PATCH` ghi vào live MongoDB từ payload `isSample` đều bị chặn ở cả client lẫn server.
3. **Kiểm tra sau di trú**:
   - Gọi `GET /api/db/health` xác nhận `readyState` và số lượng collections.
   - Chạy `npm test` (`server.test.ts`, `src/server/workflow.test.ts`, `src/server/contracts.test.ts`) đối với URI MongoDB mục tiêu để xác nhận chỉ mục và ràng buộc nguyên tử hoạt động đúng.
