"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpenText, Clock, Flame, Library, MessageCircle, Sprout, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { dayKey, lastNDays, streak } from "@/lib/stats";
import PracticeChart, { SERIES } from "@/components/PracticeChart";
import { useXp } from "@/lib/xp-store";
import { streakWithFreeze } from "@/lib/xp";
import FluencyTrend from "@/components/FluencyTrend";
import type { FluencySummary } from "@/lib/tutor/types";
import Reveal from "@/components/motion/Reveal";

function bestStreak(dates: string[]): number {
  const sorted = [...new Set(dates)].sort();
  let best = 0;
  for (const d of sorted) best = Math.max(best, streak(sorted.filter((x) => x <= d), d));
  return best;
}

const fmtMin = (sec: number) => {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} phút`;
};

export default function StatsPage() {
  const rows = useLiveQuery(() => db.practice.toArray(), []) ?? [];
  const vocabCount = useLiveQuery(() => db.vocab.count(), []) ?? 0;
  const lessonCount = useLiveQuery(() => db.lessons.count(), []) ?? 0;
  const convCount = useLiveQuery(() => db.conversations.filter((c) => !!c.summary).count(), []) ?? 0;
  const fluencyPoints =
    useLiveQuery(async () => {
      const sessions = (await db.tutorSessions.toArray()) as unknown as { createdAt: number; fluency?: FluencySummary | null }[];
      const benches = await db.benchmarks.toArray();
      return [
        ...sessions.flatMap((s) => (s.fluency ? [{ date: dayKey(new Date(s.createdAt)), summary: s.fluency }] : [])),
        ...benches.flatMap((b) => (b.fluency ? [{ date: b.date, summary: b.fluency }] : [])),
      ];
    }, []) ?? [];
  const [range, setRange] = useState<7 | 30>(7);
  const xp = useXp();
  const today = dayKey();
  const days = lastNDays(today, range);
  const practicedDates = [...new Set(rows.filter((r) => r.seconds >= 60).map((r) => r.date))];
  const total = rows.reduce((s, r) => s + r.seconds, 0);
  const todaySec = rows.filter((r) => r.date === today).reduce((s, r) => s + r.seconds, 0);
  const bySkill = SERIES.map((s) => ({ ...s, sec: rows.filter((r) => r.activity === s.key).reduce((a, r) => a + r.seconds, 0) }));

  const tiles = [
    { icon: Sprout, label: "Cây tri thức", value: xp ? `Level ${xp.info.level} · ${xp.total.toLocaleString("vi-VN")} XP` : "—", tint: "text-good" },
    { icon: Flame, label: "Chuỗi ngày học", value: `${streakWithFreeze(practicedDates, today).days} ngày`, tint: "text-sun" },
    { icon: Trophy, label: "Chuỗi dài nhất", value: `${bestStreak(practicedDates)} ngày`, tint: "text-sun" },
    { icon: Clock, label: "Hôm nay", value: fmtMin(todaySec), tint: "text-brand" },
    { icon: Clock, label: "Tổng thời gian", value: fmtMin(total), tint: "text-brand" },
    { icon: BookOpenText, label: "Từ đã lưu", value: String(vocabCount), tint: "text-good" },
    { icon: Library, label: "Bài học", value: String(lessonCount), tint: "text-good" },
    { icon: MessageCircle, label: "Buổi nói với AI", value: String(convCount), tint: "text-good" },
  ];

  return (
    <Reveal className="mx-auto max-w-5xl space-y-6 p-6 pt-16 md:pt-8">
      <header>
        <h1 className="page-title">Thống kê</h1>
        <p className="mt-1 text-muted">Chỉ tính thời gian bạn thực sự luyện (đang phát, ghi âm, gõ hoặc lật thẻ). Một ngày tính vào chuỗi khi luyện từ 1 phút.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(({ icon: Icon, label, value, tint }) => (
          <div key={label} className="card p-4">
            <Icon size={18} className={tint} />
            <div className="mt-2 text-2xl font-bold">{value}</div>
            <div className="text-xs text-muted">{label}</div>
          </div>
        ))}
      </div>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">Phút luyện mỗi ngày</h2>
          <div className="flex gap-2">
            {([7, 30] as const).map((n) => (
              <button key={n} className={`chip ${range === n ? "chip-on" : ""}`} onClick={() => setRange(n)}>
                {n} ngày
              </button>
            ))}
          </div>
        </div>
        <PracticeChart days={days} rows={rows} />
      </section>

      <section className="card p-5">
        <h2 className="mb-4 font-semibold">XP mỗi ngày</h2>
        <XpBars days={days} byDate={xp?.byDate ?? {}} />
      </section>

      <section className="card p-5">
        <h2 className="mb-1 font-semibold">Độ trôi chảy (8 tuần)</h2>
        <p className="mb-4 text-xs text-muted">Từ các lượt nói bằng micro trong E-Tutor và Benchmark 2 phút.</p>
        <FluencyTrend points={fluencyPoints} today={today} />
      </section>

      <section className="card p-5">
        <h2 className="mb-4 font-semibold">Theo kỹ năng (toàn bộ)</h2>
        <div className="space-y-3">
          {bySkill.map((s) => (
            <div key={s.key} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 text-muted">{s.label}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-panel-2">
                <div className="h-full rounded-full" style={{ width: `${total ? (s.sec / total) * 100 : 0}%`, background: s.color }} />
              </div>
              <span className="w-20 shrink-0 text-right tabular-nums">{fmtMin(s.sec)}</span>
            </div>
          ))}
        </div>
      </section>
    </Reveal>
  );
}

/** Single-series XP bars (one axis; minutes are charted separately above). */
function XpBars({ days, byDate }: { days: string[]; byDate: Record<string, number> }) {
  const max = Math.max(10, ...days.map((d) => byDate[d] ?? 0));
  return (
    <div className="flex h-32 items-end gap-1">
      {days.map((d) => {
        const v = byDate[d] ?? 0;
        const [, m, dd] = d.split("-");
        return (
          <div key={d} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${Number(dd)}/${Number(m)}: ${v} XP`}>
            <span className="text-[10px] tabular-nums text-muted opacity-0 group-hover:opacity-100">{v}</span>
            <div className="w-full max-w-7 rounded-t bg-good/80 group-hover:bg-good" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0 }} />
            {days.length <= 7 && <span className="text-[10px] text-muted">{`${Number(dd)}/${Number(m)}`}</span>}
          </div>
        );
      })}
    </div>
  );
}
