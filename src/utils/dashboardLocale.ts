import type {
  DashboardMonth,
  RecordStatus,
  RoleDashboardConfig,
  RoleRecord,
  ScheduleDayFilter,
} from './dashboardData';
import type { UserRoleCode } from './heroData';

export type DashboardLang = 'VN' | 'ENG';

export interface OverviewKpiCard {
  id: string;
  label: string;
  value: string;
  helper: string;
  tone: 'indigo' | 'emerald' | 'amber' | 'rose';
}

interface RoleVietnameseBundle {
  roleTitle: string;
  portalLabel: string;
  greetingSummary: string;
  performanceTitle: string;
  bestMetricLabel: string;
  bestMetricUnit: string;
  allActionLabel: string;
  ringsTitle: string;
  contactsTitle: string;
  eventsTitle: string;
  newRecordLabel: string;
  headlineTopics: Record<DashboardMonth, string>;
  barLabels: Record<string, string>;
  ringLabels: Record<string, string>;
  contactDepartments: Record<string, string>;
  scheduleSlots: Record<string, { title: string; meta: string }>;
  events: Record<string, { title: string; dateLabel: string; timeLabel: string; category: string }>;
  records: Record<
    string,
    {
      title: string;
      subtitle: string;
      owner: string;
      metricValue: string;
      date: string;
      actionLabel: string;
      completedLabel: string;
    }
  >;
  notifications: Record<string, { title: string; time: string }>;
}

