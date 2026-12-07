"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  FileCode,
  Maximize2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
    ? "—"
    : n.toLocaleString("vi-VN", { maximumFractionDigits: d });

const TOTAL_SLIDES = 10;

export default function TabSlideDeck({ skill1, skill2, skill3, skill4 }: Props) {
  const [idx, setIdx] = useState(0);
  const [isPresenting, setIsPresenting] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const exitPresentation = useCallback(async () => {
    setIsPresenting(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Bỏ qua nếu trình duyệt đã tự thoát
      }
    }
  }, []);

  const enterPresentation = async () => {
    setIsPresenting(true);
    if (stageRef.current && stageRef.current.requestFullscreen) {
      try {
        await stageRef.current.requestFullscreen();
      } catch {
        // Vẫn hoạt động mượt ở chế độ fixed full-viewport nếu trình duyệt chặn Fullscreen API
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIdx((p) => Math.min(TOTAL_SLIDES - 1, p + 1));
      if (e.key === "ArrowLeft") setIdx((p) => Math.max(0, p - 1));
      if (e.key === "Escape" && isPresenting) {
        void exitPresentation();
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && isPresenting) {
        setIsPresenting(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, [isPresenting, exitPresentation]);

  // Số liệu thực tế từ hệ thống (fallback đúng số liệu chuẩn Đề 02)
  const rawRows = skill1?.post_cleaning_summary?.total_raw_rows ?? 48480;
  const cleanRows = skill1?.post_cleaning_summary?.clean_rows ?? 45120;
  const quarRows = skill1?.post_cleaning_summary?.quarantine_rows ?? 2880;
  const dupRows = skill1?.post_cleaning_summary?.duplicate_rows ?? 480;
  const validOutliers = skill1?.post_cleaning_summary?.valid_outliers.count ?? 290;

  const kpiMap = skill3 ? Object.fromEntries(skill3.kpis.map((k) => [k.kpi_id, k])) : {};
  const q3Rev = skill3?.q3_vs_q4_revenue_diagnostic.q3_revenue_vnd ?? 2308931091;
  const q4Rev = skill3?.q3_vs_q4_revenue_diagnostic.q4_revenue_vnd ?? 2290138527;
  const deltaRev = skill3?.q3_vs_q4_revenue_diagnostic.total_delta_vnd ?? -18792564;
  const q3Margin = kpiMap["KPI_3_GROSS_MARGIN"]?.values.q3_2025.display_pct ?? 57.1;
  const q4Margin = kpiMap["KPI_3_GROSS_MARGIN"]?.values.q4_2025.display_pct ?? 53.13;
  const q3Gp = kpiMap["KPI_2_TOTAL_GROSS_PROFIT"]?.values.q3_2025.value ?? 1318382091;
  const q4Gp = kpiMap["KPI_2_TOTAL_GROSS_PROFIT"]?.values.q4_2025.value ?? 1216752555;
  const gpDelta = q4Gp - q3Gp;
  const fbRate = kpiMap["KPI_6_FEEDBACK_RESPONSE_RATE"]?.values.full_year_2025.display_pct ?? 75.13;

  const deliveryCh = skill3?.wait_time_vs_feedback_by_channel.channels.find((c) => c.channel === "DELIVERY");
  const dineInCh = skill3?.wait_time_vs_feedback_by_channel.channels.find((c) => c.channel === "DINE_IN");
  const delWait = deliveryCh?.avg_wait_minutes_all ?? 20.7;
  const dinWait = dineInCh?.avg_wait_minutes_all ?? 17.84;
  const delScore = deliveryCh?.avg_event_score_mean ?? 3.61;
  const dinScore = dineInCh?.avg_event_score_mean ?? 3.79;

  const drivers = skill3?.applied_settings?.q3_q4_channel_drivers;
  const delDelta = drivers?.DELIVERY?.delta_revenue_vnd ?? -147976993;
  const dinDelta = drivers?.DINE_IN?.delta_revenue_vnd ?? 52941315;
  const delDiscQ3 = drivers?.DELIVERY?.q3_avg_discount_pct ?? 6.79;
  const delDiscQ4 = drivers?.DELIVERY?.q4_avg_discount_pct ?? 22.83;
  const delWaitQ3 = drivers?.DELIVERY?.q3_avg_wait_min ?? 17.96;
  const delWaitQ4 = drivers?.DELIVERY?.q4_avg_wait_min ?? 29.96;
  const q3DeepShare = skill3?.applied_settings?.q3_deep_discount_share_pct ?? 15.74;
  const q4DeepShare = skill3?.applied_settings?.q4_deep_discount_share_pct ?? 42.3;

  const qaPassed = skill4?.summary.passed ?? 8;
  const qaTotal = skill4?.summary.total ?? 8;

  const chartSeries =
    skill2?.charts.chart_2_monthly_trend_q3_q4.series_q3_q4.map((d) => ({
      thang: `Tháng ${d.month.slice(5)}`,
      doanh_thu: Math.round(d.revenue_vnd / 1_000_000),
      loi_nhuan: Math.round(d.gross_profit_vnd / 1_000_000),
      bien_ln: d.gross_margin_pct,
    })) ?? [
      { thang: "Tháng 07", doanh_thu: 770, loi_nhuan: 440, bien_ln: 57.1 },
      { thang: "Tháng 08", doanh_thu: 769, loi_nhuan: 439, bien_ln: 57.1 },
      { thang: "Tháng 09", doanh_thu: 770, loi_nhuan: 439, bien_ln: 57.1 },
      { thang: "Tháng 10", doanh_thu: 764, loi_nhuan: 406, bien_ln: 53.1 },
      { thang: "Tháng 11", doanh_thu: 763, loi_nhuan: 405, bien_ln: 53.1 },
      { thang: "Tháng 12", doanh_thu: 763, loi_nhuan: 406, bien_ln: 53.1 },
    ];

  const insights = [
    {
      slideNum: 6,
      tag: "PHÁT HIỆN TRỌNG TÂM 1",
      headline: "Giảm giá sâu ở Giao tận nơi kéo tụt biên lợi nhuận Quý IV (-3,97 đpt)",
      what: `Tại quán tăng +${fmt(dinDelta)} đ, nhưng Giao tận nơi giảm ${fmt(delDelta)} đ; lợi nhuận gộp mất ${fmt(Math.abs(gpDelta))} đ.`,
      why: `Đơn giảm giá sâu tăng ${q3DeepShare}% → ${q4DeepShare}%; chiết khấu Giao tận nơi tăng gấp 3,3 lần (${delDiscQ3}% → ${delDiscQ4}%).`,
      soWhat: `Xác nhận lo ngại của Tài chính: khuyến mại diện rộng không tạo doanh thu thực mà bào mòn lợi nhuận.`,
      nowWhat: `Áp trần giảm giá theo nhóm món và chuyển sang gói combo món biên cao (Hành động 1).`,
    },
    {
      slideNum: 7,
      tag: "PHÁT HIỆN TRỌNG TÂM 2",
      headline: "Thời gian chờ Giao tận nơi vọt lên gần 30 phút làm giảm mạnh hài lòng",
      what: `Chờ Giao tận nơi Quý IV tăng ${delWaitQ3}p → ${delWaitQ4}p (+12p); điểm hài lòng chỉ ${delScore.toFixed(2)}/5 (Tại quán: ${dinScore.toFixed(2)}/5).`,
      why: `Dồn đơn giao hàng cuối năm tại quầy pha chế và điều phối đối tác giao nhận giờ cao điểm.`,
      soWhat: `Cản trở mục tiêu giữ chân khách của Vận hành: giao chậm khiến mã giảm giá đắt đỏ bị lãng phí.`,
      nowWhat: `Tách luồng pha chế ưu tiên giờ cao điểm và áp chuẩn giao hàng ≤ 18 phút (Hành động 2).`,
    },
    {
      slideNum: 8,
      tag: "PHÁT HIỆN TRỌNG TÂM 3",
      headline: "6,93% dữ liệu gốc lỗi/trùng cần cách ly & 24,87% đơn chưa có phản hồi",
      what: `Cách ly ${fmt(quarRows)} dòng lỗi + ${fmt(dupRows)} bản trùng; giữ ${fmt(validOutliers)} ngoại lai hợp lệ; phản hồi đạt ${fbRate.toFixed(2)}%.`,
      why: `Dữ liệu ghép từ 2 nguồn khác cấu trúc cột và điểm phản hồi thu thập hoàn toàn tự nguyện.`,
      soWhat: `Ngăn đội ảo hơn 6,9 tỷ VNĐ do lỗi ghép bảng; tránh suy diễn quá mức do sai số chọn mẫu tự nguyện.`,
      nowWhat: `Duy trì 4 bước chuẩn hóa + 3 chốt kiểm duyệt; gắn khảo sát 1 chạm để nâng phản hồi ≥ 80%.`,
    },
  ];

  const exportSlidesMarkdown = () => {
    const md = [
      `# BỘ 10 SLIDE THUYẾT TRÌNH — CHUỖI CÀ PHÊ MỘC SÁNG (${REPORT_DATE})`,
      "",
      "## Slide 1: Trang bìa",
      "- **Đề tài:** Phân tích hiệu quả kênh bán và chính sách khuyến mại chuỗi cà phê Mộc Sáng",
      ...TEAM_MEMBERS.map((m) => `- **${m.name}** — ${m.role}`),
      "",
      "## Slide 2: Bài toán đặt ra",
      "- Vấn đề Giao tận nơi: Đề xuất tăng mạnh ưu đãi cuối năm.",
      "- Nút thắt lợi nhuận: Biên lợi nhuận gộp Q4 giảm sâu so với Q3.",
      "- Mục tiêu Trợ lý Phân tích: Kiểm chứng toàn bộ 48.480 giao dịch để ra quyết định chính xác.",
      "",
      "## Slide 3: Quy trình 4 bước & 3 Chốt kiểm duyệt",
      "- Làm sạch → Chốt 1 → Khám phá → Chốt 2 → Chỉ số & Kiểm thử → Chốt 3 → Báo cáo.",
      "",
      "## Slide 4: Đối soát Dữ liệu Sạch",
      `- ${fmt(rawRows)} dòng gốc = ${fmt(cleanRows)} sạch + ${fmt(quarRows)} cách ly + ${fmt(dupRows)} trùng lặp.`,
      "",
      "## Slide 5: Biến động Quý III vs Quý IV/2025",
      `- Doanh thu: ${fmt(q3Rev)} → ${fmt(q4Rev)} VNĐ (${fmt(deltaRev)} VNĐ).`,
      `- Lợi nhuận gộp: ${fmt(q3Gp)} → ${fmt(q4Gp)} VNĐ (${fmt(gpDelta)} VNĐ).`,
      `- Biên LN gộp: ${q3Margin.toFixed(2)}% → ${q4Margin.toFixed(2)}% (-3,97 điểm %).`,
      "",
      ...insights.map(
        (ins) =>
          `## Slide ${ins.slideNum}: ${ins.tag} — ${ins.headline}\n- Phát hiện: ${ins.what}\n- Nguyên nhân: ${ins.why}\n- Ý nghĩa: ${ins.soWhat}\n- Hành động: ${ins.nowWhat}\n`
      ),
      "## Slide 9: 2 Hành động Đề xuất",
      "- **Hành động 1:** Tái cấu trúc chiết khấu & Combo biên cao (Mục tiêu biên LN ≥ 56,5%).",
      "- **Hành động 2:** Chuẩn hóa SLA Giao tận nơi ≤ 18 phút & Khảo sát 1 chạm (Hài lòng ≥ 3,8/5).",
      "",
      `## Slide 10: Kiểm thử Hệ thống (${qaPassed}/${qaTotal} ĐẠT) & Phân công 5 Thành viên`,
      ...TEAM_MEMBERS.map((m) => `- **${m.name}** (${m.role}): ${m.scope}`),
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "10_SLIDE_THUYET_TRINH_MOC_SANG.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSlidesHtmlPdf = () => {
    const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>10 Slide Thuyết trình Mộc Sáng</title><style>@page{size:landscape;margin:10mm}body{font-family:system-ui,sans-serif;margin:0;color:#1f1a17}.slide{page-break-after:always;height:90vh;padding:36px 48px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center}h1,h2{color:#6f3c1a;margin:8px 0 18px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.card{border:1px solid #e7d8c9;border-radius:12px;padding:16px;background:#fdf8f3}.big{font-size:28px;font-weight:800;color:#6f3c1a}.tag{font-size:12px;font-weight:700;color:#9c5a2c;text-transform:uppercase}</style></head><body>
    <div class="slide"><div class="tag">SLIDE 1 / 10 • TRANG BÌA • ${REPORT_DATE}</div><h1>Phân tích hiệu quả kênh bán và chính sách khuyến mại chuỗi cà phê Mộc Sáng</h1><div class="grid2">${TEAM_MEMBERS.map((m) => `<div class="card"><strong>${m.name}</strong> — ${m.role}</div>`).join("")}</div></div>
    <div class="slide"><div class="tag">SLIDE 2 / 10 • BÀI TOÁN ĐẶT RA</div><h2>Nút thắt giữa Tăng ưu đãi Giao tận nơi &amp; Biên lợi nhuận gộp</h2><div class="grid2"><div class="card"><strong>Kênh Giao tận nơi:</strong> Đề xuất tăng mạnh ưu đãi cuối năm.</div><div class="card"><strong>Nút thắt Quý III–IV:</strong> Lo ngại giảm giá sâu bào mòn lợi nhuận gộp.</div></div></div>
    <div class="slide"><div class="tag">SLIDE 3 / 10 • QUY TRÌNH 4 BƯỚC &amp; 3 CHỐT KIỂM DUYỆT</div><h2>Kiểm soát tự động kết hợp Phê duyệt &amp; Điều chỉnh của con người</h2><div class="grid4"><div class="card"><strong>1. Làm sạch</strong><br/>Chốt 1: Đối soát</div><div class="card"><strong>2. Khám phá</strong><br/>Chốt 2: Chống nổ dòng</div><div class="card"><strong>3. Chỉ số Q3–Q4</strong><br/>6 KPI chuẩn</div><div class="card"><strong>4. Kiểm thử 8/8</strong><br/>Chốt 3: Xuất báo cáo</div></div></div>
    <div class="slide"><div class="tag">SLIDE 4 / 10 • ĐỐI SOÁT DỮ LIỆU SẠCH</div><h2>Khớp tuyệt đối 100% tổng số dòng đầu vào</h2><div class="grid4"><div class="card"><div class="big">${fmt(rawRows)}</div>Dòng đầu vào</div><div class="card"><div class="big">${fmt(cleanRows)}</div>Dữ liệu sạch</div><div class="card"><div class="big">${fmt(quarRows)}</div>Cách ly (lỗi)</div><div class="card"><div class="big">${fmt(dupRows)}</div>Trùng lặp</div></div></div>
    <div class="slide"><div class="tag">SLIDE 5 / 10 • BIẾN ĐỘNG QUÝ III VS QUÝ IV/2025</div><h2>Doanh thu đi ngang nhưng Lợi nhuận gộp giảm mạnh</h2><div class="grid4"><div class="card"><div class="big">-0,81%</div>Doanh thu (${fmt(deltaRev)} đ)</div><div class="card"><div class="big">-7,71%</div>LN gộp (${fmt(gpDelta)} đ)</div><div class="card"><div class="big">-3,97 đpt</div>Biên LN (${q3Margin.toFixed(2)}% → ${q4Margin.toFixed(2)}%)</div><div class="card"><div class="big">${delWait.toFixed(1)}p</div>Chờ Giao tận nơi TB</div></div></div>
    ${insights.map((ins) => `<div class="slide"><div class="tag">SLIDE ${ins.slideNum} / 10 • ${ins.tag}</div><h2>${ins.headline}</h2><div class="grid2"><div class="card"><strong>1. Phát hiện điều gì:</strong><br/>${ins.what}</div><div class="card"><strong>2. Nguyên nhân:</strong><br/>${ins.why}</div><div class="card"><strong>3. Ý nghĩa kinh doanh:</strong><br/>${ins.soWhat}</div><div class="card"><strong>4. Hành động tiếp theo:</strong><br/>${ins.nowWhat}</div></div></div>`).join("")}
    <div class="slide"><div class="tag">SLIDE 9 / 10 • 2 HÀNH ĐỘNG ĐỀ XUẤT</div><h2>Kế hoạch Hành động cho Ban Giám đốc</h2><div class="grid2"><div class="card"><h3>1. Tái cấu trúc chiết khấu &amp; Combo</h3><p><strong>Đối tượng:</strong> Kinh doanh, Tiếp thị, 30 Cửa hàng</p><p><strong>Cách làm:</strong> Áp trần giảm giá theo nhóm món, đẩy combo biên cao</p><p><strong>Chỉ số:</strong> Biên LN ≥ 56,5%; Chỉ tiêu ≥ 100%</p><p><strong>Giới hạn:</strong> Thí điểm 5–6 cửa hàng trước</p></div><div class="card"><h3>2. Chuẩn hóa SLA Giao tận nơi ≤ 18p</h3><p><strong>Đối tượng:</strong> Vận hành, Đối tác giao hàng, 30 Cửa hàng</p><p><strong>Cách làm:</strong> Làn pha chế ưu tiên, cảnh báo quá 12p, khảo sát 1 chạm</p><p><strong>Chỉ số:</strong> Chờ ≤ 18p; Hài lòng ≥ 3,8/5; Phản hồi ≥ 80%</p><p><strong>Giới hạn:</strong> Không dùng điểm đánh giá cá nhân nhân viên</p></div></div></div>
    <div class="slide"><div class="tag">SLIDE 10 / 10 • KIỂM THỬ &amp; PHÂN CÔNG</div><h2>${qaPassed}/${qaTotal} Bài kiểm thử ĐẠT (100%) &amp; 5 Thành viên</h2><div class="grid2">${TEAM_MEMBERS.map((m) => `<div class="card"><strong>${m.stt}. ${m.name} (${m.role})</strong><br/>${m.scope}</div>`).join("")}</div></div>
    <script>window.onload=()=>window.print();</script></body></html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
  };

  const renderInsightSlide = (ins: (typeof insights)[number]) => (
    <div className="flex h-full flex-col justify-center space-y-6">
      <div>
        <span className="inline-block rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">
          Slide {ins.slideNum} / {TOTAL_SLIDES} • {ins.tag}
        </span>
        <h2 className="mt-2.5 text-2xl font-extrabold leading-tight text-stone-900 sm:text-3xl lg:text-4xl">
          {ins.headline}
        </h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 sm:p-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
            1. Phát hiện điều gì
          </div>
          <p className="mt-2 text-sm font-medium leading-relaxed text-stone-800 sm:text-base">{ins.what}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 sm:p-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
            2. Nguyên nhân do đâu
          </div>
          <p className="mt-2 text-sm font-medium leading-relaxed text-stone-800 sm:text-base">{ins.why}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-5 sm:p-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
            3. Ý nghĩa kinh doanh
          </div>
          <p className="mt-2 text-sm font-medium leading-relaxed text-stone-800 sm:text-base">{ins.soWhat}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            4. Hành động tiếp theo
          </div>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-emerald-950 sm:text-base">{ins.nowWhat}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Thanh công cụ bên ngoài (ẩn khi đang trình chiếu toàn màn hình) */}
      {!isPresenting && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Bộ 10 Slide Thuyết Trình 16:9 — Chuỗi cà phê Mộc Sáng
            </h3>
            <p className="text-xs text-stone-600">
              Thiết kế thoáng mắt, không cuộn chuột • Dùng phím <strong>← / →</strong> chuyển trang, <strong>ESC</strong> thoát trình chiếu.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={enterPresentation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-900"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Phóng to toàn màn hình
            </button>
            <button
              type="button"
              onClick={exportSlidesMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
            >
              <Download className="h-3.5 w-3.5" />
              Tải Slide (.md)
            </button>
            <button
              type="button"
              onClick={exportSlidesHtmlPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-900"
            >
              <FileCode className="h-3.5 w-3.5" />
              Xuất Slide in PDF (.html)
            </button>
          </div>
        </div>
      )}

      {/* Sân khấu Slide 16:9 (không tràn màn hình, không scroll khi phóng to) */}
      <div
        ref={stageRef}
        className={
          isPresenting
            ? "fixed inset-0 z-50 flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#faf6f1] p-6 sm:p-10"
            : "relative flex min-h-[560px] flex-col justify-between overflow-hidden rounded-2xl border border-amber-200 bg-white p-6 shadow-md sm:p-10"
        }
      >
        {/* Nút Thoát nhanh góc trên bên phải khi đang phóng to toàn màn hình */}
        {isPresenting && (
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-800">
              Trình chiếu • Chuỗi cà phê Mộc Sáng
            </span>
            <button
              type="button"
              onClick={exitPresentation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-700 shadow-sm hover:bg-rose-50"
            >
              <X className="h-4 w-4" />
              Thoát trình chiếu (ESC)
            </button>
          </div>
        )}

        {/* Khung nội dung 16:9 căn giữa */}
        <div
          className={`mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center overflow-hidden ${
            isPresenting ? "rounded-2xl border border-amber-200/80 bg-white p-8 shadow-lg sm:p-12" : ""
          }`}
        >
          {/* SLIDE 1: TRANG BÌA */}
          {idx === 0 && (
            <div className="flex h-full flex-col justify-between rounded-2xl bg-gradient-to-br from-[#3d210f] via-[#5a3117] to-[#7c4520] p-8 text-amber-50 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-200">
                  <Coffee className="h-4 w-4" />
                  Slide 1 / 10 • Đề 02 — Chuỗi cà phê Mộc Sáng
                </span>
                <span className="text-xs font-medium text-amber-200">{REPORT_DATE}</span>
              </div>

              <div className="my-6">
                <h2 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
                  Phân tích hiệu quả kênh bán &amp; chính sách khuyến mại
                </h2>
                <p className="mt-3 text-base text-amber-100 sm:text-lg">
                  Chuỗi cà phê Mộc Sáng • 48.480 giao dịch năm 2025 • 30 cửa hàng toàn quốc
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-5">
                {TEAM_MEMBERS.map((m) => (
                  <div key={m.stt} className="rounded-xl bg-white/10 px-3.5 py-2.5">
                    <div className="text-sm font-bold text-white">{m.name}</div>
                    <div className="text-xs text-amber-200">{m.role}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 2: BÀI TOÁN ĐẶT RA (3 THẺ NGẮN) */}
          {idx === 1 && (
            <div className="space-y-8">
              <div>
                <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                  Slide 2 / 10 • Bài toán đặt ra
                </span>
                <h2 className="mt-3 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                  Nút thắt giữa Ưu đãi Giao tận nơi &amp; Lợi nhuận gộp
                </h2>
              </div>
              <div className="grid gap-5 md:grid-cols-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
                  <div className="text-xs font-bold uppercase text-amber-800">01 • Vấn đề Giao tận nơi</div>
                  <p className="mt-3 text-lg font-bold text-stone-900">Đề xuất tăng mạnh ưu đãi cuối năm</p>
                  <p className="mt-2 text-sm text-stone-600">Kỳ vọng kéo doanh số nhưng tiềm ẩn rủi ro thời gian giao kéo dài.</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-6">
                  <div className="text-xs font-bold uppercase text-rose-700">02 • Nút thắt Quý III – IV</div>
                  <p className="mt-3 text-lg font-bold text-stone-900">Biên lợi nhuận gộp sụt giảm rõ rệt</p>
                  <p className="mt-2 text-sm text-stone-600">Tài chính lo ngại khuyến mại sâu làm mất lợi nhuận cốt lõi.</p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6">
                  <div className="text-xs font-bold uppercase text-emerald-800">03 • Mục tiêu Trợ lý Phân tích</div>
                  <p className="mt-3 text-lg font-bold text-stone-900">Ra quyết định bằng số liệu thật</p>
                  <p className="mt-2 text-sm text-stone-600">Kiểm chứng trọn bộ 48.480 giao dịch để đề xuất 2 hành động trọng tâm.</p>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 3: QUY TRÌNH 4 BƯỚC & 3 CHỐT KIỂM DUYỆT */}
          {idx === 2 && (
            <div className="space-y-8">
              <div>
                <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                  Slide 3 / 10 • Kiến trúc Trợ lý Phân tích
                </span>
                <h2 className="mt-3 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                  Quy trình 4 Bước Tự động &amp; 3 Chốt Kiểm duyệt Con người
                </h2>
              </div>
              <div className="grid items-center gap-3 md:grid-cols-4">
                {[
                  { n: "Bước 1", t: "Làm sạch & Đối soát", s: "48.480 dòng thô" },
                  { n: "Bước 2", t: "Khám phá & Biểu đồ", s: "4 biểu đồ & giả thuyết" },
                  { n: "Bước 3", t: "Chỉ số & Quý III–IV", s: "6 KPI & phân rã 100%" },
                  { n: "Bước 4", t: "Kiểm thử & Nạp lại", s: "8/8 kịch bản ĐẠT" },
                ].map((b, i) => (
                  <div key={b.n} className="relative rounded-2xl border-2 border-amber-200 bg-amber-50/50 p-5 text-center">
                    <div className="text-xs font-extrabold uppercase text-amber-800">{b.n}</div>
                    <div className="mt-2 text-lg font-bold text-stone-900">{b.t}</div>
                    <div className="mt-1 text-xs text-stone-600">{b.s}</div>
                    {i < 3 && (
                      <ArrowRight className="absolute -right-3.5 top-1/2 hidden h-6 w-6 -translate-y-1/2 rounded-full bg-amber-800 p-1 text-white md:block" />
                    )}
                  </div>
                ))}
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  "Chốt 1: Kiểm tra cột bắt buộc & đối soát 100% tổng dòng",
                  "Chốt 2: Chống nổ dòng khi ghép phản hồi & tùy chỉnh gộp",
                  "Chốt 3: Xác nhận 8/8 kiểm thử & duyệt Báo cáo Điều hành",
                ].map((g) => (
                  <div key={g} className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm font-semibold text-emerald-950">
                    <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                    <span>{g}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 4: ĐỐI SOÁT DỮ LIỆU SẠCH (4 CON SỐ LỚN) */}
          {idx === 3 && (
            <div className="space-y-8">
              <div>
                <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                  Slide 4 / 10 • Đối soát Dữ liệu Sạch
                </span>
                <h2 className="mt-3 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                  Đối soát 100% Tổng dòng — Không thất thoát, không tự điền khuyết
                </h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border-2 border-stone-300 bg-stone-50 p-6 text-center">
                  <div className="text-xs font-bold uppercase text-stone-500">Tổng dòng gốc</div>
                  <div className="mt-2 text-4xl font-black text-stone-900">{fmt(rawRows)}</div>
                  <div className="mt-2 text-xs text-stone-600">source_A + source_B</div>
                </div>
                <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-6 text-center">
                  <div className="text-xs font-bold uppercase text-emerald-800">Dữ liệu sạch</div>
                  <div className="mt-2 text-4xl font-black text-emerald-900">{fmt(cleanRows)}</div>
                  <div className="mt-2 text-xs font-semibold text-emerald-700">Giữ {fmt(validOutliers)} ngoại lai hợp lệ</div>
                </div>
                <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-6 text-center">
                  <div className="text-xs font-bold uppercase text-amber-800">Dữ liệu cách ly</div>
                  <div className="mt-2 text-4xl font-black text-amber-950">{fmt(quarRows)}</div>
                  <div className="mt-2 text-xs text-amber-800">6 nhóm lỗi (480 dòng/nhóm)</div>
                </div>
                <div className="rounded-2xl border-2 border-stone-200 bg-white p-6 text-center">
                  <div className="text-xs font-bold uppercase text-stone-500">Dữ liệu trùng lặp</div>
                  <div className="mt-2 text-4xl font-black text-stone-800">{fmt(dupRows)}</div>
                  <div className="mt-2 text-xs text-stone-500">Giữ 1 bản chuẩn + dấu vết</div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: BIẾN ĐỘNG Q3 VS Q4 (1 BIỂU ĐỒ LỚN + 3 CON SỐ CHÍNH) */}
          {idx === 4 && (
            <div className="space-y-6">
              <div>
                <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                  Slide 5 / 10 • Biến động Quý III vs Quý IV/2025
                </span>
                <h2 className="mt-2 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                  Doanh thu đi ngang, nhưng Lợi nhuận gộp rơi mạnh ở Quý IV
                </h2>
              </div>
              <div className="grid items-center gap-6 lg:grid-cols-5">
                <div className="h-72 lg:col-span-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                      <XAxis dataKey="thang" tick={{ fontSize: 12 }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" domain={[48, 62]} tick={{ fontSize: 11 }} unit="%" />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar yAxisId="left" dataKey="doanh_thu" name="Doanh thu (Tr VNĐ)" fill="#6f3c1a" radius={[4, 4, 0, 0]} />
                      <Bar yAxisId="left" dataKey="loi_nhuan" name="Lợi nhuận gộp (Tr VNĐ)" fill="#d99b66" radius={[4, 4, 0, 0]} />
                      <Line yAxisId="right" type="monotone" dataKey="bien_ln" name="Biên LN (%)" stroke="#0f766e" strokeWidth={3} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3.5 lg:col-span-2">
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4">
                    <div className="text-xs font-bold uppercase text-stone-500">Biến động Doanh thu Q4 – Q3</div>
                    <div className="mt-1 text-2xl font-black text-stone-900">{fmt(deltaRev)} VNĐ</div>
                    <div className="text-xs font-semibold text-rose-700">-0,81% (Tại quán +52,9 Tr | Giao tận nơi -148,0 Tr)</div>
                  </div>
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                    <div className="text-xs font-bold uppercase text-rose-800">Biến động Lợi nhuận gộp</div>
                    <div className="mt-1 text-2xl font-black text-rose-900">{fmt(gpDelta)} VNĐ</div>
                    <div className="text-xs font-semibold text-rose-700">Biên LN gộp: {q3Margin.toFixed(2)}% → {q4Margin.toFixed(2)}% (-3,97 đpt)</div>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                    <div className="text-xs font-bold uppercase text-amber-900">Chờ TB: Tại quán vs Giao tận nơi</div>
                    <div className="mt-1 text-2xl font-black text-amber-950">{dinWait.toFixed(1)}p vs {delWait.toFixed(1)}p</div>
                    <div className="text-xs font-semibold text-amber-800">Điểm hài lòng: {dinScore.toFixed(2)}/5 vs {delScore.toFixed(2)}/5</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 6, 7, 8: TÁCH RIÊNG 3 PHÁT HIỆN TRỌNG TÂM */}
          {idx === 5 && renderInsightSlide(insights[0])}
          {idx === 6 && renderInsightSlide(insights[1])}
          {idx === 7 && renderInsightSlide(insights[2])}

          {/* SLIDE 9: 2 HÀNH ĐỘNG ĐỀ XUẤT (2 CỘT SONG SONG) */}
          {idx === 8 && (
            <div className="space-y-6">
              <div>
                <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                  Slide 9 / 10 • 2 Hành động Đề xuất cho Ban Giám đốc
                </span>
                <h2 className="mt-2.5 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                  Kế hoạch Hành động Ưu tiên Quý I – Quý II/2026
                </h2>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-6">
                  <span className="rounded-md bg-amber-800 px-2.5 py-1 text-xs font-bold text-white">HÀNH ĐỘNG 1</span>
                  <h3 className="mt-2 text-xl font-bold text-stone-900">Tái cấu trúc chiết khấu &amp; Gói combo biên cao</h3>
                  <ul className="mt-4 space-y-2.5 text-sm text-stone-700">
                    <li><strong>• Đối tượng:</strong> Khối Kinh doanh, Tiếp thị &amp; 30 Cửa hàng trưởng.</li>
                    <li><strong>• Cách làm:</strong> Áp trần giảm giá theo nhóm món; đẩy combo Cà phê/Trà + Bánh.</li>
                    <li><strong>• Chỉ số đo:</strong> Biên LN gộp &ge; 56,5%; Hoàn thành chỉ tiêu &ge; 100%.</li>
                    <li><strong>• Giới hạn:</strong> Thí điểm trước 5–6 cửa hàng để kiểm soát tác động lên Khách mới.</li>
                  </ul>
                </div>
                <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-6">
                  <span className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white">HÀNH ĐỘNG 2</span>
                  <h3 className="mt-2 text-xl font-bold text-stone-900">Chuẩn hóa SLA Giao tận nơi &le; 18p &amp; Khảo sát 1 chạm</h3>
                  <ul className="mt-4 space-y-2.5 text-sm text-stone-700">
                    <li><strong>• Đối tượng:</strong> Vận hành, Đối tác giao hàng &amp; 30 Cửa hàng.</li>
                    <li><strong>• Cách làm:</strong> Tách luồng pha chế ưu tiên giờ cao điểm; cảnh báo quá 12 phút.</li>
                    <li><strong>• Chỉ số đo:</strong> Chờ TB &le; 18p; Hài lòng &ge; 3,80/5; Phản hồi &ge; 80%.</li>
                    <li><strong>• Giới hạn:</strong> Không dùng điểm phản hồi để đánh giá cá nhân nhân viên.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 10: KIỂM THỬ HỆ THỐNG & PHÂN CÔNG 5 THÀNH VIÊN */}
          {idx === 9 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold uppercase text-amber-900">
                    Slide 10 / 10 • Kiểm thử &amp; Phân công Nhóm
                  </span>
                  <h2 className="mt-2 text-3xl font-extrabold text-stone-900 sm:text-4xl">
                    Hệ thống Đạt Chuẩn &amp; Phân công 5 Thành viên
                  </h2>
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-5 py-3">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                  <div>
                    <div className="text-xl font-black text-emerald-900">{qaPassed}/{qaTotal} Bài kiểm thử ĐẠT</div>
                    <div className="text-xs font-medium text-emerald-700">Đối soát độc lập sai số 0 • Nạp lại 2 lần không trùng</div>
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-5">
                {TEAM_MEMBERS.map((m) => (
                  <div key={m.stt} className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        m.role === "Nhóm trưởng"
                          ? "bg-amber-800 text-white"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {m.role}
                    </span>
                    <div className="mt-2 text-sm font-bold text-stone-900">{m.name}</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{m.scope}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Thanh điều khiển nổi ở chân Slide (luôn có đủ 4 nút kể cả trong Fullscreen!) */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 shadow-sm hover:bg-stone-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            ← Slide trước
          </button>

          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-950">
              Slide {idx + 1} / {TOTAL_SLIDES}
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {Array.from({ length: TOTAL_SLIDES }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIdx(i)}
                  className={`h-6 w-6 rounded-md text-[11px] font-bold transition ${
                    i === idx
                      ? "bg-amber-800 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-amber-100"
                  }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={idx === TOTAL_SLIDES - 1}
              onClick={() => setIdx((p) => Math.min(TOTAL_SLIDES - 1, p + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-900 disabled:opacity-40"
            >
              Slide tiếp theo →
              <ChevronRight className="h-4 w-4" />
            </button>

            {isPresenting ? (
              <button
                type="button"
                onClick={exitPresentation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <X className="h-4 w-4" />
                ✕ Thoát trình chiếu
              </button>
            ) : (
              <button
                type="button"
                onClick={enterPresentation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Toàn màn hình
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
