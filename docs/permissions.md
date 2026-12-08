# Ma trận Phân quyền 6 Vai trò (Backend Authoritative)

Mã vai trò cố định: `AD`, `ACC`, `CS`, `KT`, `HR`, `KH`. Mọi kiểm tra quyền thực hiện ở backend theo `role + action + quan hệ tài nguyên`.

| Tài nguyên / Hành động | KH (Chủ hồ sơ) | CS | KT | ACC | HR | AD |
|---|---|---|---|---|---|---|
| Tạo/Sửa draft yêu cầu | Chỉ owner | 403 | 403 | 403 | 403 | 403 |
| Đọc yêu cầu | Chỉ owner | Queue/được phân công | Chỉ khi được giao assessment | 403 | 403 | Tất cả |
| Xác minh / Claim yêu cầu | 403 | Queue / Assignee | 403 | 403 | 403 | Được |
| Đánh giá kỹ thuật | 403 | 403 | Chỉ engineer được giao | 403 | 403 | 403 |
| Lập / Gửi báo giá | 403 | Được | 403 | 403 | 403 | Được |
| Chấp thuận / Từ chối quote | Chỉ owner | 403 | 403 | 403 | 403 | 403 |
| Duyệt ngoại lệ | 403 | Đề xuất | Đề xuất | Đề xuất | 403 | Được (chặn tự duyệt) |
| Xác minh thanh toán thủ công | 403 | 403 (AT-02) | 403 | Được (với chứng từ) | 403 | 403 |
| Tạo dự án & phân công | 403 | 403 | 403 | 403 | 403 | Được (chỉ khi đủ gate) |
| Task / Milestone / QA / Submit | Xem tiến độ | Theo dõi | Chỉ member active (AT-08) | 403 | 403 | Điều phối |
| Nghiệm thu / Rework mốc | Chỉ owner | 403 | 403 | 403 | 403 | 403 |
| Tất toán tài chính | 403 | 403 | 403 | Được | 403 | 403 |
| Bàn giao cuối / Đóng hồ sơ | 403 | Đóng khi đủ 2 cổng | Bàn giao kỹ thuật | 403 | 403 | Được |
| Tải tệp kỹ thuật / đồ án | Theo grant active | Metadata tối thiểu / grant | Member active / grant | 403 (AT-04) | 403 (AT-05) | Theo scope/grant |
| Chứng từ tài chính | Chỉ owner | 403 | 403 | Được | 403 | Được |
| Tuyển dụng (HR-01..05) | 403 | 403 | 403 | 403 | Được | Được duyệt |
| Duyệt onboarding -> cấp user | 403 | 403 | 403 | 403 | Chỉ đề xuất | Được (không tự gán dự án) |
