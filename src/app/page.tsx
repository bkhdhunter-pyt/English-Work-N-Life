"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, BookOpenText, Clock, Flame, GraduationCap, Library, MessageCircle, Plus, Search } from "lucide-react";
import { db } from "@/lib/db";
import { dayKey, lastNDays } from "@/lib/stats";
import { SCENARIOS } from "@/lib/scenarios";
import { NO_AI_HINT, useAiReady } from "@/lib/api";
import { useClientValue } from "@/hooks/useStored";
import TreeCard from "@/components/TreeCard";
import { streakWithFreeze } from "@/lib/xp";
import Reveal from "@/components/motion/Reveal";
import CountUp from "@/components/motion/CountUp";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function greeting(h: number) {
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default function Home() {
  const gemini = useAiReady();
  const rows = useLiveQuery(() => db.practice.toArray(), []) ?? [];
  const dueCount = useLiveQuery(() => db.vocab.where("due").belowOrEqual(Date.now()).count(), []) ?? 0;
  const lessonCount = useLiveQuery(() => db.lessons.count(), []) ?? 0;
  const recent = useLiveQuery(async () => {
    const p = await db.progress.orderBy("updatedAt").reverse().first();
    const lesson = p ? await db.lessons.get(p.lessonId) : await db.lessons.orderBy("createdAt").last();
    if (!lesson) return null;
    return { lesson, p: p && p.lessonId === lesson.id ? p : { mode: "shadowing" as const, current: 0 } };
  }, []);
  const hello = useClientValue(() => greeting(new Date().getHours()), "Xin chào");
  // Scenario of the day: changes daily, stable within a day.
  const pickIdx = useClientValue(() => Math.floor(Date.now() / 86_400_000) % SCENARIOS.length, 0);
  const pick = SCENARIOS[pickIdx];

  const today = dayKey();
  const practiced = [...new Set(rows.filter((r) => r.seconds >= 60).map((r) => r.date))];
  const todayMin = Math.round(rows.filter((r) => r.date === today).reduce((s, r) => s + r.seconds, 0) / 60);
  const week = lastNDays(today, 7);
  const GOAL = 15;

  return (
    <Reveal className="mx-auto max-w-5xl space-y-8 p-6 pt-16 md:pt-10">
      <header>
        <h1 className="text-3xl font-bold">{hello}! 👋</h1>
        <p className="mt-1 text-muted">Mỗi ngày 15–20 phút shadowing đều đặn hiệu quả hơn nhiều so với học dồn.</p>
      </header>

      <TreeCard />

      {gemini === false && (
        <Link href="/settings" className="block rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn hover:bg-warn/15">
          {NO_AI_HINT} Shadowing và Dictation vẫn dùng được bình thường. Bấm để xem hướng dẫn →
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4">
          <Flame size={18} className="text-sun" />
          <div className="mt-2 text-2xl font-bold"><CountUp value={streakWithFreeze(practiced, today).days} /> ngày</div>
          <div className="text-xs text-muted">Chuỗi hiện tại</div>
        </div>
        <div className="card p-4">
          <Clock size={18} className="text-brand" />
          <div className="mt-2 text-2xl font-bold">
            <CountUp value={todayMin} />/{GOAL} phút
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panel-2">
            <div className="h-full bg-brand" style={{ width: `${Math.min(100, (todayMin / GOAL) * 100)}%` }} />
          </div>
          <div className="mt-1 text-xs text-muted">Mục tiêu hôm nay</div>
        </div>
        <Link href="/vocab" className="card card-link p-4">
          <BookOpenText size={18} className="text-good" />
          <div className="mt-2 text-2xl font-bold"><CountUp value={dueCount} /></div>
          <div className="text-xs text-muted">Từ cần ôn hôm nay</div>
        </Link>
        <Link href="/library" className="card card-link p-4">
          <Library size={18} className="text-good" />
          <div className="mt-2 text-2xl font-bold"><CountUp value={lessonCount} /></div>
          <div className="text-xs text-muted">Bài học trong thư viện</div>
        </Link>
      </div>

      <div className="card flex items-center justify-between gap-2 p-4">
        <span className="text-sm text-muted">Tuần này</span>
        <div className="flex gap-2">
          {week.map((d) => {
            const done = practiced.includes(d);
            const [y, m, dd] = d.split("-").map(Number);
            return (
              <div key={d} className="flex flex-col items-center gap-1 text-xs">
                <span className="text-muted">{WEEKDAY[new Date(y, m - 1, dd).getDay()]}</span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                    done ? "border-sun bg-sun/20 text-sun" : d === today ? "border-brand text-brand" : "border-line text-muted"
                  }`}
                >
                  {done ? "🔥" : dd}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card flex flex-col gap-3 p-5 md:col-span-2">
          <div className="text-xs uppercase tracking-wide text-brand">Tiếp tục luyện</div>
          {recent ? (
            <>
              <div className="flex gap-4">
                {recent.lesson.videoId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://i.ytimg.com/vi/${recent.lesson.videoId}/mqdefault.jpg`} alt="" className="hidden w-40 rounded-xl sm:block" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold">{recent.lesson.title}</div>
                  <div className="mt-1 text-sm text-muted">
                    {recent.p.mode === "shadowing" ? "Shadowing" : "Dictation"} · câu {recent.p.current + 1}/{recent.lesson.sentences.length}
                  </div>
                </div>
              </div>
              <Link href={`/lesson/${encodeURIComponent(recent.lesson.id)}`} className="btn-primary self-start">
                Học tiếp <ArrowRight size={16} />
              </Link>
            </>
          ) : (
            <>
              <p className="text-muted">Chưa có bài nào đang học. Thêm một video YouTube để bắt đầu shadowing.</p>
              <Link href="/library" className="btn-primary self-start">
                <Plus size={16} /> Thêm video
              </Link>
            </>
          )}
        </div>
        <div className="card flex flex-col gap-3 p-5">
          <div className="text-xs uppercase tracking-wide text-sun">Gợi ý luyện nói</div>
          <div className="font-semibold">{pick.title}</div>
          <div className="text-sm text-muted">{pick.title_vi}</div>
          <Link href={`/speaking/${pick.id}`} className="btn-ghost mt-auto self-start">
            <MessageCircle size={16} /> Nói ngay
          </Link>
        </div>
      </div>

      <form action="/dictionary" className="card flex flex-wrap items-center gap-3 p-4">
        <label htmlFor="quick-lookup" className="flex items-center gap-2 text-sm font-semibold">
          <Search size={16} className="text-brand" /> Tra từ nhanh
        </label>
        <input id="quick-lookup" name="q" className="input min-w-0 flex-1" placeholder="compressor, hand over, máy nén…" maxLength={60} autoComplete="off" required />
        <button type="submit" className="btn-primary">
          Tra
        </button>
      </form>

      {dueCount > 0 && (
        <Link href="/vocab" className="card card-link flex items-center justify-between p-5">
          <span className="flex items-center gap-3">
            <GraduationCap className="text-good" /> Bạn có {dueCount} từ cần ôn hôm nay
          </span>
          <ArrowRight size={16} />
        </Link>
      )}
    </Reveal>
  );
}
