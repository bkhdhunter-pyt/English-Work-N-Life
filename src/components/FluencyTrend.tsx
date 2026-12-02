"use client";

import { weeklyFluency } from "@/lib/fluency";
import type { FluencySummary } from "@/lib/tutor/types";

const label = (weekStart: string) => {
  const [, m, d] = weekStart.split("-");
  return `${Number(d)}/${Number(m)}`;
};

function Row({ title, values, color, digits, starts }: { title: string; values: (number | null)[]; color: string; digits: number; starts: string[] }) {
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <div>
      <div className="mb-2 text-sm text-muted">{title}</div>
      <div className="flex h-28 items-end gap-1.5">
        {values.map((v, i) => (
          <div key={starts[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`Tuần ${label(starts[i])}: ${v ?? "chưa có"}`}>
            <span className="text-[10px] tabular-nums text-muted">{v === null ? "" : v.toFixed(digits)}</span>
            {v === null ? (
              <div className="h-1 w-full max-w-8 rounded bg-panel-2" />
            ) : (
              <div className="w-full max-w-8 rounded-t" style={{ height: `${(v / max) * 100}%`, minHeight: 3, background: color }} />
            )}
            <span className="text-[10px] text-muted">{label(starts[i])}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Speaking speed and pauses per week (8 weeks), from E-Tutor sessions and benchmarks. */
export default function FluencyTrend({ points, today }: { points: { date: string; summary: FluencySummary }[]; today: string }) {
  if (points.length === 0) return <p className="text-sm text-muted">Nói bằng micro trong E-Tutor để thấy chỉ số trôi chảy.</p>;
  const weeks = weeklyFluency(points, today, 8);
  const starts = weeks.map((w) => w.weekStart);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Row title="Tốc độ (từ/phút) · cao hơn là tốt" values={weeks.map((w) => w.wpm)} color="var(--color-brand)" digits={0} starts={starts} />
      <Row title="Ngừng > 0,7 s mỗi phút · thấp hơn là tốt" values={weeks.map((w) => w.pausesPerMin)} color="var(--color-sun)" digits={1} starts={starts} />
    </div>
  );
}
