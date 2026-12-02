"use client";

import { useState } from "react";
import { BookmarkCheck, BookmarkPlus, Check, Loader2, Mic, RotateCcw, Square, Star, Volume2, Wrench } from "lucide-react";
import { useRecorder } from "@/hooks/useRecorder";
import { scoreSentence, type WordResult } from "@/lib/score";
import { speak, stopSpeaking } from "@/lib/speech";
import { addVocab } from "@/lib/db";
import WordChips from "@/components/lesson/WordChips";
import type { TurnFeedback, TutorMessage } from "@/lib/tutor/types";

/** Compact label under a learner bubble; click to open the panel. */
export function FeedbackChip({ msg, open, onToggle, onRetry }: { msg: TutorMessage; open: boolean; onToggle: () => void; onRetry: () => void }) {
  if (msg.feedbackState === "loading") {
    return (
      <span className="flex items-center gap-1 text-xs text-muted">
        <Loader2 size={12} className="animate-spin" /> Đang góp ý…
      </span>
    );
  }
  if (msg.feedbackState === "error" || !msg.feedback) {
    return (
      <button className="flex items-center gap-1 text-xs text-muted hover:text-brand" onClick={onRetry}>
        <RotateCcw size={12} /> Chưa có góp ý · Thử lại
      </button>
    );
  }
  const v = msg.feedback.verdict;
  const style = v === "great" ? "border-good/40 text-good" : v === "fix" ? "border-bad/40 text-bad" : "border-sun/40 text-sun";
  const label = v === "great" ? "Tốt" : v === "fix" ? "Cần sửa" : "Có cách hay hơn";
  const Icon = v === "great" ? Check : v === "fix" ? Wrench : Star;
  return (
    <button className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${style} ${open ? "bg-panel-2" : ""}`} onClick={onToggle}>
      <Icon size={12} /> {label}
      {msg.retryBest !== undefined && <span className="ml-1 text-muted">· nói lại {msg.retryBest}%</span>}
    </button>
  );
}

type TabKey = "correction" | "natural" | "concise" | "professional";
const TAB_LABEL: Record<TabKey, string> = { correction: "Sửa lỗi", natural: "Tự nhiên", concise: "Ngắn gọn", professional: "Chuyên nghiệp" };

function tabsOf(f: TurnFeedback): { key: TabKey; text: string; note?: string }[] {
  const out: { key: TabKey; text: string; note?: string }[] = [];
  if (f.correction) out.push({ key: "correction", text: f.correction.corrected, note: f.correction.explanation_vi });
  if (f.natural) out.push({ key: "natural", text: f.natural });
  if (f.concise) out.push({ key: "concise", text: f.concise });
  if (f.professional) out.push({ key: "professional", text: f.professional });
  return out;
}

const SCORE_LABEL: [keyof TurnFeedback["scores"], string][] = [
  ["grammar", "Ngữ pháp"],
  ["vocabulary", "Từ vựng"],
  ["clarity", "Rõ ý"],
  ["register", "Văn phong"],
];

/** The four feedback tabs with Listen / Say again / Save. */
export function FeedbackPanel({ msg, onRetryScored }: { msg: TutorMessage; onRetryScored: (accuracy: number) => void }) {
  const f = msg.feedback!;
  const tabs = tabsOf(f);
  const [active, setActive] = useState<TabKey | null>(tabs[0]?.key ?? null);
  const tab = tabs.find((t) => t.key === active) ?? tabs[0];

  return (
    <div className="mt-2 w-full max-w-[85%] space-y-3 rounded-xl border border-line bg-panel p-3 text-sm">
      {tabs.length === 0 ? (
        <p className="text-good">Câu này đã đúng và tự nhiên. Tuyệt!</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button key={t.key} className={`chip ${tab?.key === t.key ? "chip-on" : ""}`} onClick={() => setActive(t.key)}>
                {TAB_LABEL[t.key]}
              </button>
            ))}
          </div>
          {tab && <TabBody key={tab.key} text={tab.text} note={tab.note} onScored={onRetryScored} />}
        </>
      )}
      {f.tips_vi.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-muted">
          {f.tips_vi.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3 text-xs text-muted">
        {SCORE_LABEL.map(([k, label]) => (
          <span key={k} className="flex items-center gap-1">
            {label}
            <span className="flex gap-0.5">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={`h-1.5 w-3 rounded-full ${i < (f.scores?.[k] ?? 0) ? "bg-good" : "bg-panel-2"}`} />
              ))}
            </span>
          </span>
        ))}
      </div>
      {f.phrases.length > 0 && <PhraseList phrases={f.phrases} />}
    </div>
  );
}

function TabBody({ text, note, onScored }: { text: string; note?: string; onScored: (accuracy: number) => void }) {
  const rec = useRecorder({ autoStop: true, maxSeconds: 60, silenceMs: 2500 });
  const [result, setResult] = useState<{ accuracy: number; results: WordResult[]; heard: string } | null>(null);
  const [saved, setSaved] = useState(false);

  const retry = async () => {
    if (rec.recording) {
      rec.stop();
      return;
    }
    stopSpeaking();
    setResult(null);
    const r = await rec.start();
    if (!r.transcript) return;
    const s = scoreSentence(text, r.transcript);
    setResult({ ...s, heard: r.transcript });
    onScored(s.accuracy);
  };

  return (
    <div className="space-y-2">
      <p className="text-base">{text}</p>
      {note && <p className="text-muted">{note}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost py-1.5" onClick={() => speak(text)}>
          <Volume2 size={14} /> Nghe
        </button>
        <button className={`btn-ghost py-1.5 ${rec.recording ? "border-bad text-bad" : ""}`} onClick={retry}>
          {rec.recording ? <Square size={14} /> : <Mic size={14} />} {rec.recording ? `Dừng (${rec.elapsed}s)` : "Nói lại"}
        </button>
        <button
          className="btn-ghost py-1.5"
          disabled={saved}
          onClick={async () => {
            await addVocab({ text, kind: "sentence", meaning: note, sourceTitle: "E-Tutor" });
            setSaved(true);
          }}
        >
          {saved ? <BookmarkCheck size={14} /> : <BookmarkPlus size={14} />} {saved ? "Đã lưu" : "Lưu"}
        </button>
      </div>
      {rec.recording && rec.interim && <p className="text-xs italic text-muted">“{rec.interim}”</p>}
      {rec.error && <p className="text-xs text-bad">{rec.error}</p>}
      {result && (
        <div className="space-y-1.5 rounded-lg bg-panel-2 p-2">
          <div className="flex items-center justify-between text-xs">
            <span className="italic text-muted">“{result.heard}”</span>
            <span className={`font-bold ${result.accuracy >= 85 ? "text-good" : result.accuracy >= 60 ? "text-warn" : "text-bad"}`}>
              {result.accuracy}% {result.accuracy >= 85 && "· Đạt!"}
            </span>
          </div>
          <WordChips results={result.results} />
        </div>
      )}
    </div>
  );
}

export function PhraseList({ phrases }: { phrases: { en: string; vi: string }[] }) {
  const [saved, setSaved] = useState<Set<string>>(new Set());
  return (
    <ul className="space-y-1">
      {phrases.map((p) => (
        <li key={p.en} className="flex items-center justify-between gap-2 rounded-lg bg-panel-2 px-2.5 py-1.5">
          <span>
            {p.en} <span className="text-muted">— {p.vi}</span>
          </span>
          <button
            className="text-muted hover:text-brand disabled:text-good"
            disabled={saved.has(p.en)}
            title="Lưu vào từ vựng"
            onClick={async () => {
              await addVocab({ text: p.en, kind: "phrase", meaning: p.vi, sourceTitle: "E-Tutor" });
              setSaved(new Set(saved).add(p.en));
            }}
          >
            {saved.has(p.en) ? <BookmarkCheck size={14} /> : <BookmarkPlus size={14} />}
          </button>
        </li>
      ))}
    </ul>
  );
}
