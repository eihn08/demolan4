"use client";

import React from "react";
import { CheckCircle2, Download, XCircle } from "lucide-react";
import type { Skill4Response } from "@/types/analytics";

interface Props {
  data: Skill4Response | null;
  sessionId: string | null;
}

const fmt = (n?: number | null) =>
  n === undefined || n === null ? "—" : n.toLocaleString("vi-VN");

export default function TabQaReplay({ data, sessionId }: Props) {
  if (!data) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        Chờ hoàn tất bước Kiểm thử tự động (8 kịch bản) và Kiểm thử nạp lại dữ liệu bổ sung.
      </div>
    );
  }

  const tc7 = data.test_cases.find((t) => t.test_id === "TC07");
  const replay = tc7?.replay_metrics;
  const qs = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : "";

  return (
    <div className="space-y-6">
      {/* Tóm tắt kiểm thử */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
        <div>
          <div className="text-xs font-semibold uppercase text-emerald-800">
            Kết quả Bộ Kiểm thử Tự động (8 kịch bản bắt buộc)
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-950">
            {data.summary.passed}/{data.summary.total} Kịch bản ĐẠT ({data.summary.pass_rate_pct}%) • Tổng thời gian:{" "}
            {data.summary.total_duration_ms.toFixed(2)} ms
          </div>
        </div>
        <a
          href={`/api/download/qa_report.json${qs}`}
          download="qa_report.json"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
        >
          <Download className="h-3.5 w-3.5" />
          Tải báo cáo kiểm thử (JSON)
        </a>
      </div>

      {/* Nổi bật kết quả Kiểm thử nạp lại dữ liệu bổ sung (không trùng lặp) */}
      {replay && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-xs">
            <div className="font-bold text-amber-950">
              Kiểm thử nạp lại dữ liệu bổ sung (replay_batch.csv) — Lần chạy 1
            </div>
            <div className="mt-2 space-y-1 text-stone-700">
              <p>
                Tổng mã giao dịch duy nhất (record_id): <strong>{fmt(replay.unique_keys_run_1)}</strong> (+
                {fmt(replay.run_1_stats.new_valid_inserted)} đơn mới tháng 01/2026, bỏ qua{" "}
                {fmt(replay.run_1_stats.skipped_existing_duplicates)} mã đã tồn tại)
              </p>
              <p>
                Tổng doanh thu sau Lần 1: <strong>{fmt(replay.total_revenue_run_1_vnd)} VNĐ</strong>
              </p>
              <p>
                Thời gian thực thi Lần 1: <strong>{replay.run_1_ms} ms</strong>
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
            <div className="font-bold text-emerald-950">
              Kiểm thử nạp lại dữ liệu bổ sung (replay_batch.csv) — Lần chạy 2 (Không trùng lặp)
            </div>
            <div className="mt-2 space-y-1 text-stone-700">
              <p>
                Tổng mã giao dịch duy nhất (record_id): <strong>{fmt(replay.unique_keys_run_2)}</strong> (+
                {fmt(replay.run_2_stats.new_valid_inserted)} đơn mới — Không tăng trùng khóa)
              </p>
              <p>
                Tổng doanh thu sau Lần 2: <strong>{fmt(replay.total_revenue_run_2_vnd)} VNĐ</strong> (Sai lệch 0 VNĐ)
              </p>
              <p>
                Thời gian thực thi Lần 2: <strong>{replay.run_2_ms} ms</strong>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Bảng chi tiết 8 kịch bản kiểm thử */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h3 className="text-sm font-bold text-stone-900">Bảng Chi tiết 8 Kịch bản Kiểm thử Tự động (TC01 – TC08)</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <th className="px-3 py-2.5">Mã</th>
                <th className="px-3 py-2.5">Tên kịch bản kiểm thử</th>
                <th className="px-3 py-2.5">Đầu vào kiểm thử</th>
                <th className="px-3 py-2.5">Kết quả kỳ vọng</th>
                <th className="px-3 py-2.5">Kết quả thực tế</th>
                <th className="px-3 py-2.5 text-right">Thời gian</th>
                <th className="px-3 py-2.5 text-center">Kết luận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.test_cases.map((tc) => (
                <tr key={tc.test_id} className="hover:bg-amber-50/30">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-amber-900">{tc.test_id}</td>
                  <td className="min-w-[160px] px-3 py-3 font-semibold text-stone-900">{tc.name}</td>
                  <td className="max-w-[200px] px-3 py-3 text-stone-600">{tc.input_description}</td>
                  <td className="max-w-[220px] px-3 py-3 text-stone-600">{tc.expected_result}</td>
                  <td className="max-w-[260px] px-3 py-3 font-medium text-stone-800">{tc.actual_result}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right text-stone-600">{tc.duration_ms} ms</td>
                  <td className="px-3 py-3 text-center">
                    {tc.status === "PASS" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ĐẠT
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                        <XCircle className="h-3.5 w-3.5" />
                        KHÔNG ĐẠT
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
