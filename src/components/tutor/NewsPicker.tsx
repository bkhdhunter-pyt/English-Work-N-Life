"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, Newspaper, RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { postAi } from "@/lib/api";
import { dayKey } from "@/lib/stats";
import type { NewsDigest, NewsTopic } from "@/lib/tutor/types";

const TOPIC_VI: Record<string, string> = { ai: "AI", football: "Bóng đá", vietnam: "Việt Nam", world: "Thế giới", oilgas: "Dầu khí" };

/** Loads in flight, by cache key, so a double mount (or two quick opens) shares one AI call. */
const inflight = new Map<string, Promise<NewsDigest>>();

/** Today's news (cached per day, one AI call) or a pasted article; picking one starts the conversation. */
export default function NewsPicker({
  interests,
  name,
  onPick,
}: {
  interests: NewsTopic[] | undefined;
  name: string;
  onPick: (context: string, opener: string) => void;
}) {
  const key = `news:${dayKey()}`;
  const [digest, setDigest] = useState<NewsDigest | null>(null);
  const [state, setState] = useState<"loading" | "idle" | string>("loading");
  const [tab, setTab] = useState<"news" | "paste">("news");
  const [pasted, setPasted] = useState("");

  /** Cached digest for today, or a fresh one (one AI call) when asked or missing. */
  const fetchDigest = useCallback(
    (fresh: boolean): Promise<NewsDigest> => {
      const running = inflight.get(key);
      if (running) return running;
      const p = (async () => {
        if (!fresh) {
          const hit = await db.cache.get(key);
          if (hit) return hit.value as NewsDigest;
        }
        const d = await postAi<NewsDigest>("/api/tutor/news", { interests });
        await db.cache.put({ key, value: d, at: Date.now() });
        return d;
      })().finally(() => inflight.delete(key));
      inflight.set(key, p);
      return p;
    },
    [interests, key],
  );

  const show = useCallback((p: Promise<NewsDigest>) => {
    p.then(
      (d) => {
        setDigest(d);
        setState("idle");
      },
      (e: unknown) => {
        setState((e as Error).message);
        setTab("paste");
      },
    );
  }, []);

  const load = (fresh: boolean) => {
    setState("loading");
    show(fetchDigest(fresh));
  };

  useEffect(() => {
    show(fetchDigest(false));
  }, [fetchDigest, show]);

  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Newspaper size={18} className="text-sun" />
        <span className="font-semibold">Chọn một tin để nói</span>
        <button className={`chip ${tab === "news" ? "chip-on" : ""}`} onClick={() => setTab("news")}>
          Bản tin hôm nay
        </button>
        <button className={`chip ${tab === "paste" ? "chip-on" : ""}`} onClick={() => setTab("paste")}>
          Dán bài báo
        </button>
        {tab === "news" && (
          <button className="chip ml-auto hover:border-brand hover:text-brand" onClick={() => load(true)} disabled={state === "loading"} title="Tải lại bản tin (gọi AI thêm một lần)">
            <RefreshCw size={12} /> Làm mới
          </button>
        )}
      </div>

      {tab === "news" &&
        (state === "loading" ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Loader2 size={14} className="animate-spin" /> Đang tải tin và soạn bản tin…
          </p>
        ) : state !== "idle" ? (
          <p className="text-sm text-warn">{state}</p>
        ) : (
          <ul className="space-y-2">
            {digest?.items.map((n, i) => (
              <li key={i}>
                <button
                  className="w-full rounded-xl border border-line p-3 text-left text-sm transition-colors hover:border-brand/60"
                  onClick={() =>
                    onPick(
                      `News story he chose (${n.source}): ${n.headline}. ${n.summary}`,
                      `I read this one too: "${n.headline}". ${n.summary} What's your take on it, ${name}?`,
                    )
                  }
                >
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span className="chip py-0">{TOPIC_VI[n.topic] ?? n.topic}</span>
                    {n.source}
                    {n.link && (
                      <a className="ml-auto hover:text-brand" href={n.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  <div className="mt-1 font-medium">{n.headline}</div>
                  <div className="text-muted">{n.summary}</div>
                </button>
              </li>
            ))}
            {digest?.raw && <li className="text-xs text-muted">AI chưa soạn được bản tin nên đang hiện tin gốc.</li>}
          </ul>
        ))}

      {tab === "paste" && (
        <div className="space-y-2">
          <textarea className="input h-32 text-sm" placeholder="Dán tiêu đề hoặc đoạn bài báo (tiếng Anh hay tiếng Việt đều được)…" value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <button
            className="btn-primary"
            disabled={!pasted.trim()}
            onClick={() =>
              onPick(
                `Article he pasted:\n${pasted.trim().slice(0, 1200)}`,
                `Thanks for sharing that, ${name}. In your own words, what's the story about, and what do you think of it?`,
              )
            }
          >
            Bắt đầu nói về bài này
          </button>
        </div>
      )}
    </div>
  );
}
