# AstraAI Customer Mobile SDK (`mobile/`)

> **Phạm vi hiện tại (`F-10`)**: Thư mục `mobile/` hiện là **Dart Client SDK / API Service Package** (gồm models, `AstraApiClient`, `AstraTokenStore`, `KhPortalService` và contract tests), **chưa phải** ứng dụng Flutter UI hoàn chỉnh (chưa có `lib/main.dart`, màn hình Flutter, hoặc thư mục `android/` / `ios/`). Mọi dữ liệu nghiệp vụ dùng chung hợp đồng API OpenAPI (`/docs/openapi.yaml`) và cùng một nguồn dữ liệu **MongoDB** hợp nhất với ứng dụng Web React.

## Kiến trúc xác thực & lưu trữ
- **Đăng nhập**: Ứng dụng Flutter tích hợp gói này sẽ xác thực Google qua Firebase Auth (`firebase_auth` + `google_sign_in`), sau đó gọi `KhPortalService.exchangeGoogleIdToken(...)` kèm `clientPlatform: "mobile"` tới `POST /api/auth/session`.
- **Lưu trữ Token an toàn (`AstraTokenStore`)**: Client nhận `sessionToken` (JWT ký bởi backend) và đính kèm qua `Authorization: Bearer <token>`. Trong app Flutter thực tế, hãy truyền adapter triển khai `AstraTokenStore` dùng `flutter_secure_storage` (Keychain/Keystore), gọi `client.restoreToken()` khi khởi động, và lắng nghe `onUnauthorized` (HTTP 401) để yêu cầu đăng nhập lại; khi `signOut()` luôn gọi `client.clearSession()`.
- **Kho dữ liệu**: Toàn bộ hồ sơ yêu cầu dịch vụ (`service_requests`), báo giá (`quotes`), đơn hàng (`orders`), thanh toán (`payments`), dự án/nghiệm thu (`projects`/`milestones`), tài liệu riêng tư (`documents`), ticket hỗ trợ (`support_tickets`) và thông báo (`notifications`) đều đọc/ghi trực tiếp trên **MongoDB**.

## Cấu hình chạy local (trên máy có Flutter/Dart SDK >= 3.3)
```bash
cd mobile
dart pub get
dart test
```

Khi tích hợp vào ứng dụng Flutter:
```bash
flutter run --dart-define=ASTRAAI_API_BASE_URL=https://<host>/api
```

## Ghi chú môi trường container hiện tại
- Container hiện tại không cài sẵn `flutter` hoặc `dart` SDK (`NO_FLUTTER`), do đó `dart test` chưa được thực thi tại container này; các hợp đồng endpoint phía backend tương ứng đã được kiểm chứng bằng bộ test Node/MongoDB (`server.test.ts`, `src/server/workflow.test.ts`).

