# Kiến trúc Tổng thể AstraAI

## 1. Phạm vi & Định vị Sản phẩm
- **Thương hiệu**: AstraAI (`LIBRA STUDIO` là tên bộ đặc tả nghiệp vụ).
- **Ba nhóm dịch vụ cốt lõi**:
  1. **Hỗ trợ thiết kế**: Tư vấn, phân tích, thiết kế sản phẩm/đồ án/dự án theo hợp đồng.
  2. **Hỗ trợ quản lý**: Quản lý yêu cầu, kế hoạch, nhân sự, tiến độ, mốc, thay đổi và nghiệm thu.
  3. **Bảo mật tài liệu**: Lưu trữ riêng tư, quản lý phiên bản, kiểm tra an toàn tệp, cấp/thu hồi quyền tải có kiểm soát.
- **Chín phân hệ nghiệp vụ**: Identity & Access; Service Catalog; CRM & Support; Order Management; Project Management; Finance & Accounting; Recruitment & HR; Document Security; Notifications & Reports.

## 2. Nguồn sự thật & Đồng bộ đa kênh
- **MongoDB (Unified Operational Source of Truth)**: Lưu toàn bộ thực thể vận hành (`users`, `staff_accounts`, `service_requests`, `quotes`, `orders`, `payments`, `ledger_entries`, `projects`, `milestones`, `tasks`, `documents`, `document_access_grants`, `support_tickets`, `recruitment_*`, `audit_logs`, `outbox_events`).
- **API Hợp nhất (Express/Node.js + OpenAPI)**: Web React và Flutter/Android gọi cùng một hệ API backend `/api/*`. Thiết bị di động không tách kho lưu trữ nghiệp vụ riêng.
- **Firebase**: Bổ trợ xác thực Google OAuth/ID Token (`verifyIdToken`), private object storage (khi cấu hình), và FCM push nhắc client gọi API làm mới dữ liệu.

## 3. Tách biệt Danh tính & Bảo mật
- Khách hàng (`KH`) đăng ký/đăng nhập qua Google/GitHub (`authKind = 'customer'`), tách biệt hoàn toàn với bảng `staff_accounts` (`authKind = 'staff'`).
- Nhân sự nội bộ (`AD`, `ACC`, `CS`, `KT`, `HR`) do Admin cấp tài khoản, bắt buộc MFA TOTP cho thao tác nhạy cảm (bật mặc định ở `production`), dùng `tokenVersion` và `revoked_sessions` để thu hồi phiên ngay lập tức.
- Bảo vệ Admin (`AD`) đang hoạt động cuối cùng bằng mutex nguyên tử và recovery secret khẩn cấp khi số `AD` active bằng 0.
