export type Activity = "shadowing" | "dictation" | "speaking" | "vocab";

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shift(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Consecutive practiced days ending today (or yesterday if today has no practice yet). */
export function streak(dates: string[], today: string): number {
  const set = new Set(dates);
  let cursor = set.has(today) ? today : shift(today, -1);
  let count = 0;
  while (set.has(cursor)) {
    count++;
    cursor = shift(cursor, -1);
  }
  return count;
}

/** The last `n` day keys ending at `today`, oldest first. */
export function lastNDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => shift(today, i - (n - 1)));
}
