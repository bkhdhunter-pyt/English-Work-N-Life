"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Loader2, Mic, Plus, RotateCcw, Search, Square, Volume2 } from "lucide-react";
import { ApiError, NO_AI_HINT, useAiReady } from "@/lib/api";
import { db, saveSense, vocabKey } from "@/lib/db";
import { normalizeQuery, type DictEntry, type DictSense } from "@/lib/dictionary";
import { fetchImageBlob, findImage, lookupWord, pushRecent, recentLookups } from "@/lib/dictionary-client";
import type { ImageHit } from "@/lib/images";
import { speak } from "@/lib/speech";
import { useRecorder } from "@/hooks/useRecorder";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import Reveal from "@/components/motion/Reveal";

const MAX_IMAGES = 2;

/** What a sense saves as: for a Vietnamese lookup each sense is its own English word ("compressor: máy nén"). */
function target(entry: DictEntry, s: DictSense): { text: string; sense: DictSense } {
  const m = entry.from_vi ? s.meaning_vi.match(/^([^:]{1,40}):\s*(.+)$/) : null;
  return m ? { text: m[1].trim(), sense: { ...s, meaning_vi: m[2].trim() } } : { text: entry.headword, sense: s };
}

const sameMeaning = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function DictionaryView({ initialQuery }: { initialQuery: string }) {
  const ping = usePracticeTimer("vocab");
  const aiReady = useAiReady();
  const rec = useRecorder({ autoStop: true, maxSeconds: 8, silenceMs: 1200 });

  const [input, setInput] = useState(initialQuery);
  const [entry, setEntry] = useState<DictEntry | null>(null);
  const [loading, setLoading] = useState(Boolean(initialQuery));
  const [error, setError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState(initialQuery);
  const [recent, setRecent] = useState<string[]>([]);
  const [images, setImages] = useState<Record<number, ImageHit>>({});
  const [saving, setSaving] = useState<number | null>(null);

  const finish = (q: string, p: Promise<DictEntry>) =>
    p
      .then((e) => {
        setEntry(e);
        setError(null);
        if (!e.not_found) void pushRecent(q).then(setRecent);
      })
      .catch((err: unknown) => {
        setEntry(null);
        setError(err instanceof ApiError ? err.message : "Tra từ không thành công. Thử lại sau.");
      })
      .finally(() => setLoading(false));

  // First lookup from ?q=, and the recent list.
  useEffect(() => {
    void recentLookups().then(setRecent);
    if (initialQuery) void finish(initialQuery, lookupWord(initialQuery));
  }, [initialQuery]);

  // Pictures for the first senses that describe something concrete.
  useEffect(() => {
    if (!entry || entry.not_found) return;
    const wanted = entry.senses
      .map((s, i) => ({ i, q: s.image_query }))
      .filter((x): x is { i: number; q: string } => Boolean(x.q))
      .slice(0, MAX_IMAGES);
    let alive = true;
    void Promise.all(wanted.map(async ({ i, q }) => [i, await findImage(q)] as const)).then((pairs) => {
      if (!alive) return;
      const next: Record<number, ImageHit> = {};
      for (const [i, hit] of pairs) if (hit) next[i] = hit;
      setImages(next);
    });
    return () => {
      alive = false;
    };
  }, [entry]);

  const targets = entry && !entry.not_found ? entry.senses.map((s) => target(entry, s)) : [];
  const keys = [...new Set(targets.map((t) => vocabKey(t.text)))];
  const saved = useLiveQuery(() => (keys.length ? db.vocab.where("key").anyOf(keys).toArray() : []), [keys.join("|")]);
  const cardFor = (text: string) => saved?.find((c) => c.key === vocabKey(text));
  const isSaved = (t: { text: string; sense: DictSense }) => Boolean(cardFor(t.text)?.senses?.some((s) => sameMeaning(s.meaning_vi, t.sense.meaning_vi)));

  const search = (raw: string) => {
    const q = raw.trim().replace(/\s+/g, " ").slice(0, 60);
    ping();
    if (!normalizeQuery(q)) return;
    setInput(q);
    setLastQuery(q);
    setLoading(true);
    setError(null);
    setImages({});
    window.history.replaceState(null, "", `/dictionary?q=${encodeURIComponent(q)}`);
    void finish(q, lookupWord(q));
  };

  const onMic = async () => {
    ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    const r = await rec.start();
    const said = r.transcript.trim().replace(/[.?!,]+$/, "");
    if (said) search(said);
    else if (!rec.error) setError("Chưa nghe rõ. Bấm micro và nói lại, hoặc gõ từ cần tra.");
  };

  const save = async (i: number) => {
    if (!entry) return;
    ping();
    setSaving(i);
    const t = targets[i];
    const hit = images[i];
    const blob = hit ? await fetchImageBlob(hit) : null;
    try {
      await saveSense({ text: t.text, ipa: t.text === entry.headword ? entry.ipa : null, sense: t.sense, image: hit && blob ? { hit, blob } : null });
    } finally {
      setSaving(null);
    }
  };

  const busy = loading || rec.transcribing;

  return (
    <Reveal className="mx-auto max-w-4xl space-y-6 p-6 pt-16 md:pt-8">
      <header>
        <h1 className="page-title">Tra từ</h1>
        <p className="mt-1 text-muted">Gõ hoặc nói một từ, cụm từ (tiếng Anh hoặc tiếng Việt). Lưu nghĩa cần nhớ vào Sổ từ vựng để ôn.</p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(input);
        }}
      >
        <input
          className="input text-base"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="compressor, hand over, máy nén…"
          maxLength={60}
          autoFocus
          autoComplete="off"
          aria-label="Từ cần tra"
        />
        {rec.supported.media && (
          <button
            type="button"
            className={`btn-icon h-auto w-11 ${rec.recording ? "border-bad text-bad" : ""}`}
            onClick={onMic}
            disabled={rec.transcribing}
            aria-label={rec.recording ? "Dừng ghi âm" : "Nói từ cần tra"}
            title={rec.recording ? "Dừng" : "Nói từ cần tra"}
          >
            {rec.recording ? <Square size={16} /> : rec.transcribing ? <Loader2 size={16} className="animate-spin" /> : <Mic size={18} />}
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={busy || !input.trim()}>
          <Search size={16} /> Tra
        </button>
      </form>
      {rec.recording && <p className="-mt-4 text-sm text-brand">Đang nghe… {rec.interim}</p>}
      {rec.error && <p className="-mt-4 text-sm text-bad">{rec.error}</p>}
      {aiReady === false && <p className="text-sm text-warn">{NO_AI_HINT}</p>}

      {loading && (
        <div className="card flex items-center gap-3 p-6 text-muted">
          <Loader2 size={18} className="animate-spin text-brand" /> Đang tra “{lastQuery}”…
        </div>
      )}

      {!loading && error && (
        <div className="card space-y-3 border-bad/50 p-5">
          <p className="text-bad">{error}</p>
          <button className="btn-ghost" onClick={() => search(lastQuery)}>
            <RotateCcw size={16} /> Thử lại
          </button>
        </div>
      )}

      {!loading && !error && entry?.not_found && (
        <div className="card space-y-3 p-5">
          <p>Không tìm thấy “{entry.query}”.{entry.suggestions?.length ? " Có phải bạn muốn:" : " Kiểm tra lại chính tả nhé."}</p>
          <div className="flex flex-wrap gap-2">
            {entry.suggestions?.map((s) => (
              <button key={s} className="chip hover:border-brand hover:text-brand" onClick={() => search(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {!loading && !error && entry && !entry.not_found && (
        <article className="card space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold">{entry.headword}</h2>
            {entry.ipa && <span className="ipa text-muted">/{entry.ipa}/</span>}
            <button className="btn-icon" onClick={() => speak(entry.headword)} aria-label="Nghe từ">
              <Volume2 size={16} />
            </button>
            {cardFor(entry.headword) && (
              <Link href="/vocab" className="chip chip-on">
                Có trong Sổ từ vựng
              </Link>
            )}
          </div>
          {entry.from_vi && <p className="-mt-3 text-sm text-muted">Tra từ tiếng Việt → tiếng Anh: “{entry.query}”</p>}
          {!entry.from_vi && normalizeQuery(entry.headword) !== normalizeQuery(entry.query) && (
            <p className="-mt-3 text-sm text-muted">Kết quả cho “{entry.headword}” (bạn nhập “{entry.query}”).</p>
          )}

          <ol className="space-y-4">
            {entry.senses.map((s, i) => {
              const t = targets[i];
              const done = isSaved(t);
              const img = images[i];
              return (
                <li key={i} className="grid gap-4 border-t border-line pt-4 first:border-t-0 first:pt-0 sm:grid-cols-[1fr_auto]">
                  <div className="min-w-0 space-y-1.5">
                    <p>
                      <span className="mr-2 font-semibold text-brand">{i + 1}.</span>
                      {s.pos && <span className="mr-2 text-sm text-muted">({s.pos})</span>}
                      <span className="font-medium">{s.meaning_vi}</span>
                    </p>
                    <p className="flex items-start gap-2 text-text/90">
                      <span className="italic">{s.example}</span>
                      <button className="shrink-0 text-muted hover:text-brand" onClick={() => speak(s.example)} aria-label="Nghe câu ví dụ">
                        <Volume2 size={15} />
                      </button>
                    </p>
                    {s.example_vi && <p className="text-sm text-muted">→ {s.example_vi}</p>}
                    <div className="pt-1">
                      {done ? (
                        <span className="chip chip-on">
                          <Check size={13} /> Đã lưu
                        </span>
                      ) : (
                        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => save(i)} disabled={saving !== null}>
                          {saving === i ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Lưu
                          {t.text !== entry.headword ? ` “${t.text}”` : ""}
                        </button>
                      )}
                    </div>
                  </div>
                  {img && (
                    <figure className="w-full sm:w-48">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.thumb}
                        alt={s.image_query ?? entry.headword}
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-xl border border-line object-cover"
                        onError={() =>
                          setImages((m) => {
                            const next = { ...m };
                            delete next[i];
                            return next;
                          })
                        }
                      />
                      <figcaption className="mt-1 truncate text-[10px] text-muted">
                        <a href={img.landing} target="_blank" rel="noreferrer" className="hover:text-brand">
                          {img.credit}
                        </a>
                      </figcaption>
                    </figure>
                  )}
                </li>
              );
            })}
          </ol>
        </article>
      )}

      {recent.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm text-muted">Đã tra gần đây</h3>
          <div className="flex flex-wrap gap-2">
            {recent.map((w) => (
              <button key={w} className="chip hover:border-brand hover:text-brand" onClick={() => search(w)}>
                {w}
              </button>
            ))}
          </div>
        </section>
      )}
    </Reveal>
  );
}
