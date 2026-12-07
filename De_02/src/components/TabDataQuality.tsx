"use client";

import React, { useState } from "react";
import { Download, FileJson, FileSpreadsheet } from "lucide-react";
import type { Skill1Response } from "@/types/analytics";

interface Props {
  data: Skill1Response | null;
  sessionId: string | null;
}

const fmt = (n?: number | null) =>
  n === undefined || n === null ? "—" : n.toLocaleString("vi-VN");

const REASON_LABELS: Record<string, string> = {
  INVALID_FK_MENU_ID: "Sai mã món ăn / đồ uống (menu_id không tồn tại)",
  NON_NUMERIC_UNIT_PRICE: "Đơn giá không phải kiểu số (unit_price)",
  OUT_OF_RANGE_DISCOUNT_RATE: "Tỷ lệ giảm giá ngoài khoảng 0–1 (discount_rate)",
  NON_POSITIVE_QUANTITY: "Số lượng nhỏ hơn hoặc bằng 0 (quantity <= 0)",
  INVALID_DATE: "Ngày giao dịch không hợp lệ trên lịch (record_date)",
  MISSING_STORE_ID: "Thiếu mã cửa hàng (store_id bị trống)",
  INVALID_FK_STORE_ID: "Sai mã cửa hàng (store_id không tồn tại)",
  INVALID_FK_CUSTOMER_ID: "Sai mã khách hàng (customer_id không tồn tại)",
  CONFLICTING_DUPLICATE_RECORD_ID: "Trùng mã giao dịch nhưng khác nội dung nghiệp vụ",
};

