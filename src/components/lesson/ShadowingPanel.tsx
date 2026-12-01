"use client";

import { useCallback, useEffect, useState } from "react";
import { BookmarkCheck, BookmarkPlus, Combine, Headphones, Loader2, Mic, Sparkles, Square, Ungroup, Volume2 } from "lucide-react";
import { useRecorder, MAX_RECORD_SECONDS } from "@/hooks/useRecorder";
import { useStored } from "@/hooks/useStored";
import { scoreSentence, type WordResult } from "@/lib/score";
import { addVocab, saveScore } from "@/lib/db";
import { awardScore } from "@/lib/xp-store";
import { blobToWavBase64, playBlob } from "@/lib/audio";
import { NO_GEMINI_HINT, postJson, useGeminiReady } from "@/lib/api";
import type { CoachFeedback } from "@/app/api/coach/route";
import WordLookup, { type LookupTarget } from "@/components/WordLookup";
import SentenceText from "./SentenceText";
import WordChips from "./WordChips";
import PlayerControls from "./PlayerControls";
import type { PracticeContext } from "./types";

interface Attempt {
  transcript: string;
  results: WordResult[];
  accuracy: number;
  blob: Blob | null;
}

interface ViewPrefs {
  text: boolean;
  ipa: boolean;
  vi: boolean;
}
const VIEW_KEY = "ewl-shadow-view";
const DEFAULT_VIEW: ViewPrefs = { text: true, ipa: true, vi: false };