const ROLE_VI_BUNDLES: Record<UserRoleCode, RoleVietnameseBundle> = {
  AD: {
    roleTitle: 'Quản trị viên',
    portalLabel: 'Cổng Quản trị',
    greetingSummary: 'Cấp phát tài khoản nghiệp vụ (KT, ACC, CS, HR) và theo dõi an toàn hệ thống hôm nay.',
    performanceTitle: 'Hiệu năng hệ thống',
    bestMetricLabel: 'Chỉ số SLA cụm cao nhất:',
    bestMetricUnit: 'Toàn hệ thống',
    allActionLabel: 'Xem tất cả cụm',
    ringsTitle: 'Sức khỏe cụm dịch vụ',
    contactsTitle: 'Trưởng bộ phận phụ trách',
    eventsTitle: 'Sự kiện quản trị sắp tới',
    newRecordLabel: 'Cấp tài khoản mới',
    headlineTopics: {
      December: 'Tỷ lệ sẵn sàng cổng xác thực & phân quyền',
      November: 'Hiệu suất mã hóa kho dữ liệu',
      October: 'Độ trễ đồng bộ đăng nhập SSO',
    },
    barLabels: {
      b1: 'Phân quyền',
      b2: 'Cổng AI',
      b3: 'Kho khóa',
      b4: 'Thanh toán',
      b5: 'Nhật ký',
      b6: 'Webhook',
    },
    ringLabels: {
      r1: 'Đồng bộ quyền',
      r2: 'Bảo mật 2FA',
      r3: 'Xoay vòng khóa',
      r4: 'Hạn mức dùng',
      r5: 'Chuẩn SOC 2',
      r6: 'Ổn định Node',
    },
    contactDepartments: {
      c1: 'Hạ tầng & An toàn thông tin',
      c2: 'Tài chính & Kiểm soát thanh toán',
    },
    scheduleSlots: {
      s1: { title: 'Rà soát chính sách phân quyền RBAC', meta: '09:30 - 10:15 · Vận hành bảo mật' },
      s2: { title: 'Xoay vòng khóa mã hóa định kỳ', meta: '11:00 - 11:45 · Môi trường Production' },
      s3: { title: 'Kích hoạt SSO cho đối tác Horizon', meta: '13:30 - 14:15 · Horizon Labs' },
      s4: { title: 'Đối soát hạn mức sử dụng hàng tháng', meta: '15:30 - 16:15 · Đồng bộ thanh toán' },
      s5: { title: 'Xuất báo cáo tuân thủ SOC 2', meta: '10:00 - 10:45 · Kiểm toán nội bộ' },
      s6: { title: 'Xác nhận lại quyền truy cập nhân sự', meta: '13:00 - 13:45 · Toàn bộ vai trò' },
      s7: { title: 'Diễn tập chuyển đổi dự phòng Webhook', meta: '16:00 - 16:45 · Cụm US-West' },
    },
    events: {
      e1: {
        title: 'Kiểm toán tuân thủ kho lưu trữ không lưu vết hàng năm',
        dateLabel: '28/11/2026',
        timeLabel: '09:00',
        category: 'Bảo mật',
      },
      e2: {
        title: 'Họp kế hoạch mở rộng năng lực cụm máy chủ đa vùng',
        dateLabel: '03/12/2026',
        timeLabel: '14:00',
        category: 'Hạ tầng',
      },
    },
    records: {
      'ad-1': {
        title: 'Nguyễn Hoàng Nam',
        subtitle: 'nam.nguyen@lsstudio.com · Tài khoản Kỹ thuật (KT) do Admin cấp',
        owner: 'Admin cấp phát',
        metricValue: 'Vai trò KT',
        date: 'Hôm nay, 09:15',
        actionLabel: 'Phê duyệt',
        completedLabel: 'Đã kích hoạt',
      },
      'ad-2': {
        title: 'Trần Thu Hà',
        subtitle: 'ha.tran@lsstudio.com · Tài khoản Kế toán (ACC) do Admin cấp',
        owner: 'Admin cấp phát',
        metricValue: 'Vai trò ACC',
        date: 'Hôm nay, 08:40',
        actionLabel: 'Phê duyệt',
        completedLabel: 'Đã kích hoạt',
      },
      'ad-3': {
        title: 'Kiểm tra xoay vòng khóa AES-256',
        subtitle: 'Xác minh chứng chỉ trên cụm Vault SG-01 & US-04',
        owner: 'Bảo mật',
        metricValue: '100% khóa',
        date: 'Hôm nay, 07:30',
        actionLabel: 'Xác nhận',
        completedLabel: 'Đã xác minh',
      },
      'ad-4': {
        title: 'Không gian doanh nghiệp Horizon',
        subtitle: '48 tài khoản đang hoạt động · Bật kho lưu trữ bảo mật',
        owner: 'Doanh nghiệp',
        metricValue: '48 chỗ',
        date: 'Hôm qua',
        actionLabel: 'Kiểm tra',
        completedLabel: 'Đạt chuẩn',
      },
      'ad-5': {
        title: 'Cảnh báo đăng nhập từ IP lạ',
        subtitle: 'Đã chặn yêu cầu làm mới phiên không hợp lệ trên staging',
        owner: 'Tường lửa Edge',
        metricValue: 'Đã chặn',
        date: 'Hôm qua',
        actionLabel: 'Xử lý xong',
        completedLabel: 'Đã xử lý',
      },
    },
    notifications: {
      n1: { title: 'Có 2 tài khoản nghiệp vụ mới sẵn sàng gửi thông tin đăng nhập', time: '5 phút trước' },
      n2: { title: 'Bản chụp kiểm toán SOC 2 đã hoàn tất an toàn', time: '1 giờ trước' },
      n3: { title: 'Lịch xoay vòng khóa bảo mật diễn ra lúc 11:00', time: '3 giờ trước' },
    },
  },
  ACC: {
    roleTitle: 'Kế toán',
    portalLabel: 'Cổng Tài chính',
    greetingSummary: 'Bạn có hóa đơn chờ đối soát và kỳ kê khai thuế VAT hàng tháng cần chốt.',
    performanceTitle: 'Hiệu suất doanh thu',
    bestMetricLabel: 'Nguồn thu dẫn đầu:',
    bestMetricUnit: 'Gói Doanh nghiệp',
    allActionLabel: 'Xem sổ cái',
    ringsTitle: 'Ngân sách & Tỷ lệ',
    contactsTitle: 'Đầu mối tài chính',
    eventsTitle: 'Mốc chốt sổ sắp tới',
    newRecordLabel: 'Tạo hóa đơn mới',
    headlineTopics: {
      December: 'Doanh thu định kỳ & dịch vụ tháng (VNĐ)',
      November: 'Doanh thu định kỳ & dịch vụ tháng (VNĐ)',
      October: 'Doanh thu định kỳ & dịch vụ tháng (VNĐ)',
    },
    barLabels: {
      b1: 'Pro Studio',
      b2: 'Doanh nghiệp',
      b3: 'Cước API',
      b4: 'Gia hạn',
      b5: 'Tư vấn',
      b6: 'Tiện ích',
    },
    ringLabels: {
      r1: 'Thu hồi công nợ',
      r2: 'Khớp ngân sách',
      r3: 'Đối soát VAT',
      r4: 'Sẵn sàng lương',
      r5: 'Biên lợi nhuận',
      r6: 'Hóa đơn ĐT',
    },
    contactDepartments: {
      c1: 'Phê duyệt ngân sách & dòng tiền',
      c2: 'Tuân thủ thuế VAT & Hóa đơn điện tử',
    },
    scheduleSlots: {
      s1: { title: 'Đối soát sổ phụ ngân hàng', meta: '09:00 - 10:00 · Vietcombank & Stripe' },
      s2: { title: 'Duyệt thanh toán hạ tầng Cloud', meta: '11:00 - 11:30 · 4 hóa đơn NCC' },
      s3: { title: 'Xuất hóa đơn gia hạn Kinetix', meta: '14:00 - 15:00 · Kinetix Studio' },
      s4: { title: 'Kiểm tra bảng lương trước chi', meta: '16:30 - 17:15 · Đồng bộ HR' },
      s5: { title: 'Nộp tờ khai thuế VAT tháng', meta: '09:30 - 10:30 · Cổng thuế điện tử' },
      s6: { title: 'Họp dự báo dòng tiền Quý 4', meta: '13:30 - 14:15 · Văn phòng CFO' },
    },
    events: {
      e1: { title: 'Khóa sổ hóa đơn điện tử & kê khai VAT tháng', dateLabel: '30/11/2026', timeLabel: '17:00', category: 'Thuế' },
      e2: { title: 'Đợt giải ngân lương nhân sự tháng 11', dateLabel: '01/12/2026', timeLabel: '10:00', category: 'Lương' },
    },
    records: {
      'acc-1': {
        title: 'Horizon Labs — Gói Doanh nghiệp Năm',
        subtitle: '24 tài khoản · Đang chờ xác nhận chuyển khoản',
        owner: 'Bộ phận thu',
        metricValue: '144.000.000 đ',
        date: 'Hạn hôm nay',
        actionLabel: 'Xác nhận thu',
        completedLabel: 'Đã thu',
      },
      'acc-2': {
        title: 'Kinetix Studio — Gói Pro Studio',
        subtitle: '12 tài khoản · Đã phát hành hóa đơn điện tử',
        owner: 'Bộ phận thu',
        metricValue: '42.500.000 đ',
        date: 'Còn 2 ngày',
        actionLabel: 'Xác nhận thu',
        completedLabel: 'Đã thu',
      },
      'acc-3': {
        title: 'Chi phí cụm GPU xử lý AI',
        subtitle: 'Quyết toán tài nguyên điện toán đám mây tháng',
        owner: 'Vận hành',
        metricValue: '68.200.000 đ',
        date: 'Hôm nay',
        actionLabel: 'Duyệt chi',
        completedLabel: 'Đã duyệt',
      },
      'acc-4': {
        title: 'Bảng lương Khối Kỹ thuật & Vận hành T11',
        subtitle: '34 nhân sự toàn thời gian · Đã tính thuế TNCN & BHXH',
        owner: 'Đồng bộ HR',
        metricValue: '812.000.000 đ',
        date: '01/12/2026',
        actionLabel: 'Giải ngân',
        completedLabel: 'Đã chi',
      },
      'acc-5': {
        title: 'Northstar Cloud — Gói SLA Tùy chỉnh',
        subtitle: 'Quá hạn 2 ngày · Đã xếp hàng gửi nhắc thanh toán',
        owner: 'Công nợ',
        metricValue: '96.000.000 đ',
        date: 'Quá hạn 2 ngày',
        actionLabel: 'Xác nhận thu',
        completedLabel: 'Đã thu',
      },
    },
    notifications: {
      n1: { title: 'Hóa đơn INV-2601 từ Horizon Labs chờ khớp giao dịch', time: '12 phút trước' },
      n2: { title: 'Phiếu chi hạ tầng EXP-419 đã gửi chờ phê duyệt', time: '45 phút trước' },
      n3: { title: 'Lô hóa đơn điện tử #88 đã xác thực thành công', time: '2 giờ trước' },
    },
  },
  CS: {
    roleTitle: 'Chăm sóc khách hàng',
    portalLabel: 'Cổng CSKH',
    greetingSummary: 'Bạn có phiếu hỗ trợ ưu tiên đang chờ phản hồi đầu tiên và lịch gọi hướng dẫn.',
    performanceTitle: 'Chất lượng SLA & CSAT',
    bestMetricLabel: 'Kênh hiệu quả nhất:',
    bestMetricUnit: 'Chat trực tuyến (98.1%)',
    allActionLabel: 'Tất cả phiếu',
    ringsTitle: 'Độ phủ hỗ trợ',
    contactsTitle: 'Khách hàng VIP & Điều phối',
    eventsTitle: 'Lịch phiên hỗ trợ khách hàng',
    newRecordLabel: 'Tạo phiếu hỗ trợ',
    headlineTopics: {
      December: 'Tỷ lệ xử lý lần đầu & chỉ số hài lòng CSAT',
      November: 'Tỷ lệ xử lý lần đầu & chỉ số hài lòng CSAT',
      October: 'Tỷ lệ xử lý lần đầu & chỉ số hài lòng CSAT',
    },
    barLabels: {
      b1: 'Chat live',
      b2: 'Email',
      b3: 'Hướng dẫn',
      b4: 'Hỏi đáp phí',
      b5: 'Hỗ trợ API',
      b6: 'Chăm sóc VIP',
    },
    ringLabels: {
      r1: 'Phản hồi <15p',
      r2: 'Đánh giá 5★',
      r3: 'Xong lần đầu',
      r4: 'Sức khỏe VIP',
      r5: 'Tài liệu tự tra',
      r6: 'Giữ chân KH',
    },
    contactDepartments: {
      c1: 'Horizon Labs · Trưởng nhóm Pro Studio',
      c2: 'Hỗ trợ kỹ thuật API & Bảo mật cấp 2',
    },
    scheduleSlots: {
      s1: { title: 'Hướng dẫn triển khai VIP — Horizon Labs', meta: '10:00 - 10:45 · Gọi video' },
      s2: { title: 'Đồng bộ xử lý phiếu nâng cao với KT', meta: '11:30 - 12:00 · 3 ca chuyển tiếp' },
      s3: { title: 'Đánh giá định kỳ QBR — Kinetix Studio', meta: '14:00 - 14:45 · Sức khỏe tài khoản' },
      s4: { title: 'Cập nhật bài viết Trung tâm trợ giúp', meta: '16:00 - 16:45 · Kho hướng dẫn' },
      s5: { title: 'Gọi theo dõi khách hàng dùng thử Pro', meta: '09:30 - 10:30 · 6 đội nhóm' },
      s6: { title: 'Tổng kết chỉ số CSAT hàng tháng', meta: '15:00 - 15:45 · Nhóm CSKH' },
    },
    events: {
      e1: { title: 'Hội thảo hướng dẫn sử dụng & Hỏi đáp trực tiếp', dateLabel: '26/11/2026', timeLabel: '15:00', category: 'Hội thảo' },
      e2: { title: 'Đồng bộ kịch bản gia hạn khách hàng doanh nghiệp', dateLabel: '02/12/2026', timeLabel: '10:30', category: 'Giữ chân' },
    },
    records: {
      'cs-1': {
        title: 'Hỗ trợ làm mới cấu hình SAML SSO',
        subtitle: 'Horizon Labs · Đã chờ phản hồi 9 phút',
        owner: 'Hàng chờ VIP',
        metricValue: 'Khẩn cấp',
        date: 'Hôm nay, 09:42',
        actionLabel: 'Xử lý ngay',
        completedLabel: 'Đã xử lý',
      },
      'cs-2': {
        title: 'Xuất dữ liệu không gian làm việc sang Notion',
        subtitle: 'Maya Lin · Yêu cầu mẫu xuất hàng loạt',
        owner: 'Chat live',
        metricValue: 'Ưu tiên cao',
        date: 'Hôm nay, 09:10',
        actionLabel: 'Phản hồi & Đóng',
        completedLabel: 'Đã xử lý',
      },
      'cs-3': {
        title: 'Kinetix Studio — Triển khai 25 tài khoản',
        subtitle: 'Đã lên lịch đào tạo & nhập bộ mẫu làm việc',
        owner: 'Quản lý CS',
        metricValue: '98% CSAT',
        date: 'Hôm nay',
        actionLabel: 'Hoàn tất',
        completedLabel: 'Đã bàn giao',
      },
      'cs-4': {
        title: 'Hướng dẫn thiết lập Kho lưu trữ bảo mật',
        subtitle: 'Đã cập nhật hình minh họa & bước tạo API token',
        owner: 'Nhóm tài liệu',
        metricValue: '4.9 ★',
        date: 'Hôm qua',
        actionLabel: 'Xuất bản',
        completedLabel: 'Đã xuất bản',
      },
    },
    notifications: {
      n1: { title: 'Phiếu khẩn cấp TCK-308 cần phản hồi trong 15 phút', time: '4 phút trước' },
      n2: { title: 'Horizon Labs đánh giá cuộc gọi hướng dẫn 5/5 sao', time: '32 phút trước' },
      n3: { title: '2 phiếu chuyển sang Kỹ thuật (KT) đã được khắc phục', time: '2 giờ trước' },
    },
  },
  KT: {
    roleTitle: 'Kỹ thuật',
    portalLabel: 'Vận hành Kỹ thuật',
    greetingSummary: 'Có bản dựng staging sẵn sàng phát hành và sự cố kỹ thuật đang được theo dõi.',
    performanceTitle: 'Độ tin cậy dịch vụ',
    bestMetricLabel: 'Cổng phản hồi nhanh nhất:',
    bestMetricUnit: 'Inference API (18ms)',
    allActionLabel: 'Tất cả dịch vụ',
    ringsTitle: 'Sức khỏe Node & Kiểm thử',
    contactsTitle: 'Trưởng nhóm Kỹ thuật',
    eventsTitle: 'Mốc phát hành sắp tới',
    newRecordLabel: 'Kích hoạt triển khai',
    headlineTopics: {
      December: 'Độ trễ P95 API & tỷ lệ xử lý thành công',
      November: 'Độ trễ P95 API & tỷ lệ xử lý thành công',
      October: 'Độ trễ P95 API & tỷ lệ xử lý thành công',
    },
    barLabels: {
      b1: 'Suy luận AI',
      b2: 'Vector DB',
      b3: 'Cổng Auth',
      b4: 'Xử lý Video',
      b5: 'Webhook',
      b6: 'Cache CDN',
    },
    ringLabels: {
      r1: 'Đạt kiểm thử',
      r2: 'Cụm GPU',
      r3: 'Không lỗi',
      r4: 'Build CI/CD',
      r5: 'Kết nối Vault',
      r6: 'Đồng bộ Edge',
    },
    contactDepartments: {
      c1: 'Kiến trúc định tuyến mô hình & Edge',
      c2: 'Cầu nối xử lý sự cố từ CSKH',
    },
    scheduleSlots: {
      s1: { title: 'Triển khai thử nghiệm v4.2.8', meta: '10:00 - 10:45 · Cụm Asia-SE1' },
      s2: { title: 'Tối ưu chỉ mục Vector DB', meta: '11:30 - 12:15 · Không gián đoạn' },
      s3: { title: 'Xử lý phiếu chuyển từ CSKH', meta: '14:00 - 14:45 · Thử lại Webhook' },
      s4: { title: 'Đánh giá độ trễ P95 toàn hệ thống', meta: '16:30 - 17:00 · Mục tiêu SLA' },
      s5: { title: 'Mở rộng bộ định tuyến đa mô hình', meta: '09:30 - 10:30 · Production' },
      s6: { title: 'Kiểm thử chuyển đổi dự phòng DR', meta: '15:00 - 16:00 · Vùng dự phòng' },
    },
    events: {
      e1: { title: 'Nâng cấp luồng xử lý AstraAI Engine v4.3', dateLabel: '29/11/2026', timeLabel: '23:00', category: 'Phát hành' },
      e2: { title: 'Hội thảo Kiến trúc & Bảo mật Kỹ thuật', dateLabel: '05/12/2026', timeLabel: '14:30', category: 'Kỹ thuật' },
    },
    records: {
      'kt-1': {
        title: 'Tăng đột biến lỗi thử lại chữ ký Webhook',
        subtitle: 'Tỷ lệ mã 502 tăng nhẹ trên kết nối Slack mở rộng',
        owner: 'Nhóm Edge',
        metricValue: 'Mức SEV-2',
        date: 'Hôm nay, 09:20',
        actionLabel: 'Khắc phục',
        completedLabel: 'Đã ổn định',
      },
      'kt-2': {
        title: 'Bộ định tuyến AI v4.2.8-rc2',
        subtitle: 'Vượt qua 142 bài kiểm thử tích hợp trên staging',
        owner: 'CI/CD Bot',
        metricValue: '18ms P95',
        date: 'Hôm nay, 08:55',
        actionLabel: 'Đẩy lên Prod',
        completedLabel: 'Đang chạy',
      },
      'kt-3': {
        title: 'Tự động mở rộng phân vùng Vector Memory',
        subtitle: 'Cụm SG-01 đang vận hành ở mức 68% tải',
        owner: 'Hạ tầng',
        metricValue: '99.98%',
        date: 'Hôm nay',
        actionLabel: 'Kiểm tra tải',
        completedLabel: 'Ổn định',
      },
      'kt-4': {
        title: 'Sao lưu mã hóa Vault định kỳ',
        subtitle: 'Đã đối chiếu mã kiểm SHA-256 trên 3 bản sao',
        owner: 'Lưu trữ',
        metricValue: 'Đạt 100%',
        date: 'Hôm qua',
        actionLabel: 'Chạy lại',
        completedLabel: 'Đã xác minh',
      },
    },
    notifications: {
      n1: { title: 'Sự cố SEV-2 INC-704 vừa ghi nhận trên cổng Slack webhook', time: '7 phút trước' },
      n2: { title: 'Bản phát hành REL-428 đã đạt kiểm thử staging', time: '28 phút trước' },
      n3: { title: 'Bản sao lưu kho lưu trữ ban đêm đã hoàn tất', time: '4 giờ trước' },
    },
  },
  HR: {
    roleTitle: 'Tuyển dụng',
    portalLabel: 'Cổng Nhân sự',
    greetingSummary: 'Bạn có hồ sơ ứng viên nổi bật chờ đánh giá và lịch phỏng vấn hôm nay.',
    performanceTitle: 'Tốc độ tuyển dụng',
    bestMetricLabel: 'Vị trí tuyển tốt nhất:',
    bestMetricUnit: 'Kỹ sư AI & Frontend',
    allActionLabel: 'Tất cả vị trí',
    ringsTitle: 'Phễu tuyển dụng',
    contactsTitle: 'Quản lý tuyển dụng',
    eventsTitle: 'Sự kiện tuyển dụng & Hội nhập',
    newRecordLabel: 'Thêm ứng viên',
    headlineTopics: {
      December: 'Tỷ lệ nhận thư mời làm việc & hoàn thành phỏng vấn',
      November: 'Tỷ lệ nhận thư mời làm việc & hoàn thành phỏng vấn',
      October: 'Tỷ lệ nhận thư mời làm việc & hoàn thành phỏng vấn',
    },
    barLabels: {
      b1: 'Nghiên cứu AI',
      b2: 'Frontend',
      b3: 'Backend',
      b4: 'Thiết kế',
      b5: 'CSKH',
      b6: 'Tài chính',
    },
    ringLabels: {
      r1: 'Nhận Offer',
      r2: 'Đạt lọc CV',
      r3: 'Qua vòng Tech',
      r4: 'Đã hội nhập',
      r5: 'Giới thiệu',
      r6: 'Giữ nhân sự',
    },
    contactDepartments: {
      c1: 'Trưởng nhóm tuyển dụng Nghiên cứu & An toàn AI',
      c2: 'Đánh giá Portfolio Thiết kế Sản phẩm & Thương hiệu',
    },
    scheduleSlots: {
      s1: { title: 'Kỹ sư React Cao cấp — Vòng cuối', meta: '10:00 - 11:00 · Phạm Gia Huy' },
      s2: { title: 'Thiết kế AI Prompt — Xem Portfolio', meta: '11:30 - 12:15 · Lê Thảo Vy' },
      s3: { title: 'Định hướng nhân sự mới gia nhập', meta: '14:00 - 15:00 · 3 thành viên mới' },
      s4: { title: 'Họp kế hoạch nhân sự Quý 1', meta: '16:00 - 16:45 · Tài chính & Kỹ thuật' },
      s5: { title: 'Sàng lọc Kỹ sư Hệ thống phân tán', meta: '09:30 - 10:15 · Hoàng Minh Quân' },
      s6: { title: 'Thống nhất mức đãi ngộ thư mời', meta: '14:30 - 15:15 · Hội đồng lương' },
    },
    events: {
      e1: { title: 'Ngày hội Kỹ thuật & Giao lưu Tuyển dụng AstraAI', dateLabel: '04/12/2026', timeLabel: '18:00', category: 'Tuyển dụng' },
      e2: { title: 'Khóa hội nhập nhân sự mới tháng 12', dateLabel: '07/12/2026', timeLabel: '09:30', category: 'Hội nhập' },
    },
    records: {
      'hr-1': {
        title: 'Phạm Gia Huy',
        subtitle: 'Kỹ sư Frontend Cao cấp · Điểm đánh giá 94/100',
        owner: 'Frontend',
        metricValue: 'Vòng cuối',
        date: 'Hôm nay, 10:00',
        actionLabel: 'Gửi Offer',
        completedLabel: 'Đã gửi Offer',
      },
      'hr-2': {
        title: 'Lê Thảo Vy',
        subtitle: 'Thiết kế Sản phẩm · Portfolio đã vào danh sách rút gọn',
        owner: 'Thiết kế',
        metricValue: 'Phỏng vấn',
        date: 'Hôm nay, 11:30',
        actionLabel: 'Chuyển vòng',
        completedLabel: 'Đã chọn',
      },
      'hr-3': {
        title: 'Kỹ sư Hệ thống phân tán (Staff)',
        subtitle: '34 hồ sơ ứng tuyển · 5 ứng viên ở vòng kỹ thuật',
        owner: 'Backend',
        metricValue: '2 chỉ tiêu',
        date: 'Đang mở',
        actionLabel: 'Đóng vị trí',
        completedLabel: 'Đã tuyển đủ',
      },
      'hr-4': {
        title: 'Vũ Quốc Khánh — Cấp phát thiết bị & Laptop',
        subtitle: 'Gia nhập đội CSKH · Đang chờ cấp thẻ nhân viên',
        owner: 'Nhân sự',
        metricValue: 'Ngày 1',
        date: 'Hôm qua',
        actionLabel: 'Xác nhận',
        completedLabel: 'Đã hội nhập',
      },
    },
    notifications: {
      n1: { title: 'Buổi phỏng vấn vòng cuối của Phạm Gia Huy bắt đầu lúc 10:00', time: '14 phút trước' },
      n2: { title: 'Nhận thêm 6 hồ sơ mới cho vị trí Nghiên cứu AI', time: '1 giờ trước' },
      n3: { title: 'Hoàn tất danh mục hội nhập cho Vũ Quốc Khánh', time: '3 giờ trước' },
    },
  },
  KH: {
    roleTitle: 'Khách hàng',
    portalLabel: 'Không gian Sáng tạo',
    greetingSummary: 'Bạn có luồng AI đang sẵn sàng chạy và mẫu công việc mới được cập nhật.',
    performanceTitle: 'Hiệu suất không gian làm việc',
    bestMetricLabel: 'Luồng hiệu quả nhất:',
    bestMetricUnit: 'Báo cáo nghiên cứu nhanh',
    allActionLabel: 'Tất cả luồng',
    ringsTitle: 'Hạn mức hàng tháng',
    contactsTitle: 'Cố vấn hỗ trợ của bạn',
    eventsTitle: 'Sự kiện cộng đồng',
    newRecordLabel: 'Tạo dự án AI mới',
    headlineTopics: {
      December: 'Thời gian tiết kiệm mỗi tuần & độ chính xác gợi ý',
      November: 'Thời gian tiết kiệm mỗi tuần & độ chính xác gợi ý',
      October: 'Thời gian tiết kiệm mỗi tuần & độ chính xác gợi ý',
    },
    barLabels: {
      b1: 'Tóm tắt',
      b2: 'Viết nội dung',
      b3: 'Hỗ trợ Code',
      b4: 'Kiểm dữ liệu',
      b5: 'Kịch bản',
      b6: 'Đồng bộ Vault',
    },
    ringLabels: {
      r1: 'Lượt tóm tắt',
      r2: 'Nội dung sáng tạo',
      r3: 'Tổng hợp mã',
      r4: 'Riêng tư Vault',
      r5: 'Chia sẻ nhóm',
      r6: 'Hạn mức còn',
    },
    contactDepartments: {
      c1: 'Hướng dẫn làm quen & tối ưu câu lệnh',
      c2: 'Tích hợp API & Kho lưu trữ bảo mật',
    },
    scheduleSlots: {
      s1: { title: 'Bản nháp chiến dịch ra mắt Quý 4', meta: '10:00 - 10:30 · Studio Sáng tạo' },
      s2: { title: 'Tổng hợp tài liệu đặc tả sản phẩm', meta: '11:30 - 12:15 · Hồ sơ nghiên cứu' },
      s3: { title: 'Tư vấn 1:1 tối ưu quy trình làm việc', meta: '13:30 - 14:00 · Với Minh Anh (CS)' },
      s4: { title: 'Kiểm tra ẩn dữ liệu nhạy cảm PII', meta: '15:30 - 16:00 · Kho mã hóa' },
      s5: { title: 'Chạy lộ trình Sprint hàng tuần', meta: '09:30 - 10:15 · Thư viện mẫu' },
      s6: { title: 'Rà soát bảng phân cảnh nhóm', meta: '14:00 - 14:45 · 6 phân cảnh' },
    },
    events: {
      e1: { title: 'Ngày hội Sáng tạo AstraAI — Trình diễn quy trình mới', dateLabel: '14/12/2026', timeLabel: '12:00', category: 'Trình diễn' },
      e2: { title: 'Hội thảo trực tuyến: Thư viện câu lệnh & Bảo mật dữ liệu', dateLabel: '21/12/2026', timeLabel: '11:00', category: 'Trực tuyến' },
    },
    records: {
      'kh-1': {
        title: 'Tổng hợp mức độ đón nhận sản phẩm Q4',
        subtitle: 'Tài liệu nghiên cứu · Sẵn sàng chạy & xuất tệp',
        owner: 'Năng suất',
        metricValue: '12 giây',
        date: 'Hôm nay',
        actionLabel: 'Chạy quy trình',
        completedLabel: 'Đã tạo',
      },
      'kh-2': {
        title: 'Kịch bản truyền thông & Ra mắt chiến dịch',
        subtitle: '3 hướng tiêu đề + bộ giọng văn tùy chỉnh',
        owner: 'Sáng tạo',
        metricValue: '10 giây',
        date: 'Hôm nay',
        actionLabel: 'Dùng mẫu',
        completedLabel: 'Sẵn sàng',
      },
      'kh-3': {
        title: 'Gói Sáng tạo Miễn phí (50 lượt/tháng)',
        subtitle: 'Đã bật mã hóa AES-256 · Còn lại 44 lượt chạy',
        owner: 'Gói dịch vụ',
        metricValue: '0 đ / tháng',
        date: 'Đang kích hoạt',
        actionLabel: 'Kiểm tra gói',
        completedLabel: 'Đang hoạt động',
      },
      'kh-4': {
        title: 'Bật tính năng chia sẻ mẫu cho cả nhóm',
        subtitle: 'Đã gửi tới bộ phận Chăm sóc khách hàng (CS)',
        owner: 'Hỗ trợ',
        metricValue: 'Đang mở',
        date: 'Hôm qua',
        actionLabel: 'Đánh dấu xong',
        completedLabel: 'Đã đóng',
      },
    },
    notifications: {
      n1: { title: 'Mẫu Báo cáo nghiên cứu nhanh vừa được thêm vào studio', time: '10 phút trước' },
      n2: { title: 'Đã xác minh mã hóa không lưu vết cho không gian của bạn', time: '2 giờ trước' },
      n3: { title: 'Đã xác nhận suất tham dự sự kiện Creator Fest 2026', time: '1 ngày trước' },
    },
  },
};

