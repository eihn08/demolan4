"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Coffee, FileText, Presentation } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Phân tích dữ liệu", icon: BarChart3 },
  { href: "/bao-cao", label: "Báo cáo Điều hành", icon: FileText },
  { href: "/slide", label: "Slide Thuyết Trình", icon: Presentation },
];

export default function TopNav() {
  const pathname = usePathname();

  return (
    <header className="no-print border-b border-amber-200/80 bg-gradient-to-r from-[#3d210f] via-[#5a3117] to-[#6f3c1a] text-amber-50">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 ring-1 ring-amber-300/40">
            <Coffee className="h-5 w-5 text-amber-200" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">
              Đề 02 • Chuỗi cà phê Mộc Sáng
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              Trợ lý Phân tích Dữ liệu Mộc Sáng
            </h1>
          </div>
        </Link>

        <nav className="flex flex-wrap gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-amber-100 text-amber-950 shadow-sm"
                    : "bg-white/10 text-amber-100 hover:bg-white/20"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
