"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import TreeCard from "@/components/TreeCard";
import { db } from "@/lib/db";
import { nowMs } from "@/lib/review-reminder";
import { BarChart3, BookOpenText, GraduationCap, Home, Library, Menu, MessageCircle, Search, Settings, X } from "lucide-react";

const NAV = [
  { href: "/", label: "Trang chủ", icon: Home },
  { href: "/tutor", label: "E-Tutor", icon: GraduationCap },
  { href: "/library", label: "Thư viện bài học", icon: Library },
  { href: "/speaking", label: "Nói với AI", icon: MessageCircle },
  { href: "/dictionary", label: "Tra từ", icon: Search },
  { href: "/vocab", label: "Từ vựng", icon: BookOpenText },
  { href: "/stats", label: "Thống kê", icon: BarChart3 },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export default function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // Re-counted whenever vocab changes (a review moves a card's due date forward).
  const dueCount = useLiveQuery(() => db.vocab.where("due").belowOrEqual(nowMs()).count(), []) ?? 0;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/library" && path.startsWith("/lesson")));

  return (
    <>
      <button className="btn-icon fixed left-3 top-3 z-40 md:hidden" onClick={() => setOpen(true)} aria-label="Mở menu">
        <Menu size={18} />
      </button>
      {open && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r border-line bg-panel px-3 py-5 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-8 flex items-center justify-between px-2">
          <Link href="/" className="leading-tight" onClick={() => setOpen(false)}>
            <div className="text-lg font-bold tracking-tight">
              English, <span className="text-accent">Work &amp; Life</span>
            </div>
            <div className="mt-0.5 text-[11px] leading-snug text-muted">Speak Better. Work Smarter. Live Fuller.</div>
          </Link>
          <button className="btn-icon md:hidden" onClick={() => setOpen(false)} aria-label="Đóng menu">
            <X size={16} />
          </button>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                active(href) ? "bg-brand/15 font-semibold text-brand" : "text-muted hover:bg-panel-2 hover:text-text"
              }`}
            >
              <span
                aria-hidden
                className={`absolute inset-y-2 left-0 w-[3px] origin-center rounded-full bg-brand transition-transform duration-300 ease-out ${active(href) ? "scale-y-100" : "scale-y-0"}`}
              />
              <Icon size={18} />
              {label}
              {href === "/vocab" && dueCount > 0 && (
                <span className="ml-auto rounded-full bg-bad px-1.5 py-0.5 text-[10px] font-bold leading-none text-white" title={`${dueCount} từ cần ôn`}>
                  {dueCount > 99 ? "99+" : dueCount}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <Link href="/" className="mt-auto block" onClick={() => setOpen(false)} title="Cây tri thức">
          <TreeCard variant="mini" />
        </Link>
      </aside>
    </>
  );
}
