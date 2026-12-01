"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PartyPopper, Volume2 } from "lucide-react";
import { db, type VocabCard } from "@/lib/db";
import { review, type Grade } from "@/lib/srs";
import { speak } from "@/lib/speech";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import { awardXp } from "@/lib/xp-store";

const GRADES: { g: Grade; label: string; cls: string }[] = [
  { g: 0, label: "Quên", cls: "border-bad/50 text-bad hover:bg-bad/10" },
  { g: 1, label: "Khó", cls: "border-warn/50 text-warn hover:bg-warn/10" },
  { g: 2, label: "Nhớ", cls: "border-brand/50 text-brand hover:bg-brand/10" },
  { g: 3, label: "Dễ", cls: "border-good/50 text-good hover:bg-good/10" },
];

const fmt = (days: number) => (days <= 1 ? "1 ngày" : days < 30 ? `${days} ngày` : `${Math.round(days / 30)} tháng`);

/** Spaced-repetition review session over a fixed queue (snapshot taken when the session starts). */
export default function Flashcards({ queue: initial, onExit }: { queue: VocabCard[]; onExit: () => void }) {
  const [queue] = useState(initial);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const ping = usePracticeTimer("vocab");
  const card = queue[pos];

  useEffect(() => {
    if (card) void speak(card.text);
  }, [card]);

  const grade = useCallback(
    async (g: Grade) => {
      if (!card || card.id === undefined) return;
      ping();
      const next = review(card, g);
      await db.vocab.update(card.id, { ease: next.ease, interval: next.interval, reps: next.reps, lapses: next.lapses, due: next.due });
      setFlipped(false);
      setPos((p) => p + 1);
      // 1 XP per 2 cards reviewed in this session
      if ((pos + 1) % 2 === 0) void awardXp("vocab_review", 1);
    },
    [card, ping, pos],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        ping();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) void grade((Number(e.key) - 1) as Grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, grade, ping]);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col p-6 pt-16 md:pt-8">
      <div className="mb-6 flex items-center gap-3">
        <button className="btn-icon" onClick={onExit} aria-label="Thoát">
          <ArrowLeft size={16} />
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel-2">
          <div className="h-full bg-brand transition-all" style={{ width: `${(pos / Math.max(1, queue.length)) * 100}%` }} />
        </div>
        <span className="text-sm text-muted">
          {Math.min(pos + 1, queue.length)}/{queue.length}
        </span>
      </div>

      {!card ? (
        <div className="card flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
          <PartyPopper size={40} className="text-sun" />
          <h2 className="text-xl font-bold">Xong lượt ôn hôm nay!</h2>
          <p className="text-muted">Bạn đã ôn {queue.length} thẻ. Hẹn gặp lại vào lần ôn tới.</p>
          <button className="btn-primary" onClick={onExit}>
            Về sổ từ vựng
          </button>
        </div>
      ) : (
        <>
          <button
            className="card flex min-h-80 flex-1 flex-col items-center justify-center gap-4 p-8 text-center"
            onClick={() => {
              ping();
              setFlipped(!flipped);
            }}
          >
            <div className={`${card.kind === "sentence" ? "text-xl" : "text-3xl"} font-semibold`}>{card.text}</div>
            {card.ipa && <div className="ipa text-muted">/{card.ipa}/</div>}
            {card.example && card.kind !== "sentence" && !flipped && <div className="text-sm text-muted">“{card.example}”</div>}
            {flipped ? (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="text-xl text-brand">{card.meaning || "(chưa có nghĩa)"}</div>
                {card.example && card.kind !== "sentence" && <div className="text-sm">“{card.example}”</div>}
                {card.exampleVi && <div className="text-sm text-muted">{card.exampleVi}</div>}
              </div>
            ) : (
              <div className="text-xs text-muted">Bấm thẻ hoặc phím Space để xem nghĩa</div>
            )}
          </button>
          <div className="mt-4 flex justify-center">
            <button className="btn-ghost" onClick={() => speak(card.text)}>
              <Volume2 size={16} /> Nghe lại
            </button>
          </div>
          {flipped && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {GRADES.map(({ g, label, cls }) => (
                <button key={g} onClick={() => grade(g)} className={`btn flex-col border bg-panel ${cls}`}>
                  <span className="font-semibold">{label}</span>
                  <span className="text-xs opacity-80">
                    {fmt(review(card, g).interval)} · phím {g + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
