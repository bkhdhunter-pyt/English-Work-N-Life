"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BookmarkCheck, BookmarkPlus, ExternalLink, Loader2, Volume2, X } from "lucide-react";
import { addVocab, cached } from "@/lib/db";
import { postJson, useGeminiReady } from "@/lib/api";
import { speak } from "@/lib/speech";
import type { Definition } from "@/app/api/define/route";

export interface LookupTarget {
  word: string;
  ipa?: string | null;
  sentence: string;
  sentenceVi?: string;
  lessonId?: string;
  sourceTitle?: string;
  /** Anchor rectangle (viewport coordinates) of the clicked word. */
  rect: DOMRect;
}

const clean = (w: string) => w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "").replace(/’/g, "'");

export default function WordLookup({ target, onClose }: { target: LookupTarget; onClose: () => void }) {
  const word = clean(target.word);
  const gemini = useGeminiReady();
  const reqKey = `define:${word.toLowerCase()}|${target.sentence}`;
  const [result, setResult] = useState<{ key: string; def?: Definition; err?: string } | null>(null);
  const def = result?.key === reqKey ? (result.def ?? null) : null;
  const err = result?.key === reqKey ? (result.err ?? null) : null;
  const [saved, setSaved] = useState<"no" | "yes" | "dup">("no");
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useEffect(() => {
    if (gemini !== true) return;
    let alive = true;
    cached(reqKey, () => postJson<Definition>("/api/define", { word, sentence: target.sentence }))
      .then((d) => alive && setResult({ key: reqKey, def: d }))
      .catch((e) => alive && setResult({ key: reqKey, err: e.message }));
    return () => {
      alive = false;
    };
  }, [reqKey, word, target.sentence, gemini]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    let left = target.rect.left + target.rect.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    let top = target.rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, target.rect.top - h - 8);
    setPos({ left, top });
  }, [target.rect, def, err]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async () => {
    const ok = await addVocab({
      text: def?.lemma && def.lemma.toLowerCase() !== word.toLowerCase() ? def.lemma : word,
      kind: "word",
      meaning: def ? `${def.pos ? `(${def.pos}) ` : ""}${def.meaning_vi}` : undefined,
      ipa: def?.ipa ?? target.ipa ?? undefined,
      example: target.sentence,
      exampleVi: target.sentenceVi,
      sourceTitle: target.sourceTitle,
      lessonId: target.lessonId,
    });
    setSaved(ok ? "yes" : "dup");
  };

  return (
    <>
      <div className="fixed inset-0 z-50" onClick={onClose} />
      <div
        ref={boxRef}
        style={{ left: pos.left, top: pos.top }}
        className="card fixed z-50 w-80 p-4 shadow-2xl shadow-black/60"
        role="dialog"
        aria-label={`Tra từ ${word}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-lg font-semibold">{def?.lemma && def.lemma.toLowerCase() !== word.toLowerCase() ? `${word} → ${def.lemma}` : word}</div>
            <div className="ipa text-sm text-muted">
              {(def?.ipa ?? target.ipa) ? `/${def?.ipa ?? target.ipa}/` : ""} {def?.pos && <span className="ml-1 italic">{def.pos}</span>}
            </div>
          </div>
          <div className="flex gap-1">
            <button className="btn-icon" onClick={() => speak(word)} aria-label="Nghe phát âm">
              <Volume2 size={16} />
            </button>
            <button className="btn-icon" onClick={onClose} aria-label="Đóng">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="mt-3 text-sm">
          {gemini === false && <p className="text-muted">Chưa có Gemini key nên chưa giải nghĩa được. Bạn vẫn lưu được từ này.</p>}
          {gemini && !def && !err && (
            <p className="flex items-center gap-2 text-muted">
              <Loader2 size={14} className="animate-spin" /> Đang tra nghĩa theo ngữ cảnh…
            </p>
          )}
          {err && <p className="text-bad">{err}</p>}
          {def && (
            <div className="space-y-2">
              <p className="text-base font-medium text-brand">{def.meaning_vi}</p>
              <p className="text-muted">{def.explanation_vi}</p>
              <p className="rounded-lg bg-panel-2 p-2">
                <span className="text-text">{def.example}</span>
                <br />
                <span className="text-muted">{def.example_vi}</span>
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between">
          <a
            className="flex items-center gap-1 text-xs text-muted hover:text-brand"
            href={`https://dictionary.cambridge.org/dictionary/english-vietnamese/${encodeURIComponent(word.toLowerCase())}`}
            target="_blank"
            rel="noreferrer"
          >
            Cambridge <ExternalLink size={12} />
          </a>
          <button className="btn-primary" onClick={save} disabled={saved !== "no"}>
            {saved === "no" ? <BookmarkPlus size={16} /> : <BookmarkCheck size={16} />}
            {saved === "no" ? "Lưu từ" : saved === "yes" ? "Đã lưu" : "Đã có trong sổ"}
          </button>
        </div>
      </div>
    </>
  );
}
