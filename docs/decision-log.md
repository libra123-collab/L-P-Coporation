# Nhật ký Quyết định & Policy Chưa Chốt (Decision Log)

Các hạng mục chính sách nghiệp vụ dưới đây chưa có quyết định chốt chính thức từ chủ dự án. Hệ thống cài đặt cấu trúc cấu hình theo phiên bản (`policies` collection) và chặn thao tác nhạy cảm ở `production` với mã `POLICY_NOT_CONFIGURED` nếu chưa được phê duyệt.

| ID | Hạng mục Policy | Trạng thái | Hành vi Môi trường Dev/Test | Hành vi Production |
|---|---|---|---|---|
| DL-01 | Tỷ lệ đặt cọc tối thiểu (`deposit_funding_rule`) | Chờ chủ dự án chốt | Demo seed rõ nhãn `50%` | Chặn `POLICY_NOT_CONFIGURED` nếu chưa cấu hình |
| DL-02 | Điều kiện tất toán & phát hành bản cuối (`settlement_release_rule`) | Chờ chủ dự án chốt | Demo seed yêu cầu tất toán trước handover | Chặn `POLICY_NOT_CONFIGURED` nếu chưa cấu hình |
| DL-03 | Ngưỡng giảm giá CS tự quyết & quy trình hoàn tiền (`discount_refund_threshold`) | Chờ chủ dự án chốt | Demo seed `5%`, mọi refund cần AD duyệt | Chặn `POLICY_NOT_CONFIGURED` nếu chưa cấu hình |
| DL-04 | Phân cấp người duyệt theo phòng ban (`approval_hierarchy`) | Chờ chủ dự án chốt | Demo seed `AD` duyệt ngoại lệ & onboarding | Chặn `POLICY_NOT_CONFIGURED` nếu chưa cấu hình |
| DL-05 | SLA phản hồi & cảnh báo quá hạn (`sla_escalation`) | Chờ chủ dự án chốt | Demo seed `24h` / `48h` | Cảnh báo theo cấu hình đã duyệt |
| DL-06 | Số vòng sửa (rework) miễn phí (`rework_limit`) | Chờ chủ dự án chốt | Demo seed `2` vòng | Chặn/áp change theo policy |
| DL-07 | Cấu hình quét file, MIME, dung lượng, TTL grant (`document_security_policy`) | Chờ cấu hình scanner | Chặn tải khi `scanStatus !== 'SAFE'` | Yêu cầu scanner & chính sách đã duyệt |
| DL-08 | Điều khoản phạm vi, sở hữu trí tuệ & trung thực học thuật (`academic_integrity_and_ip_terms`) | Chờ pháp chế duyệt | Demo seed vị thế tư vấn/hỗ trợ | Chặn gửi đơn nếu chưa cấu hình điều khoản |
| DL-09 | Cơ cấu phòng ban & chức danh (`departmentId`, `managerId`) | Chờ cơ cấu tổ chức | Optional metadata trên `staff_accounts` | Không hard-code phòng ban cố định |