export function localizeDashboardConfig(
  config: RoleDashboardConfig,
  lang: DashboardLang,
): RoleDashboardConfig {
  if (lang === 'ENG') {
    return config;
  }

  const bundle = ROLE_VI_BUNDLES[config.roleCode] ?? ROLE_VI_BUNDLES.KH;

  return {
    ...config,
    roleTitle: bundle.roleTitle,
    portalLabel: bundle.portalLabel,
    greetingSummary: bundle.greetingSummary,
    performanceTitle: bundle.performanceTitle,
    bestMetricLabel: bundle.bestMetricLabel,
    bestMetricUnit: bundle.bestMetricUnit,
    allActionLabel: bundle.allActionLabel,
    ringsTitle: bundle.ringsTitle,
    contactsTitle: bundle.contactsTitle,
    eventsTitle: bundle.eventsTitle,
    newRecordLabel: bundle.newRecordLabel,
    performanceByMonth: {
      December: {
        ...config.performanceByMonth.December,
        headlineTopic: bundle.headlineTopics.December,
        bars: config.performanceByMonth.December.bars.map((b) => ({
          ...b,
          label: bundle.barLabels[b.id] ?? b.label,
        })),
      },
      November: {
        ...config.performanceByMonth.November,
        headlineTopic: bundle.headlineTopics.November,
        bars: config.performanceByMonth.November.bars.map((b) => ({
          ...b,
          label: bundle.barLabels[b.id] ?? b.label,
        })),
      },
      October: {
        ...config.performanceByMonth.October,
        headlineTopic: bundle.headlineTopics.October,
        bars: config.performanceByMonth.October.bars.map((b) => ({
          ...b,
          label: bundle.barLabels[b.id] ?? b.label,
        })),
      },
    },
    ringsByMonth: {
      December: config.ringsByMonth.December.map((r) => ({
        ...r,
        label: bundle.ringLabels[r.id] ?? r.label,
      })),
      November: config.ringsByMonth.November.map((r) => ({
        ...r,
        label: bundle.ringLabels[r.id] ?? r.label,
      })),
      October: config.ringsByMonth.October.map((r) => ({
        ...r,
        label: bundle.ringLabels[r.id] ?? r.label,
      })),
    },
    linkedContacts: config.linkedContacts.map((c) => ({
      ...c,
      department: bundle.contactDepartments[c.id] ?? c.department,
    })),
    scheduleByDay: {
      Today: config.scheduleByDay.Today.map((s) => ({
        ...s,
        title: bundle.scheduleSlots[s.id]?.title ?? s.title,
        meta: bundle.scheduleSlots[s.id]?.meta ?? s.meta,
      })),
      Tomorrow: config.scheduleByDay.Tomorrow.map((s) => ({
        ...s,
        title: bundle.scheduleSlots[s.id]?.title ?? s.title,
        meta: bundle.scheduleSlots[s.id]?.meta ?? s.meta,
      })),
    },
    upcomingEvents: config.upcomingEvents.map((e) => ({
      ...e,
      title: bundle.events[e.id]?.title ?? e.title,
      dateLabel: bundle.events[e.id]?.dateLabel ?? e.dateLabel,
      timeLabel: bundle.events[e.id]?.timeLabel ?? e.timeLabel,
      category: bundle.events[e.id]?.category ?? e.category,
    })),
    initialRecords: config.initialRecords.map((rec) => {
      const viRec = bundle.records[rec.id];
      if (!viRec) return rec;
      return {
        ...rec,
        title: viRec.title,
        subtitle: viRec.subtitle,
        owner: viRec.owner,
        metricValue: viRec.metricValue,
        date: viRec.date,
        actionLabel: viRec.actionLabel,
        completedLabel: viRec.completedLabel,
      };
    }),
    initialNotifications: config.initialNotifications.map((n) => ({
      ...n,
      title: bundle.notifications[n.id]?.title ?? n.title,
      time: bundle.notifications[n.id]?.time ?? n.time,
    })),
  };
}

