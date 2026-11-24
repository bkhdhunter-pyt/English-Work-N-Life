"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import type { Sentence } from "@/lib/transcript/types";

interface Props {
  sentences: Sentence[];
  activeIndices: number[];
  scores: Record<number, number>;
  showText: boolean;
  onShowText: (v: boolean) => void;
  onSelect: (index: number) => void;
}

const scoreColor = (s: number | undefined) =>
  s === undefined ? "text-muted/50" : s >= 85 ? "text-good" : s >= 60 ? "text-warn" : "text-bad";

export default function SentenceList({ sentences, activeIndices, scores, showText, onShowText, onSelect }: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const first = activeIndices[0];
  const doneCount = Object.keys(scores).length;
  const values = Object.values(scores);
  const avg = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [first]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-1 pb-2 text-xs text-muted">
        <span>
          {doneCount}/{sentences.length} câu · độ chính xác TB {avg === null ? "—" : `${avg}%`}
        </span>
        <label className="flex cursor-pointer items-center gap-2">
          Hiện chữ
          <input type="checkbox" className="accent-[var(--color-brand)]" checked={showText} onChange={(e) => onShowText(e.target.checked)} />
        </label>
      </div>
      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-panel-2">
        <div className="h-full bg-brand" style={{ width: `${(doneCount / Math.max(1, sentences.length)) * 100}%` }} />
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {sentences.map((s) => {
          const active = activeIndices.includes(s.index);
          const sc = scores[s.index];
          return (
            <button
              key={s.index}
              ref={s.index === first ? activeRef : undefined}
              onClick={() => onSelect(s.index)}
              className={`flex w-full gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                active ? "border-brand/60 bg-brand/10" : "border-transparent hover:bg-panel-2"
              }`}
            >
              <span className={`mt-0.5 shrink-0 ${scoreColor(sc)}`}>{sc === undefined ? <Circle size={16} /> : <CheckCircle2 size={16} />}</span>
              <span className="min-w-0 flex-1">
                <span className="mr-2 text-xs text-muted">#{s.index + 1}</span>
                {showText ? (
                  <span className={active ? "text-text" : "text-text/80"}>{s.text}</span>
                ) : (
                  <span className="tracking-widest text-muted">{s.text.split(/\s+/).map((w) => "•".repeat(Math.min(6, w.length))).join(" ")}</span>
                )}
              </span>
              {sc !== undefined && <span className={`shrink-0 text-xs ${scoreColor(sc)}`}>{sc}%</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