export default function ShadowingPanel({
  ctx,
  merge,
  canMerge,
  onMerge,
}: {
  ctx: PracticeContext;
  merge: number;
  canMerge: boolean;
  onMerge: (n: number) => void;
}) {
  const { segment, lesson } = ctx;
  const rec = useRecorder();
  const gemini = useGeminiReady();
  const [view, setView] = useStored<ViewPrefs>(VIEW_KEY, DEFAULT_VIEW);
  const [loop, setLoop] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [coach, setCoach] = useState<CoachFeedback | null>(null);
  const [coachState, setCoachState] = useState<"idle" | "loading" | string>("idle");
  const [lookup, setLookup] = useState<LookupTarget | null>(null);
  const [saved, setSaved] = useState(false);

  const toggleView = (k: keyof ViewPrefs) => setView({ ...view, [k]: !view[k] });

  const onMic = useCallback(async () => {
    ctx.ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    ctx.pause();
    setAttempt(null);
    setCoach(null);
    setCoachState("idle");
    const r = await rec.start();
    if (!r.blob && !r.transcript) return;
    const { results, accuracy } = scoreSentence(segment.text, r.transcript);
    setAttempt({ transcript: r.transcript, results, accuracy, blob: r.blob });
    if (r.transcript)
      for (const i of segment.indices)
        void saveScore(lesson.id, "shadowing", i, accuracy).then(({ previous }) => awardScore("shadowing", previous, accuracy, false, lesson.id));
    ctx.ping();
  }, [ctx, rec, segment, lesson.id]);

  // keyboard: R = record
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        void onMic();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onMic]);

  const compare = async () => {
    if (!attempt?.blob) return;
    ctx.ping();
    await ctx.playSegment();
    await playBlob(attempt.blob);
  };

  const askCoach = async () => {
    if (!attempt) return;
    ctx.ping();
    setCoachState("loading");
    try {
      let audio: string | undefined;
      if (attempt.blob) {
        try {
          audio = await blobToWavBase64(attempt.blob);
        } catch {
          audio = undefined;
        }
      }
      const fb = await postJson<CoachFeedback>("/api/coach", { reference: segment.text, recognized: attempt.transcript, audio });
      setCoach(fb);
      setCoachState("idle");
    } catch (e) {
      setCoachState((e as Error).message);
    }
  };

  const saveSentence = async () => {
    await addVocab({
      text: segment.text,
      kind: "sentence",
      meaning: segment.vi,
      sourceTitle: lesson.title,
      lessonId: lesson.id,
      start: segment.start,
      end: segment.end,
    });
    setSaved(true);
  };

  const wordCount = segment.text.split(/\s+/).length;
  const good = attempt && attempt.accuracy >= 85;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="chip">
          #{segment.indices[0] + 1}
          {segment.indices.length > 1 && `–${segment.indices[segment.indices.length - 1] + 1}`} · {wordCount} từ
        </span>
        <button className="chip hover:border-brand hover:text-brand disabled:opacity-40" disabled={!canMerge || merge >= 2} onClick={() => onMerge(merge + 1)}>
          <Combine size={12} /> Ghép câu kế tiếp ({merge}/2)
        </button>
        {merge > 0 && (
          <button className="chip hover:border-brand hover:text-brand" onClick={() => onMerge(0)}>
            <Ungroup size={12} /> Bỏ ghép
          </button>
        )}
        <button className="chip ml-auto hover:border-brand hover:text-brand" onClick={saveSentence} disabled={saved}>
          {saved ? <BookmarkCheck size={12} /> : <BookmarkPlus size={12} />} {saved ? "Đã lưu câu" : "Lưu câu"}
        </button>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          {(
            [
              ["text", "Câu mẫu"],
              ["ipa", "IPA"],
              ["vi", "Dịch nghĩa"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={`chip ${view[k] ? "chip-on" : ""}`} onClick={() => toggleView(k)}>
              {label}
            </button>
          ))}
        </div>
        <SentenceText
          text={segment.text}
          ipa={segment.ipa}
          showText={view.text}
          showIpa={view.ipa && view.text}
          results={attempt?.results}
          onWord={(word, ipa, rect) =>
            setLookup({ word, ipa, rect, sentence: segment.text, sentenceVi: segment.vi, lessonId: lesson.id, sourceTitle: lesson.title })
          }
        />
        {view.vi && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{segment.vi ?? "Chưa có bản dịch. Bấm “Dịch cả bài” trên thanh tiêu đề (cần Gemini key)."}</p>
        )}
        {view.text && <p className="mt-3 text-xs text-muted/70">Bấm vào một từ để tra nghĩa.</p>}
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
        onRate={(r) => {
          ctx.ping();
          ctx.setRate(r);
        }}
      />

      <button
        onClick={onMic}
        className={`card flex items-center justify-center gap-4 p-5 transition-colors ${
          rec.recording ? "border-bad/60 bg-bad/10" : "hover:border-brand/60"
        }`}
      >
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-full ${rec.recording ? "animate-pulse bg-bad text-white" : "bg-brand/20 text-brand"}`}
        >
          {rec.recording ? <Square size={22} /> : <Mic size={24} />}
        </span>
        <span className="text-left">
          <span className="block font-semibold">{rec.recording ? "Đang nghe… bấm để dừng" : attempt ? "Nói lại" : "Bấm để nói (phím R)"}</span>
          <span className="block text-xs text-muted">
            {rec.recording ? `${rec.elapsed}s / ${MAX_RECORD_SECONDS}s · tự dừng khi bạn ngừng nói` : "Nghe câu mẫu rồi lặp lại thật giống"}
          </span>
        </span>
      </button>

      {rec.recording && rec.interim && <p className="text-center text-sm italic text-muted">“{rec.interim}”</p>}
      {rec.error && <p className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{rec.error}</p>}
      {!rec.supported.speech && (
        <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          Trình duyệt này không có nhận dạng giọng nói nên không chấm từng từ được. Hãy dùng Chrome hoặc Edge. Bạn vẫn ghi âm, nghe lại và dùng AI coach được.
        </p>
      )}

      {attempt && (
        <div className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-muted">Máy nghe được</div>
              <p className="italic">{attempt.transcript ? `“${attempt.transcript}”` : "(không nhận dạng được lời nói)"}</p>
            </div>
            <div className={`shrink-0 text-3xl font-bold ${good ? "text-good" : attempt.accuracy >= 60 ? "text-warn" : "text-bad"}`}>
              {attempt.accuracy}%
            </div>
          </div>
          <WordChips results={attempt.results} />
          <div className="flex flex-wrap gap-2">
            {attempt.blob && (
              <>
                <button className="btn-ghost" onClick={() => attempt.blob && playBlob(attempt.blob)}>
                  <Volume2 size={16} /> Nghe giọng tôi
                </button>
                <button className="btn-ghost" onClick={compare}>
                  <Headphones size={16} /> So sánh: gốc → tôi
                </button>
              </>
            )}
            <button className="btn-ghost" onClick={askCoach} disabled={coachState === "loading" || gemini === false} title={gemini === false ? NO_GEMINI_HINT : ""}>
              {coachState === "loading" ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} AI coach nhận xét
            </button>
            <button className={good ? "btn-primary ml-auto" : "btn-ghost ml-auto"} onClick={ctx.next}>
              Câu tiếp →
            </button>
          </div>
          {gemini === false && <p className="text-xs text-muted">{NO_GEMINI_HINT}</p>}
          {coachState !== "idle" && coachState !== "loading" && <p className="text-sm text-bad">{coachState}</p>}
          {coach && (
            <div className="space-y-3 rounded-xl border border-brand/30 bg-brand/5 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-brand">AI coach · {coach.score}/100</span>
                <span className="text-xs text-muted">AI nghe được: “{coach.heard}”</span>
              </div>
              <p>{coach.summary_vi}</p>
              {coach.tips.length > 0 && (
                <ul className="space-y-2">
                  {coach.tips.map((t, i) => (
                    <li key={i} className="rounded-lg bg-panel-2 p-2.5">
                      <span className="font-semibold text-warn">{t.word}</span> — {t.issue_vi}
                      <br />
                      <span className="text-muted">Cách sửa: {t.fix_vi}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-muted">Ngữ điệu: {coach.intonation_vi}</p>
            </div>
          )}
        </div>
      )}

      {lookup && <WordLookup target={lookup} onClose={() => setLookup(null)} />}
    </div>
  );
}