export function localizeRoleRecords(
  records: RoleRecord[],
  roleCode: UserRoleCode,
  lang: DashboardLang,
): RoleRecord[] {
  if (lang === 'ENG') return records;
  const bundle = ROLE_VI_BUNDLES[roleCode] ?? ROLE_VI_BUNDLES.KH;
  return records.map((rec) => {
    const viRec = bundle.records[rec.id];
    if (!viRec) {
      return {
        ...rec,
        date: rec.date === 'Just now' ? 'Vừa xong' : rec.date,
        owner: rec.owner === 'You' ? 'Bạn' : rec.owner,
        metricValue:
          rec.assignedRole && rec.metricValue === `${rec.assignedRole} Role`
            ? `Vai trò ${rec.assignedRole}`
            : rec.metricValue,
      };
    }
    return {
      ...rec,
      title: viRec.title,
      subtitle:
        rec.assignedRole && rec.status === 'completed'
          ? `${viRec.subtitle.split('·')[0].trim()} · Đã gán ${rec.assignedRole}`
          : viRec.subtitle,
      owner: viRec.owner,
      metricValue:
        rec.assignedRole && rec.status === 'completed'
          ? `Vai trò ${rec.assignedRole}`
          : viRec.metricValue,
      date: viRec.date,
      actionLabel: viRec.actionLabel,
      completedLabel: viRec.completedLabel,
    };
  });
}

