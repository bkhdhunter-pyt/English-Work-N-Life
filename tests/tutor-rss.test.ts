import { describe, expect, it } from "vitest";
import { FEEDS, parseRss, pickFresh } from "@/lib/tutor/rss";
import type { NewsItem } from "@/lib/tutor/types";

const BBC = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title><![CDATA[BBC Sport - Football]]></title>
<item>
  <title><![CDATA[Liverpool sign new centre-back]]></title>
  <description><![CDATA[The Reds complete a &pound;40m deal for the defender.]]></description>
  <link>https://www.bbc.co.uk/sport/football/123</link>
  <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
</item>
<item>
  <title>Arsenal &amp; Chelsea draw</title>
  <description>It&#39;s 1-1 at the Emirates &lt;b&gt;tonight&lt;/b&gt;</description>
  <link>https://www.bbc.co.uk/sport/football/456</link>
  <pubDate>Tue, 01 Dec 2026 20:00:00 GMT</pubDate>
</item>
</channel></rss>`;

const GOOGLE = `<rss><channel><item>
  <title>Offshore platform restarts production after maintenance - Reuters</title>
  <link>https://news.google.com/rss/articles/abc</link>
  <pubDate>Mon, 30 Nov 2026 08:00:00 GMT</pubDate>
  <description>&lt;a href="https://news.google.com/x"&gt;Offshore platform restarts production&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;Reuters&lt;/font&gt;</description>
  <source url="https://www.reuters.com">Reuters</source>
</item></channel></rss>`;

describe("parseRss", () => {
  it("reads CDATA titles, descriptions, links and dates", () => {
    const items = parseRss(BBC, "football", "BBC Sport");
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      title: "Liverpool sign new centre-back",
      summary: "The Reds complete a £40m deal for the defender.",
      link: "https://www.bbc.co.uk/sport/football/123",
      source: "BBC Sport",
      published: Date.parse("Tue, 01 Dec 2026 10:00:00 GMT"),
      topic: "football",
    });
  });

  it("decodes entities and strips HTML tags", () => {
    const [, second] = parseRss(BBC, "football", "BBC Sport");
    expect(second.title).toBe("Arsenal & Chelsea draw");
    expect(second.summary).toBe("It's 1-1 at the Emirates tonight");
  });

  it("splits the source off Google News titles", () => {
    const [item] = parseRss(GOOGLE, "oilgas", "Google News");
    expect(item.title).toBe("Offshore platform restarts production after maintenance");
    expect(item.source).toBe("Reuters");
    expect(item.summary).not.toMatch(/<|&nbsp;/);
  });

  it("returns nothing for junk", () => {
    expect(parseRss("not xml", "ai", "x")).toEqual([]);
  });
});

describe("pickFresh", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const item = (topic: string, hoursAgo: number, title = `${topic}-${hoursAgo}`): NewsItem => ({
    title,
    summary: "",
    link: "",
    source: "",
    published: now - hoursAgo * 3_600_000,
    topic,
  });
  it("drops stories older than 48 hours and keeps up to 3 per topic, newest first", () => {
    const out = pickFresh([item("ai", 1), item("ai", 5), item("ai", 3), item("ai", 2), item("ai", 50), item("football", 10)], now);
    expect(out.map((i) => i.title)).toEqual(["ai-1", "ai-2", "ai-3", "football-10"]);
  });
  it("drops duplicate titles", () => {
    expect(pickFresh([item("ai", 1, "Same"), item("world", 2, "Same")], now)).toHaveLength(1);
  });
});

describe("FEEDS", () => {
  it("covers every interest", () => {
    for (const k of ["ai", "football", "vietnam", "world", "oilgas"] as const) expect(FEEDS[k].length).toBeGreaterThan(0);
  });
});
