import type { TutorMode, TutorProfile } from "./types";

const DAY = 86_400_000;
const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);
const other = (m: TutorMode): TutorMode => (m === "onshore" ? "offshore" : "onshore");

/** Where the hitch schedule puts `today`: the mode, the day inside the current hitch and when it switches. */
export function hitchInfo(p: TutorProfile, today: string) {
  const h = p.hitch;
  if (!h || h.onDays <= 0 || h.offDays <= 0) return null;
  const cycle = h.onDays + h.offDays;
  const elapsed = Math.round((toUtc(today) - toUtc(h.startDate)) / DAY);
  const pos = ((elapsed % cycle) + cycle) % cycle;
  const inFirst = pos < h.onDays;
  const mode = inFirst ? h.firstIs : other(h.firstIs);
  const length = inFirst ? h.onDays : h.offDays;
  const dayOf = (inFirst ? pos : pos - h.onDays) + 1;
  const daysLeft = length - dayOf + 1;
  return { mode, dayOf, length, daysLeft, nextSwitch: fromUtc(toUtc(today) + daysLeft * DAY) };
}

/** Manual override first, then the hitch schedule, else onshore. */
export function currentMode(p: TutorProfile, today: string): TutorMode {
  if (p.modeOverride) return p.modeOverride;
  return hitchInfo(p, today)?.mode ?? "onshore";
}
