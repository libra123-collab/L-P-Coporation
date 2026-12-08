# AstraAI — Unified Operations & Project Delivery Platform

AstraAI là nền tảng hợp nhất **Web (React + TypeScript + Vite)**, **Backend API (Node.js + Express + MongoDB)**, **Firebase Auth & Connectivity Check**, và **Mobile Khách hàng (Flutter/Dart trong `mobile/`)** phục vụ quy trình nghiệp vụ khép kín trên 3 nhóm dịch vụ cốt lõi:

1. **Hỗ trợ thiết kế (`design_support`)**: tiếp nhận yêu cầu, đánh giá khả thi kỹ thuật, chốt báo giá, triển khai và nghiệm thu bản giao.
2. **Hỗ trợ quản lý (`management_support`)**: tổ chức mốc dự án (milestones), Kanban công việc, kiểm tra QA, quản lý thay đổi (Change Request) và bàn giao/đóng hồ sơ.
3. **Bảo mật tài liệu (`document_security`)**: kho lưu trữ riêng tư ngoài thư mục công khai, kiểm tra tệp và SHA-256 checksum, kiểm soát trạng thái quét (`PENDING_SCAN` / `SAFE` / `REJECTED`), cấp/thu hồi quyền tải có thời hạn (`document_access_grants`).

## Vai trò nghiệp vụ cố định (6 Roles RBAC + ABAC)
- **`AD` (Admin / Quản trị viên)**: cấp & khóa tài khoản nhân viên (`<lastName>.<role>@lsstudio.com`), thiết lập chính sách versioned, phê duyệt ngoại lệ, phân công dự án, phê duyệt onboarding HR, xem nhật ký audit & policy decisions (bắt buộc MFA TOTP cho thao tác nhạy cảm).
- **`ACC` (Kế toán)**: đối soát giao dịch ngân hàng (`providerTxnId` + `bankStatementRef`), ghi sổ cái tài chính bất biến (`ledger_entries`), xác nhận tất toán 100% trước bàn giao cuối.
- **`CS` (Chăm sóc khách hàng)**: tiếp nhận nguyên tử yêu cầu (`claim`), xác minh thông tin, lập/gửi báo giá, quản lý CRM Support Ticket & chuyển đổi Contact Ticket, đóng hồ sơ sau cổng kép.
- **`KT` (Kỹ thuật)**: đánh giá khả thi kỹ thuật trước dự án, thực thi Kanban & QA, nộp bản giao (`checksumSha256`) và thực hiện bàn giao cuối (`handover`).
- **`HR` (Nhân sự)**: quản lý yêu cầu tuyển dụng, tin tuyển dụng, hồ sơ ứng viên, lịch phỏng vấn, đánh giá, offer và đề xuất onboarding gửi `AD` duyệt (cách ly hoàn toàn khỏi dữ liệu thương mại/dự án khách hàng).
- **`KH` (Khách hàng)**: đăng nhập bằng Google OAuth (Web & Mobile) hoặc GitHub OAuth (Web), gửi yêu cầu, duyệt báo giá -> sinh đơn hàng, thanh toán, nghiệm thu/rework từng mốc, tải tài liệu được cấp quyền và theo dõi ticket.

## Nguồn chân lý dữ liệu (Single Source of Truth)
- **MongoDB** là nguồn lưu trữ nghiệp vụ duy nhất cho cả Web và Mobile qua hợp đồng REST `/api/*` (`docs/openapi.yaml`).
- **Firebase** thực hiện xác thực Google OAuth (`idToken` được xác minh bằng `firebase-admin` trên server) và kiểm tra kết nối hệ thống.

## Cài đặt & chạy local
```bash
npm install
cp .env.example .env   # Điền MONGODB_URI, SESSION_SECRET, cấu hình Firebase nếu dùng
npm run dev            # Khởi chạy Express + Vite trên http://localhost:3000
```

## Kiểm thử & build
```bash
npm test               # Chạy toàn bộ test unit, RBAC/state machine, MFA, MongoDB E2E & server integration
npm run lint           # Kiểm tra TypeScript client
npm run build:server   # Kiểm tra TypeScript server (tsconfig.server.json)
npm run lint:rules     # Kiểm tra firestore.rules với @firebase/eslint-plugin-security-rules
npm run build          # Build production bundle (có code splitting lazy route/dashboard)
```

## Tài liệu kỹ thuật liên quan
- `/docs/architecture.md` — Kiến trúc hệ thống & phân tách Web/Mobile/API
- `/docs/data-model.md` — Thiết kế schema MongoDB & chỉ mục
- `/docs/permissions.md` — Ma trận RBAC + ABAC `authorizeAction`
- `/docs/state-machines.md` — Máy trạng thái các thực thể nghiệp vụ
- `/docs/openapi.yaml` — Đặc tả OpenAPI 3.1 dùng chung Web & Mobile
- `/docs/migration.md` — Quy trình chuẩn hóa & chuyển đổi dữ liệu MongoDB
- `/docs/runbook.md` — Sổ tay vận hành, MFA recovery & xử lý sự cố
- `/docs/test-report.md` — Kết quả chạy kiểm thử & rào cản môi trường
- `/docs/traceability.md` — Bảng truy vết Yêu cầu -> Mã nguồn -> Kiểm thử -> Bằng chứng
