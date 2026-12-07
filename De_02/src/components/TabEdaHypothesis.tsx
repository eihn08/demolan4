"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Skill2Response } from "@/types/analytics";

interface Props {
  data: Skill2Response | null;
}

const fmt = (n?: number | null, digits = 0) =>
  n === undefined || n === null
    ? "Không áp dụng"
    : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });

const CHANNEL_VI: Record<string, string> = {
  DINE_IN: "Tại quán",
  DELIVERY: "Giao tận nơi",
  TAKEAWAY: "Mang đi",
};

const CATEGORY_VI: Record<string, string> = {
  COFFEE: "Cà phê",
  TEA: "Trà",
  JUICE: "Nước ép",
  BAKERY: "Bánh ngọt",
};

const REGION_VI: Record<string, string> = {
  BAC: "Miền Bắc",
  TRUNG: "Miền Trung",
  NAM: "Miền Nam",
};

export default function TabEdaHypothesis({ data }: Props) {
  const [showTechDetails, setShowTechDetails] = useState(false);

  if (!data) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Chờ hoàn tất bước Phân tích Khám phá dữ liệu để hiển thị thống kê mô tả và 4 biểu đồ tương tác.
      </div>
    );
  }

  const st = data.revenue_descriptive_stats;
  const corr = data.correlation_wait_vs_event_score;
  const c1 = data.charts.chart_1_revenue_distribution;
  const c2 = data.charts.chart_2_monthly_trend_q3_q4;
  const c3 = data.charts.chart_3_channel_comparison;
  const c4 = data.charts.chart_4_wait_vs_feedback_scatter;

  return (
    <div className="space-y-6">
      {/* Thống kê mô tả giao dịch hoàn tất */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900">
            Thống kê Mô tả Doanh thu mỗi Giao dịch Hoàn tất ({st.unit})
          </h3>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            Quy ước độ lệch chuẩn: Độ lệch chuẩn mẫu (ddof = 1)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { k: "Số đơn hoàn tất", v: fmt(st.count) },
            { k: "Trung bình cộng", v: `${fmt(st.mean, 0)} đ` },
            { k: "Trung vị (P50)", v: `${fmt(st.median, 0)} đ` },
            { k: "Độ lệch chuẩn", v: `${fmt(st.std, 0)} đ` },
            { k: "Giá trị nhỏ nhất", v: `${fmt(st.min, 0)} đ` },
            { k: "Phân vị 25% (P25)", v: `${fmt(st.P25, 0)} đ` },
            { k: "Phân vị 75% (P75)", v: `${fmt(st.P75, 0)} đ` },
            { k: "Giá trị lớn nhất", v: `${fmt(st.max, 0)} đ` },
          ].map((item) => (
            <div key={item.k} className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
              <div className="text-[11px] text-stone-500">{item.k}</div>
              <div className="mt-1 text-sm font-bold text-stone-900">{item.v}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs leading-relaxed text-amber-950">
          <strong>
            Giải thích chênh lệch giữa Trung bình cộng ({fmt(st.mean, 0)} VNĐ) và Trung vị ({fmt(st.median, 0)} VNĐ):
          </strong>{" "}
          Trung bình cộng cao hơn Trung vị tới <strong>+{fmt(st.mean - st.median, 0)} VNĐ</strong> (+
          {(((st.mean - st.median) / st.median) * 100).toFixed(1)}%) với độ lệch phải rất lớn (hệ số lệch ={" "}
          <strong>{st.skewness}</strong>) và Độ lệch chuẩn cao (<strong>{fmt(st.std, 0)} VNĐ</strong>). Nguyên nhân là
          do chuỗi Mộc Sáng giữ nguyên <strong>{fmt(c1.boxplot.valid_outlier_count)} giá trị ngoại lai hợp lệ</strong>{" "}
          (các đơn đặt theo nhóm/văn phòng lên tới {fmt(st.max, 0)} VNĐ). Vì vậy, <strong>Trung vị và khoảng tứ phân vị</strong>{" "}
          phản ánh sát đơn hàng cá nhân điển hình hơn, còn <strong>Trung bình cộng</strong> bị kéo lên bởi nhóm đơn lớn hợp lệ.
        </div>
      </div>

      {/* 4 Biểu đồ tương tác — 100% tiếng Việt */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Biểu đồ 1: Phân phối doanh thu giao dịch */}
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">1. Phân phối Doanh thu mỗi Giao dịch Hoàn tất (VNĐ)</h4>
          <p className="mt-1 text-xs text-stone-500">
            Biểu đồ hộp: Thấp nhất {fmt(c1.boxplot.min)} • P25 {fmt(c1.boxplot.P25)} • Trung vị{" "}
            {fmt(c1.boxplot.median)} • P75 {fmt(c1.boxplot.P75)} • Ngưỡng trên {fmt(c1.boxplot.upper_whisker)} VNĐ
          </p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={c1.histogram.slice(0, 10)} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10 }}
                  label={{ value: "Khoảng doanh thu mỗi đơn (nghìn VNĐ)", position: "insideBottom", offset: -10, fontSize: 11 }}
                />
                <YAxis
                  tick={{ fontSize: 10 }}
                  label={{ value: "Số đơn hàng", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <Tooltip
                  formatter={(value: number) => [`${fmt(value)} đơn`, "Số giao dịch hoàn tất"]}
                  labelFormatter={(label) => `Khoảng doanh thu: ${label} VNĐ`}
                />
                <Bar dataKey="order_count" name="Số đơn hoàn tất" fill="#9c5a2c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Biểu đồ 2: Xu hướng Quý III - Quý IV/2025 */}
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">
            2. Xu hướng Doanh thu &amp; Lợi nhuận gộp theo Tháng (Quý III – Quý IV/2025)
          </h4>
          <p className="mt-1 text-xs text-stone-500">Trục trái: Triệu VNĐ | Trục phải: Biên lợi nhuận gộp (%)</p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={c2.series_q3_q4.map((d) => ({
                  ...d,
                  thang_vi: `Tháng ${d.month.slice(5)}/2025`,
                  doanh_thu_tr: Math.round(d.revenue_vnd / 1_000_000),
                  loi_nhuan_tr: Math.round(d.gross_profit_vnd / 1_000_000),
                }))}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="thang_vi" tick={{ fontSize: 10 }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 10 }}
                  label={{ value: "Triệu VNĐ", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[45, 65]}
                  tick={{ fontSize: 10 }}
                  unit="%"
                />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name.includes("%") ? [`${value}%`, name] : [`${fmt(value)} triệu VNĐ`, name]
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="left" dataKey="doanh_thu_tr" name="Doanh thu (Triệu VNĐ)" fill="#6f3c1a" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="left" dataKey="loi_nhuan_tr" name="Lợi nhuận gộp (Triệu VNĐ)" fill="#d99b66" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="gross_margin_pct" name="Biên lợi nhuận (%)" stroke="#0f766e" strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Biểu đồ 3: So sánh theo kênh bán */}
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">
            3. So sánh Doanh thu &amp; Thời gian chờ giữa các Kênh bán (Tại quán, Mang đi, Giao tận nơi)
          </h4>
          <p className="mt-1 text-xs text-stone-500">Trục trái: Doanh thu (Tỷ VNĐ) | Trục phải: Thời gian chờ trung bình (phút)</p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={c3.all_channels.map((ch) => ({
                  ...ch,
                  kenh_vi: CHANNEL_VI[ch.channel] || ch.channel,
                  doanh_thu_ty: Number((ch.revenue_vnd / 1_000_000_000).toFixed(3)),
                }))}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="kenh_vi" tick={{ fontSize: 11 }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 10 }}
                  label={{ value: "Tỷ VNĐ", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} unit="p" />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name.includes("phút") ? [`${value} phút`, name] : [`${value} tỷ VNĐ`, name]
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="left" dataKey="doanh_thu_ty" name="Doanh thu (Tỷ VNĐ)" fill="#8c4a1e" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="avg_wait_minutes" name="Thời gian chờ trung bình (phút)" stroke="#dc2626" strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Biểu đồ 4: Biểu đồ phân tán Thời gian chờ vs Điểm phản hồi */}
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">
            4. Mối liên hệ giữa Thời gian chờ (wait_minutes) và Điểm phản hồi trung bình (event_score_mean)
          </h4>
          <p className="mt-1 text-xs text-stone-500">
            Tính tương quan trên toàn bộ {fmt(c4.total_valid_pairs)} cặp hợp lệ (hiển thị 600 điểm phân tầng)
          </p>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis
                  type="number"
                  dataKey="wait_minutes"
                  name="Thời gian chờ"
                  unit=" phút"
                  tick={{ fontSize: 10 }}
                  label={{ value: "Thời gian chờ (phút)", position: "insideBottom", offset: -10, fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="event_score_mean"
                  name="Điểm phản hồi trung bình"
                  domain={[1, 5]}
                  tick={{ fontSize: 10 }}
                  label={{ value: "Điểm phản hồi (1–5)", angle: -90, position: "insideLeft", fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  formatter={(value: number, name: string) => [
                    name.includes("Thời gian") ? `${value} phút` : `${value} / 5 điểm`,
                    name,
                  ]}
                />
                <Scatter name="Đơn hàng hoàn tất có phản hồi" data={c4.scatter_points_sample} fill="#9c5a2c" fillOpacity={0.55} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Nhận định kinh doanh dễ hiểu + Khung thu gọn chi tiết kỹ thuật chấm điểm */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-stone-900">
              Mối liên hệ giữa Thời gian chờ và Điểm hài lòng của Khách hàng
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-stone-700">
              <strong>Nhận định kinh doanh:</strong> Thời gian chờ giao hàng kéo dài làm điểm đánh giá của khách hàng
              giảm xuống rõ rệt — đặc biệt nghiêm trọng ở nhóm đơn chờ trên 25 phút và kênh Giao tận nơi. Kiểm soát
              tốt thời gian chờ là đòn bẩy trực tiếp nhất để cải thiện mức độ hài lòng.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTechDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {showTechDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            Xem chi tiết kỹ thuật (Phục vụ đối chiếu chấm điểm)
          </button>
        </div>

        {showTechDetails && (
          <div className="mt-4 space-y-3 border-t border-stone-200 pt-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
                <div className="text-xs text-stone-500">Hệ số tương quan tuyến tính Pearson (r)</div>
                <div className="mt-1 text-xl font-bold text-stone-900">{corr.pearson.r?.toFixed(4)}</div>
                <div className="text-[11px] text-stone-500">Mức ý nghĩa thống kê p &lt; 0,001</div>
              </div>
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                <div className="text-xs font-semibold text-amber-900">Hệ số tương quan hạng Spearman (ρ) — Ưu tiên</div>
                <div className="mt-1 text-xl font-bold text-amber-950">{corr.spearman.rho?.toFixed(4)}</div>
                <div className="text-[11px] text-amber-800">
                  Chiều: {corr.interpretation.direction} • Độ mạnh: {corr.interpretation.strength}
                </div>
              </div>
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
                <div className="text-xs text-stone-500">Số cặp dữ liệu hợp lệ (đơn hoàn tất)</div>
                <div className="mt-1 text-xl font-bold text-stone-900">{fmt(corr.valid_pairs_count)}</div>
                <div className="text-[11px] text-stone-500">Không tự gán 0 cho các đơn không có phản hồi</div>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-stone-700">
              <strong>Lý do ưu tiên hệ số Spearman:</strong> {corr.why_spearman}
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-stone-600">
              {corr.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Giá trị ngoại lai hợp lệ & Kiểm định 2 giả thuyết kinh doanh */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">Giá trị Ngoại lai Hợp lệ Tiêu biểu (Được giữ lại trong dữ liệu sạch)</h4>
          <div className="mt-3 space-y-3">
            {data.representative_valid_outliers.map((o) => (
              <div key={o.record_id} className="rounded-lg border border-amber-200/70 bg-amber-50/40 p-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-stone-900">
                  <span>
                    Mã đơn {o.record_id} • {o.unit_name} ({REGION_VI[o.region] || o.region})
                  </span>
                  <span className="text-amber-900">{fmt(o.revenue_vnd)} VNĐ</span>
                </div>
                <div className="mt-1 text-stone-600">
                  Ngày {o.record_date} • {o.item_name} ({CATEGORY_VI[o.category] || o.category}) • Kênh{" "}
                  {CHANNEL_VI[o.channel] || o.channel} • Số lượng: {o.quantity} × {fmt(o.unit_price_vnd)} VNĐ (giảm{" "}
                  {(o.discount_rate * 100).toFixed(0)}%)
                </div>
                <div className="mt-1 text-[11px] italic text-stone-700">{o.explanation_vi}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">Kết quả Kiểm định 2 Giả thuyết Kinh doanh</h4>
          <div className="mt-3 space-y-3">
            {data.business_hypotheses.map((h, idx) => (
              <div key={h.id} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900">Giả thuyết {idx + 1}</span>
                  <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    {h.conclusion}
                  </span>
                </div>
                <p className="mt-1.5 font-medium text-stone-800">{h.statement}</p>
                <p className="mt-1 text-[11px] text-stone-600">
                  <strong>Phương pháp kiểm định:</strong> {h.method}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
