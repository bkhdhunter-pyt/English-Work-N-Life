"use client";

import type { WordResult } from "@/lib/score";

interface Props {
  text: string;
  ipa: (string | null)[];
  showText: boolean;
  showIpa: boolean;
  results?: WordResult[] | null;
  onWord?: (word: string, ipa: string | null, rect: DOMRect) => void;
}

const COLOR: Record<WordResult["status"], string> = {
  correct: "text-good",
  close: "text-warn",
  wrong: "text-bad",
  missing: "text-bad/70 underline decoration-dotted",
};

const dots = (w: string) => "•".repeat(Math.max(2, Math.min(8, w.replace(/[^A-Za-z0-9]/g, "").length)));

/** A sentence rendered word by word with optional IPA under each word; words are clickable for lookup. */
export default function SentenceText({ text, ipa, showText, showIpa, results, onWord }: Props) {
  const words = text.split(/\s+/).filter(Boolean);
  // results are per scoring token (hyphen-split); map back when counts match.
  const colorOf = (i: number) => (results && results.length === words.length ? COLOR[results[i].status] : "");
  return (
    <div className="flex flex-wrap gap-x-2.5 gap-y-3 text-xl leading-tight md:text-2xl">
      {words.map((w, i) => (
        <button
          key={i}
          type="button"
          disabled={!showText}
          onClick={(e) => onWord?.(w, ipa[i] ?? null, (e.currentTarget as HTMLElement).getBoundingClientRect())}
          className={`flex flex-col items-start rounded-md px-0.5 text-left transition-colors ${showText ? "hover:bg-brand/10" : "cursor-default"}`}
        >
          <span className={`font-medium ${colorOf(i)}`}>{showText ? w : <span className="tracking-widest text-muted">{dots(w)}</span>}</span>
          {showIpa && <span className="ipa mt-1 text-xs font-normal text-muted">{ipa[i] ?? " "}</span>}
        </button>
      ))}
    </div>
  );
}
