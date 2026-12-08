# Bảng Truy vết Yêu cầu -> Mã nguồn -> Kiểm thử -> Bằng chứng

Quy ước trạng thái: `chưa làm`, `đang làm`, `đã code/chưa kiểm chứng`, `đã kiểm chứng`, `bị chặn`.

## 1. Hạng mục kiểm toán F01–F22

| Mã | Nội dung | Tệp / Module liên quan | Kiểm thử / Bằng chứng | Trạng thái |
|---|---|---|---|---|
| F01 | Hồ sơ liên thông KH -> CS -> KT -> AD | `src/server/dbSchema.ts`, `src/server/permissions.ts`, `src/server/routes/intakeOrderRoutes.ts`, `IntakeOrderPanel.tsx` | `src/server/contracts.test.ts`, `src/server/workflow.test.ts` (AT-01) | đã kiểm chứng (in-memory Mongo harness) |
| F02 | Quote version, snapshot, Order, Payment, Ledger, Refund | `src/server/routes/intakeOrderRoutes.ts`, `src/server/routes/financeProjectRoutes.ts`, `FinanceLedgerPanel.tsx` | `src/server/contracts.test.ts`, `src/server/workflow.test.ts` (AT-02, AT-03, AT-06, AT-07) | đã kiểm chứng (in-memory Mongo harness) |
| F03 | Project members, Task, Milestone, QA, Change, Acceptance, Handover | `src/server/routes/financeProjectRoutes.ts`, `DeliveryProjectPanel.tsx` | `src/server/workflow.test.ts` (AT-06..AT-09, AT-11) | đã kiểm chứng (in-memory Mongo harness) |
| F04 | Tài liệu riêng tư, scan, checksum, grant/revoke/expiry, gateway tải | `src/server/routes/documentRoutes.ts`, `DocumentVaultPanel.tsx` | `src/server/workflow.test.ts` (AT-01, AT-04, AT-10) | đã kiểm chứng (in-memory Mongo harness) |
| F05 | Chặn client tự đặt `ownerEmail`, `role`, `verifiedBy`, `approvedBy`, `isSample` | `server.ts` | `server.test.ts` (Test 8) | đã kiểm chứng |
| F06 | Chuyển nút/trạng thái tùy ý sang command + state machine đúng actor | `src/server/stateMachines.ts`, `src/services/workflowService.ts`, `src/components/dashboard/*.tsx` | `src/server/contracts.test.ts`, `src/server/workflow.test.ts` | đã kiểm chứng |
| F07 | `PATCH` ID không tồn tại không `upsert`, trả `404`, kiểm field & `expectedVersion` | `server.ts` | `server.test.ts` (Test 8) | đã kiểm chứng |
| F08 | Tách biệt phiên Google/GitHub KH và `staff_accounts`, compound index `users` | `server.ts`, `ensureMongoSchema` | `server.test.ts` (Test 9) | đã kiểm chứng |
| F09 | MFA TOTP thực + recovery codes + replay guard + `requireStaffMfa` + reset MFA | `src/server/mfa.ts`, `server.ts`, `InteractiveModals.tsx`, `RoleModuleView.tsx` | `src/server/mfa.test.ts`, `server.test.ts` (Test 10) | đã kiểm chứng |
| F10 | Tách chế độ Demo/Sample read-only và chặn ghi vào live DB ở client & server | `server.ts`, `DashboardOverview.tsx`, `RoleDashboardShell.tsx`, `RoleModuleView.tsx` | `server.test.ts` (Test 8) | đã kiểm chứng |
| F11 | Audit append-only & Outbox events | `src/server/idempotency.ts`, `src/server/routes/*.ts`, `AdminGovernancePanel.tsx` | `src/server/contracts.test.ts`, `src/server/workflow.test.ts` | đã kiểm chứng |
| F12 | Bỏ fallback RAM cho tài khoản/tokenVersion; fail-closed `503 DB_UNAVAILABLE` | `server.ts` | `server.test.ts` (Test 7) | đã kiểm chứng |
| F13 | `asyncHandler`, `X-Request-Id`, middleware lỗi tập trung, JSON malformed -> `400` | `server.ts` | `server.test.ts` (Test 7) | đã kiểm chứng |
| F14 | Bảo vệ Admin (`AD`) active cuối bằng mutex nguyên tử + `/api/auth/admin-recovery` | `server.ts` | `server.test.ts` (Test 11) | đã kiểm chứng |
| F15 | Rate limit & lockout dùng `req.ip` (trust proxy cấu hình) + MongoDB store + IP/Account | `server.ts` | `server.test.ts` (Test 12) | đã kiểm chứng |
| F16 | Bỏ fallback module chéo trong `RoleModuleView`; điều hướng 6 vai trò tách biệt | `src/components/dashboard/RoleModuleView.tsx`, `src/utils/dashboardData.ts` | `npm test`, `npm run lint`, `npm run build` | đã kiểm chứng |
| F17 | KPI, thông báo từ dữ liệu backend thật; gắn nhãn Demo Preview cho biểu đồ mẫu | `src/server/routes/hrCrmRoutes.ts`, `src/utils/dashboardLocale.ts`, `RoleDashboardShell.tsx`, `DashboardOverview.tsx` | `dashboardLocale.test.ts`, `src/server/workflow.test.ts` | đã kiểm chứng |
| F18 | Tuyển dụng HR & CRM Support Ticket có visibility nội bộ/khách | `src/server/routes/hrCrmRoutes.ts`, `SupportTicketsPanel.tsx`, `HrRecruitmentPanel.tsx` | `src/server/workflow.test.ts` (AT-05, AT-12) | đã kiểm chứng |
| F19 | Hợp đồng OpenAPI dùng chung & Flutter/Dart client KH tối thiểu (`mobile/`) | `docs/openapi.yaml`, `mobile/pubspec.yaml`, `mobile/lib/**`, `mobile/test/kh_contract_test.dart` | OpenAPI đã đồng bộ 100% endpoint; `mobile/test/kh_contract_test.dart` **bị chặn bởi `NO_FLUTTER`** | đã code/chưa kiểm chứng (`NO_FLUTTER`) |
| F20 | Lockfile `package-lock.json` sạch, khớp peer `esbuild`/`typescript`, `tsconfig.server.json`, `.env.example`, `mobile/pubspec.yaml` | `package.json`, `package-lock.json`, `tsconfig.server.json`, `.env.example`, `mobile/pubspec.yaml` | `npm test && npm run lint && npm run build:server && npm run build` | đã kiểm chứng |
| F21 | Schema/index nghiệp vụ, idempotency, chống trùng email nhân viên (`slug2.role@lsstudio.com`), org fields, legacy migration | `src/utils/staffProvisioning.ts`, `src/server/dbSchema.ts`, `src/server/idempotency.ts`, `src/server/legacyMigration.ts` | `staffProvisioning.test.ts`, `contracts.test.ts`, `server.test.ts` | đã kiểm chứng |
| F22 | Kiểm thử E2E, OpenAPI, Runbook, Migration, CI workflow, Code splitting bundle; rào cản `NO_JAVA`/`NO_FLUTTER` | `src/App.tsx`, `.github/workflows/ci.yml`, `README.md`, `docs/*.md`, `docs/openapi.yaml` | `npm run build` (tách chunk lazy), `npm run lint:rules`, kiểm tra Playwright (`NO_JAVA` chặn Emulator runtime) | đã kiểm chứng Web/Node; Emulator & Dart bị chặn môi trường |

