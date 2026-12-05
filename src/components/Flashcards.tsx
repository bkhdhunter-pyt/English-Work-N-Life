"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Eye, Loader2, Mic, PartyPopper, Square, Volume2, X } from "lucide-react";
import { db, type VocabCard } from "@/lib/db";
import { blankWord, cardDirection, checkAnswer, type DictSense } from "@/lib/dictionary";
import { review, type Grade } from "@/lib/srs";
import { speak } from "@/lib/speech";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import { useRecorder } from "@/hooks/useRecorder";
import { awardXp } from "@/lib/xp-store";
import Pop from "@/components/motion/Pop";
import Burst from "@/components/motion/Burst";

const GRADES: { g: Grade; label: string; cls: string; ring: string }[] = [
  { g: 0, label: "Quên", cls: "border-bad/50 text-bad hover:bg-bad/10", ring: "ring-2 ring-bad" },
  { g: 1, label: "Khó", cls: "border-warn/50 text-warn hover:bg-warn/10", ring: "ring-2 ring-warn" },
  { g: 2, label: "Nhớ", cls: "border-brand/50 text-brand hover:bg-brand/10", ring: "ring-2 ring-brand" },
  { g: 3, label: "Dễ", cls: "border-good/50 text-good hover:bg-good/10", ring: "ring-2 ring-good" },
];

const fmt = (days: number) => (days <= 1 ? "1 ngày" : days < 30 ? `${days} ngày` : `${Math.round(days / 30)} tháng`);

/** The picture saved with a card (from the dictionary), as an object URL that is revoked when the card changes. */
function useCardImage(imageKey: string | undefined): string | null {
  const [img, setImg] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!imageKey) return;
    let url: string | null = null;
    let alive = true;
    void db.images.get(imageKey).then((row) => {
      if (!alive || !row) return;
      url = URL.createObjectURL(row.blob);
      setImg({ key: imageKey, url });
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageKey]);
  return img && img.key === imageKey ? img.url : null;
}

const meaningsOf = (card: VocabCard): string[] =>
  card.senses?.length ? card.senses.map((s) => s.meaning_vi) : card.meaning ? [card.meaning] : [];

function CardImage({ url, credit }: { url: string | null; credit?: string }) {
  if (!url) return null;
  return (
    <figure className="w-full max-w-56">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="aspect-[4/3] w-full rounded-xl border border-line object-cover" />
      {credit && <figcaption className="mt-1 truncate text-[10px] text-muted">{credit}</figcaption>}
    </figure>
  );
}

function SenseList({ senses }: { senses: DictSense[] }) {
  return (
    <ol className="space-y-3 text-left">
      {senses.map((s, i) => (
        <li key={i}>
          <div className="text-brand">
            {senses.length > 1 && <span className="mr-1 font-semibold">{i + 1}.</span>}
            {s.pos && <span className="mr-1 text-sm text-muted">({s.pos})</span>}
            {s.meaning_vi}
          </div>
          <div className="text-sm italic">“{s.example}”</div>
          {s.example_vi && <div className="text-sm text-muted">{s.example_vi}</div>}
        </li>
      ))}
    </ol>
  );
}

