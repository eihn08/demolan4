"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, CheckSquare, FileSpreadsheet, TrendingUp } from "lucide-react";
import TopNav from "@/components/TopNav";
import AgentControlPanel from "@/components/AgentControlPanel";
import TabDataQuality from "@/components/TabDataQuality";
import TabEdaHypothesis from "@/components/TabEdaHypothesis";
import TabKpiDiagnostic from "@/components/TabKpiDiagnostic";
import TabQaReplay from "@/components/TabQaReplay";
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

type TabId = "tab1" | "tab2" | "tab3" | "tab4";

const nowTimeStr = () =>
  new Date().toLocaleTimeString("vi-VN", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function HomePage() {
  const router = useRouter();
  const [dataSourceMode, setDataSourceMode] = useState<"default" | "upload">("default");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [autoApproveGates, setAutoApproveGates] = useState(false);
  const [stage, setStage] = useState<PipelineStage>("IDLE");
  const [activeTab, setActiveTab] = useState<TabId>("tab1");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [runVersion, setRunVersion] = useState<number>(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [gate1Config, setGate1Config] = useState<Gate1Config>({
    outlier_iqr_multiplier: 1.5,
    max_order_revenue_flag: "",
    max_wait_minutes_flag: "",
    normalize_case_trim: true,
  });
  const [gate2Config, setGate2Config] = useState<Gate2Config>({
    event_agg_method: "mean",
    missing_feedback_mode: "keep_null",
  });
  const [gate3Config, setGate3Config] = useState<Gate3Config>({
    deep_discount_threshold: 0.15,
    primary_decomp_pair: "channel_category",
    reviewer_note: "",
  });

  const [skill1, setSkill1] = useState<Skill1Response | null>(null);
  const [skill2, setSkill2] = useState<Skill2Response | null>(null);
  const [skill3, setSkill3] = useState<Skill3Response | null>(null);
  const [skill4, setSkill4] = useState<Skill4Response | null>(null);

  // Đồng bộ kết quả chạy sang trang /bao-cao và /slide qua sessionStorage
  useEffect(() => {
    if (skill1 && skill2 && skill3 && skill4) {
      try {
        sessionStorage.setItem(
          "mocsang_pipeline_cache",
          JSON.stringify({ skill1, skill2, skill3, skill4 })
        );
      } catch {
        // Bỏ qua nếu bộ nhớ phiên đầy
      }
    }
  }, [skill1, skill2, skill3, skill4]);

  const addLog = (
    gate: string,
    action_type: AuditLogEntry["action_type"],
    message: string,
    verOverride?: number
  ) => {
    setAuditLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeStr(),
        version: verOverride ?? Math.max(1, runVersion),
        gate,
        action_type,
        message,
      },
      ...prev,
    ]);
  };

  const buildParams = (extra: Record<string, string | number | boolean | undefined>) => {
    const params = new URLSearchParams();
    if (dataSourceMode === "upload" && sessionId) params.set("session_id", sessionId);
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== undefined && v !== "") params.set(k, String(v));
    });
    const s = params.toString();
    return s ? `?${s}` : "";
  };

  async function handleUploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      Array.from(files).forEach((f) => form.append("files", f));
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `Lỗi kiểm tra tệp tải lên (mã HTTP ${res.status})`);
      }
      setSessionId(data.session_id);
      setUploadedFiles(data.uploaded_files);
      addLog("Đầu vào", "START", `Đã kiểm tra hợp lệ & tiếp nhận tệp tải lên: ${data.uploaded_files.join(", ")}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể kiểm tra tệp tải lên.";
      setErrorMsg(msg);
      addLog("Đầu vào", "ERROR", msg);
    } finally {
      setUploading(false);
    }
  }

  async function runSkill1(ver: number, cfg1 = gate1Config, cfg2 = gate2Config) {
    setStage("RUNNING_S1");
    const q = buildParams({
      outlier_iqr_multiplier: cfg1.outlier_iqr_multiplier,
      max_order_revenue_flag: cfg1.max_order_revenue_flag,
      max_wait_minutes_flag: cfg1.max_wait_minutes_flag,
      normalize_case_trim: cfg1.normalize_case_trim,
      event_agg_method: cfg2.event_agg_method,
      missing_feedback_mode: cfg2.missing_feedback_mode,
    });
    const r1 = await fetch(`/api/skills/1-data-prep${q}`, { method: "POST" });
    const d1: Skill1Response = await r1.json();
    if (!r1.ok) throw new Error("Lỗi kết nối máy chủ khi chạy Bước 1.");
    if (d1.status === "HARD_STOP") {
      setErrorMsg(d1.error || "Dừng xử lý tại Chốt kiểm tra 1 do dữ liệu đầu vào không hợp lệ.");
      addLog("Chốt 1", "ERROR", d1.error || "Dừng xử lý do lỗi tệp đầu vào.", ver);
      return null;
    }
    setSkill1(d1);
    return d1;
  }

  async function runSkill2(rejoin: boolean, ver: number, cfg2 = gate2Config, cfg3 = gate3Config) {
    setStage("RUNNING_S2");
    const q = buildParams({
      rejoin,
      event_agg_method: cfg2.event_agg_method,
      missing_feedback_mode: cfg2.missing_feedback_mode,
      deep_discount_threshold: cfg3.deep_discount_threshold,
    });
    const r2 = await fetch(`/api/skills/2-eda${q}`, { method: "POST" });
    const d2: Skill2Response & { status?: string; error?: string; updated_gate_2?: Skill1Response["gate_2"] } =
      await r2.json();
    if (!r2.ok || d2.status === "HARD_STOP") {
      throw new Error(d2.error || "Lỗi khi chạy Bước 2 (Phân tích Khám phá dữ liệu).");
    }
    setSkill2(d2);
    if (d2.updated_gate_2) {
      setSkill1((prev) => (prev ? { ...prev, gate_2: d2.updated_gate_2 } : prev));
    }
    addLog("Bước 2", "RERUN_OK", `Hoàn tất phân tích khám phá & 4 biểu đồ (${d2.duration_ms ?? 0} ms).`, ver);
    return d2;
  }

  async function runSkill3And4(autoApprove: boolean, ver: number, cfg3 = gate3Config) {
    setStage("RUNNING_S3");
    const q3 = buildParams({
      deep_discount_threshold: cfg3.deep_discount_threshold,
      primary_decomp_pair: cfg3.primary_decomp_pair,
      reviewer_note: cfg3.reviewer_note,
    });
    const r3 = await fetch(`/api/skills/3-kpi${q3}`, { method: "POST" });
    const d3: Skill3Response & { status?: string; error?: string } = await r3.json();
    if (!r3.ok || d3.status === "HARD_STOP") {
      throw new Error(d3.error || "Lỗi khi chạy Bước 3 (Chỉ số kinh doanh & Chẩn đoán).");
    }
    setSkill3(d3);

    setStage("RUNNING_S4");
    const q4 = buildParams({});
    const r4 = await fetch(`/api/skills/4-qa${q4}`, { method: "POST" });
    const d4: Skill4Response = await r4.json();
    if (!r4.ok) throw new Error("Lỗi khi chạy Bước 4 (Kiểm thử tự động 8 kịch bản).");
    setSkill4(d4);

    if (autoApprove && d4.gate_3.status === "AUTO_PASS") {
      setStage("DONE");
      addLog("Chốt 3", "APPROVE", `Tự động phê duyệt Chốt 3 (${d4.summary.passed}/${d4.summary.total} ĐẠT).`, ver);
    } else {
      setStage("WAIT_GATE_3");
    }
  }

  async function handleStartAgent() {
    setErrorMsg(null);
    if (dataSourceMode === "upload" && !sessionId) {
      const msg =
        "Không thể chạy phân tích: Bạn đang chọn chế độ tải tệp CSV mới nhưng chưa có tệp hợp lệ nào được tải lên.";
      setErrorMsg(msg);
      addLog("Đầu vào", "ERROR", msg);
      return;
    }

    const nextVer = runVersion + 1;
    const prevStage = stage;
    setRunVersion(nextVer);
    addLog(
      "Khởi chạy",
      "START",
      `Kích hoạt phiên bản v${nextVer} (${dataSourceMode === "upload" ? "Dữ liệu tải lên" : "Bộ chuẩn Đề 02"}).`,
      nextVer
    );

    try {
      if (autoApproveGates) {
        setStage("RUNNING_S1");
        const q = buildParams({});
        const res = await fetch(`/api/pipeline/run${q}`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || `Lỗi máy chủ (mã HTTP ${res.status})`);
        if (data.status === "HARD_STOP") {
          setErrorMsg(data.skill_1?.error || "Dừng xử lý do tệp đầu vào không hợp lệ.");
          addLog("Chốt 1", "ERROR", data.skill_1?.error || "Dừng xử lý do lỗi tệp đầu vào.", nextVer);
          setStage(prevStage);
          return;
        }
        setSkill1(data.skill_1);
        setSkill2(data.skill_2);
        setSkill3(data.skill_3);
        setSkill4(data.skill_4);
        setStage("DONE");
        addLog("Hệ thống", "APPROVE", `Chạy nhanh thành công toàn bộ 4 bước (${data.total_duration_ms} ms).`, nextVer);
        return;
      }

      const d1 = await runSkill1(nextVer);
      if (!d1) {
        setStage(prevStage);
        return;
      }
      setSkill2(null);
      setSkill3(null);
      setSkill4(null);
      setStage("WAIT_GATE_1");
      addLog("Bước 1", "RERUN_OK", `Hoàn tất làm sạch (${d1.duration_ms ?? 0} ms) — Chờ xác nhận Chốt 1.`, nextVer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể kết nối máy chủ phân tích dữ liệu.";
      setErrorMsg(msg);
      addLog("Hệ thống", "ERROR", msg, nextVer);
      setStage(prevStage);
    }
  }

  async function handleApproveGate(gateNum: 1 | 2 | 3) {
    setErrorMsg(null);
    const prevStage = stage;
    try {
      if (gateNum === 1) {
        addLog("Chốt 1", "APPROVE", "Người dùng xác nhận Chốt 1 → Mở khóa Bước 2.");
        await runSkill2(false, Math.max(1, runVersion));
        setStage("WAIT_GATE_2");
        setActiveTab("tab2");
      } else if (gateNum === 2) {
        addLog("Chốt 2", "APPROVE", "Người dùng xác nhận Chốt 2 → Mở khóa Bước 3 & 4.");
        await runSkill3And4(false, Math.max(1, runVersion));
        setActiveTab("tab3");
      } else if (gateNum === 3) {
        addLog("Chốt 3", "APPROVE", "Người dùng phê duyệt Chốt 3 → Chuyển sang trang Báo cáo Điều hành.");
        setStage("DONE");
        router.push("/bao-cao");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi xử lý bước tiếp theo.";
      setErrorMsg(msg);
      addLog(`Chốt ${gateNum}`, "ERROR", msg);
      setStage(prevStage);
    }
  }

  function handleRejectGate(gateNum: 1 | 2 | 3) {
    setErrorMsg(null);
    if (gateNum === 1) {
      setStage("ADJUSTING_GATE_1");
      setSkill2(null);
      setSkill3(null);
      setSkill4(null);
      addLog("Chốt 1", "REJECT_ADJUST", "Người dùng từ chối Chốt 1 và mở bảng điều chỉnh quy tắc làm sạch.");
    } else if (gateNum === 2) {
      setStage("ADJUSTING_GATE_2");
      setSkill3(null);
      setSkill4(null);
      addLog("Chốt 2", "REJECT_ADJUST", "Người dùng từ chối Chốt 2 và mở bảng điều chỉnh phép gộp phản hồi.");
    } else if (gateNum === 3) {
      setStage("ADJUSTING_GATE_3");
      addLog("Chốt 3", "REJECT_ADJUST", "Người dùng yêu cầu điều chỉnh Chốt 3 (ngưỡng chiết khấu / ghi chú báo cáo).");
    }
  }

  async function handleApplyGateRerun(gateNum: 1 | 2 | 3) {
    setErrorMsg(null);
    const nextVer = runVersion + 1;
    setRunVersion(nextVer);
    try {
      if (gateNum === 1) {
        const d1 = await runSkill1(nextVer, gate1Config, gate2Config);
        if (!d1) {
          setStage("ADJUSTING_GATE_1");
          return;
        }
        setStage("WAIT_GATE_1");
        setActiveTab("tab1");
        addLog(
          "Chốt 1",
          "RERUN_OK",
          `Chạy lại Bước 1 thành công (IQR=${gate1Config.outlier_iqr_multiplier}, ngoại lai=${d1.post_cleaning_summary?.valid_outliers.count ?? 0} đơn).`,
          nextVer
        );
      } else if (gateNum === 2) {
        await runSkill2(true, nextVer, gate2Config, gate3Config);
        setStage("WAIT_GATE_2");
        setActiveTab("tab2");
        addLog("Chốt 2", "RERUN_OK", `Cập nhật phép gộp phản hồi (${gate2Config.event_agg_method}) thành công.`, nextVer);
      } else if (gateNum === 3) {
        await runSkill3And4(false, nextVer, gate3Config);
        addLog("Chốt 3", "RERUN_OK", "Đã tính lại KPI & cập nhật ghi chú kiểm duyệt cho Báo cáo Điều hành.", nextVer);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi khi chạy lại sau điều chỉnh.";
      setErrorMsg(msg);
      addLog(`Chốt ${gateNum}`, "ERROR", msg, nextVer);
    }
  }

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "tab1", label: "1. Chất lượng dữ liệu & Tải CSV", icon: FileSpreadsheet },
    { id: "tab2", label: "2. Khám phá & 4 Biểu đồ", icon: BarChart3 },
    { id: "tab3", label: "3. Chỉ số & Quý III–IV/2025", icon: TrendingUp },
    { id: "tab4", label: "4. Kiểm thử (8 kịch bản) & Nạp lại", icon: CheckSquare },
  ];

  return (
    <div className="min-h-screen bg-[#faf6f1] text-stone-900">
      <TopNav />

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        <AgentControlPanel
          dataSourceMode={dataSourceMode}
          setDataSourceMode={setDataSourceMode}
          uploadedFiles={uploadedFiles}
          uploading={uploading}
          onUploadFiles={handleUploadFiles}
          autoApproveGates={autoApproveGates}
          setAutoApproveGates={setAutoApproveGates}
          stage={stage}
          onStartAgent={handleStartAgent}
          onApproveGate={handleApproveGate}
          onRejectGate={handleRejectGate}
          onApplyGateRerun={handleApplyGateRerun}
          gate1Config={gate1Config}
          setGate1Config={setGate1Config}
          gate2Config={gate2Config}
          setGate2Config={setGate2Config}
          gate3Config={gate3Config}
          setGate3Config={setGate3Config}
          auditLogs={auditLogs}
          runVersion={runVersion}
          skill1={skill1}
          skill2={skill2}
          skill3={skill3}
          skill4={skill4}
          errorMsg={errorMsg}
          onDismissError={() => setErrorMsg(null)}
        />

        {/* Thanh điều hướng 4 Tab phân tích dữ liệu (Báo cáo & Slide đã tách sang trang riêng) */}
        <nav className="no-print flex flex-wrap gap-2 border-b border-amber-200/80 pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-amber-800 text-white shadow-sm"
                    : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-amber-50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </nav>

        <section>
          {activeTab === "tab1" && (
            <TabDataQuality data={skill1} sessionId={dataSourceMode === "upload" ? sessionId : null} />
          )}
          {activeTab === "tab2" && <TabEdaHypothesis data={skill2} />}
          {activeTab === "tab3" && <TabKpiDiagnostic data={skill3} />}
          {activeTab === "tab4" && (
            <TabQaReplay data={skill4} sessionId={dataSourceMode === "upload" ? sessionId : null} />
          )}
        </section>
      </main>
    </div>
  );
}
