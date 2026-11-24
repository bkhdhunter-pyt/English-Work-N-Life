import type { CaptionEvent } from "./types";

const TIME_LINE =
  /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

function toMs(stamp: string): number {
  const [main, frac = "0"] = stamp.replace(",", ".").split(".");
  const parts = main.split(":").map(Number);
  while (parts.length < 3) parts.unshift(0);
  const [h, m, s] = parts;
  return ((h * 60 + m) * 60 + s) * 1000 + Number(frac.padEnd(3, "0").slice(0, 3));
}

function cleanText(lines: string[]): string {
  return lines
    .join(" ")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse SRT or WebVTT text into caption events. Throws Error("NO_TIMESTAMPS") when none found. */
export function parseSubtitleText(text: string): CaptionEvent[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const events: CaptionEvent[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = lines[i].match(TIME_LINE);
    if (!m) {
      i++;
      continue;
    }
    const startMs = toMs(m[1]);
    const endMs = toMs(m[2]);
    i++;
    const body: string[] = [];
    while (i < lines.length && lines[i].trim() !== "" && !TIME_LINE.test(lines[i])) {
      body.push(lines[i]);
      i++;
    }
    const cue = cleanText(body);
    if (cue) events.push({ startMs, durMs: Math.max(0, endMs - startMs), text: cue });
  }
  if (events.length === 0) throw new Error("NO_TIMESTAMPS");
  return events;
}
