/** A free-licence picture for one dictionary meaning. */
export interface ImageHit {
  /** Full-size file (may be large). */
  url: string;
  /** Small version (~400 px) shown and stored offline. */
  thumb: string;
  /** "<creator> · <licence> · <source>", shown under the picture. */
  credit: string;
  /** Page of the picture at its source. */
  landing: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const stripHtml = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

function licenceLabel(license: string, version: string): string {
  const l = license.toLowerCase();
  if (!l) return "";
  if (l === "cc0") return "CC0";
  if (l === "pdm") return "Public domain";
  return `CC ${l.toUpperCase()}${version ? ` ${version}` : ""}`;
}

const credit = (...parts: string[]) => parts.filter(Boolean).join(" · ");

/** First non-mature Openverse result that has a thumbnail. */
export function pickOpenverse(json: unknown): ImageHit | null {
  if (!isObj(json) || !Array.isArray(json.results)) return null;
  for (const r of json.results) {
    if (!isObj(r) || r.mature === true) continue;
    const thumb = str(r.thumbnail);
    if (!thumb) continue;
    return {
      url: str(r.url) || thumb,
      thumb,
      credit: credit(str(r.creator), licenceLabel(str(r.license), str(r.license_version)), "Openverse"),
      landing: str(r.foreign_landing_url) || str(r.url) || thumb,
    };
  }
  return null;
}

/** First Wikimedia Commons file page that has a scaled thumbnail. */
export function pickWikimedia(json: unknown): ImageHit | null {
  if (!isObj(json) || !isObj(json.query) || !isObj(json.query.pages)) return null;
  const pages = Object.values(json.query.pages).filter(isObj);
  pages.sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
  for (const p of pages) {
    const info = Array.isArray(p.imageinfo) ? p.imageinfo[0] : null;
    if (!isObj(info)) continue;
    const thumb = str(info.thumburl);
    if (!thumb) continue;
    const meta = isObj(info.extmetadata) ? info.extmetadata : {};
    const field = (k: string) => (isObj(meta[k]) ? stripHtml(str((meta[k] as Record<string, unknown>).value)) : "");
    return {
      url: str(info.url) || thumb,
      thumb,
      credit: credit(field("Artist"), field("LicenseShortName"), "Wikimedia Commons"),
      landing: str(info.descriptionurl) || thumb,
    };
  }
  return null;
}

const EXACT_HOSTS = new Set(["api.openverse.org", "upload.wikimedia.org", "thumb.wikimedia.org", "live.staticflickr.com"]);

/** Only https pictures from the known free-image hosts may pass through /api/image/file. */
export function isAllowedImageUrl(u: string): boolean {
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return EXACT_HOSTS.has(host) || host.endsWith(".staticflickr.com");
}
