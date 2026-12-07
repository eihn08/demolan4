"use client";

import React, { useEffect, useState } from "react";
import TopNav from "@/components/TopNav";
import TabSlideDeck from "@/components/TabSlideDeck";
import type {
  Skill1Response,
  Skill2Response,
  Skill3Response,
  Skill4Response,
} from "@/types/analytics";

export default function SlidePage() {
  const [skill1, setSkill1] = useState<Skill1Response | null>(null);
  const [skill2, setSkill2] = useState<Skill2Response | null>(null);
  const [skill3, setSkill3] = useState<Skill3Response | null>(null);
  const [skill4, setSkill4] = useState<Skill4Response | null>(null);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("mocsang_pipeline_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        setSkill1(parsed.skill1 ?? null);
        setSkill2(parsed.skill2 ?? null);
        setSkill3(parsed.skill3 ?? null);
        setSkill4(parsed.skill4 ?? null);
      }
    } catch {
      // Dùng số liệu chuẩn mặc định nếu mở trực tiếp trang /slide
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#faf6f1] text-stone-900">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <TabSlideDeck skill1={skill1} skill2={skill2} skill3={skill3} skill4={skill4} />
      </main>
    </div>
  );
}
