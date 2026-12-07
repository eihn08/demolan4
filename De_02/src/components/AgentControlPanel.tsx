"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  History,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import type {
  AuditLogEntry,
  Gate1Config,
  Gate2Config,
  Gate3Config,
  PipelineStage,
  Skill1Response,
  Skill2Response,
  Skill3Response,
  Skill4Response,
} from "@/types/analytics";

interface Props {
  dataSourceMode: "default" | "upload";
  setDataSourceMode: (mode: "default" | "upload") => void;
  uploadedFiles: string[];
  uploading: boolean;
  onUploadFiles: (files: FileList | null) => void;
  autoApproveGates: boolean;
  setAutoApproveGates: (v: boolean) => void;
  stage: PipelineStage;
  onStartAgent: () => void;
  onApproveGate: (gateNum: 1 | 2 | 3) => void;
  onRejectGate: (gateNum: 1 | 2 | 3) => void;
  onApplyGateRerun: (gateNum: 1 | 2 | 3) => void;
  gate1Config: Gate1Config;
  setGate1Config: React.Dispatch<React.SetStateAction<Gate1Config>>;
  gate2Config: Gate2Config;
  setGate2Config: React.Dispatch<React.SetStateAction<Gate2Config>>;
  gate3Config: Gate3Config;
  setGate3Config: React.Dispatch<React.SetStateAction<Gate3Config>>;
  auditLogs: AuditLogEntry[];
  runVersion: number;
  skill1: Skill1Response | null;
  skill2: Skill2Response | null;
  skill3: Skill3Response | null;
  skill4: Skill4Response | null;
  errorMsg: string | null;
  onDismissError: () => void;
}

const fmtNum = (n?: number | null) =>
  n === undefined || n === null ? "—" : n.toLocaleString("vi-VN");

