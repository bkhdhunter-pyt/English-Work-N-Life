"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Play, Shuffle, Sparkles, Volume2 } from "lucide-react";
import { db } from "@/lib/db";
import { encodeWav } from "@/lib/audio";
import { QUOTES } from "@/lib/quotes";
import { dayKey } from "@/lib/stats";
import { loadVoicePrefs, speak } from "@/lib/speech";
import { stopAll } from "@/lib/tts";
import {
  MOTIVATION_ENABLED_KEY,
  MOTIVATION_LAST_KEY,
  MOTIVATION_OPEN_EVENT,
  MOTIVATION_RECENT_KEY,
  MOTIVATION_RECENT_MAX,
  pickDailyQuote,
  revealSchedule,
  shouldShowMotivation,
} from "@/lib/motivation";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(useGSAP);

/** Slightly slower than the learner's usual voice speed, for a warmer read. */
const READ_RATE_FACTOR = 0.9;
/** Opacity of a word not yet read. */
const DIM = 0.18;

/** Can audio start without a click? Plays 0.1 s of silence; browsers refuse before the first interaction unless the site is trusted. */
async function canAutoplay(): Promise<boolean> {
  try {
    const url = URL.createObjectURL(new Blob([encodeWav(new Float32Array(1600))], { type: "audio/wav" }));
    const a = new Audio(url);
    a.volume = 0;
    await a.play();
    a.pause();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

type Phase = "need-tap" | "reading" | "done";

/** The daily motivational quote: shown at the first app open of the day, read aloud, words appearing with the voice. */
export default function MotivationPopup() {
  const path = usePathname();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("need-tap");
  const root = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const run = useRef(0);
  const startBtn = useRef<HTMLButtonElement>(null);

  const quote = index === null ? null : QUOTES[index];
  const words = quote ? quote.text.split(/\s+/).filter(Boolean) : [];

  // First open of the day (once per device).
  useEffect(() => {
    const path0 = path;
    const t = window.setTimeout(() => {
      void (async () => {
        const [enabled, last, recent] = await Promise.all([
          db.cache.get(MOTIVATION_ENABLED_KEY),
          db.cache.get(MOTIVATION_LAST_KEY),
          db.cache.get(MOTIVATION_RECENT_KEY),
        ]);
        const today = dayKey();
        const show = shouldShowMotivation({
          enabled: enabled?.value !== false,
          lastDate: typeof last?.value === "string" ? last.value : null,
          today,
          path: path0,
        });
        if (!show) return;
        const i = pickDailyQuote(today, recent?.value, QUOTES.length);
        const list = Array.isArray(recent?.value) ? (recent.value as unknown[]).filter((n) => n !== i) : [];
        await db.cache.bulkPut([
          { key: MOTIVATION_LAST_KEY, value: today, at: Date.now() },
          { key: MOTIVATION_RECENT_KEY, value: [...list, i].slice(-MOTIVATION_RECENT_MAX), at: Date.now() },
        ]);
        setPhase((await canAutoplay()) ? "reading" : "need-tap");
        setIndex(i);
      })();
    }, 600);
    return () => window.clearTimeout(t);
    // Only on app start: later page changes must not re-check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Xem thử ngay" in Settings: open now, without touching the once-a-day record.
  useEffect(() => {
    const open = () => {
      setPhase("reading");
      setIndex(pickDailyQuote(`${dayKey()}:${Math.random()}`, [], QUOTES.length));
    };
    window.addEventListener(MOTIVATION_OPEN_EVENT, open);
    return () => window.removeEventListener(MOTIVATION_OPEN_EVENT, open);
  }, []);

  const { contextSafe } = useGSAP({ scope: root });

  /** Read the quote; words appear on a schedule that starts when the voice starts. */
  const read = (text: string) => contextSafe(() => readNow(text))();
  const readNow = (text: string) => {
    const mine = ++run.current;
    tl.current?.kill();
    const el = root.current;
    if (!el) return;
    const wordEls = gsap.utils.toArray<HTMLElement>("[data-word]", el);
    const author = el.querySelector<HTMLElement>("[data-author]");
    const showAll = () => {
      gsap.to(wordEls, { autoAlpha: 1, y: 0, duration: reduced ? 0 : 0.2, overwrite: true });
      if (author) gsap.to(author, { autoAlpha: 1, y: 0, duration: reduced ? 0 : 0.4, delay: reduced ? 0 : 0.15 });
    };
    if (reduced) showAll();
    else {
      // Words wait dimmed (readable while the voice loads), then light up as they are read.
      gsap.set(wordEls, { autoAlpha: DIM, y: 0 });
      if (author) gsap.set(author, { autoAlpha: 0, y: 6 });
    }
    const rate = loadVoicePrefs().rate * READ_RATE_FACTOR;
    const onStart = () => {
      if (mine !== run.current || reduced) return;
      const times = revealSchedule(text, rate);
      const t = gsap.timeline();
      wordEls.forEach((w, i) =>
        t.fromTo(w, { autoAlpha: DIM, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" }, (times[i] ?? 0) / 1000),
      );
      tl.current = t;
    };
    void speak(text, undefined, rate, contextSafe(onStart)).then(
      contextSafe(() => {
        if (mine !== run.current) return;
        tl.current?.kill();
        showAll();
        setPhase("done");
      }),
    );
  };

  // Entrance, then start reading (or wait for the tap when audio is blocked).
  useGSAP(
    () => {
      if (!quote || !root.current) return;
      const card = root.current.querySelector("[data-card]");
      if (!reduced) gsap.from(card, { scale: 0.94, y: 16, autoAlpha: 0, duration: 0.5, ease: "back.out(1.4)" });
      gsap.from(root.current, { autoAlpha: 0, duration: reduced ? 0 : 0.3 });
      startBtn.current?.focus();
      if (phase === "reading") read(quote.text);
      else {
        gsap.set(gsap.utils.toArray("[data-word]", root.current), { autoAlpha: DIM });
        gsap.set(gsap.utils.toArray("[data-author]", root.current), { autoAlpha: 0 });
      }
    },
    { scope: root, dependencies: [index] },
  );

  const close = useCallback(() => {
    run.current++;
    stopAll();
    tl.current?.kill();
    const el = root.current;
    if (!el || reduced) return setIndex(null);
    gsap.to(el, { autoAlpha: 0, duration: 0.25, onComplete: () => setIndex(null) });
  }, [reduced]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, close]);

  const another = () => {
    if (index === null) return;
    run.current++;
    stopAll();
    tl.current?.kill();
    setPhase("reading");
    setIndex((index + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length);
  };

  const listen = () => {
    if (!quote) return;
    setPhase("reading");
    read(quote.text);
  };

  if (!quote) return null;

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Câu nói hôm nay"
    >
      <div
        data-card
        className="card relative w-full max-w-xl overflow-hidden border-brand/30 p-7 shadow-[0_30px_80px_-20px_rgb(45_212_191/0.35)] md:p-10"
      >
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-brand/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-20 h-48 w-48 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative space-y-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            <Sparkles size={14} /> Câu nói hôm nay
          </div>

          <blockquote className="relative">
            <span aria-hidden className="absolute -left-2 -top-6 font-serif text-6xl leading-none text-brand/25">
              “
            </span>
            <p className="text-2xl font-semibold leading-snug md:text-3xl" aria-label={quote.text}>
              {words.map((w, i) => (
                <Fragment key={`${index}-${i}`}>
                  <span data-word aria-hidden className="inline-block will-change-transform">
                    {w}
                  </span>
                  {i < words.length - 1 ? " " : null}
                </Fragment>
              ))}
            </p>
            {quote.author && (
              <footer data-author className="mt-4 text-sm font-medium text-accent">
                — {quote.author}
              </footer>
            )}
          </blockquote>

          {phase === "need-tap" && (
            <button className="btn-primary w-full animate-[pulse_1.6s_ease-in-out_3] py-3 text-base" onClick={listen}>
              <Play size={18} /> Nghe
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button ref={startBtn} className="btn-primary" onClick={close}>
              Bắt đầu học
            </button>
            <button className="btn-ghost" onClick={another}>
              <Shuffle size={16} /> Câu khác
            </button>
            <button className="btn-icon ml-auto" onClick={listen} aria-label="Nghe lại" title="Nghe lại">
              <Volume2 size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
