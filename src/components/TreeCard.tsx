"use client";

import { Droplets, Sparkles } from "lucide-react";
import { useXp } from "@/lib/xp-store";
import { stageImage, MAX_LEVEL } from "@/lib/xp";
import { quoteOfDay } from "@/lib/quotes";
import { dayKey } from "@/lib/stats";
import { useClientValue } from "@/hooks/useStored";

const THIRSTY_DAYS = 3;

function daysBetween(a: string, b: string): number {
  const t = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** The knowledge tree: grows with XP through 100 levels. `mini` is the sidebar version. */
export default function TreeCard({ variant = "full" }: { variant?: "full" | "mini" }) {
  const xp = useXp();
  const today = useClientValue(() => dayKey(), "");
  if (!xp || !today) return variant === "mini" ? null : <div className="card h-48 animate-pulse" />;

  const { info } = xp;
  const thirsty = xp.lastPracticeDate !== null && daysBetween(xp.lastPracticeDate, today) >= THIRSTY_DAYS;
  const pct = info.needed ? Math.round((info.intoLevel / info.needed) * 100) : 100;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={stageImage(info.stage)}
      alt={`Cây tri thức level ${info.level}`}
      className={`object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)] transition ${thirsty ? "saturate-50 opacity-80" : ""}`}
    />
  );

  if (variant === "mini") {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-panel-2 p-2" title={`Level ${info.level} · ${info.total} XP`}>
        <div className="h-11 w-11 shrink-0 [&_img]:h-full [&_img]:w-full">{img}</div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold">Level {info.level}</div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink">
            <div className="h-full bg-good" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-0.5 text-[10px] text-muted">{thirsty ? "Cây đang khát" : `+${xp.today} XP hôm nay`}</div>
        </div>
      </div>
    );
  }

  const quote = quoteOfDay(today);
  return (
    <div className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
      <div className="mx-auto h-40 w-40 shrink-0 sm:mx-0 [&_img]:h-full [&_img]:w-full">{img}</div>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-xs uppercase tracking-wide text-good">Cây tri thức</span>
          <span className="text-2xl font-bold">Level {info.level}</span>
          <span className="text-sm text-muted">{info.total.toLocaleString("vi-VN")} XP · +{xp.today} hôm nay</span>
        </div>
        {info.level < MAX_LEVEL ? (
          <div>
            <div className="h-2.5 overflow-hidden rounded-full bg-panel-2">
              <div className="h-full rounded-full bg-good transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>
                {info.intoLevel}/{info.needed} XP lên level {info.level + 1}
              </span>
              {info.nextStageLevel && <span>Hình mới ở level {info.nextStageLevel}</span>}
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-sun">
            <Sparkles size={14} /> Cây đã trưởng thành. Tuyệt vời!
          </p>
        )}
        {thirsty ? (
          <p className="flex items-center gap-2 rounded-lg bg-warn/10 p-2 text-sm text-warn">
            <Droplets size={14} /> Cây đang khát, luyện vài phút để tưới cây nhé.
          </p>
        ) : (
          xp.total === 0 && <p className="text-sm text-muted">Luyện Shadowing, Dictation, ôn từ hay nói với AI để cây bắt đầu lớn.</p>
        )}
        <blockquote className="border-l-2 border-sun/60 pl-3 text-sm italic text-muted">
          “{quote.text}”{quote.author && <span className="not-italic"> — {quote.author}</span>}
        </blockquote>
      </div>
    </div>
  );
}
