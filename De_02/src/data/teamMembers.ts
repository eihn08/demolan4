export interface TeamMember {
  stt: number;
  name: string;
  role: string;
  scope: string;
  deliverables: string;
  criteria: string;
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    stt: 1,
    name: "Đỗ Ngọc Ánh",
    role: "Nhóm trưởng",
    scope: "Điều phối chung, kiểm duyệt 3 chốt kiểm tra, tổng hợp Báo cáo Điều hành & thuyết trình",
    deliverables: "Báo cáo Điều hành, Slide thuyết trình, nhật ký phê duyệt 3 chốt kiểm tra",
    criteria: "Đảm bảo tiến độ toàn nhóm, thống nhất số liệu báo cáo & trình bày mạch lạc trước Ban Giám đốc",
  },
  {
    stt: 2,
    name: "Vũ Ngọc Linh",
    role: "Thành viên",
    scope: "Thiết kế kiến trúc hệ thống, xây dựng 4 Skills & triển khai ứng dụng lên Vercel",
    deliverables: "Tài liệu kiến trúc hệ thống, Web App Next.js + FastAPI, cấu hình deploy Vercel",
    criteria: "Hệ thống chạy mượt trên localhost & Vercel, tách biệt 4 Skills độc lập và chặn lỗi đầu vào tức thì",
  },
  {
    stt: 3,
    name: "Lê Thị Kiều Trang",
    role: "Thành viên",
    scope: "Xử lý chuẩn hóa dữ liệu, đối soát 48.480 dòng sạch/cách ly/trùng lặp & kiểm soát chất lượng",
    deliverables: "clean.csv, quarantine.csv, duplicates.csv, quality_report.json",
    criteria: "Khớp 100% đối soát 48.480 dòng; không tự điền khuyết; chống nổ dòng khi ghép bảng",
  },
  {
    stt: 4,
    name: "Phạm Hà Ánh Ngọc",
    role: "Thành viên",
    scope: "Khám phá dữ liệu, trực quan hóa 4 biểu đồ & kiểm định giả thuyết kinh doanh",
    deliverables: "Báo cáo khám phá dữ liệu, 4 biểu đồ tiếng Việt, phân tích ngoại lai hợp lệ",
    criteria: "Đủ thống kê mô tả (ddof=1), giải thích chênh lệch Trung bình–Trung vị & 2 giả thuyết kinh doanh",
  },
  {
    stt: 5,
    name: "Nguyễn Phương Yến Nhi",
    role: "Thành viên",
    scope: "Tính toán hệ thống KPI, phân rã biến động Q3–Q4/2025 & thực hiện 8 kịch bản kiểm thử",
    deliverables: "Bảng 6 chỉ số kinh doanh, phân rã Q3–Q4 khớp 100%, qa_report.json (8/8 ĐẠT)",
    criteria: "Sai số đối soát độc lập < 1e-6; nạp lại replay_batch 2 lần không trùng khóa; thiếu cột dừng cứng",
  },
];

export const REPORT_DATE = "07/12/2026";
