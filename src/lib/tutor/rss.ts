import type { NewsItem, NewsTopic } from "./types";

/** Free RSS sources per interest (no API key, no quota). */
export const FEEDS: Record<NewsTopic, { url: string; source: string }[]> = {
  ai: [
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC Technology" },
    { url: "https://news.google.com/rss/search?q=artificial%20intelligence&hl=en-US&gl=US&ceid=US:en", source: "Google News" },
  ],
  football: [{ url: "https://feeds.bbci.co.uk/sport/football/rss.xml", source: "BBC Sport" }],
  vietnam: [{ url: "https://e.vnexpress.net/rss/news.rss", source: "VnExpress International" }],
  world: [{ url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World" }],
  oilgas: [{ url: "https://news.google.com/rss/search?q=offshore%20oil%20gas&hl=en-US&gl=US&ceid=US:en", source: "Google News" }],
};

export const NEWS_TOPICS: { id: NewsTopic; label: string }[] = [
  { id: "ai", label: "AI & công nghệ" },
  { id: "football", label: "Bóng đá" },
  { id: "vietnam", label: "Việt Nam" },
  { id: "world", label: "Thế giới" },
  { id: "oilgas", label: "Dầu khí offshore" },
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", pound: "£", euro: "€", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function field(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  const raw = m[1].trim();
  const cdata = raw.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  return cdata ? cdata[1] : raw;
}

/** Text from an RSS field: decode entities, strip HTML, decode again (Google News double-encodes), tidy spaces. */
const clean = (s: string) =>
  decode(decode(s).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

export function parseRss(xml: string, topic: string, fallbackSource: string): NewsItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((b) => {
      let title = clean(field(b, "title"));
      const source = clean(field(b, "source")) || fallbackSource;
      if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
      const published = Date.parse(field(b, "pubDate")) || 0;
      return { title, summary: clean(field(b, "description")), link: clean(field(b, "link")), source, published, topic };
    })
    .filter((i) => i.title);
}

/** Stories from the last `hours`, at most `perTopic` per topic (newest first), duplicate titles removed. */
export function pickFresh(items: NewsItem[], now: number, hours = 48, perTopic = 3): NewsItem[] {
  const seen = new Set<string>();
  const counts: Record<string, number> = {};
  return [...items]
    .filter((i) => i.published && now - i.published <= hours * 3_600_000)
    .sort((a, b) => b.published - a.published)
    .filter((i) => {
      const key = i.title.toLowerCase();
      if (seen.has(key) || (counts[i.topic] ?? 0) >= perTopic) return false;
      seen.add(key);
      counts[i.topic] = (counts[i.topic] ?? 0) + 1;
      return true;
    });
}
