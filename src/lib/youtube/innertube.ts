import type { CaptionEvent, TimedWord } from "@/lib/transcript/types";

const CLIENT_VERSION = "20.10.38";
const UA = `com.google.android.youtube/${CLIENT_VERSION} (Linux; U; Android 14)`;

export interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name: string;
}

export interface VideoInfo {
  videoId: string;
  title: string;
  author: string;
  lengthSeconds: number;
  tracks: CaptionTrack[];
}

export class YouTubeError extends Error {
  constructor(public code: "VIDEO_UNAVAILABLE" | "BLOCKED" | "NO_CAPTIONS" | "FETCH_FAILED", message?: string) {
    super(message ?? code);
  }
}

interface RawTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name?: { simpleText?: string; runs?: { text: string }[] };
}

/** Fetch title + caption track list through the innertube player endpoint (ANDROID client). */
export async function fetchVideoInfo(videoId: string): Promise<VideoInfo> {
  let res: Response;
  try {
    res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": UA },
      body: JSON.stringify({
        context: { client: { clientName: "ANDROID", clientVersion: CLIENT_VERSION, androidSdkVersion: 34, hl: "en" } },
        videoId,
      }),
      cache: "no-store",
    });
  } catch (e) {
    throw new YouTubeError("FETCH_FAILED", String(e));
  }
  if (!res.ok) throw new YouTubeError("FETCH_FAILED", `HTTP ${res.status}`);
  const data = await res.json();
  const status = data?.playabilityStatus?.status;
  if (status && status !== "OK") {
    const reason = String(data?.playabilityStatus?.reason ?? "");
    // YouTube asks cloud/datacenter IPs (e.g. Vercel) to "sign in to confirm you're not a bot".
    if (status === "LOGIN_REQUIRED" || /bot|sign in|confirm/i.test(reason)) throw new YouTubeError("BLOCKED", reason || status);
    throw new YouTubeError("VIDEO_UNAVAILABLE", data?.playabilityStatus?.reason ?? status);
  }
  const rawTracks: RawTrack[] = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  return {
    videoId,
    title: data?.videoDetails?.title ?? videoId,
    author: data?.videoDetails?.author ?? "",
    lengthSeconds: Number(data?.videoDetails?.lengthSeconds ?? 0),
    tracks: rawTracks.map((t) => ({
      baseUrl: t.baseUrl,
      languageCode: t.languageCode,
      kind: t.kind,
      name: t.name?.simpleText ?? t.name?.runs?.map((r) => r.text).join("") ?? t.languageCode,
    })),
  };
}

/** Prefer human-made English captions, then auto-generated English. */
export function pickEnglishTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  const en = tracks.filter((t) => t.languageCode.toLowerCase().startsWith("en"));
  return en.find((t) => t.kind !== "asr") ?? en.find((t) => t.kind === "asr") ?? null;
}

interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  aAppend?: number;
  segs?: { utf8?: string; tOffsetMs?: number }[];
}

/** Download a caption track as json3 and convert to CaptionEvents. */
export async function fetchCaptionEvents(track: CaptionTrack): Promise<CaptionEvent[]> {
  const url = track.baseUrl.replace(/&fmt=[^&]*/, "") + "&fmt=json3";
  const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store" });
  if (!res.ok) throw new YouTubeError("FETCH_FAILED", `captions HTTP ${res.status}`);
  const text = await res.text();
  if (!text.trim()) throw new YouTubeError("NO_CAPTIONS", "empty caption response");
  const json = JSON.parse(text) as { events?: Json3Event[] };
  const isAsr = track.kind === "asr";
  const out: CaptionEvent[] = [];
  for (const ev of json.events ?? []) {
    if (!ev.segs || ev.aAppend) continue;
    const startMs = ev.tStartMs ?? 0;
    const textJoined = ev.segs.map((s) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
    if (!textJoined) continue;
    const item: CaptionEvent = { startMs, durMs: ev.dDurationMs ?? 0, text: textJoined };
    if (isAsr) {
      const words: TimedWord[] = [];
      for (const s of ev.segs) {
        const w = (s.utf8 ?? "").trim();
        if (w) words.push({ text: w, startMs: startMs + (s.tOffsetMs ?? 0) });
      }
      item.words = words;
    }
    out.push(item);
  }
  return out;
}
