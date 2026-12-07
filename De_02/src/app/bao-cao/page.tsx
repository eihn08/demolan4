"use client";

import React, { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import TopNav from "@/components/TopNav";
import TabExecutiveReport from "@/components/TabExecutiveReport";
import type {
  Skill1Response,
  Skill2Response,
  Skill3Response,
  Skill4Response,
} from "@/types/analytics";

export default function BaoCaoPage() {
  const [skill1, setSkill1] = useState<Skill1Response | null>(null);
  const [skill2, setSkill2] = useState<Skill2Response | null>(null);
  const [skill3, setSkill3] = useState<Skill3Response | null>(null);
  const [skill4, setSkill4] = useState<Skill4Response | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFromApi = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pipeline/run", { method: "POST" });
      const data = await res.json();
      if (!res.ok || data.status !== "COMPLETED") {
        throw new Error(data.detail || data.skill_1?.error || "Không thể tải dữ liệu báo cáo.");
      }
      setSkill1(data.skill_1);
      setSkill2(data.skill_2);
      setSkill3(data.skill_3);
      setSkill4(data.skill_4);
      try {
        sessionStorage.setItem(
          "mocsang_pipeline_cache",
          JSON.stringify({
            skill1: data.skill_1,
            skill2: data.skill_2,
            skill3: data.skill_3,
            skill4: data.skill_4,
          })
        );
      } catch {
        // Bỏ qua nếu sessionStorage đầy
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi kết nối máy chủ phân tích.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("mocsang_pipeline_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.skill1 && parsed.skill2 && parsed.skill3 && parsed.skill4) {
          setSkill1(parsed.skill1);
          setSkill2(parsed.skill2);
          setSkill3(parsed.skill3);
          setSkill4(parsed.skill4);
          return;
        }
      }
    } catch {
      // Bỏ qua lỗi đọc cache
    }
    void loadFromApi();
  }, []);

  return (
    <div className="min-h-screen bg-[#faf6f1] text-stone-900">
      <TopNav />
      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {loading && (
          <div className="no-print flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-white p-8 text-sm font-medium text-amber-900">
            <Loader2 className="h-5 w-5 animate-spin text-amber-700" />
            Đang tổng hợp số liệu thực tế từ 48.480 giao dịch cho Báo cáo Điều hành...
          </div>
        )}

        {error && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadFromApi}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử tải lại
            </button>
          </div>
        )}

        {!loading && skill1 && skill2 && skill3 && skill4 && (
          <TabExecutiveReport skill1={skill1} skill2={skill2} skill3={skill3} skill4={skill4} />
        )}
      </main>
    </div>
  );
}