/** Spaced-repetition review session over a fixed queue (snapshot taken when the session starts). */
export default function Flashcards({ queue: initial, onExit }: { queue: VocabCard[]; onExit: () => void }) {
  const [queue] = useState(initial);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState<{ said: string; ok: boolean } | null>(null);
  const ping = usePracticeTimer("vocab");
  const rec = useRecorder({ autoStop: true, maxSeconds: 6, silenceMs: 1200 });
  const card = queue[pos];
  const dir = card ? cardDirection(card) : "en-vi";
  const imageUrl = useCardImage(card?.imageKey);

  // English → Vietnamese cards read the word aloud; Vietnamese → English must not give the answer away.
  useEffect(() => {
    if (card && cardDirection(card) === "en-vi") void speak(card.text);
  }, [card]);

  const grade = useCallback(
    async (g: Grade) => {
      if (!card || card.id === undefined) return;
      ping();
      const next = review(card, g);
      await db.vocab.update(card.id, { ease: next.ease, interval: next.interval, reps: next.reps, lapses: next.lapses, due: next.due });
      setFlipped(false);
      setAnswer("");
      setChecked(null);
      setPos((p) => p + 1);
      // 1 XP per 2 cards reviewed in this session
      if ((pos + 1) % 2 === 0) void awardXp("vocab_review", 1);
    },
    [card, ping, pos],
  );

  const check = useCallback(
    (said: string) => {
      if (!card || checked) return;
      ping();
      const ok = checkAnswer(said, card.text);
      setAnswer(said);
      setChecked({ said, ok });
      setFlipped(true);
      void speak(card.text);
    },
    [card, checked, ping],
  );

  const onMic = async () => {
    ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    const r = await rec.start();
    const said = r.transcript.trim().replace(/[.?!,]+$/, "");
    if (said) check(said);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (typing) return;
      if (e.key === " ") {
        e.preventDefault();
        ping();
        if (dir === "vi-en" && !checked) check("");
        else setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) void grade((Number(e.key) - 1) as Grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, grade, ping, dir, checked, check]);

  const suggested: Grade | null = checked ? (checked.ok ? 2 : 0) : null;
  const senses = card?.senses ?? [];
  const meanings = card ? meaningsOf(card) : [];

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
        <Pop className="card flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
          <div className="relative">
            <PartyPopper size={40} className="text-sun" />
            <Burst />
          </div>
          <h2 data-pop-child className="text-xl font-bold">
            Xong lượt ôn hôm nay!
          </h2>
          <p data-pop-child className="text-muted">
            Bạn đã ôn {queue.length} thẻ. Hẹn gặp lại vào lần ôn tới.
          </p>
          <button data-pop-child className="btn-primary" onClick={onExit}>
            Về sổ từ vựng
          </button>
        </Pop>
      ) : dir === "en-vi" ? (
        <>
          <div
            role="button"
            tabIndex={0}
            className="card flex min-h-80 flex-1 cursor-pointer flex-col items-center justify-center gap-4 p-8 text-center"
            onClick={() => {
              ping();
              setFlipped(!flipped);
            }}
          >
            <div className="text-xs uppercase tracking-wide text-muted">Anh → Việt</div>
            <div className={`${card.kind === "sentence" ? "text-xl" : "text-3xl"} font-semibold`}>{card.text}</div>
            {card.ipa && <div className="ipa text-muted">/{card.ipa}/</div>}
            {card.example && card.kind !== "sentence" && !flipped && <div className="text-sm text-muted">“{card.example}”</div>}
            {flipped ? (
              <div className="flex w-full flex-col items-center gap-4 border-t border-line pt-4">
                {senses.length ? (
                  <SenseList senses={senses} />
                ) : (
                  <div className="space-y-3">
                    <div className="text-xl text-brand">{card.meaning || "(chưa có nghĩa)"}</div>
                    {card.example && card.kind !== "sentence" && <div className="text-sm">“{card.example}”</div>}
                    {card.exampleVi && <div className="text-sm text-muted">{card.exampleVi}</div>}
                  </div>
                )}
                <CardImage url={imageUrl} credit={card.imageCredit} />
              </div>
            ) : (
              <div className="text-xs text-muted">Bấm thẻ hoặc phím Space để xem nghĩa</div>
            )}
          </div>
          <div className="mt-4 flex justify-center">
            <button className="btn-ghost" onClick={() => speak(card.text)}>
              <Volume2 size={16} /> Nghe lại
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="card flex min-h-80 flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="text-xs uppercase tracking-wide text-muted">Việt → Anh · từ tiếng Anh là gì?</div>
            <div className="text-2xl font-semibold text-brand">{meanings.join(" · ")}</div>
            <CardImage url={imageUrl} credit={card.imageCredit} />
            {card.example && !flipped && <div className="text-sm text-muted">“{blankWord(card.example, card.text)}”</div>}
            {flipped && checked && (
              <div className="flex w-full flex-col items-center gap-3 border-t border-line pt-4">
                <div className={`flex items-center gap-2 font-semibold ${checked.ok ? "text-good" : "text-bad"}`}>
                  {checked.ok ? <Check size={18} /> : <X size={18} />}
                  {checked.ok ? "Đúng" : checked.said ? `Chưa đúng (bạn trả lời: “${checked.said}”)` : "Đáp án"}
                </div>
                <div className="text-3xl font-semibold">{card.text}</div>
                {card.ipa && <div className="ipa text-muted">/{card.ipa}/</div>}
                {senses.length ? <SenseList senses={senses} /> : card.example && <div className="text-sm">“{card.example}”</div>}
              </div>
            )}
          </div>
          {!checked ? (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (answer.trim()) check(answer.trim());
              }}
            >
              <input
                className="input text-base"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Gõ hoặc nói từ tiếng Anh…"
                autoFocus
                autoComplete="off"
                aria-label="Câu trả lời"
              />
              {rec.supported.media && (
                <button
                  type="button"
                  className={`btn-icon h-auto w-11 ${rec.recording ? "border-bad text-bad" : ""}`}
                  onClick={onMic}
                  disabled={rec.transcribing}
                  aria-label={rec.recording ? "Dừng ghi âm" : "Nói câu trả lời"}
                >
                  {rec.recording ? <Square size={16} /> : rec.transcribing ? <Loader2 size={16} className="animate-spin" /> : <Mic size={18} />}
                </button>
              )}
              <button type="submit" className="btn-primary" disabled={!answer.trim()}>
                Kiểm tra
              </button>
              <button type="button" className="btn-ghost" onClick={() => check("")} title="Xem đáp án (phím Space)">
                <Eye size={16} />
              </button>
            </form>
          ) : (
            <div className="mt-4 flex justify-center">
              <button className="btn-ghost" onClick={() => speak(card.text)}>
                <Volume2 size={16} /> Nghe lại
              </button>
            </div>
          )}
          {rec.recording && <p className="mt-2 text-center text-sm text-brand">Đang nghe… {rec.interim}</p>}
          {rec.error && <p className="mt-2 text-center text-sm text-bad">{rec.error}</p>}
        </>
      )}

      {card && flipped && (
        <div className="mt-4 grid grid-cols-4 gap-2">
          {GRADES.map(({ g, label, cls, ring }) => (
            <button key={g} onClick={() => grade(g)} className={`btn flex-col border bg-panel ${cls} ${suggested === g ? ring : ""}`}>
              <span className="font-semibold">{label}</span>
              <span className="text-xs opacity-80">
                {fmt(review(card, g).interval)} · phím {g + 1}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
