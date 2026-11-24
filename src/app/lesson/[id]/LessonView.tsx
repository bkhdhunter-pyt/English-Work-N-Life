"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Keyboard, Languages, Loader2, Mic, Minimize2, Maximize2, PlayCircle } from "lucide-react";
import { db, saveCurrent, type PracticeMode } from "@/lib/db";
import { useYouTube } from "@/hooks/useYouTube";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import { useStored } from "@/hooks/useStored";
import { postJson, useGeminiReady } from "@/lib/api";
import type { TranslateResult } from "@/lib/lesson-ai";
import SentenceList from "@/components/lesson/SentenceList";
import ShadowingPanel from "@/components/lesson/ShadowingPanel";
import DictationPanel from "@/components/lesson/DictationPanel";
import { makeSegment, type PracticeContext } from "@/components/lesson/types";

const MODE_KEY = "ewl-mode";
const AUTOPLAY_KEY = "ewl-autoplay";

export default function LessonView({ id }: { id: string }) {
  const lesson = useLiveQuery(async () => (await db.lessons.get(id)) ?? null, [id]);
  const [mode, setModeStored] = useStored<PracticeMode>(MODE_KEY, "shadowing");
  const progress = useLiveQuery(() => db.progress.get([id, mode]), [id, mode]);
  // null = not chosen yet in this mode → resume from saved progress
  const [picked, setPicked] = useState<number | null>(null);
  const [merge, setMerge] = useState(0);
  const [rate, setRateState] = useState(1);
  const [small, setSmall] = useState(false);
  const [autoplay, setAutoplay] = useStored<boolean>(AUTOPLAY_KEY, true);
  const [showList, setShowList] = useState<boolean | null>(null);
  const yt = useYouTube(lesson?.videoId);
  const { hostRef, ready: ytReady, playing: ytPlaying, playSegment: ytPlay, pause: ytPause, setRate: ytSetRate } = yt;
  const ping = usePracticeTimer(mode);
  const gemini = useGeminiReady();
  const [trState, setTrState] = useState<"idle" | "running" | string>("idle");

  const translateLesson = async () => {
    if (!lesson) return;
    setTrState("running");
    try {
      const missing = lesson.sentences.filter((s) => !s.vi).map((s) => ({ index: s.index, text: s.text }));
      const res = await postJson<TranslateResult>("/api/translate", { title: lesson.title, sentences: missing });
      const vi = new Map(res.items.map((x) => [x.index, x.vi]));
      await db.lessons.update(lesson.id, { sentences: lesson.sentences.map((s) => (vi.has(s.index) ? { ...s, vi: vi.get(s.index) } : s)) });
      setTrState(res.failed > 0 ? `Còn ${res.failed} câu chưa dịch được, bấm "Dịch cả bài" lần nữa để dịch tiếp.` : "idle");
    } catch (e) {
      setTrState((e as Error).message);
    }
  };

  const current = lesson ? Math.max(0, Math.min(picked ?? progress?.current ?? 0, lesson.sentences.length - 1)) : 0;

  useEffect(() => {
    if (ytReady) ytSetRate(rate);
  }, [ytReady, rate, ytSetRate]);

  const segment = useMemo(() => (lesson ? makeSegment(lesson.sentences, current, merge) : null), [lesson, current, merge]);

  const goTo = useCallback(
    (index: number) => {
      if (!lesson) return;
      const i = Math.max(0, Math.min(lesson.sentences.length - 1, index));
      setMerge(0);
      setPicked(i);
      void saveCurrent(lesson.id, mode, i);
      ping();
      if (autoplay && ytReady) {
        const s = lesson.sentences[i];
        void ytPlay(s.start, s.end);
      }
    },
    [lesson, mode, autoplay, ytReady, ytPlay, ping],
  );

  const ctx: PracticeContext | null = useMemo(() => {
    if (!lesson || !segment) return null;
    return {
      lesson,
      segment,
      rate,
      setRate: (r: number) => {
        setRateState(r);
        ytSetRate(r);
      },
      playSegment: (opts) => ytPlay(segment.start, segment.end, opts),
      pause: ytPause,
      playing: ytPlaying,
      next: () => goTo(segment.indices[segment.indices.length - 1] + 1),
      prev: () => goTo(segment.indices[0] - 1),
      ping,
    };
  }, [lesson, segment, rate, ytSetRate, ytPlay, ytPause, ytPlaying, goTo, ping]);

  // Global keys: Space play/pause, arrows navigate.
  useEffect(() => {
    if (!ctx) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        ctx.ping();
        if (ctx.playing) ctx.pause();
        else void ctx.playSegment();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        ctx.next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        ctx.prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctx]);

  const setMode = (m: PracticeMode) => {
    ytPause();
    setModeStored(m);
    setPicked(null);
    setMerge(0);
  };

  if (lesson === undefined) return <div className="p-8 text-muted">Đang tải bài học…</div>;
  if (lesson === null)
    return (
      <div className="p-8">
        <p className="mb-4">Không tìm thấy bài học này trong trình duyệt.</p>
        <Link href="/library" className="btn-primary">
          Về thư viện
        </Link>
      </div>
    );

  const listVisible = showList ?? mode === "shadowing";
  const scores = progress?.scores ?? {};

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-panel px-4 py-3 pl-14 md:pl-4">
        <Link href="/library" className="btn-icon" aria-label="Về thư viện">
          <ArrowLeft size={16} />
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-semibold" title={lesson.title}>
          {lesson.title}
        </h1>
        <div className="flex overflow-hidden rounded-xl border border-line">
          {(
            [
              ["shadowing", "Shadowing", Mic],
              ["dictation", "Dictation", Keyboard],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm ${mode === m ? "bg-brand/20 font-semibold text-brand" : "text-muted hover:text-text"}`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        {gemini && lesson.sentences.some((s) => !s.vi) && (
          <button className="chip hover:border-brand hover:text-brand" onClick={translateLesson} disabled={trState === "running"} title="Dịch các câu chưa có bản dịch bằng Gemini">
            {trState === "running" ? <Loader2 size={12} className="animate-spin" /> : <Languages size={12} />} Dịch cả bài (
            {lesson.sentences.filter((s) => !s.vi).length} câu)
          </button>
        )}
        <button
          className={`chip ${autoplay ? "chip-on" : ""}`}
          onClick={() => setAutoplay(!autoplay)}
          title="Tự phát câu mới khi chuyển câu"
        >
          <PlayCircle size={12} /> Tự phát
        </button>
        <button className="btn-icon" onClick={() => setSmall(!small)} title={small ? "Phóng to video" : "Thu nhỏ video"}>
          {small ? <Maximize2 size={16} /> : <Minimize2 size={16} />}
        </button>
      </header>
      {trState !== "idle" && trState !== "running" && (
        <div className="flex items-center justify-between gap-3 border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm text-warn">
          {trState}
          <button className="text-xs underline" onClick={() => setTrState("idle")}>
            Đóng
          </button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:overflow-hidden">
        <section className="flex min-h-0 flex-col gap-3 border-line p-4 lg:border-r">
          {lesson.videoId ? (
            <div className={`mx-auto w-full overflow-hidden rounded-2xl bg-black ${small ? "max-w-xs" : ""}`}>
              <div ref={hostRef} className="aspect-video w-full [&_iframe]:h-full [&_iframe]:w-full" />
            </div>
          ) : (
            <div className="card p-4 text-sm text-muted">Bài này không gắn video YouTube nên không phát được âm thanh.</div>
          )}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">
              {lesson.sentences.length} câu · {lesson.source === "asr" ? "phụ đề tự động" : lesson.source === "pasted" ? "phụ đề tự dán" : "phụ đề chuẩn"}
            </span>
          </div>
          <SentenceList
            sentences={lesson.sentences}
            activeIndices={segment?.indices ?? []}
            scores={scores}
            showText={listVisible}
            onShowText={setShowList}
            onSelect={goTo}
          />
        </section>

        <section className="min-h-0 overflow-y-auto p-4 md:p-6">
          {ctx &&
            (mode === "shadowing" ? (
              <ShadowingPanel
                key={ctx.segment.indices.join(",")}
                ctx={ctx}
                merge={merge}
                canMerge={(segment?.indices[segment.indices.length - 1] ?? 0) < lesson.sentences.length - 1}
                onMerge={setMerge}
              />
            ) : (
              <DictationPanel key={ctx.segment.indices.join(",")} ctx={ctx} />
            ))}
          {!ytReady && lesson.videoId && <p className="mt-4 text-center text-xs text-muted">Đang tải trình phát YouTube…</p>}
        </section>
      </div>
    </div>
  );
}
