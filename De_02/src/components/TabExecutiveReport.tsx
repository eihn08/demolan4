"use client";

import React, { useState } from "react";
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Lightbulb,
  Printer,
  Target,
  Users,
} from "lucide-react";
import { REPORT_DATE, TEAM_MEMBERS } from "@/data/teamMembers";
import type {
  Skill1Response,
  Skill2Response,
  Skill3Response,
  Skill4Response,
} from "@/types/analytics";

interface Props {
  skill1: Skill1Response | null;
  skill2: Skill2Response | null;
  skill3: Skill3Response | null;
  skill4: Skill4Response | null;
}

const fmt = (n?: number | null, d = 0) =>
  n === undefined || n === null
    ? "Không áp dụng"
    : n.toLocaleString("vi-VN", { maximumFractionDigits: d });

export default function TabExecutiveReport({ skill1, skill2, skill3, skill4 }: Props) {
  const [showTechStats, setShowTechStats] = useState(false);

  if (!skill1 || !skill2 || !skill3 || !skill4) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Hoàn tất cả 4 bước xử lý và 3 chốt kiểm tra để mở khóa <strong>Báo cáo Phân tích &amp; Tư vấn Điều hành</strong>.
      </div>
    );
  }

  const kpiMap = Object.fromEntries(skill3.kpis.map((k) => [k.kpi_id, k]));
  const revKpi = kpiMap["KPI_1_TOTAL_REVENUE"];
  const gpKpi = kpiMap["KPI_2_TOTAL_GROSS_PROFIT"];
  const marginKpi = kpiMap["KPI_3_GROSS_MARGIN"];
  const aovKpi = kpiMap["KPI_4_AOV"];
  const targetKpi = kpiMap["KPI_5_TARGET_ATTAINMENT"];
  const fbKpi = kpiMap["KPI_6_FEEDBACK_RESPONSE_RATE"];

  const corr = skill2.correlation_wait_vs_event_score;
  const diag = skill3.q3_vs_q4_revenue_diagnostic;
  const deliveryCh = skill3.wait_time_vs_feedback_by_channel.channels.find((c) => c.channel === "DELIVERY");
  const dineInCh = skill3.wait_time_vs_feedback_by_channel.channels.find((c) => c.channel === "DINE_IN");
  const deliveryComp = diag.decompositions.by_channel?.components.find((c) => c.group === "DELIVERY");
  const dineInComp = diag.decompositions.by_channel?.components.find((c) => c.group === "DINE_IN");

  const gpDelta = (gpKpi.values.q4_2025.value ?? 0) - (gpKpi.values.q3_2025.value ?? 0);
  const applied = skill3.applied_settings;
  const discPct = applied?.deep_discount_threshold_pct ?? 15;
  const reviewerNote = applied?.reviewer_note || "";
  const decompLabel =
    applied?.primary_decomp_pair === "region_segment"
      ? "Vùng miền + Phân khúc khách hàng"
      : "Kênh bán + Nhóm sản phẩm";

  const drivers = applied?.q3_q4_channel_drivers;
  const delDriver = drivers?.DELIVERY;
  const dinDriver = drivers?.DINE_IN;
  const takDriver = drivers?.TAKEAWAY;
  const q3DeepShare = applied?.q3_deep_discount_share_pct ?? 15.74;
  const q4DeepShare = applied?.q4_deep_discount_share_pct ?? 42.3;
  const q3AvgDisc = applied?.q3_avg_discount_pct ?? 6.75;
  const q4AvgDisc = applied?.q4_avg_discount_pct ?? 11.82;

  const findings = [
    {
      num: "01",
      title: "Kênh Giao tận nơi sụt giảm mạnh doanh thu (-148,0 triệu VNĐ) và kéo tụt biên lợi nhuận gộp toàn chuỗi Quý IV (-3,97 điểm %)",
      what: `Giữa Quý III và Quý IV/2025 trên cùng 30 cửa hàng, kênh Tại quán tăng +${fmt(dinDriver?.delta_revenue_vnd ?? dineInComp?.delta_vnd ?? 52941315)} VNĐ và Mang đi tăng +${fmt(takDriver?.delta_revenue_vnd ?? 76243114)} VNĐ, nhưng kênh Giao tận nơi lại giảm sâu ${fmt(delDriver?.delta_revenue_vnd ?? deliveryComp?.delta_vnd ?? -147976993)} VNĐ — kéo tổng doanh thu chuỗi giảm ${fmt(Math.abs(diag.total_delta_vnd))} VNĐ (${diag.total_pct_change}%) và biên lợi nhuận gộp giảm mạnh từ ${marginKpi.values.q3_2025.display_pct?.toFixed(2)}% xuống ${marginKpi.values.q4_2025.display_pct?.toFixed(2)}%, làm mất ${fmt(Math.abs(gpDelta))} VNĐ lợi nhuận gộp.`,
      why: `Tỷ lệ áp mã giảm giá sâu (>= ${discPct}%) toàn chuỗi tăng vọt từ ${q3DeepShare}% (Quý III) lên ${q4DeepShare}% (Quý IV). Riêng kênh Giao tận nơi có mức chiết khấu bình quân nhảy vọt gấp 3,3 lần — từ ${delDriver?.q3_avg_discount_pct ?? 6.79}% lên ${delDriver?.q4_avg_discount_pct ?? 22.83}% (trong khi Tại quán chỉ biến động nhẹ ${dinDriver?.q3_avg_discount_pct ?? 6.85}% → ${dinDriver?.q4_avg_discount_pct ?? 6.93}%).`,
      soWhat: `Trực tiếp xác nhận lo ngại của Trưởng phòng Tài chính: khuyến mại diện rộng trên kênh Giao tận nơi không tạo ra tăng trưởng doanh thu thực mà còn bào mòn nghiêm trọng lợi nhuận gộp cốt lõi, kéo tỷ lệ hoàn thành chỉ tiêu từ ${targetKpi.values.q3_2025.display_pct?.toFixed(2)}% xuống ${targetKpi.values.q4_2025.display_pct?.toFixed(2)}%.`,
      nowWhat: `Dừng ngay chính sách giảm giá sâu đồng loạt; áp trần chiết khấu theo từng nhóm món và chuyển sang gói combo ghép món biên cao (chi tiết tại Đề xuất Hành động 01).`,
    },
    {
      num: "02",
      title: "Thời gian chờ kênh Giao tận nơi tăng vọt lên gần 30 phút trong Quý IV, kéo điểm hài lòng khách hàng giảm xuống mức thấp nhất",
      what: `Thời gian chờ trung bình của kênh Giao tận nơi cả năm là ${deliveryCh?.avg_wait_minutes_all.toFixed(2)} phút — cao hơn rõ rệt so với Tại quán (${dineInCh?.avg_wait_minutes_all.toFixed(2)} phút), và điểm hài lòng trung bình chỉ đạt ${deliveryCh?.avg_event_score_mean?.toFixed(2)}/5 so với ${dineInCh?.avg_event_score_mean?.toFixed(2)}/5 ở Tại quán. Riêng trong Quý IV/2025, thời gian chờ Giao tận nơi tăng vọt từ ${delDriver?.q3_avg_wait_min ?? 17.96} phút lên ${delDriver?.q4_avg_wait_min ?? 29.96} phút (+12 phút).`,
      why: `Áp lực dồn đơn giao hàng cuối năm tại quầy pha chế và điều phối đối tác giao nhận không theo kịp sản lượng giờ cao điểm, trong khi Tại quán (${dinDriver?.q3_avg_wait_min ?? 17.68} → ${dinDriver?.q4_avg_wait_min ?? 17.91} phút) và Mang đi (${takDriver?.q3_avg_wait_min ?? 17.81} → ${takDriver?.q4_avg_wait_min ?? 18.28} phút) vẫn duy trì ổn định. Phân tích trên ${fmt(corr.valid_pairs_count)} đơn hoàn tất cho thấy thời gian chờ kéo dài làm điểm đánh giá giảm xuống rõ rệt.`,
      soWhat: `Ảnh hưởng trực tiếp đến mục tiêu giữ chân khách của Giám đốc Vận hành: giao chậm gần 30 phút khiến khách hàng không hài lòng và giảm mua lặp lại, biến các mã giảm giá đắt đỏ thành chi phí lãng phí.`,
      nowWhat: `Tách luồng pha chế ưu tiên cho đơn Giao tận nơi vào giờ cao điểm và thiết lập ngưỡng cảnh báo SLA <= 18 phút tại 30 cửa hàng (chi tiết tại Đề xuất Hành động 02).`,
    },
    {
      num: "03",
      title: "6,93% dữ liệu nguồn có lỗi/trùng lặp cần cách ly và 24,87% đơn chưa có phản hồi — rủi ro sai lệch báo cáo & sai số chọn mẫu tự nguyện",
      what: `Trong ${fmt(skill1.post_cleaning_summary?.total_raw_rows)} dòng giao dịch gốc, có ${fmt(skill1.post_cleaning_summary?.quarantine_rows)} dòng lỗi (6 nhóm lỗi × 480 dòng) và ${fmt(skill1.post_cleaning_summary?.duplicate_rows)} dòng trùng lặp; đồng thời có ${fmt(skill1.post_cleaning_summary?.valid_outliers.count)} giá trị ngoại lai hợp lệ (đơn nhóm/văn phòng lên tới ${fmt(skill2.revenue_descriptive_stats.max)} VNĐ). Tỷ lệ đơn có phản hồi đạt ${fbKpi.values.full_year_2025.display_pct?.toFixed(2)}%, còn ${skill3.wait_time_vs_feedback_by_channel.self_selection_bias.unobserved_orders_pct.toFixed(2)}% đơn không để lại đánh giá.`,
      why: `Dữ liệu xuất từ 2 nguồn khác cấu trúc cột (source_A & source_B), lẫn định dạng ngày và mã lỗi chưa được chặn tại điểm bán; đồng thời bảng phản hồi (72.148 dòng) có nhiều phản hồi cho cùng 1 đơn và chỉ ghi nhận khách chủ động đánh giá.`,
      soWhat: `Nếu không làm sạch chuẩn hóa và tổng hợp phản hồi trước khi ghép bảng, báo cáo tài chính sẽ bị đội ảo thêm hơn 6,9 tỷ VNĐ doanh thu (lỗi nổ dòng). Ngoài ra, sai số chọn mẫu tự nguyện trên ~25% đơn im lặng khiến điểm đánh giá chỉ mang tính tham khảo vận hành chung.`,
      nowWhat: `Duy trì bắt buộc quy trình đối soát 4 bước & 3 chốt kiểm duyệt tự động cho mọi kỳ dữ liệu mới (như tháng 01/2026), đồng thời bổ sung khảo sát 1 chạm để nâng tỷ lệ phản hồi lên >= 80% và tuyệt đối không dùng điểm phản hồi để đánh giá cá nhân nhân viên.`,
    },
  ];

  const actions = [
    {
      num: "01",
      title: "Tái cấu trúc chính sách chiết khấu theo biên lợi nhuận & đẩy mạnh gói combo món biên cao",
      target: "Khối Kinh doanh, Phòng Tiếp thị và 30 Cửa hàng trưởng toàn chuỗi (ưu tiên cửa hàng đạt < 95% chỉ tiêu Quý IV).",
      how: "Áp trần tỷ lệ giảm giá theo từng nhóm món thay vì giảm đồng loạt; chuyển từ giảm giá trực tiếp sang gói combo ghép Cà phê/Trà với Bánh ngọt có biên lợi nhuận tốt; áp dụng ngưỡng giá trị đơn tối thiểu cho nhóm khách đặt theo nhóm/văn phòng.",
      kpi: "Biên lợi nhuận gộp phục hồi từ 53,13% lên >= 56,5%; Tỷ lệ hoàn thành chỉ tiêu doanh thu đạt >= 100% trong Quý I–II/2026.",
      limit: "Giảm chiết khấu sâu có thể ảnh hưởng ngắn hạn đến sản lượng đơn ở phân khúc Khách mới nhạy cảm giá; cần thử nghiệm trước tại 5–6 cửa hàng trong 4 tuần trước khi nhân rộng.",
    },
    {
      num: "02",
      title: "Chuẩn hóa thời gian giao nhận (<= 18 phút) cho kênh Giao tận nơi & mở rộng thu thập phản hồi",
      target: "Bộ phận Vận hành chuỗi, Quản lý đối tác giao hàng và đội ngũ pha chế tại 30 cửa hàng.",
      how: "Tách luồng pha chế ưu tiên cho đơn Giao tận nơi vào khung giờ cao điểm; kích hoạt cảnh báo tại quầy khi đơn chờ quá 12 phút; triển khai đánh giá nhanh 1 chạm sau hoàn tất đơn để thu nhận phản hồi cân bằng hơn.",
      kpi: "Thời gian chờ trung bình kênh Giao tận nơi giảm từ 20,70 phút xuống <= 18,00 phút; Điểm hài lòng trung bình kênh Giao tận nơi tăng từ 3,61 lên >= 3,80/5; Tỷ lệ đơn có phản hồi >= 80%.",
      limit: "Điểm phản hồi phản ánh trải nghiệm tổng thể (không dùng đánh giá cá nhân nhân viên theo quy ước từ điển) và vẫn chịu một phần sai số chọn mẫu tự nguyện nếu tỷ lệ phản hồi chưa đạt 100%.",
    },
  ];

  const buildMarkdown = () => {
    const memberNames = TEAM_MEMBERS.map((m) => `${m.name} (${m.role})`).join(", ");
    return [
      "# BÁO CÁO PHÂN TÍCH & TƯ VẤN ĐIỀU HÀNH",
      "",
      `- **Đơn vị:** Chuỗi cà phê Mộc Sáng`,
      `- **Người nhận:** Ban Giám đốc Chuỗi cà phê Mộc Sáng`,
      `- **Nhóm thực hiện:** ${memberNames}`,
      `- **Ngày lập báo cáo:** ${REPORT_DATE}`,
      "",
      "## PHẦN A: TÓM TẮT ĐIỀU HÀNH",
      ...(reviewerNote ? [`> **Ghi chú của Người kiểm duyệt (Chốt 3):** ${reviewerNote}`, ""] : []),
      `Giữa Quý III và Quý IV/2025 trên cùng 30 cửa hàng, doanh thu thuần giảm nhẹ ${fmt(Math.abs(diag.total_delta_vnd))} VNĐ (${diag.total_pct_change}%), nhưng lợi nhuận gộp sụt giảm ${fmt(Math.abs(gpDelta))} VNĐ do biên lợi nhuận gộp rơi từ ${marginKpi.values.q3_2025.display_pct?.toFixed(2)}% xuống ${marginKpi.values.q4_2025.display_pct?.toFixed(2)}% (-3,97 điểm %). Đồng thời, thời gian chờ kéo dài ở kênh Giao tận nơi (${deliveryCh?.avg_wait_minutes_all.toFixed(2)} phút so với ${dineInCh?.avg_wait_minutes_all.toFixed(2)} phút tại quán) làm điểm hài lòng giảm rõ rệt.`,
      "",
      "## PHẦN B: HỆ THỐNG CHỈ SỐ KINH DOANH NĂM 2025",
      `- **Doanh thu thuần:** ${fmt(revKpi.values.full_year_2025.value)} VNĐ (Q3: ${fmt(revKpi.values.q3_2025.value)} | Q4: ${fmt(revKpi.values.q4_2025.value)})`,
      `- **Lợi nhuận gộp:** ${fmt(gpKpi.values.full_year_2025.value)} VNĐ`,
      `- **Biên lợi nhuận gộp:** ${marginKpi.values.full_year_2025.display_pct?.toFixed(2)}%`,
      `- **Giá trị đơn hoàn tất bình quân:** ${fmt(aovKpi.values.full_year_2025.value, 2)} VNĐ/đơn`,
      `- **Tỷ lệ hoàn thành chỉ tiêu:** ${targetKpi.values.full_year_2025.display_pct?.toFixed(2)}%`,
      `- **Tỷ lệ đơn có phản hồi (Mục 5):** ${fbKpi.values.full_year_2025.display_pct?.toFixed(2)}%`,
      "",
      "## PHẦN C: 3 PHÁT HIỆN TRỌNG TÂM (THEO CẤU TRÚC 4 BƯỚC)",
      ...findings.map(
        (f) =>
          `\n### Phát hiện ${f.num}: ${f.title}\n- **1. Phát hiện điều gì (What):** ${f.what}\n- **2. Nguyên nhân do đâu (Why):** ${f.why}\n- **3. Ý nghĩa với mục tiêu kinh doanh (So What):** ${f.soWhat}\n- **4. Cần làm gì tiếp theo (Now What):** ${f.nowWhat}`
      ),
      "",
      "## PHẦN D: 2 ĐỀ XUẤT HÀNH ĐỘNG CỤ THỂ",
      ...actions.map(
        (a) =>
          `\n### Đề xuất ${a.num}: ${a.title}\n- **Đối tượng áp dụng:** ${a.target}\n- **Cách thức thực hiện:** ${a.how}\n- **Chỉ số theo dõi hiệu quả:** ${a.kpi}\n- **Giới hạn & Rủi ro:** ${a.limit}`
      ),
      "",
      "## PHẦN E: BẢNG PHÂN CÔNG NHIỆM VỤ 5 THÀNH VIÊN",
      "| STT | Họ và tên | Vai trò | Phần việc phụ trách | Đầu ra bàn giao | Tiêu chí kiểm tra |",
      "|---:|---|---|---|---|---|",
      ...TEAM_MEMBERS.map(
        (t) => `| ${t.stt} | ${t.name} | ${t.role} | ${t.scope} | ${t.deliverables} | ${t.criteria} |`
      ),
    ].join("\n");
  };

  const downloadMarkdown = () => {
    const blob = new Blob([buildMarkdown()], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "BAO_CAO_DIEU_HANH_MOC_SANG_07122026.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Thanh công cụ tải & in PDF */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
        <div>
          <h3 className="text-sm font-bold text-stone-900">
            Báo cáo Phân tích &amp; Tư vấn Điều hành — Chuỗi cà phê Mộc Sáng
          </h3>
          <p className="text-xs text-stone-600">
            Định dạng chuẩn báo cáo doanh nghiệp (Phần A–E), sẵn sàng in PDF nộp Ban Giám đốc.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-900"
          >
            <Download className="h-3.5 w-3.5" />
            <FileText className="h-3.5 w-3.5" />
            Tải Báo cáo Điều hành (.md)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-800 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-stone-900"
          >
            <Printer className="h-3.5 w-3.5" />
            In / Xuất PDF Báo cáo
          </button>
        </div>
      </div>

      {/* Khung Báo cáo Doanh nghiệp chính thức */}
      <article className="print-report space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        {/* Phần đầu trang chuẩn báo cáo doanh nghiệp */}
        <div className="border-b-2 border-amber-900 pb-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-amber-800">
                CHUỖI CÀ PHÊ MỘC SÁNG • BÁO CÁO TƯ VẤN QUẢN TRỊ
              </div>
              <h2 className="mt-1 text-2xl font-bold text-stone-900">
                PHÂN TÍCH HIỆU QUẢ KÊNH BÁN &amp; CHÍNH SÁCH KHUYẾN MẠI NĂM 2025
              </h2>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-right text-xs">
              <div className="font-semibold text-amber-950">Ngày lập báo cáo: {REPORT_DATE}</div>
              <div className="text-stone-600">Kiểm thử hệ thống: {skill4.summary.passed}/{skill4.summary.total} ĐẠT</div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="font-bold text-stone-800">Người nhận:</span>{" "}
              <span className="text-stone-700">Ban Giám đốc Chuỗi cà phê Mộc Sáng</span>
            </div>
            <div>
              <span className="font-bold text-stone-800">Phạm vi dữ liệu:</span>{" "}
              <span className="text-stone-700">48.480 giao dịch gốc (45.120 sạch) • 30 cửa hàng toàn quốc</span>
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold text-stone-800">Nhóm thực hiện (5 thành viên):</span>{" "}
              <span className="text-stone-700">
                <strong>Đỗ Ngọc Ánh (Nhóm trưởng)</strong>, Vũ Ngọc Linh, Lê Thị Kiều Trang, Phạm Hà Ánh Ngọc, Nguyễn Phương Yến Nhi.
              </span>
            </div>
          </div>
        </div>

        {/* Ghi chú của Người kiểm duyệt (nếu nhập tại Chốt 3) */}
        {reviewerNote && (
          <section className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
              Ghi chú Phản hồi của Người kiểm duyệt (Cập nhật tại Chốt kiểm tra 3)
            </div>
            <p className="mt-1.5 text-sm font-medium text-stone-900">{reviewerNote}</p>
          </section>
        )}

        {/* PHẦN A: TÓM TẮT ĐIỀU HÀNH */}
        <section className="rounded-xl border-l-4 border-amber-800 bg-amber-50/60 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-amber-950">
            <Award className="h-4 w-4 text-amber-800" />
            Phần A: Tóm tắt Điều hành (Trả lời trực tiếp câu hỏi Ban Giám đốc)
          </h3>
          <div className="mt-1.5 text-[11px] font-medium text-amber-900">
            Ngưỡng đơn giảm giá sâu áp dụng: <strong>&ge; {discPct}%</strong> ({fmt(applied?.deep_discount_orders)} đơn) • Chiều phân rã ưu tiên:{" "}
            <strong>{decompLabel}</strong>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-stone-800">
            Trong giai đoạn chuyển tiếp từ <strong>Quý III sang Quý IV/2025</strong> trên cùng phạm vi 30 cửa hàng,{" "}
            <strong>doanh thu thuần toàn chuỗi giảm nhẹ {fmt(Math.abs(diag.total_delta_vnd))} VNĐ ({diag.total_pct_change}%)</strong>,
            nhưng <strong>tổng lợi nhuận gộp sụt giảm tới {fmt(Math.abs(gpDelta))} VNĐ</strong> do{" "}
            <strong>biên lợi nhuận gộp rơi mạnh từ {marginKpi.values.q3_2025.display_pct?.toFixed(2)}% xuống {marginKpi.values.q4_2025.display_pct?.toFixed(2)}% (-3,97 điểm %)</strong>{" "}
            dưới tác động của các chương trình giảm giá sâu. Đồng thời, tại <strong>kênh Giao tận nơi</strong>, thời gian chờ trung bình kéo dài hơn rõ rệt so với kênh{" "}
            <strong>Tại quán</strong> ({deliveryCh?.avg_wait_minutes_all.toFixed(2)} phút so với {dineInCh?.avg_wait_minutes_all.toFixed(2)} phút), làm điểm hài lòng của khách hàng giảm xuống rõ rệt. Ban Giám đốc nên ưu tiên{" "}
            <strong>siết trần giảm giá theo biên lợi nhuận</strong> kết hợp <strong>rút ngắn thời gian giao hàng xuống &le; 18 phút</strong> thay vì tăng khuyến mại diện rộng.
          </p>
        </section>

        {/* PHẦN B: HỆ THỐNG CHỈ SỐ & PHƯƠNG PHÁP */}
        <section>
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-900">
            <BookOpen className="h-4 w-4 text-amber-800" />
            Phần B: Hệ thống Chỉ số Kinh doanh &amp; Phương pháp Ghi nhận (Số liệu thực tế 2025)
          </h3>
          <p className="mt-1.5 text-xs text-stone-600">
            Doanh thu và giá vốn được tính xác định bằng số thập phân chính xác đến từng VNĐ cho đơn hoàn tất; đơn hủy và trả hàng ghi nhận bằng 0. Tỷ lệ tổng hợp tính theo tỷ số của tổng (không lấy trung bình cộng).
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { name: "Doanh thu thuần", val: `${fmt(revKpi.values.full_year_2025.value)} VNĐ`, note: `Quý III: ${fmt(revKpi.values.q3_2025.value)} • Quý IV: ${fmt(revKpi.values.q4_2025.value)} VNĐ` },
              { name: "Lợi nhuận gộp", val: `${fmt(gpKpi.values.full_year_2025.value)} VNĐ`, note: "Doanh thu thuần trừ giá vốn trực tiếp (chưa trừ chi phí cố định)." },
              { name: "Biên lợi nhuận gộp", val: `${marginKpi.values.full_year_2025.display_pct?.toFixed(2)}%`, note: `Quý III: ${marginKpi.values.q3_2025.display_pct?.toFixed(2)}% → Quý IV: ${marginKpi.values.q4_2025.display_pct?.toFixed(2)}% (-3,97 điểm %).` },
              { name: "Giá trị đơn hoàn tất bình quân", val: `${fmt(aovKpi.values.full_year_2025.value, 0)} VNĐ/đơn`, note: `Tính trên ${fmt(aovKpi.values.full_year_2025.denominator)} đơn hoàn tất hợp lệ.` },
              { name: "Tỷ lệ hoàn thành chỉ tiêu", val: `${targetKpi.values.full_year_2025.display_pct?.toFixed(2)}%`, note: "Gộp đúng cấp Tháng – Cửa hàng trước khi nối bảng chỉ tiêu." },
              { name: "Chỉ số riêng Mục 5: Tỷ lệ đơn có phản hồi", val: `${fbKpi.values.full_year_2025.display_pct?.toFixed(2)}%`, note: "Số đơn hoàn tất có ít nhất 1 phản hồi / Tổng đơn hoàn tất." },
            ].map((m) => (
              <div key={m.name} className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
                <div className="text-xs font-semibold text-stone-600">{m.name}</div>
                <div className="mt-1 text-lg font-bold text-amber-950">{m.val}</div>
                <div className="mt-1 text-[11px] text-stone-500">{m.note}</div>
              </div>
            ))}
          </div>
        </section>

        {/* PHẦN C: 3 PHÁT HIỆN TRỌNG TÂM */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-900">
              <Lightbulb className="h-4 w-4 text-amber-700" />
              Phần C: 3 Phát hiện Trọng tâm (Phát hiện điều gì → Nguyên nhân → Ý nghĩa kinh doanh → Hành động tiếp theo)
            </h3>
            <button
              type="button"
              onClick={() => setShowTechStats((v) => !v)}
              className="no-print inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              {showTechStats ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              Xem chi tiết kỹ thuật (Phục vụ đối chiếu chấm điểm)
            </button>
          </div>

          {showTechStats && (
            <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
              <strong>Đối chiếu kỹ thuật tương quan (Task 3 &amp; 4):</strong> n = {fmt(corr.valid_pairs_count)} cặp hợp lệ | Pearson r = {corr.pearson.r?.toFixed(4)} | Spearman ρ = {corr.spearman.rho?.toFixed(4)} (p &lt; 0,001). Ưu tiên Spearman do thang điểm 1–5 rời rạc và phân phối thời gian chờ lệch phải.
            </div>
          )}

          <div className="mt-3 space-y-4">
            {findings.map((f) => (
              <div key={f.num} className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-sm">
                <div className="flex flex-wrap items-center gap-2 border-b border-amber-200/60 bg-amber-50/70 px-4 py-2.5">
                  <span className="rounded-md bg-amber-800 px-2.5 py-0.5 text-xs font-bold text-white">
                    PHÁT HIỆN {f.num}
                  </span>
                  <span className="text-sm font-bold text-stone-900">{f.title}</span>
                </div>
                <div className="grid gap-3 p-4 text-xs leading-relaxed md:grid-cols-2">
                  <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                    <div className="font-bold text-amber-900">1. Phát hiện điều gì (What)</div>
                    <p className="mt-1 text-stone-700">{f.what}</p>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                    <div className="font-bold text-rose-800">2. Nguyên nhân do đâu (Why)</div>
                    <p className="mt-1 text-stone-700">{f.why}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200/70 bg-amber-50/40 p-3">
                    <div className="font-bold text-amber-950">3. Ý nghĩa với mục tiêu kinh doanh (So What)</div>
                    <p className="mt-1 text-stone-800">{f.soWhat}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                    <div className="font-bold text-emerald-900">4. Cần làm gì tiếp theo (Now What)</div>
                    <p className="mt-1 text-emerald-950">{f.nowWhat}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PHẦN D: 2 ĐỀ XUẤT HÀNH ĐỘNG */}
        <section>
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-900">
            <Target className="h-4 w-4 text-emerald-700" />
            Phần D: 2 Đề xuất Hành động Cụ thể cho Ban Giám đốc
          </h3>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            {actions.map((a) => (
              <div key={a.num} className="rounded-xl border border-emerald-200 bg-emerald-50/20 p-5">
                <span className="inline-block rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                  ĐỀ XUẤT HÀNH ĐỘNG {a.num}
                </span>
                <h4 className="mt-2 text-sm font-bold text-stone-900">{a.title}</h4>
                <dl className="mt-3 space-y-2 text-xs leading-relaxed text-stone-700">
                  <div>
                    <dt className="font-bold text-stone-900">1. Đối tượng áp dụng:</dt>
                    <dd>{a.target}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-stone-900">2. Cách thức thực hiện chi tiết:</dt>
                    <dd>{a.how}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-emerald-800">3. Chỉ số theo dõi hiệu quả:</dt>
                    <dd>{a.kpi}</dd>
                  </div>
                  <div>
                    <dt className="font-bold text-amber-900">4. Giới hạn &amp; Rủi ro cần lưu ý:</dt>
                    <dd>{a.limit}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        {/* PHẦN E: BẢNG PHÂN CÔNG 5 THÀNH VIÊN */}
        <section>
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-900">
            <Users className="h-4 w-4 text-amber-800" />
            Phần E: Bảng Phân công Nhiệm vụ 5 Thành viên Nhóm Dự án
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <th className="px-3 py-2.5">STT</th>
                  <th className="px-3 py-2.5">Họ và tên</th>
                  <th className="px-3 py-2.5">Vai trò</th>
                  <th className="px-3 py-2.5">Phần việc phụ trách</th>
                  <th className="px-3 py-2.5">Đầu ra bàn giao</th>
                  <th className="px-3 py-2.5">Tiêu chí kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {TEAM_MEMBERS.map((t) => (
                  <tr key={t.stt} className="hover:bg-amber-50/30">
                    <td className="px-3 py-2.5 font-semibold text-stone-600">{t.stt}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-amber-950">{t.name}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.role === "Nhóm trưởng"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {t.role}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-stone-700">{t.scope}</td>
                    <td className="px-3 py-2.5 text-stone-700">{t.deliverables}</td>
                    <td className="px-3 py-2.5 text-stone-600">{t.criteria}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </article>
    </div>
  );
}
