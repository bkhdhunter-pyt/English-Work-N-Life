import { generateJsonWith, isEngine } from "@/lib/llm";
import { FEEDS, parseRss, pickFresh } from "@/lib/tutor/rss";
import type { NewsDigest, NewsItem, NewsTopic } from "@/lib/tutor/types";

export const maxDuration = 60;

const FEED_TIMEOUT_MS = 8_000;
const DIGEST_SIZE = 5;

async function loadFeed(url: string, topic: string, source: string): Promise<NewsItem[]> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (EnglishWorkLife news reader)" },
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return [];
    return parseRss(await res.text(), topic, source);
  } catch {
    return [];
  }
}

const today = () => new Date().toISOString().slice(0, 10);

/** Today's news digest from free RSS feeds, rewritten by the chosen AI engine into short, easy-to-discuss stories. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { interests?: string[]; engine?: unknown };
  const interests = (body.interests?.length ? body.interests : Object.keys(FEEDS)).filter((t): t is NewsTopic => t in FEEDS);
  const feeds = interests.flatMap((t) => FEEDS[t].map((f) => ({ ...f, topic: t })));
  const all = (await Promise.all(feeds.map((f) => loadFeed(f.url, f.topic, f.source)))).flat();
  const candidates = pickFresh(all, Date.now(), 48, 3).slice(0, 15);
  if (candidates.length === 0) {
    return Response.json({ error: "Chưa tải được tin tức (kiểm tra Internet). Bạn có thể dán một bài báo để nói về nó.", code: "NEWS_DOWN" }, { status: 503 });
  }

  const raw: NewsDigest = {
    date: today(),
    raw: true,
    items: candidates.slice(0, DIGEST_SIZE).map((c) => ({ headline: c.title, summary: c.summary.slice(0, 280), source: c.source, link: c.link, topic: c.topic })),
  };

  try {
    const { data } = await generateJsonWith<{ items: { i: number; headline: string; summary: string }[] }>(isEngine(body.engine) ? body.engine : "cloud", {
      tier: "fast",
      system:
        `You prepare a daily news digest for a Vietnamese English learner (CEFR B2) to talk about. Pick ${DIGEST_SIZE} varied, interesting stories from the list (spread across topics). ` +
        "For each: a short clear headline and a 2-sentence summary in simple English, using only facts from the given text. 'i' is the index of the story in the list.",
      parts: [candidates.map((c, i) => `[${i}] (${c.topic}, ${c.source}) ${c.title} — ${c.summary.slice(0, 400)}`).join("\n")],
      schema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: { type: "object", properties: { i: { type: "integer" }, headline: { type: "string" }, summary: { type: "string" } }, required: ["i", "headline", "summary"] },
          },
        },
        required: ["items"],
      },
      temperature: 0.3,
    });
    const items = data.items
      .filter((x) => candidates[x.i])
      .slice(0, DIGEST_SIZE)
      .map((x) => ({ headline: x.headline, summary: x.summary, source: candidates[x.i].source, link: candidates[x.i].link, topic: candidates[x.i].topic }));
    if (items.length === 0) return Response.json(raw);
    return Response.json({ date: today(), items } satisfies NewsDigest);
  } catch {
    return Response.json(raw);
  }
}
