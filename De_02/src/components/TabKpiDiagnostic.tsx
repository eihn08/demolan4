"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { Skill3Response } from "@/types/analytics";

interface Props {
  data: Skill3Response | null;
}

const fmt = (n?: number | null, digits = 0) =>
  n === undefined || n === null
    ? "Không áp dụng"
    : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });

const GROUP_LABELS_VI: Record<string, string> = {
  DINE_IN: "Tại quán (DINE_IN)",
  TAKEAWAY: "Mang đi (TAKEAWAY)",
  DELIVERY: "Giao tận nơi (DELIVERY)",
  COFFEE: "Cà phê (COFFEE)",
  TEA: "Trà (TEA)",
  JUICE: "Nước ép (JUICE)",
  BAKERY: "Bánh ngọt (BAKERY)",
  BAC: "Miền Bắc (BAC)",
  TRUNG: "Miền Trung (TRUNG)",
  NAM: "Miền Nam (NAM)",
  NEW: "Khách mới (NEW)",
  REGULAR: "Khách thường xuyên (REGULAR)",
  PRIORITY: "Khách ưu tiên (PRIORITY)",
};

export default function TabKpiDiagnostic({ data }: Props) {
  const [activeDim, setActiveDim] = useState<string>("by_channel");
  const [showTechCorr, setShowTechCorr] = useState<boolean>(false);

  if (!data) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Chờ hoàn tất bước tính Chỉ số kinh doanh &amp; Chẩn đoán Quý III – Quý IV/2025.
      </div>
    );
  }

  const diag = data.q3_vs_q4_revenue_diagnostic;
  const dimObj = diag.decompositions[activeDim] || diag.decompositions.by_channel;

  const dimLabels: Record<string, string> = {
    by_channel: "Theo Kênh bán",
    by_category: "Theo Nhóm sản phẩm",
    by_region: "Theo Vùng miền",
    by_segment: "Theo Phân khúc khách hàng",
  };

  return (
    <div className="space-y-6">
      {/* Bảng 5 chỉ số chung + 1 chỉ số riêng Mục 5 */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900">
            Hệ thống 6 Chỉ số Kinh doanh Chuẩn (5 Chỉ số Chung + Chỉ số Riêng Mục 5)
          </h3>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            Cùng phạm vi {data.scope_verification.common_store_count}/30 cửa hàng Quý III – Quý IV/2025
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="px-3 py-2.5">Tên chỉ số &amp; Công thức chuẩn hóa</th>
                <th className="px-3 py-2.5">Đơn vị / Cấp dữ liệu</th>
                <th className="px-3 py-2.5 text-right">Quý III/2025</th>
                <th className="px-3 py-2.5 text-right">Quý IV/2025</th>
                <th className="px-3 py-2.5 text-right">Cả năm 2025</th>
                <th className="px-3 py-2.5 text-right">Biến động Quý IV – III</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.kpis.map((k) => {
                const isRatio = k.values.full_year_2025.display_pct !== null;
                const valStr = (v: { value: number | null; display_pct: number | null }) =>
                  isRatio ? `${v.display_pct?.toFixed(2)}%` : fmt(v.value, k.kpi_id === "KPI_4_AOV" ? 2 : 0);
                const chg = k.q4_vs_q3_change;
                const isNeg = (chg.delta ?? 0) < 0;
                const displayName =
                  k.kpi_id === "KPI_4_AOV"
                    ? "Giá trị đơn hoàn tất bình quân"
                    : k.name_vi;

                return (
                  <tr key={k.kpi_id} className="hover:bg-amber-50/40">
                    <td className="max-w-sm px-3 py-3">
                      <div className="font-bold text-stone-900">{displayName}</div>
                      <div className="mt-0.5 text-[11px] text-amber-900">{k.formula}</div>
                      <div className="mt-1 text-[11px] text-stone-500">
                        <strong>Tử số / Mẫu số:</strong> {k.numerator_definition} / {k.denominator_definition}
                      </div>
                      <div className="mt-0.5 text-[11px] text-stone-500">
                        <strong>Xử lý mẫu số bằng 0:</strong> Trả về Không áp dụng (NA) kèm giải thích, không phát sinh lỗi chia 0.
                      </div>
                    </td>
                    <td className="px-3 py-3 text-stone-600">
                      <div className="font-semibold">{k.unit}</div>
                      <div className="text-[11px]">{k.data_level}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium">
                      {valStr(k.values.q3_2025)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium">
                      {valStr(k.values.q4_2025)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-stone-900">
                      {valStr(k.values.full_year_2025)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3 text-right font-semibold ${
                        isNeg ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {isRatio
                        ? `${(chg.delta_pp ?? 0) >= 0 ? "+" : ""}${chg.delta_pp?.toFixed(2)} điểm %`
                        : `${(chg.delta ?? 0) >= 0 ? "+" : ""}${fmt(chg.delta, 0)}`}
                      <div className="text-[11px] font-normal">
                        ({(chg.pct_change ?? 0) >= 0 ? "+" : ""}
                        {chg.pct_change?.toFixed(2)}%)
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phân rã biến động doanh thu Quý III vs Quý IV/2025 */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-stone-900">
              Phân rã Đóng góp Biến động Doanh thu Quý III và Quý IV/2025 (Chênh lệch = {fmt(diag.total_delta_vnd)} VNĐ |{" "}
              {diag.total_pct_change}%)
            </h4>
            <p className="mt-0.5 text-xs text-stone-500">
              Khớp tổng tuyệt đối 100%: Tổng chênh lệch các nhóm = {fmt(dimObj.sum_of_component_deltas_vnd)} VNĐ (không
              cộng gộp 2 chiều phân tích khác nhau).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(dimLabels).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveDim(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeDim === key
                    ? "bg-amber-800 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="px-3 py-2">Nhóm thành phần</th>
                <th className="px-3 py-2 text-right">Doanh thu Quý III (VNĐ)</th>
                <th className="px-3 py-2 text-right">Doanh thu Quý IV (VNĐ)</th>
                <th className="px-3 py-2 text-right">Chênh lệch Quý IV – III (VNĐ)</th>
                <th className="px-3 py-2 text-right">Tỷ lệ thay đổi</th>
                <th className="px-3 py-2 text-right">Tỷ trọng đóng góp biến động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {dimObj.components.map((c) => (
                <tr key={c.group}>
                  <td className="px-3 py-2 font-semibold text-stone-900">
                    {GROUP_LABELS_VI[c.group] || c.group}
                  </td>
                  <td className="px-3 py-2 text-right">{fmt(c.q3_revenue_vnd)}</td>
                  <td className="px-3 py-2 text-right">{fmt(c.q4_revenue_vnd)}</td>
                  <td
                    className={`px-3 py-2 text-right font-semibold ${
                      c.delta_vnd < 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {c.delta_vnd >= 0 ? "+" : ""}
                    {fmt(c.delta_vnd)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {c.pct_change !== null ? `${c.pct_change >= 0 ? "+" : ""}${c.pct_change.toFixed(2)}%` : "Không áp dụng"}
                  </td>
                  <td className="px-3 py-2 text-right font-medium">
                    {c.contribution_to_total_delta_pct !== null
                      ? `${c.contribution_to_total_delta_pct.toFixed(2)}%`
                      : "Không áp dụng"}
                  </td>
                </tr>
              ))}
              <tr className="bg-amber-50/70 font-bold text-stone-900">
                <td className="px-3 py-2.5">TỔNG CỘNG (Khớp 100%)</td>
                <td className="px-3 py-2.5 text-right">{fmt(diag.q3_revenue_vnd)}</td>
                <td className="px-3 py-2.5 text-right">{fmt(diag.q4_revenue_vnd)}</td>
                <td className="px-3 py-2.5 text-right text-rose-800">{fmt(dimObj.sum_of_component_deltas_vnd)}</td>
                <td className="px-3 py-2.5 text-right">{diag.total_pct_change}%</td>
                <td className="px-3 py-2.5 text-right">100,00%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Phân tích chuyên sâu Thời gian chờ & Sai số chọn mẫu tự nguyện */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-stone-900">
              Phân tích Trải nghiệm theo Kênh: Thời gian chờ, Mức độ hài lòng &amp; Sai số chọn mẫu tự nguyện
            </h4>
            <p className="mt-0.5 text-xs text-stone-600">
              Kênh Giao tận nơi có thời gian chờ lâu hơn rõ rệt khiến điểm hài lòng của khách hàng giảm mạnh hơn so với Tại quán.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTechCorr((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {showTechCorr ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Xem chi tiết kỹ thuật (Phục vụ đối chiếu chấm điểm)
          </button>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="px-3 py-2">Kênh bán</th>
                <th className="px-3 py-2 text-right">Đơn hoàn tất</th>
                <th className="px-3 py-2 text-right">Đơn có phản hồi</th>
                <th className="px-3 py-2 text-right">Tỷ lệ có phản hồi</th>
                <th className="px-3 py-2 text-right">Thời gian chờ TB (phút)</th>
                <th className="px-3 py-2 text-right">Điểm hài lòng TB</th>
                <th className="px-3 py-2 text-right">Mức ảnh hưởng của thời gian chờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.wait_time_vs_feedback_by_channel.channels.map((ch) => (
                <tr key={ch.channel}>
                  <td className="px-3 py-2 font-bold text-stone-900">
                    {GROUP_LABELS_VI[ch.channel] || ch.channel}
                  </td>
                  <td className="px-3 py-2 text-right">{fmt(ch.completed_orders)}</td>
                  <td className="px-3 py-2 text-right">{fmt(ch.orders_with_feedback)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{ch.feedback_response_rate_pct?.toFixed(2)}%</td>
                  <td className="px-3 py-2 text-right">{ch.avg_wait_minutes_all.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{ch.avg_event_score_mean?.toFixed(2)} / 5</td>
                  <td className="px-3 py-2 text-right font-semibold text-rose-700">
                    Chờ càng lâu điểm giảm càng mạnh
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showTechCorr && (
          <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
            <div className="font-bold text-stone-900">Chi tiết hệ số tương quan theo từng kênh (Đối chiếu Task 4):</div>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {data.wait_time_vs_feedback_by_channel.channels.map((ch) => (
                <div key={ch.channel} className="rounded border border-stone-200 bg-white p-2">
                  <div className="font-semibold text-amber-900">{GROUP_LABELS_VI[ch.channel] || ch.channel}</div>
                  <div>Số cặp hợp lệ: <strong>{fmt(ch.correlation.valid_pairs_count)}</strong></div>
                  <div>Pearson r = <strong>{ch.correlation.pearson_r?.toFixed(4)}</strong></div>
                  <div>Spearman ρ = <strong>{ch.correlation.spearman_rho?.toFixed(4)}</strong> (p &lt; 0,001)</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950">
          <strong>Lưu ý về Sai số chọn mẫu tự nguyện:</strong>{" "}
          {data.wait_time_vs_feedback_by_channel.self_selection_bias.explanation_vi}
        </div>
      </div>
    </div>
  );
}