export function getDashboardMonthLabel(month: DashboardMonth, lang: DashboardLang): string {
  if (lang === 'ENG') return month;
  switch (month) {
    case 'December':
      return 'Tháng 12';
    case 'November':
      return 'Tháng 11';
    case 'October':
      return 'Tháng 10';
  }
}

export function getScheduleDayLabel(day: ScheduleDayFilter, lang: DashboardLang): string {
  if (lang === 'ENG') return day;
  return day === 'Today' ? 'Hôm nay' : 'Ngày mai';
}

export function formatDynamicScheduleDateLabel(
  day: ScheduleDayFilter,
  lang: DashboardLang,
  now: Date = new Date(),
): string {
  const target = new Date(now);
  if (day === 'Tomorrow') {
    target.setDate(target.getDate() + 1);
  }
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const yyyy = target.getFullYear();
  const base = getScheduleDayLabel(day, lang);
  return `${base} (${dd}/${mm}/${yyyy})`;
}

export function getRecordStatusLabel(status: RecordStatus, lang: DashboardLang): string {
  if (lang === 'ENG') {
    switch (status) {
      case 'pending':
        return 'Pending';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      case 'alert':
        return 'Attention';
    }
  }
  switch (status) {
    case 'pending':
      return 'Chờ duyệt';
    case 'in_progress':
      return 'Đang xử lý';
    case 'completed':
      return 'Hoàn tất';
    case 'alert':
      return 'Cần chú ý';
  }
}