## 2. Use Cases (`UC-01`–`UC-18`) & Tiêu chí Nghiệm thu (`AT-01`–`AT-12`)

| Nhóm | Phạm vi | Kiểm thử liên quan | Trạng thái |
|---|---|---|---|
| `UC-01`–`UC-07` | Catalog 3 nhóm, Yêu cầu KH, CS Claim/Verify, KT Assessment, Quote/Exception/Accept -> Order, Payment Webhook & ACC Reconcile | `src/server/workflow.test.ts`, `IntakeOrderPanel.tsx`, `FinanceLedgerPanel.tsx` | đã kiểm chứng |
| `UC-08`–`UC-12` | Phân công dự án (Funding Gate), Kanban/QA, Change Request, Acceptance/Rework, Settlement/Handover/Close | `src/server/workflow.test.ts`, `DeliveryProjectPanel.tsx` | đã kiểm chứng |
| `UC-13`–`UC-14` | Kho tài liệu riêng tư, Magic-byte + SHA-256, Grant/Revoke/Expiry, Gateway Download | `src/server/workflow.test.ts`, `DocumentVaultPanel.tsx` | đã kiểm chứng |
| `UC-15` | CRM Support Tickets, Visibility `internal`/`public`, Convert Contact Ticket | `src/server/workflow.test.ts`, `SupportTicketsPanel.tsx` | đã kiểm chứng |
| `UC-16`–`UC-18` | HR Requisitions, Job Posts, Applications, Interviews, Offers, Onboarding Approval -> AD Provision (Zero Project Access) | `src/server/workflow.test.ts`, `HrRecruitmentPanel.tsx` | đã kiểm chứng |
| `AT-01`–`AT-12` | 12 tiêu chí nghiệm thu an toàn, bất biến tài chính, cô lập vai trò | `src/server/workflow.test.ts` (21/21 pass toàn backend suite) | đã kiểm chứng (in-memory Mongo harness) |

## 3. Rào cản môi trường container
- **`NO_JAVA`**: Không thể chạy Firebase Emulator Suite cho `firestore.rules` và Firebase Auth Emulator runtime.
- **`NO_FLUTTER`**: Không thể chạy `dart test` cho `/mobile/test/kh_contract_test.dart`.
- **`NO_MONGOD`**: Kiểm thử E2E HTTP chạy với in-memory MongoDB mock driver (`createWorkflowMockDb`); khi triển khai thật cần xác minh lại bằng `MONGODB_URI` thực tế.
