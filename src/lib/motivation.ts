/** The motivational quote shown (and read aloud) at the first app open of the day. */

export const MOTIVATION_ENABLED_KEY = "motivation:enabled";
export const MOTIVATION_LAST_KEY = "motivation:last";
export const MOTIVATION_RECENT_KEY = "motivation:recent";
export const MOTIVATION_RECENT_MAX = 7;
/** Window event that opens the popup on demand ("Xem thử ngay" in Settings). */
export const MOTIVATION_OPEN_EVENT = "ewl-motivation-open";

export function shouldShowMotivation(o: { enabled: boolean; lastDate: string | null; today: string; path: string }): boolean {
  return o.enabled && o.lastDate !== o.today && !o.path.startsWith("/unlock");
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Quote index for a day: the same all day, and not one of the recently shown ones (when the list allows). */
export function pickDailyQuote(day: string, recent: unknown, total: number): number {
  if (total <= 0) return 0;
  const skip = new Set(Array.isArray(recent) ? recent.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < total) : []);
  const start = hash(day) % total;
  if (skip.size >= total) return start;
  for (let k = 0; k < total; k++) {
    const i = (start + k) % total;
    if (!skip.has(i)) return i;
  }
  return start;
}

const WORDS_PER_SECOND = 3; // measured on Kokoro af_heart at 0.9× speed
const SENTENCE_PAUSE_MS = 350;
const CLAUSE_PAUSE_MS = 150;

/** When (ms after the voice starts) each word of the text should appear, at the given speaking rate. */
export function revealSchedule(text: string, rate: number): number[] {
  const words = text.split(/\s+/).filter(Boolean);
  const r = rate > 0 ? rate : 1;
  const gap = 1000 / (WORDS_PER_SECOND * r);
  const out: number[] = [];
  let t = 0;
  words.forEach((w, i) => {
    out.push(t);
    if (i === words.length - 1) return;
    t += gap;
    if (/[.!?]["”’)]*$/.test(w)) t += SENTENCE_PAUSE_MS / r;
    else if (/[,;:]["”’)]*$/.test(w)) t += CLAUSE_PAUSE_MS / r;
  });
  return out;
}