export function getRingHealthLabel(percent: number, lang: DashboardLang): string {
  if (lang === 'ENG') {
    if (percent >= 95) return 'Optimal';
    if (percent >= 80) return 'Stable';
    return 'Monitor';
  }
  if (percent >= 95) return 'Tốt';
  if (percent >= 80) return 'Ổn định';
  return 'Theo dõi';
}

export function computeOverviewKpis(
  config: RoleDashboardConfig,
  records: RoleRecord[],
  lang: DashboardLang,
): OverviewKpiCard[] {
  const total = records.length;
  const completed = records.filter((r) => r.status === 'completed').length;
  const alerts = records.filter((r) => r.status === 'alert').length;
  const pendingOrActive = total - completed;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 100;
  const headline = config.performanceByMonth.December.headlineValue;

  if (lang === 'ENG') {
    return [
      {
        id: 'kpi-pending',
        label: 'Action Queue',
        value: String(pendingOrActive),
        helper: `${total} total items`,
        tone: 'indigo',
      },
      {
        id: 'kpi-done',
        label: 'Completed',
        value: `${completionRate}%`,
        helper: `${completed}/${total} processed`,
        tone: 'emerald',
      },
      {
        id: 'kpi-sla',
        label: config.performanceTitle,
        value: headline,
        helper: config.bestMetricUnit,
        tone: 'amber',
      },
      {
        id: 'kpi-alerts',
        label: 'Priority Alerts',
        value: String(alerts),
        helper: alerts > 0 ? 'Needs review' : 'All clear',
        tone: alerts > 0 ? 'rose' : 'emerald',
      },
    ];
  }

  return [
    {
      id: 'kpi-pending',
      label: 'Đang chờ xử lý',
      value: String(pendingOrActive),
      helper: `Trên tổng ${total} hạng mục`,
      tone: 'indigo',
    },
    {
      id: 'kpi-done',
      label: 'Tỷ lệ hoàn tất',
      value: `${completionRate}%`,
      helper: `Đã xong ${completed}/${total} mục`,
      tone: 'emerald',
    },
    {
      id: 'kpi-sla',
      label: config.roleCode === 'AD' ? 'Độ ổn định SLA' : config.performanceTitle,
      value: config.roleCode === 'AD' ? `${headline}%` : headline,
      helper: config.bestMetricUnit,
      tone: 'indigo',
    },
    {
      id: 'kpi-alerts',
      label: 'Cảnh báo ưu tiên',
      value: String(alerts),
      helper: alerts > 0 ? 'Cần kiểm tra ngay' : 'Hệ thống an toàn',
      tone: alerts > 0 ? 'rose' : 'emerald',
    },
  ];
}