export default function AgentControlPanel({
  dataSourceMode,
  setDataSourceMode,
  uploadedFiles,
  uploading,
  onUploadFiles,
  autoApproveGates,
  setAutoApproveGates,
  stage,
  onStartAgent,
  onApproveGate,
  onRejectGate,
  onApplyGateRerun,
  gate1Config,
  setGate1Config,
  gate2Config,
  setGate2Config,
  gate3Config,
  setGate3Config,
  auditLogs,
  runVersion,
  skill1,
  skill2,
  skill3,
  skill4,
  errorMsg,
  onDismissError,
}: Props) {
  const isRunning =
    stage === "RUNNING_S1" ||
    stage === "RUNNING_S2" ||
    stage === "RUNNING_S3" ||
    stage === "RUNNING_S4";

  const steps = [
    {
      label: "Bước 1: Làm sạch & Đối soát",
      done: Boolean(skill1 && skill1.status === "COMPLETED"),
      active: stage === "RUNNING_S1",
      ms: skill1?.duration_ms,
    },
    {
      label: "Chốt kiểm tra 1",
      done:
        Boolean(skill2) &&
        stage !== "WAIT_GATE_1" &&
        stage !== "ADJUSTING_GATE_1",
      active: stage === "WAIT_GATE_1" || stage === "ADJUSTING_GATE_1",
      adjusting: stage === "ADJUSTING_GATE_1",
      isGate: true,
    },
    {
      label: "Bước 2: Phân tích Khám phá",
      done: Boolean(skill2) && stage !== "ADJUSTING_GATE_1",
      active: stage === "RUNNING_S2",
      ms: skill2?.duration_ms,
    },
    {
      label: "Chốt kiểm tra 2",
      done:
        Boolean(skill3) &&
        stage !== "WAIT_GATE_2" &&
        stage !== "ADJUSTING_GATE_2" &&
        stage !== "ADJUSTING_GATE_1",
      active: stage === "WAIT_GATE_2" || stage === "ADJUSTING_GATE_2",
      adjusting: stage === "ADJUSTING_GATE_2",
      isGate: true,
    },
    {
      label: "Bước 3: Chỉ số & Quý III–IV",
      done: Boolean(skill3) && stage !== "ADJUSTING_GATE_2" && stage !== "ADJUSTING_GATE_1",
      active: stage === "RUNNING_S3",
      ms: skill3?.duration_ms,
    },
    {
      label: "Bước 4: Kiểm thử & Nạp lại",
      done: Boolean(skill4) && stage !== "ADJUSTING_GATE_2" && stage !== "ADJUSTING_GATE_1",
      active: stage === "RUNNING_S4",
      ms: skill4?.duration_ms,
    },
    {
      label: "Chốt kiểm tra 3",
      done: stage === "DONE",
      active: stage === "WAIT_GATE_3" || stage === "ADJUSTING_GATE_3",
      adjusting: stage === "ADJUSTING_GATE_3",
      isGate: true,
    },
  ];

  return (
    <section className="no-print rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm">
      {/* Hộp Cảnh Báo Đỏ (Alert Banner) khi gặp lỗi tệp đầu vào */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-5 flex items-start justify-between gap-3 rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-900 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="space-y-1 text-sm">
              <div className="font-bold text-red-800">
                CẢNH BÁO LỖI ĐẦU VÀO — HỆ THỐNG ĐÃ DỪNG XỬ LÝ
              </div>
              <p className="leading-relaxed text-red-900">{errorMsg}</p>
              {skill1 && (
                <p className="text-xs font-medium text-red-700">
                  Trạng thái an toàn: Kết quả phân tích hợp lệ trước đó vẫn đang được giữ nguyên bên dưới.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Đóng cảnh báo"
            className="rounded-lg p-1 text-red-600 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        {/* Nguồn dữ liệu */}
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
            <span>1. Tiếp nhận Dữ liệu &amp; Điều phối Trợ lý Phân tích</span>
            {runVersion > 0 && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                Phiên bản chạy v{runVersion}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setDataSourceMode("default")}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                dataSourceMode === "default"
                  ? "border-amber-700 bg-amber-50 text-amber-950 shadow-sm"
                  : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
              }`}
            >
              <Database className="h-4 w-4 text-amber-700" />
              Bộ dữ liệu chuẩn Đề 02 (48.480 dòng giao dịch)
            </button>

            <button
              type="button"
              onClick={() => setDataSourceMode("upload")}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                dataSourceMode === "upload"
                  ? "border-amber-700 bg-amber-50 text-amber-950 shadow-sm"
                  : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
              }`}
            >
              <Upload className="h-4 w-4 text-amber-700" />
              Tải lên tệp CSV mới để kiểm thử trực tiếp
            </button>
          </div>

          {dataSourceMode === "upload" && (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-4">
              <label className="flex cursor-pointer flex-col gap-2 text-sm text-stone-700 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Chọn tệp <code>.csv</code> cần kiểm tra (tự động kiểm tra định dạng &amp; cột bắt buộc):
                </span>
                <input
                  type="file"
                  multiple
                  accept=".csv,.json"
                  onChange={(e) => onUploadFiles(e.target.files)}
                  className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-amber-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-amber-900"
                />
              </label>
              {uploading && (
                <p className="mt-2 text-xs text-amber-800">Đang kiểm tra tính hợp lệ và tải tệp lên máy chủ...</p>
              )}
              {uploadedFiles.length > 0 && (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  Đã kiểm tra hợp lệ và tiếp nhận: {uploadedFiles.join(", ")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Nút kích hoạt + Tự động duyệt */}
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
          <button
            type="button"
            disabled={isRunning || uploading}
            onClick={onStartAgent}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-800 to-amber-700 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:from-amber-900 hover:to-amber-800 disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {isRunning ? "Trợ lý đang xử lý dữ liệu..." : "Kích hoạt Phân tích"}
          </button>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
            <input
              type="checkbox"
              checked={autoApproveGates}
              onChange={(e) => setAutoApproveGates(e.target.checked)}
              className="h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
            />
            Tự động duyệt các chốt kiểm tra hợp lệ (Chạy nhanh)
          </label>
        </div>
      </div>

      {/* Thanh tiến trình 7 bước */}
      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {steps.map((s, idx) => (
          <div
            key={idx}
            className={`rounded-xl border px-3 py-2.5 text-xs transition ${
              s.adjusting
                ? "border-rose-500 bg-rose-50 text-rose-950 ring-2 ring-rose-200"
                : s.active
                ? "border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-200"
                : s.done
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                : "border-stone-200 bg-stone-50 text-stone-500"
            }`}
          >
            <div className="flex items-center justify-between gap-1 font-semibold">
              <span className="truncate">{s.label}</span>
              {s.adjusting ? (
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              ) : s.active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-700" />
              ) : s.done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0 text-stone-400" />
              )}
            </div>
            <div className="mt-1 text-[11px] opacity-80">
              {s.adjusting
                ? "Đang điều chỉnh"
                : s.ms !== undefined
                ? `${s.ms.toFixed(0)} ms`
                : s.isGate
                ? "Xác nhận người dùng"
                : "Chờ thực thi"}
            </div>
          </div>
        ))}
      </div>

      {/* Nhật ký kiểm duyệt của con người (Audit Trail) */}
      {auditLogs.length > 0 && (
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
              <History className="h-3.5 w-3.5 text-amber-800" />
              Nhật ký kiểm duyệt của con người (Lịch sử phiên bản &amp; can thiệp)
            </div>
            <span className="text-[11px] text-stone-500">{auditLogs.length} sự kiện ghi nhận</span>
          </div>
          <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 ${
                  log.action_type === "REJECT_ADJUST"
                    ? "bg-rose-50 text-rose-900"
                    : log.action_type === "APPROVE" || log.action_type === "RERUN_OK"
                    ? "bg-emerald-50/80 text-emerald-900"
                    : log.action_type === "ERROR"
                    ? "bg-red-50 text-red-900"
                    : "bg-white text-stone-700"
                }`}
              >
                <span className="shrink-0 font-mono text-[11px] font-semibold opacity-75">
                  {log.timestamp}
                </span>
                <span className="shrink-0 rounded bg-black/5 px-1.5 py-0.2 text-[10px] font-bold">
                  v{log.version} • {log.gate}
                </span>
                <span className="leading-snug">{log.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3 Chốt kiểm tra (Xác nhận của người dùng + Từ chối / Điều chỉnh & Chạy lại) */}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {/* CHỐT KIỂM TRA 1 */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-4 ${
            stage === "ADJUSTING_GATE_1"
              ? "border-rose-400 bg-rose-50/50 ring-2 ring-rose-200"
              : stage === "WAIT_GATE_1"
              ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-200"
              : skill1?.gate_1.status === "AUTO_PASS"
              ? "border-emerald-200 bg-emerald-50/40"
              : "border-stone-200 bg-stone-50/60"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-800">
                Chốt kiểm tra 1 (Xác nhận của người dùng)
              </span>
              {stage === "ADJUSTING_GATE_1" ? (
                <SlidersHorizontal className="h-4 w-4 text-rose-600" />
              ) : skill1 ? (
                skill1.gate_1.status === "AUTO_PASS" ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-red-600" />
                )
              ) : (
                <Lock className="h-4 w-4 text-stone-400" />
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-amber-900">
              {stage === "ADJUSTING_GATE_1"
                ? "Đang điều chỉnh theo yêu cầu người dùng (khóa bước sau)"
                : "Kiểm tra cấu trúc & Đối soát tổng số dòng đầu vào"}
            </div>
            {skill1?.post_cleaning_summary ? (
              <div className="mt-2 space-y-1 text-xs text-stone-700">
                <p>
                  Đối soát: <strong>{skill1.post_cleaning_summary.control_total_check}</strong>
                </p>
                <p>
                  Giá trị ngoại lai hợp lệ giữ lại:{" "}
                  <strong>{fmtNum(skill1.post_cleaning_summary.valid_outliers.count)} đơn</strong>
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-500">Chờ hoàn tất làm sạch 48.480 dòng đầu vào.</p>
            )}
          </div>

          {skill1 && skill1.status === "COMPLETED" && stage !== "ADJUSTING_GATE_1" && (
            <div className="mt-3 flex flex-col gap-1.5">
              {stage === "WAIT_GATE_1" && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onApproveGate(1)}
                  className="w-full rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
                >
                  Xác nhận &amp; Tiếp tục → Bước 2
                </button>
              )}
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRejectGate(1)}
                className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                Chưa đạt / Điều chỉnh &amp; Chạy lại
              </button>
            </div>
          )}
        </div>

        {/* CHỐT KIỂM TRA 2 */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-4 ${
            stage === "ADJUSTING_GATE_2"
              ? "border-rose-400 bg-rose-50/50 ring-2 ring-rose-200"
              : stage === "WAIT_GATE_2"
              ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-200"
              : skill2 && skill1?.gate_2?.status === "AUTO_PASS"
              ? "border-emerald-200 bg-emerald-50/40"
              : "border-stone-200 bg-stone-50/60"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-800">
                Chốt kiểm tra 2 (Xác nhận của người dùng)
              </span>
              {stage === "ADJUSTING_GATE_2" ? (
                <SlidersHorizontal className="h-4 w-4 text-rose-600" />
              ) : skill2 && skill1?.gate_2?.status === "AUTO_PASS" ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <Lock className="h-4 w-4 text-stone-400" />
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-amber-900">
              {stage === "ADJUSTING_GATE_2"
                ? "Đang điều chỉnh phép gộp sự kiện & phản hồi"
                : "Chống nổ dòng khi ghép bảng & gộp phản hồi"}
            </div>
            {skill1?.gate_2?.metrics ? (
              <div className="mt-2 space-y-1 text-xs text-stone-700">
                <p>
                  Trước / Sau ghép bảng:{" "}
                  <strong>
                    {fmtNum(skill1.gate_2.metrics.rows_before_join as number)} ={" "}
                    {fmtNum(skill1.gate_2.metrics.rows_after_join as number)}
                  </strong>
                </p>
                <p>
                  Cách gộp phản hồi:{" "}
                  <strong>
                    {gate2Config.event_agg_method === "mean"
                      ? "Trung bình (mean)"
                      : gate2Config.event_agg_method === "last"
                      ? "Phản hồi cuối (last)"
                      : "Điểm thấp nhất (min)"}
                  </strong>
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-500">Chờ hoàn tất Bước 2 để kiểm tra phép nối.</p>
            )}
          </div>

          {skill2 && stage !== "ADJUSTING_GATE_1" && stage !== "ADJUSTING_GATE_2" && (
            <div className="mt-3 flex flex-col gap-1.5">
              {stage === "WAIT_GATE_2" && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onApproveGate(2)}
                  className="w-full rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
                >
                  Xác nhận &amp; Tiếp tục → Bước 3 &amp; 4
                </button>
              )}
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRejectGate(2)}
                className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                Chưa đạt / Điều chỉnh &amp; Chạy lại
              </button>
            </div>
          )}
        </div>

        {/* CHỐT KIỂM TRA 3 */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-4 ${
            stage === "ADJUSTING_GATE_3"
              ? "border-rose-400 bg-rose-50/50 ring-2 ring-rose-200"
              : stage === "WAIT_GATE_3"
              ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-200"
              : skill4?.gate_3.status === "AUTO_PASS" && stage === "DONE"
              ? "border-emerald-200 bg-emerald-50/40"
              : "border-stone-200 bg-stone-50/60"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-800">
                Chốt kiểm tra 3 (Xác nhận của người dùng)
              </span>
              {stage === "ADJUSTING_GATE_3" ? (
                <SlidersHorizontal className="h-4 w-4 text-rose-600" />
              ) : skill4?.gate_3.status === "AUTO_PASS" ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <Lock className="h-4 w-4 text-stone-400" />
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-amber-900">
              {stage === "ADJUSTING_GATE_3"
                ? "Đang điều chỉnh ngưỡng chiết khấu & ghi chú báo cáo"
                : "Đối soát chỉ số độc lập & 8 kịch bản kiểm thử"}
            </div>
            {skill4 ? (
              <div className="mt-2 space-y-1 text-xs text-stone-700">
                <p>
                  Kiểm thử tự động:{" "}
                  <strong>
                    {skill4.summary.passed}/{skill4.summary.total} ĐẠT ({skill4.summary.pass_rate_pct}%)
                  </strong>
                </p>
                <p>
                  Ngưỡng giảm giá sâu:{" "}
                  <strong>&ge; {Math.round(gate3Config.deep_discount_threshold * 100)}%</strong>
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-500">Chờ hoàn tất tính chỉ số và kiểm thử trước xuất báo cáo.</p>
            )}
          </div>

          {skill3 && skill4 && stage !== "ADJUSTING_GATE_1" && stage !== "ADJUSTING_GATE_2" && stage !== "ADJUSTING_GATE_3" && (
            <div className="mt-3 flex flex-col gap-1.5">
              {stage === "WAIT_GATE_3" && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onApproveGate(3)}
                  className="w-full rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Xác nhận &amp; Tiếp tục → Mở Báo cáo
                </button>
              )}
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onRejectGate(3)}
                className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                Chưa đạt / Điều chỉnh &amp; Chạy lại
              </button>
            </div>
          )}
        </div>
      </div>

      {/* BẢNG ĐIỀU CHỈNH NHANH (INLINE CONTROL PANEL) KHI NGƯỜI DÙNG CHỌN TỪ CHỐI / ĐIỀU CHỈNH */}
      {stage === "ADJUSTING_GATE_1" && (
        <div className="mt-5 rounded-xl border-2 border-rose-300 bg-rose-50/50 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <SlidersHorizontal className="h-4 w-4" />
            Bảng Điều chỉnh Nhanh — Chốt kiểm tra 1 (Quy tắc làm sạch &amp; Nhận diện ngoại lai)
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Hệ số IQR nhận diện ngoại lai</span>
              <select
                value={gate1Config.outlier_iqr_multiplier}
                onChange={(e) =>
                  setGate1Config((p) => ({ ...p, outlier_iqr_multiplier: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              >
                <option value={1.5}>1,5 × IQR (Mặc định chuẩn thống kê)</option>
                <option value={2.0}>2,0 × IQR (Nới rộng ngưỡng ngoại lai)</option>
                <option value={3.0}>3,0 × IQR (Chỉ gắn cờ cực đoan)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Ngưỡng doanh thu ngoại lai (VNĐ, tùy chọn)</span>
              <input
                type="number"
                placeholder="Để trống = dùng IQR"
                value={gate1Config.max_order_revenue_flag}
                onChange={(e) =>
                  setGate1Config((p) => ({ ...p, max_order_revenue_flag: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              />
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Ngưỡng cảnh báo thời gian chờ (phút)</span>
              <input
                type="number"
                placeholder="Ví dụ: 45 phút"
                value={gate1Config.max_wait_minutes_flag}
                onChange={(e) =>
                  setGate1Config((p) => ({ ...p, max_wait_minutes_flag: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              />
            </label>

            <label className="flex items-center gap-2 pt-5 text-xs font-medium text-stone-800">
              <input
                type="checkbox"
                checked={gate1Config.normalize_case_trim}
                onChange={(e) =>
                  setGate1Config((p) => ({ ...p, normalize_case_trim: e.target.checked }))
                }
                className="h-4 w-4 rounded border-rose-400 text-rose-700"
              />
              Cắt khoảng trắng &amp; viết hoa mã chuẩn
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rose-200 pt-3">
            <label className="text-xs text-stone-700">
              Tải lại tệp CSV thay thế (nếu cần):{" "}
              <input
                type="file"
                multiple
                accept=".csv,.json"
                onChange={(e) => {
                  setDataSourceMode("upload");
                  onUploadFiles(e.target.files);
                }}
                className="ml-2 text-xs"
              />
            </label>
            <button
              type="button"
              disabled={isRunning || uploading}
              onClick={() => onApplyGateRerun(1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Áp dụng &amp; Chạy lại từ Bước 1
            </button>
          </div>
        </div>
      )}

      {stage === "ADJUSTING_GATE_2" && (
        <div className="mt-5 rounded-xl border-2 border-rose-300 bg-rose-50/50 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <SlidersHorizontal className="h-4 w-4" />
            Bảng Điều chỉnh Nhanh — Chốt kiểm tra 2 (Quy tắc gộp phản hồi &amp; Chống nổ dòng)
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-semibold text-stone-800">
                Cách tổng hợp khi một đơn hàng có nhiều phản hồi (events.csv)
              </span>
              <select
                value={gate2Config.event_agg_method}
                onChange={(e) =>
                  setGate2Config((p) => ({
                    ...p,
                    event_agg_method: e.target.value as "mean" | "last" | "min",
                  }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              >
                <option value="mean">Tính điểm trung bình (mean — theo chuẩn Từ điển)</option>
                <option value="last">Lấy điểm lần phản hồi cuối cùng (last)</option>
                <option value="min">Lấy điểm thấp nhất (min — thận trọng về rủi ro)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Xử lý các đơn hàng chưa có phản hồi</span>
              <select
                value={gate2Config.missing_feedback_mode}
                onChange={(e) =>
                  setGate2Config((p) => ({
                    ...p,
                    missing_feedback_mode: e.target.value as "keep_null" | "separate_group",
                  }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              >
                <option value="keep_null">Giữ nguyên trống (Null/NA, tuyệt đối không gán 0)</option>
                <option value="separate_group">Giữ nguyên Null và tách nhóm &ldquo;Chưa có phản hồi&rdquo; riêng</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex justify-end border-t border-rose-200 pt-3">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onApplyGateRerun(2)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Cập nhật phép nối &amp; Chạy lại từ Bước 2
            </button>
          </div>
        </div>
      )}

      {stage === "ADJUSTING_GATE_3" && (
        <div className="mt-5 rounded-xl border-2 border-rose-300 bg-rose-50/50 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <SlidersHorizontal className="h-4 w-4" />
            Bảng Điều chỉnh Nhanh — Chốt kiểm tra 3 (Ngưỡng phân tích &amp; Ghi chú Người kiểm duyệt)
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Ngưỡng phân loại đơn giảm giá sâu</span>
              <select
                value={gate3Config.deep_discount_threshold}
                onChange={(e) =>
                  setGate3Config((p) => ({ ...p, deep_discount_threshold: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              >
                <option value={0.15}>Chiết khấu &ge; 15% (Mặc định)</option>
                <option value={0.2}>Chiết khấu &ge; 20%</option>
                <option value={0.3}>Chiết khấu &ge; 30%</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="font-semibold text-stone-800">Chiều phân rã biến động doanh thu ưu tiên</span>
              <select
                value={gate3Config.primary_decomp_pair}
                onChange={(e) =>
                  setGate3Config((p) => ({
                    ...p,
                    primary_decomp_pair: e.target.value as "channel_category" | "region_segment",
                  }))
                }
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              >
                <option value="channel_category">Kênh bán + Nhóm sản phẩm</option>
                <option value="region_segment">Vùng miền + Phân khúc khách hàng</option>
              </select>
            </label>
          </div>

          <label className="mt-3 block text-xs">
            <span className="font-semibold text-stone-800">
              Ghi chú phản hồi của Người kiểm duyệt (chèn trực tiếp vào Báo cáo Điều hành)
            </span>
            <textarea
              rows={2}
              placeholder="Ví dụ: Đề nghị Ban Giám đốc rà soát riêng nhóm cửa hàng miền Nam có tỷ lệ hoàn thành chỉ tiêu Quý IV dưới 95%..."
              value={gate3Config.reviewer_note}
              onChange={(e) => setGate3Config((p) => ({ ...p, reviewer_note: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
            />
          </label>

          <div className="mt-4 flex justify-end border-t border-rose-200 pt-3">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onApplyGateRerun(3)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Tính lại KPI &amp; Cập nhật Báo cáo
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
