"use client";

import { Activity } from "lucide-react";
import type { FluencySummary } from "@/lib/tutor/types";

type Cell = { label: string; value: number; unit: string; better: "up" | "down"; digits: number };

function cells(f: FluencySummary): Cell[] {
  return [
    { label: "Tốc độ", value: f.wpm, unit: "từ/phút", better: "up", digits: 0 },
    { label: "Ngừng > 0,7 s", value: f.pausesPerMin, unit: "lần/phút", better: "down", digits: 1 },
    { label: "Ngừng dài nhất", value: f.longestPause, unit: "giây", better: "down", digits: 1 },
    { label: "Từ đệm", value: f.fillers, unit: "um, uh, you know…", better: "down", digits: 0 },
  ];
}

const fmt = (n: number, digits: number) => n.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Four fluency numbers; with `compareTo`, each shows the change and whether it is an improvement. */
export default function FluencyStats({ value, compareTo, compareLabel = "so với lần trước" }: { value: FluencySummary; compareTo?: FluencySummary | null; compareLabel?: string }) {
  const prev = compareTo ? cells(compareTo) : null;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-brand">
        <Activity size={16} /> Độ trôi chảy
        <span className="font-normal text-muted">
          · {value.turns} lượt nói, {fmt(value.speechSeconds, 0)} giây
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cells(value).map((c, i) => {
          const before = prev?.[i];
          const diff = before ? c.value - before.value : 0;
          const good = c.better === "up" ? diff > 0 : diff < 0;
          return (
            <div key={c.label} className="rounded-xl bg-panel-2 p-2.5">
              <div className="text-xs text-muted">{c.label}</div>
              <div className="text-xl font-bold">{fmt(c.value, c.digits)}</div>
              <div className="text-xs text-muted">{c.unit}</div>
              {before && diff !== 0 && (
                <div className={`text-xs ${good ? "text-good" : "text-bad"}`} title={compareLabel}>
                  {diff > 0 ? "↑" : "↓"} {fmt(Math.abs(diff), c.digits)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        Chỉ tính các lượt nói bằng micro. Hội thoại tự nhiên thường 120–160 từ/phút. Từ đệm là mức tối thiểu vì trình duyệt hay bỏ sót “um/uh”.
      </p>
    </div>
  );
}