function nVal(kpis: Record<string, unknown>, key: string): number {
  const v = Number(kpis[key] ?? 0);
  return Number.isFinite(v) ? v : 0;
}

export function computeRealOverviewKpis(
  role: UserRoleCode,
  kpis: Record<string, unknown>,
  lang: DashboardLang,
): OverviewKpiCard[] {
  const isVn = lang === 'VN';
  if (role === 'AD') {
    const pendingEx = nVal(kpis, 'pendingExceptionsCount');
    const pendingOnb = nVal(kpis, 'pendingOnboardingCount');
    return [
      {
        id: 'kpi-staff',
        label: isVn ? 'Nhân sự đang hoạt động' : 'Active Staff',
        value: String(nVal(kpis, 'staffAccountsCount')),
        helper: isVn ? 'MongoDB staff_accounts' : 'MongoDB staff_accounts',
        tone: 'indigo',
      },
      {
        id: 'kpi-orders-projects',
        label: isVn ? 'Đơn hàng / Dự án' : 'Orders / Projects',
        value: `${nVal(kpis, 'ordersCount')} / ${nVal(kpis, 'projectsCount')}`,
        helper: isVn
          ? `${nVal(kpis, 'requestsCount')} yêu cầu dịch vụ`
          : `${nVal(kpis, 'requestsCount')} service requests`,
        tone: 'emerald',
      },
      {
        id: 'kpi-approvals',
        label: isVn ? 'Chờ duyệt ngoại lệ & NS' : 'Pending Approvals',
        value: String(pendingEx + pendingOnb),
        helper: isVn
          ? `${pendingEx} ngoại lệ · ${pendingOnb} onboarding`
          : `${pendingEx} exceptions · ${pendingOnb} onboarding`,
        tone: pendingEx + pendingOnb > 0 ? 'amber' : 'emerald',
      },
      {
        id: 'kpi-audit',
        label: isVn ? 'Ticket mở / Audit log' : 'Open Tickets / Audits',
        value: `${nVal(kpis, 'openTicketsCount')} / ${nVal(kpis, 'recentAuditCount')}`,
        helper: isVn
          ? `${nVal(kpis, 'activePoliciesCount')} chính sách hiệu lực`
          : `${nVal(kpis, 'activePoliciesCount')} active policies`,
        tone: nVal(kpis, 'openTicketsCount') > 0 ? 'rose' : 'indigo',
      },
    ];
  }

  if (role === 'ACC') {
    const verifiedMap = (kpis.verifiedTotalByCurrency ?? {}) as Record<string, number>;
    const vndTotal = Number(verifiedMap.VND ?? 0);
    return [
      {
        id: 'kpi-awaiting-pay',
        label: isVn ? 'Thanh toán chờ đối soát' : 'Awaiting Reconciliation',
        value: String(nVal(kpis, 'awaitingVerificationPaymentsCount')),
        helper: isVn ? 'Chứng từ chuyển khoản' : 'Manual bank receipts',
        tone: nVal(kpis, 'awaitingVerificationPaymentsCount') > 0 ? 'amber' : 'emerald',
      },
      {
        id: 'kpi-verified-pay',
        label: isVn ? 'Đã xác nhận thu' : 'Verified Payments',
        value: String(nVal(kpis, 'verifiedPaymentsCount')),
        helper: `${new Intl.NumberFormat('vi-VN').format(vndTotal)} VND`,
        tone: 'emerald',
      },
      {
        id: 'kpi-settlement',
        label: isVn ? 'Đơn chờ quyết toán' : 'Awaiting Settlement',
        value: String(nVal(kpis, 'ordersAwaitingSettlementCount')),
        helper: isVn ? 'Mốc đã nghiệm thu' : 'Accepted delivery gates',
        tone: 'indigo',
      },
      {
        id: 'kpi-refunds',
        label: isVn ? 'Hoàn tiền đang chờ' : 'Pending Refunds',
        value: String(nVal(kpis, 'refundPendingCount')),
        helper: isVn
          ? `${nVal(kpis, 'unreadNotificationsCount')} thông báo mới`
          : `${nVal(kpis, 'unreadNotificationsCount')} unread alerts`,
        tone: nVal(kpis, 'refundPendingCount') > 0 ? 'rose' : 'emerald',
      },
    ];
  }

  if (role === 'CS') {
    return [
      {
        id: 'kpi-submitted',
        label: isVn ? 'Yêu cầu mới tiếp nhận' : 'Submitted Intake',
        value: String(nVal(kpis, 'submittedRequestsCount')),
        helper: isVn
          ? `${nVal(kpis, 'underReviewRequestsCount')} đang thẩm định`
          : `${nVal(kpis, 'underReviewRequestsCount')} under review`,
        tone: nVal(kpis, 'submittedRequestsCount') > 0 ? 'amber' : 'indigo',
      },
      {
        id: 'kpi-quotes',
        label: isVn ? 'Báo giá nháp / đã gửi' : 'Active Quotes',
        value: String(nVal(kpis, 'pendingQuotesCount')),
        helper: isVn ? 'Chờ KH phản hồi' : 'Awaiting client response',
        tone: 'indigo',
      },
      {
        id: 'kpi-tickets',
        label: isVn ? 'Phiếu hỗ trợ đang mở' : 'Open Support Tickets',
        value: String(nVal(kpis, 'openTicketsCount')),
        helper: isVn ? 'Cần phản hồi SLA' : 'Active support queue',
        tone: nVal(kpis, 'openTicketsCount') > 0 ? 'rose' : 'emerald',
      },
      {
        id: 'kpi-contacts',
        label: isVn ? 'Liên hệ công khai chờ xử lý' : 'Open Contact Leads',
        value: String(nVal(kpis, 'contactTicketsCount')),
        helper: isVn ? 'Chuyển đổi thành ticket' : 'Ready to convert',
        tone: 'emerald',
      },
    ];
  }

  if (role === 'KT') {
    return [
      {
        id: 'kpi-assess',
        label: isVn ? 'Khảo sát kỹ thuật được giao' : 'Assigned Assessments',
        value: String(nVal(kpis, 'assignedAssessmentsCount')),
        helper: isVn ? 'Chờ đánh giá khả thi' : 'Feasibility queue',
        tone: nVal(kpis, 'assignedAssessmentsCount') > 0 ? 'amber' : 'indigo',
      },
      {
        id: 'kpi-projects',
        label: isVn ? 'Dự án đang tham gia' : 'Assigned Projects',
        value: String(nVal(kpis, 'activeProjectsCount')),
        helper: isVn ? 'Thành viên đang active' : 'Active memberships',
        tone: 'indigo',
      },
      {
        id: 'kpi-tasks',
        label: isVn ? 'Tác vụ đang thực hiện' : 'Open Tasks',
        value: String(nVal(kpis, 'openTasksCount')),
        helper: isVn ? 'TODO / IN_PROGRESS / BLOCKED' : 'TODO / IN_PROGRESS / BLOCKED',
        tone: 'emerald',
      },
      {
        id: 'kpi-rework',
        label: isVn ? 'Mốc cần chỉnh sửa (Rework)' : 'Rework Milestones',
        value: String(nVal(kpis, 'reworkMilestonesCount')),
        helper: isVn ? 'Cần nộp lại nghiệm thu' : 'Needs re-submission',
        tone: nVal(kpis, 'reworkMilestonesCount') > 0 ? 'rose' : 'emerald',
      },
    ];
  }

  if (role === 'HR') {
    return [
      {
        id: 'kpi-reqs',
        label: isVn ? 'Tin tuyển dụng đang đăng' : 'Published Job Posts',
        value: String(nVal(kpis, 'publishedJobPostsCount')),
        helper: isVn
          ? `${nVal(kpis, 'openRequisitionsCount')} đề xuất tuyển dụng`
          : `${nVal(kpis, 'openRequisitionsCount')} open requisitions`,
        tone: 'indigo',
      },
      {
        id: 'kpi-apps',
        label: isVn ? 'Hồ sơ ứng viên hoạt động' : 'Active Applications',
        value: String(nVal(kpis, 'activeApplicationsCount')),
        helper: isVn ? 'Đang lọc / phỏng vấn / offer' : 'Screening to Offer',
        tone: 'emerald',
      },
      {
        id: 'kpi-interviews',
        label: isVn ? 'Lịch phỏng vấn đã đặt' : 'Scheduled Interviews',
        value: String(nVal(kpis, 'scheduledInterviewsCount')),
        helper: isVn ? 'Kiểm tra chống trùng giờ' : 'Overlap-checked slots',
        tone: 'indigo',
      },
      {
        id: 'kpi-onboard',
        label: isVn ? 'Đề xuất Onboarding chờ AD' : 'Pending Onboarding',
        value: String(nVal(kpis, 'pendingOnboardingApprovalsCount')),
        helper: isVn ? 'HR đề xuất → AD duyệt' : 'HR propose → AD approve',
        tone: nVal(kpis, 'pendingOnboardingApprovalsCount') > 0 ? 'amber' : 'emerald',
      },
    ];
  }

  // KH
  return [
    {
      id: 'kpi-kh-req',
      label: isVn ? 'Yêu cầu dịch vụ của bạn' : 'Your Service Requests',
      value: String(nVal(kpis, 'myRequestsCount')),
      helper: isVn
        ? `${nVal(kpis, 'pendingQuotesCount')} báo giá chờ duyệt`
        : `${nVal(kpis, 'pendingQuotesCount')} quotes pending`,
      tone: 'indigo',
    },
    {
      id: 'kpi-kh-ord',
      label: isVn ? 'Đơn hàng / Dự án chạy' : 'Active Orders / Projects',
      value: `${nVal(kpis, 'activeOrdersCount')} / ${nVal(kpis, 'activeProjectsCount')}`,
      helper: isVn ? 'Đang triển khai' : 'In delivery',
      tone: 'emerald',
    },
    {
      id: 'kpi-kh-accept',
      label: isVn ? 'Mốc chờ bạn nghiệm thu' : 'Milestones to Accept',
      value: String(nVal(kpis, 'pendingAcceptanceMilestonesCount')),
      helper: isVn ? 'Kiểm tra bàn giao KT' : 'Submitted by engineering',
      tone: nVal(kpis, 'pendingAcceptanceMilestonesCount') > 0 ? 'amber' : 'emerald',
    },
    {
      id: 'kpi-kh-tickets',
      label: isVn ? 'Ticket hỗ trợ đang mở' : 'Open Support Tickets',
      value: String(nVal(kpis, 'openTicketsCount')),
      helper: isVn
        ? `${nVal(kpis, 'unreadNotificationsCount')} thông báo chưa đọc`
        : `${nVal(kpis, 'unreadNotificationsCount')} unread notifications`,
      tone: nVal(kpis, 'openTicketsCount') > 0 ? 'rose' : 'indigo',
    },
  ];
}

