"use client";

import { useState } from "react";
import type { PracticeRow } from "@/lib/db";
import type { Activity } from "@/lib/stats";

/** Fixed categorical order — validated for dark surface #121a23 (all six checks pass). */
export const SERIES: { key: Activity; label: string; color: string }[] = [
  { key: "shadowing", label: "Shadowing", color: "#3987e5" },
  { key: "dictation", label: "Dictation", color: "#d95926" },
  { key: "speaking", label: "Nói với AI", color: "#199e70" },
  { key: "vocab", label: "Từ vựng", color: "#c98500" },
];

const W = 720;
const H = 240;
const PAD = { l: 36, r: 8, t: 12, b: 28 };

function niceMax(v: number): number {
  // even values so the midpoint tick is a whole number
  if (v <= 4) return 4;
  const steps = [10, 20, 30, 40, 60, 90, 120, 180, 240];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 60) * 60;
}

const shortDay = (key: string) => {
  const [, m, d] = key.split("-");
  return `${Number(d)}/${Number(m)}`;
};

export default function PracticeChart({ days, rows }: { days: string[]; rows: PracticeRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const minutes = (day: string, a: Activity) => (rows.find((r) => r.date === day && r.activity === a)?.seconds ?? 0) / 60;
  const totals = days.map((d) => SERIES.reduce((s, x) => s + minutes(d, x.key), 0));
  const max = niceMax(Math.max(...totals, 0));
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const slot = plotW / days.length;
  const barW = Math.max(4, Math.min(28, slot * 0.6));
  const y = (m: number) => PAD.t + plotH - (m / max) * plotH;
  const ticks = [0, max / 2, max];
  const labelEvery = days.length > 14 ? 5 : 1;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
        <button className="chip ml-auto" onClick={() => setTable(!table)}>
          {table ? "Xem biểu đồ" : "Xem dạng bảng"}
        </button>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 text-left font-normal">Ngày</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="py-1 text-right font-normal">
                    {s.label}
                  </th>
                ))}
                <th className="py-1 text-right font-normal">Tổng (phút)</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d} className="border-t border-line">
                  <td className="py-1">{shortDay(d)}</td>
                  {SERIES.map((s) => (
                    <td key={s.key} className="py-1 text-right tabular-nums">
                      {Math.round(minutes(d, s.key))}
                    </td>
                  ))}
                  <td className="py-1 text-right font-semibold tabular-nums">{Math.round(totals[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Số phút luyện tập mỗi ngày theo kỹ năng">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#233140" strokeWidth={1} />
                <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#8a9aab">
                  {Math.round(t)}
                </text>
              </g>
            ))}
            {days.map((d, i) => {
              const cx = PAD.l + slot * i + slot / 2;
              let acc = 0;
              const top = y(totals[i]);
              return (
                <g key={d}>
                  <clipPath id={`bar-${i}`}>
                    <rect x={cx - barW / 2} y={top} width={barW} height={y(0) - top + 4} rx={4} />
                  </clipPath>
                  <g clipPath={`url(#bar-${i})`} opacity={hover === null || hover === i ? 1 : 0.55}>
                    {SERIES.map((s) => {
                      const m = minutes(d, s.key);
                      if (m <= 0) return null;
                      const y1 = y(acc + m);
                      const y0 = y(acc);
                      acc += m;
                      return <rect key={s.key} x={cx - barW / 2} y={y1} width={barW} height={Math.max(0, y0 - y1 - (acc < totals[i] ? 2 : 0))} fill={s.color} />;
                    })}
                  </g>
                  {(i % labelEvery === 0 || i === days.length - 1) && (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#8a9aab">
                      {shortDay(d)}
                    </text>
                  )}
                  <rect
                    x={PAD.l + slot * i}
                    y={PAD.t}
                    width={slot}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              );
            })}
            <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="#3a4a5c" strokeWidth={1} />
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 rounded-xl border border-line bg-panel-2 p-3 text-xs shadow-xl"
              style={{ left: `${((PAD.l + slot * hover + slot / 2) / W) * 100}%`, transform: "translateX(-50%)" }}
            >
              <div className="mb-1 font-semibold text-text">
                {shortDay(days[hover])} · {Math.round(totals[hover])} phút
              </div>
              {SERIES.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-4 text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <span className="tabular-nums text-text">{Math.round(minutes(days[hover], s.key))}′</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
