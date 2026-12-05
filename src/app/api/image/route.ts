import { normalizeQuery } from "@/lib/dictionary";
import { type ImageHit, pickOpenverse, pickWikimedia } from "@/lib/images";

const UA = "EWL-dictionary/1.0";
const TIMEOUT_MS = 6000;
const DAY_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { hit: ImageHit | null; at: number }>();

async function getJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function search(q: string): Promise<ImageHit | null> {
  const ov = await getJson(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=5&mature=false`);
  const hit = pickOpenverse(ov);
  if (hit) return hit;
  const wm = await getJson(
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=3" +
      `&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400`,
  );
  return pickWikimedia(wm);
}

/** GET ?q=<1-3 English words> → ImageHit | null. Never fails: no picture is a normal answer. */
export async function GET(req: Request) {
  const q = normalizeQuery(new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  if (!q) return Response.json(null);
  const now = Date.now();
  const cached = cache.get(q);
  if (cached && now - cached.at < DAY_MS) return Response.json(cached.hit);
  const hit = await search(q);
  if (cache.size > 500) cache.clear();
  cache.set(q, { hit, at: now });
  return Response.json(hit);
}
