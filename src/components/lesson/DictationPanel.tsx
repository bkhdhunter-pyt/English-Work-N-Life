"use client";

import { useEffect, useState } from "react";
import { Eye, Lightbulb, Wand2 } from "lucide-react";
import { alignWords, accuracy, splitWords, type WordResult } from "@/lib/score";
import { saveScore } from "@/lib/db";
import { awardScore } from "@/lib/xp-store";
import PlayerControls from "./PlayerControls";
import type { PracticeContext } from "./types";

const mask = (w: string, firstLetter: boolean) => {
  const core = w.replace(/[^A-Za-z0-9'’]/g, "");
  if (!core) return w;
  return (firstLetter ? core[0] : "") + "_".repeat(Math.max(1, core.length - (firstLetter ? 1 : 0)));
};

export default function DictationPanel({ ctx }: { ctx: PracticeContext }) {
  const { segment, lesson } = ctx;
  const refWords = splitWords(segment.text);
  const [input, setInput] = useState("");
  const [results, setResults] = useState<WordResult[] | null>(null);
  const [checkedInput, setCheckedInput] = useState("");
  const [firstLetters, setFirstLetters] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [loop, setLoop] = useState(false);

  const score = results ? accuracy(results) : null;

  const check = () => {
    ctx.ping();
    if (results && score === 100 && checkedInput === input) {
      ctx.next();
      return;
    }
    const r = alignWords(refWords, splitWords(input));
    // first try = first check of this sentence, with no hints used
    const firstTry = results === null && revealed.size === 0 && !firstLetters;
    setResults(r);
    setCheckedInput(input);
    // revealed words count as missed for scoring
    const pts = accuracy(r.map((x, i) => (revealed.has(i) && x.status === "correct" ? { ...x, status: "close" as const } : x)));
    for (const i of segment.indices)
      void saveScore(lesson.id, "dictation", i, pts).then(({ previous }) => awardScore("dictation", previous, pts, firstTry, lesson.id));
  };

  const revealNext = () => {
    ctx.ping();
    const status = results ?? alignWords(refWords, splitWords(input));
    const idx = status.findIndex((r, i) => r.status !== "correct" && !revealed.has(i));
    if (idx >= 0) setRevealed(new Set(revealed).add(idx));
  };

  const revealAll = () => setRevealed(new Set(refWords.map((_, i) => i)));

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      check();
    }
  };

  // Ctrl alone = replay the sentence
  useEffect(() => {
    let ctrlOnly = false;
    const down = (e: KeyboardEvent) => {
      ctrlOnly = e.key === "Control";
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Control" && ctrlOnly) {
        ctx.ping();
        void ctx.playSegment();
      }
      ctrlOnly = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [ctx]);

  const cellClass = (i: number) => {
    const r = results?.[i];
    if (revealed.has(i) && (!r || r.status !== "correct")) return "text-warn";
    if (!r) return "text-muted";
    return r.status === "correct" ? "text-good" : r.status === "close" ? "text-warn" : "text-bad";
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="chip">
          #{segment.indices[0] + 1} · {refWords.length} từ
        </span>
        <span className="ml-auto hidden sm:inline">Enter: kiểm tra / câu tiếp · Ctrl: nghe lại · Shift+Enter: xuống dòng</span>
      </div>

      <PlayerControls
        playing={ctx.playing}
        loop={loop}
        rate={ctx.rate}
        onPrev={ctx.prev}
        onNext={ctx.next}
        onReplay={() => {
          ctx.ping();
          void ctx.playSegment({ loop });
        }}
        onTogglePlay={() => {
          ctx.ping();
          if (ctx.playing) ctx.pause();
          else void ctx.playSegment({ loop });
        }}
        onToggleLoop={() => {
          const nl = !loop;
          setLoop(nl);
          if (nl) void ctx.playSegment({ loop: true });
          else ctx.pause();
        }}
        onRate={ctx.setRate}
      />

      <textarea
        autoFocus
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          ctx.ping();
        }}
        onKeyDown={onKeyDown}
        rows={3}
        placeholder="Gõ lại câu bạn vừa nghe…"
        className="input resize-none text-lg"
        spellCheck={false}
        autoComplete="off"
      />

      <div className="card p-4">
        <div className="flex flex-wrap gap-x-3 gap-y-2 font-mono text-lg">
          {refWords.map((w, i) => {
            const show = revealed.has(i) || results?.[i]?.status === "correct";
            return (
              <button key={i} className={`${cellClass(i)} hover:underline`} title="Bấm để hiện từ này" onClick={() => setRevealed(new Set(revealed).add(i))}>
                {show ? w : mask(w, firstLetters)}
              </button>
            );
          })}
        </div>
        {results && (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
            <span className="text-muted">
              {results.filter((r) => r.status === "correct").length}/{results.length} từ đúng
              {results.some((r) => r.status !== "correct" && r.heard) && " · đỏ/vàng = sai hoặc gần đúng"}
            </span>
            <span className={`text-2xl font-bold ${score === 100 ? "text-good" : (score ?? 0) >= 60 ? "text-warn" : "text-bad"}`}>{score}%</span>
          </div>
        )}
        {results && score === 100 && <p className="mt-2 text-sm text-good">Chính xác! Nhấn Enter để sang câu tiếp.</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button className={`btn-ghost ${firstLetters ? "border-brand text-brand" : ""}`} onClick={() => setFirstLetters(!firstLetters)}>
          <Lightbulb size={16} /> Chữ cái đầu
        </button>
        <button className="btn-ghost" onClick={revealNext}>
          <Wand2 size={16} /> Hiện 1 từ
        </button>
        <button className="btn-ghost" onClick={revealAll}>
          <Eye size={16} /> Hiện đáp án
        </button>
        <button className="btn-primary ml-auto" onClick={check}>
          {results && score === 100 && checkedInput === input ? "Câu tiếp →" : "Kiểm tra"}
        </button>
      </div>
      {revealed.size === refWords.length && segment.vi && <p className="text-sm text-muted">Nghĩa: {segment.vi}</p>}
    </div>
  );
}
