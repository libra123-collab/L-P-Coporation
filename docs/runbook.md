# Sổ tay Vận hành & Xử lý Sự cố AstraAI (`/docs/runbook.md`)

## 1. Khởi động & cấu hình biến môi trường bắt buộc
Kiểm tra tệp `.env` (tham chiếu `.env.example`):
- **MongoDB**: `MONGODB_URI`, `MONGODB_DB_NAME` (mặc định `astraai`). Hệ thống hoạt động theo cơ chế **fail-closed**: nếu mất kết nối MongoDB, các API cần DB trả về `503 DB_UNAVAILABLE` kèm `X-Request-Id`.
- **Phiên & Bảo mật**:
  - `SESSION_SECRET`: khóa ký JWT phiên (bắt buộc đủ mạnh ở production).
  - `MFA_ENCRYPTION_KEY`: khóa mã hóa bí mật TOTP của nhân viên trong MongoDB.
  - `ADMIN_RECOVERY_SECRET`: khóa khôi phục quyền Admin khi cần dùng `POST /api/auth/admin-recovery` trong tình huống mất hết phiên `AD` hoặc khóa MFA.
  - `TRUST_PROXY`: thiết lập `true` / `1` nếu chạy sau reverse proxy (Nginx, Cloud Run) để rate limiter và khóa đăng nhập dùng đúng `req.ip`.
- **Thanh toán Webhook**: `PAYMENT_WEBHOOK_SECRET_<PROVIDER>` (HMAC-SHA256 hex digest trong header `x-webhook-signature`). Môi trường `production` tự động chặn provider `fake_sandbox`.
- **Lưu trữ tài liệu riêng tư**: `DOCUMENT_STORAGE_DIR` (nằm ngoài `public/` và `dist/`).

## 2. Quy trình khôi phục Admin & MFA
- **Bảo vệ Admin cuối cùng (`F14`)**: Máy chủ khóa không cho hạ cấp hoặc vô hiệu hóa tài khoản `AD` `active` cuối cùng bằng mutex nguyên tử.
- **Mất thiết bị Authenticator (`AD`)**:
  1. Thử 1 trong 8 mã khôi phục một lần (recovery codes) tại màn hình thử thách MFA.
  2. Nếu mất cả recovery codes, quản trị viên hạ tầng có quyền truy cập `ADMIN_RECOVERY_SECRET` gửi yêu cầu tới `POST /api/auth/admin-recovery` để tạo/khôi phục tài khoản `AD` khẩn cấp hoặc reset trạng thái MFA, thao tác này được ghi `audit_logs` bắt buộc.
- **Reset MFA nhân viên**: `AD` đã xác thực MFA có thể thực hiện reset MFA cho nhân viên tại phân hệ **Phân quyền & Nhân sự**, buộc nhân viên đăng ký lại TOTP trong lần đăng nhập kế tiếp.

## 3. Chế độ Production & Chính sách bắt buộc
- Trên môi trường `NODE_ENV=production`:
  - Nút `Seed demo policies` bị vô hiệu hóa (`403 DEMO_SEED_FORBIDDEN_PROD`).
  - `AD` phải thiết lập 4 chính sách chuẩn (`academic_integrity_and_ip_terms`, `discount_refund_threshold`, `deposit_funding_rule`, `document_security_policy`, `settlement_release_rule`) thông qua giao diện **Chính sách & Bảo mật** hoặc `PUT /api/policies/:policyKey` trước khi các luồng gửi yêu cầu/báo giá/tài liệu/bàn giao hoạt động.
- Kho tài liệu riêng tư ở `production` giữ trạng thái `PENDING_SCAN` khi nạp tệp cho đến khi dịch vụ quét virus/scanner cấu hình hợp lệ xác nhận `SAFE`; gateway `/api/documents/:versionId/download` từ chối mọi tệp chưa ở trạng thái `SAFE`.

## 4. Giám sát & Kiểm tra sức khỏe
- `GET /api/db/health`: kiểm tra trạng thái kết nối MongoDB, chế độ fallback nếu có lỗi, không lộ URI/mật khẩu.
- `GET /api/admin/audit-logs` & `GET /api/admin/policy-decisions`: tra cứu bằng chứng thao tác nhạy cảm, đăng nhập, cấp/thu hồi quyền tài liệu và quyết định RBAC/ABAC theo `requestId`.
