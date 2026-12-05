"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, GraduationCap, Plus, Search, Trash2, Volume2, X } from "lucide-react";
import { addVocab, db, type VocabCard } from "@/lib/db";
import { speak } from "@/lib/speech";
import Flashcards from "@/components/Flashcards";
import Reveal from "@/components/motion/Reveal";

type Kind = "all" | VocabCard["kind"];
const KIND_LABEL: Record<VocabCard["kind"], string> = { word: "Từ", phrase: "Cụm từ", sentence: "Câu" };

function dueLabel(due: number): string {
  const days = Math.ceil((due - Date.now()) / 86_400_000);
  if (days <= 0) return "Cần ôn";
  return `Ôn sau ${days} ngày`;
}

function toCsv(cards: VocabCard[]): string {
  const esc = (s?: string) => `"${(s ?? "").replace(/"/g, '""')}"`;
  return ["text,kind,ipa,meaning,example,example_vi,source", ...cards.map((c) => [c.text, c.kind, c.ipa, c.meaning, c.example, c.exampleVi, c.sourceTitle].map(esc).join(","))].join("\n");
}

export default function VocabPage() {
  const cards = useLiveQuery(() => db.vocab.orderBy("createdAt").reverse().toArray(), []);
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const due = useMemo(() => (cards ?? []).filter((c) => c.due <= now).sort((a, b) => a.due - b.due), [cards, now]);
  const shown = (cards ?? []).filter(
    (c) => (kind === "all" || c.kind === kind) && (!q || (c.text + " " + (c.meaning ?? "")).toLowerCase().includes(q.toLowerCase())),
  );

  if (reviewing) return <Flashcards queue={due} onExit={() => setReviewing(false)} />;

  const exportCsv = () => {
    const blob = new Blob(["﻿" + toCsv(cards ?? [])], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tu-vung-english-work-life.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Reveal className="mx-auto max-w-5xl space-y-6 p-6 pt-16 md:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Sổ từ vựng</h1>
          <p className="mt-1 text-muted">Từ, cụm từ và câu bạn đã lưu. Ôn theo lịch lặp lại ngắt quãng để nhớ lâu.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setAdding(true)}>
            <Plus size={16} /> Thêm từ
          </button>
          <button className="btn-ghost" onClick={exportCsv} disabled={!cards?.length}>
            <Download size={16} /> CSV
          </button>
          <button className="btn-primary" onClick={() => setReviewing(true)} disabled={due.length === 0}>
            <GraduationCap size={16} /> Ôn tập ({due.length})
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "word", "phrase", "sentence"] as Kind[]).map((k) => (
          <button key={k} className={`chip ${kind === k ? "chip-on" : ""}`} onClick={() => setKind(k)}>
            {k === "all" ? `Tất cả (${cards?.length ?? 0})` : KIND_LABEL[k]}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-8" placeholder="Tìm…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {cards && cards.length === 0 && (
        <div className="card p-6 text-muted">
          Chưa có từ nào. Trong bài Shadowing, bấm vào một từ rồi chọn <b className="text-text">Lưu từ</b>, hoặc bấm <b className="text-text">Lưu câu</b>.
        </div>
      )}

      <div className="space-y-2">
        {shown.map((c) => (
          <div key={c.id} className="card flex items-start gap-4 p-4">
            <button className="btn-icon" onClick={() => speak(c.text)} aria-label="Nghe">
              <Volume2 size={16} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold">{c.text}</span>
                {c.ipa && <span className="ipa text-sm text-muted">/{c.ipa}/</span>}
                <span className="chip py-0 text-[10px]">{KIND_LABEL[c.kind]}</span>
              </div>
              {c.meaning && <div className="text-sm text-brand">{c.meaning}</div>}
              {c.example && c.kind !== "sentence" && <div className="mt-1 text-sm text-muted">“{c.example}”</div>}
              {c.sourceTitle && (
                <div className="mt-1 text-xs text-muted/80">
                  Nguồn:{" "}
                  {c.lessonId ? (
                    <Link className="hover:text-brand" href={`/lesson/${encodeURIComponent(c.lessonId)}`}>
                      {c.sourceTitle}
                    </Link>
                  ) : (
                    c.sourceTitle
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className={`text-xs ${c.due <= now ? "text-warn" : "text-muted"}`}>{dueLabel(c.due)}</span>
              <button
                className="text-muted hover:text-bad"
                onClick={() => c.id !== undefined && db.vocab.delete(c.id)}
                aria-label="Xoá"
                title="Xoá"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {adding && <AddWord onClose={() => setAdding(false)} />}
    </Reveal>
  );
}

function AddWord({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [meaning, setMeaning] = useState("");
  const [example, setExample] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await addVocab({ text: text.trim(), kind: text.trim().includes(" ") ? "phrase" : "word", meaning, example: example || undefined });
    if (!ok) setMsg("Từ này đã có trong sổ.");
    else onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form className="card w-full max-w-md space-y-3 p-6" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Thêm từ</h2>
          <button type="button" className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <input className="input" placeholder="Từ hoặc cụm từ tiếng Anh" value={text} onChange={(e) => setText(e.target.value)} required autoFocus />
        <input className="input" placeholder="Nghĩa tiếng Việt" value={meaning} onChange={(e) => setMeaning(e.target.value)} />
        <input className="input" placeholder="Câu ví dụ (tuỳ chọn)" value={example} onChange={(e) => setExample(e.target.value)} />
        {msg && <p className="text-sm text-warn">{msg}</p>}
        <div className="flex justify-end">
          <button className="btn-primary">Lưu</button>
        </div>
      </form>
    </div>
  );
}
