"use client";

import { Check, TriangleAlert, X } from "lucide-react";
import type { WordResult } from "@/lib/score";

const STYLE: Record<WordResult["status"], string> = {
  correct: "border-good/40 bg-good/10 text-good",
  close: "border-warn/40 bg-warn/10 text-warn",
  wrong: "border-bad/40 bg-bad/10 text-bad",
  missing: "border-bad/30 bg-transparent text-bad/80 border-dashed",
};

export default function WordChips({ results }: { results: WordResult[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {results.map((r, i) => (
        <span
          key={i}
          title={r.status === "missing" ? "Chưa nghe thấy từ này" : r.heard ? `Máy nghe thành: "${r.heard}"` : "Đúng"}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-sm ${STYLE[r.status]}`}
        >
          {r.word}
          {r.status === "correct" ? <Check size={12} /> : r.status === "close" ? <TriangleAlert size={12} /> : <X size={12} />}
        </span>
      ))}
    </div>
  );
}
