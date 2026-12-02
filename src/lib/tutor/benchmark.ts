import { hitchInfo } from "./mode";
import type { TutorProfile } from "./types";

/** Same prompt every time, so recordings can be compared. */
export const BENCHMARK_PROMPT =
  "Introduce yourself and your job. Describe a normal day for you — offshore or at home — and tell me about one problem you handled recently and how you dealt with it.";

export const BENCHMARK_SECONDS = 120;

const DAY = 86_400_000;
const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/**
 * Whether to remind about the 2-minute benchmark: never done, or in the first 3 days of a hitch
 * with none recorded in this hitch yet; without a schedule, when the last one is 21+ days old.
 */
export function benchmarkDue(profile: TutorProfile, today: string, dates: string[]): boolean {
  if (dates.length === 0) return true;
  const info = hitchInfo(profile, today);
  if (!info) {
    const last = Math.max(...dates.map(toUtc));
    return toUtc(today) - last >= 21 * DAY;
  }
  if (info.dayOf > 3) return false;
  const hitchStart = toUtc(today) - (info.dayOf - 1) * DAY;
  return !dates.some((d) => toUtc(d) >= hitchStart);
}