export default function TabDataQuality({ data, sessionId }: Props) {
  const [previewKey, setPreviewKey] = useState<"clean" | "quarantine" | "duplicates">("clean");

  if (!data || !data.post_cleaning_summary || !data.pre_cleaning_profile) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Vui lòng nhấn <strong>&ldquo;Kích hoạt Phân tích&rdquo;</strong> để xem kết quả đối soát chất lượng dữ liệu.
      </div>
    );
  }

  const post = data.post_cleaning_summary;
  const pre = data.pre_cleaning_profile;
  const qs = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : "";
  const currentPreview = data.previews?.[previewKey];

  const downloads = [
    { label: "Dữ liệu sạch (clean.csv)", file: "clean.csv", icon: FileSpreadsheet, tone: "bg-emerald-700 hover:bg-emerald-800" },
    { label: "Dữ liệu cách ly (quarantine.csv)", file: "quarantine.csv", icon: FileSpreadsheet, tone: "bg-amber-800 hover:bg-amber-900" },
    { label: "Dữ liệu trùng lặp (duplicates.csv)", file: "duplicates.csv", icon: FileSpreadsheet, tone: "bg-stone-700 hover:bg-stone-800" },
    { label: "Báo cáo chất lượng (JSON)", file: "quality_report.json", icon: FileJson, tone: "bg-sky-700 hover:bg-sky-800" },
  ];

  const previewTabLabels: Record<"clean" | "quarantine" | "duplicates", string> = {
    clean: "Dữ liệu sạch (clean.csv)",
    quarantine: "Dữ liệu cách ly (quarantine.csv)",
    duplicates: "Dữ liệu trùng lặp (duplicates.csv)",
  };

  return (
    <div className="space-y-6">
      {/* Nút tải xuống trực tiếp */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
        <div>
          <h3 className="text-sm font-bold text-stone-900">Tải xuống Hồ sơ Dữ liệu Đầu ra</h3>
          <p className="text-xs text-stone-600">
            Xuất trực tiếp từ máy chủ xử lý dữ liệu, bảo toàn nguyên vẹn 100% các tệp gốc của Đề 02.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {downloads.map((d) => {
            const Icon = d.icon;
            return (
              <a
                key={d.file}
                href={`/api/download/${d.file}${qs}`}
                download={d.file}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition ${d.tone}`}
              >
                <Icon className="h-3.5 w-3.5" />
                <Download className="h-3.5 w-3.5" />
                {d.label}
              </a>
            );
          })}
        </div>
      </div>

      {/* Đối soát tổng số dòng đầu vào */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="text-xs font-medium text-stone-500">Tổng số dòng đầu vào (source_A + source_B)</div>
          <div className="mt-1 text-2xl font-bold text-stone-900">{fmt(post.total_raw_rows)}</div>
          <div className="mt-1 text-[11px] text-stone-500">Đối soát: {post.control_total_check}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="text-xs font-medium text-emerald-800">Dữ liệu sạch (clean.csv)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-900">{fmt(post.clean_rows)}</div>
          <div className="mt-1 text-[11px] text-emerald-700">
            Hoàn tất: {fmt(post.status_counts_in_clean.COMPLETED)} • Đã hủy:{" "}
            {fmt(post.status_counts_in_clean.CANCELLED)} • Trả hàng: {fmt(post.status_counts_in_clean.RETURNED)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="text-xs font-medium text-amber-900">Dữ liệu cách ly — lỗi (quarantine.csv)</div>
          <div className="mt-1 text-2xl font-bold text-amber-950">{fmt(post.quarantine_rows)}</div>
          <div className="mt-1 text-[11px] text-amber-800">Không tự ý điền bù mã, ngày hay đơn giá bị thiếu</div>
        </div>
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
          <div className="text-xs font-medium text-stone-600">Dữ liệu trùng lặp (duplicates.csv)</div>
          <div className="mt-1 text-2xl font-bold text-stone-900">{fmt(post.duplicate_rows)}</div>
          <div className="mt-1 text-[11px] text-stone-500">Giữ 1 bản chuẩn, lưu dấu vết dòng bản dư</div>
        </div>
      </div>

      {/* Bảng Trước / Sau chuẩn hóa & Phân rã lý do cách ly */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">Đối chiếu Chất lượng Dữ liệu Trước và Sau Chuẩn hóa</h4>
          <table className="mt-3 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500">
                <th className="py-2">Hạng mục kiểm tra</th>
                <th className="py-2 text-right">Trước xử lý</th>
                <th className="py-2 text-right">Sau xử lý (Dữ liệu sạch)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              <tr>
                <td className="py-2 font-medium">Bản ghi trùng mã giao dịch (record_id)</td>
                <td className="py-2 text-right text-rose-700">{fmt(pre.duplicate_record_id_rows)}</td>
                <td className="py-2 text-right font-semibold text-emerald-700">0</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">Thiếu mã cửa hàng (store_id)</td>
                <td className="py-2 text-right text-rose-700">{fmt(pre.invalid_value_counts.invalid_store_id)}</td>
                <td className="py-2 text-right font-semibold text-emerald-700">0</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">Sai khóa ngoại danh mục món (menu_id)</td>
                <td className="py-2 text-right text-rose-700">{fmt(pre.invalid_value_counts.invalid_menu_id)}</td>
                <td className="py-2 text-right font-semibold text-emerald-700">0</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">Ngày giao dịch không hợp lệ (vd: 2025-02-30)</td>
                <td className="py-2 text-right text-rose-700">{fmt(pre.invalid_value_counts.invalid_date)}</td>
                <td className="py-2 text-right font-semibold text-emerald-700">0</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">Đơn giá / Số lượng / Giảm giá ngoài miền hợp lệ</td>
                <td className="py-2 text-right text-rose-700">
                  {fmt(
                    (pre.invalid_value_counts.invalid_unit_price || 0) +
                      (pre.invalid_value_counts.invalid_quantity || 0) +
                      (pre.invalid_value_counts.invalid_discount_rate || 0)
                  )}
                </td>
                <td className="py-2 text-right font-semibold text-emerald-700">0</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">Giá trị ngoại lai hợp lệ (đơn nhóm/số lượng lớn)</td>
                <td className="py-2 text-right text-amber-800">{fmt(pre.pre_clean_quantity_outliers_count)} dòng</td>
                <td className="py-2 text-right font-semibold text-amber-800">
                  Giữ nguyên {fmt(post.valid_outliers.count)} đơn
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h4 className="text-sm font-bold text-stone-900">Phân rã Lý do Đẩy vào Dữ liệu Cách ly (Lỗi)</h4>
          <div className="mt-3 space-y-2.5">
            {Object.entries(post.quarantine_reason_breakdown).map(([reason, count]) => {
              const pct = post.quarantine_rows ? (count / post.quarantine_rows) * 100 : 0;
              return (
                <div key={reason}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-800">{REASON_LABELS[reason] || reason}</span>
                    <span className="shrink-0 text-stone-600">
                      {fmt(count)} dòng ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full rounded-full bg-stone-100">
                    <div className="h-2 rounded-full bg-amber-700" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
            <strong>Nguyên tắc xử lý giá trị ngoại lai hợp lệ:</strong> {post.valid_outliers.policy}
          </p>
        </div>
      </div>

      {/* Xem trước 20 dòng đầu */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-stone-900">Xem trước 20 dòng dữ liệu đầu tiên</h4>
          <div className="flex flex-wrap gap-2">
            {(["clean", "quarantine", "duplicates"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPreviewKey(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  previewKey === k
                    ? "bg-amber-800 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {previewTabLabels[k]}
              </button>
            ))}
          </div>
        </div>

        {currentPreview && currentPreview.rows.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  {currentPreview.columns.slice(0, 12).map((col) => (
                    <th key={col} className="whitespace-nowrap px-2.5 py-2 font-semibold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {currentPreview.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-amber-50/40">
                    {currentPreview.columns.slice(0, 12).map((col) => (
                      <td key={col} className="max-w-[180px] truncate whitespace-nowrap px-2.5 py-1.5 text-stone-700">
                        {row[col] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-stone-500">Không có dòng dữ liệu xem trước.</p>
        )}
      </div>
    </div>
  );
}
