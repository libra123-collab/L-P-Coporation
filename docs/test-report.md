# Báo cáo Kiểm thử Hệ thống AstraAI (`/docs/test-report.md`)

Ngày kiểm chứng: `2026-11-27`

## 1. Môi trường thực thi thực tế
- `node`: `/usr/local/bin/node` (`>= 22.0.0`)
- `npm` / `npx` / `tsx`: có sẵn
- `java`: **MISSING (`NO_JAVA`)** — Firebase Emulator Suite không thể khởi chạy trong container này.
- `dart` / `flutter`: **MISSING (`NO_FLUTTER`)** — Bộ test Dart trong `/mobile/test/kh_contract_test.dart` chưa thể chạy trong container này.
- `mongod`: **MISSING (`NO_MONGOD`)** — Các bài kiểm thử E2E HTTP (`server.test.ts`, `src/server/workflow.test.ts`) chạy qua `createAstraApp(...)` với harness MongoDB `Db` mô phỏng in-memory.

## 2. Kết quả lệnh kiểm thử đã chạy thực tế

| Lệnh kiểm tra | Trạng thái | Kết quả đo được | Ghi chú |
|---|---|---|---|
| `npm test` | **PASS (exit 0)** | **53 / 53 test pass** (0 fail, 0 skipped, ~5s) | Gồm `src/utils/*.test.ts`, `src/server/*.test.ts`, `firestore.rules.test.ts`, `server.test.ts` |
| `npx tsx --test src/server/contracts.test.ts src/server/mfa.test.ts src/server/workflow.test.ts firestore.rules.test.ts server.test.ts` | **PASS (exit 0)** | **22 / 22 test pass** (~4.5s) | Bao phủ RBAC, State Machines, Idempotency, Legacy Migration, TOTP MFA, F05–F15, AT-01..AT-12 |
| `npm run lint` (`tsc --noEmit`) | **PASS (exit 0)** | 0 lỗi TypeScript client | Toàn bộ `src/` |
| `npm run build:server` (`tsc --noEmit -p tsconfig.server.json`) | **PASS (exit 0)** | 0 lỗi TypeScript server | Toàn bộ `server.ts` & `src/server/*` |
| `npm run lint:rules` (`eslint firestore.rules`) | **PASS (exit 0)** | 0 lỗi static rules | Plugin `@firebase/eslint-plugin-security-rules` |
| `npm run build` (`vite build`) | **PASS (exit 0)** | Build thành công (~1.2s), tách chunk lazy | Tách chunk `RoleDashboardShell`, `ExplorePage`, `FeaturesPage`, `AboutPage`, `ServicesPage`, `ContactPage` |

## 3. Phạm vi Acceptance Tests (`AT-01`–`AT-12`) trong `src/server/workflow.test.ts`
- **AT-01 (Data & Role Isolation)**: Đã kiểm chứng HTTP E2E — `KH B` bị `403` khi đọc request/quote/document của `KH A`; `HR` bị `403 FORBIDDEN_HR_BOUNDARY` ở nghiệp vụ thương mại/dự án; `KT` ngoài dự án bị `403`.
- **AT-02 (CS vs ACC Payment Boundary)**: Đã kiểm chứng HTTP E2E — `CS` đối soát `/reconcile` trả `403`; biên lai không kèm `providerTxnId` + `bankStatementRef` trả `422 RECEIPT_ONLY_INSUFFICIENT`.
- **AT-03 (Idempotent Webhook + No Status Regression)**: Đã kiểm chứng HTTP E2E — phát lặp webhook cùng `providerTxnId` giữ duy nhất 1 `CREDIT_PAYMENT` ledger entry; webhook `FAILED` đến sau `VERIFIED` bị bỏ qua không lùi trạng thái.
- **AT-04 (Private Document Gateway & Scan Gate)**: Đã kiểm chứng HTTP E2E — tải tệp `PENDING_SCAN` bị `403 DOCUMENT_NOT_SAFE`; `SAFE` cần grant còn hiệu lực và bị `403` ngay sau `/grants/:grantId/revoke`; path traversal `..` bị `400`.
- **AT-05 (HR Boundary)**: Đã kiểm chứng HTTP E2E — `HR` tạo requisition/job/application/offer/onboarding nhưng bị chặn truy cập `orders`, `payments`, `documents`, `requests`, `tickets`.
- **AT-06 (Order Funding Gate -> Project Assign)**: Đã kiểm chứng HTTP E2E — tạo dự án khi quote chưa `ACCEPTED` hoặc đơn chưa đủ tiền cọc bị `409`; đủ điều kiện mới tạo project thành công.
- **AT-07 (Change Request Preserves Immutable Snapshot)**: Đã kiểm chứng HTTP E2E — duyệt thay đổi phạm vi (`KH + AD`) tăng `scopeVersion` và sinh quote version mới mà không sửa snapshot quote đã chốt.
- **AT-08 (Authoritative DB Project Context)**: Đã kiểm chứng HTTP E2E — `PATCH /api/tasks/:taskId` lấy `projectId` từ DB, chặn `KT` ngoài dự án bằng `403` kể cả khi payload giả mạo.
- **AT-09 (Milestone Submission & Rework)**: Đã kiểm chứng HTTP E2E — nghiệm thu khi chưa submit bị `409`; KT submit gắn `deliverableVersionId` + `checksumSha256`; KH yêu cầu rework ghi `REWORK_REQUIRED` và tăng `reworkRound`; submit lại + approve mở `ACCEPTED`.
- **AT-10 (Document Integrity & Extension/Magic Mismatch)**: Đã kiểm chứng HTTP E2E — tệp giả mạo PDF (magic bytes sai) tự đánh dấu `REJECTED` và bị chặn tải xuống.
- **AT-11 (Dual Settlement + Handover Gate Before Close)**: Đã kiểm chứng HTTP E2E — đóng dự án khi chưa `settlement` (`ACC`) và chưa `handover` (`KT`) đều bị `409`; đủ cả hai cổng mới chuyển `CLOSED`.
- **AT-12 (Onboarding Proposal -> AD Approve -> Zero Project Access)**: Đã kiểm chứng HTTP E2E — `AD` duyệt onboarding tạo `staff_accounts` mới mà không sinh `project_members`; nhân sự mới không đọc được dự án nếu chưa phân công.

## 4. Hạng mục bị chặn bởi môi trường container
1. **Firebase Emulator Runtime (`NO_JAVA`)**: Chưa chạy kiểm thử runtime trực tiếp cho `firestore.rules` và Auth Emulator trên container. Đã thay thế một phần bằng `npm run lint:rules` và `firestore.rules.test.ts` (static assertions).
2. **Flutter / Dart SDK (`NO_FLUTTER`)**: Chưa chạy `dart test` cho `/mobile/test/kh_contract_test.dart`.
3. **MongoDB Server thật (`NO_MONGOD`)**: Cần chạy `npm test` trỏ tới instance MongoDB Atlas / MongoDB `mongod` thật trên môi trường triển khai để kiểm chứng index & connection pooling thực tế.
