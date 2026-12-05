/** Current time in ms. Kept here so components don't call Date.now() during render (React compiler lint). */
export const nowMs = () => Date.now();

export const REMINDER_ENABLED_KEY = "reminder:enabled";
export const REMINDER_LAST_KEY = "reminder:last";

/** Browser reminder: at most once a day, only after the learner turned it on and allowed notifications, and only when cards are due. */
export function shouldNotify(o: {
  enabled: boolean;
  permission: NotificationPermission | "unsupported";
  due: number;
  lastDate: string | null;
  today: string;
}): boolean {
  return o.enabled && o.permission === "granted" && o.due > 0 && o.lastDate !== o.today;
}

/**
 * Due cards in a backup file (the daily auto-backup). Due dates only change when a card is reviewed,
 * so an older backup still gives the right count. Same rule as scripts/review-reminder.ps1.
 */
export function countDueInBackup(json: string, now: number): { count: number; words: string[] } {
  let vocab: unknown;
  try {
    vocab = (JSON.parse(json) as { data?: { vocab?: unknown } })?.data?.vocab;
  } catch {
    return { count: 0, words: [] };
  }
  if (!Array.isArray(vocab)) return { count: 0, words: [] };
  const due = vocab
    .filter((c): c is { text?: unknown; due: number } => typeof c === "object" && c !== null && typeof (c as { due?: unknown }).due === "number")
    .filter((c) => c.due <= now)
    .sort((a, b) => a.due - b.due);
  return { count: due.length, words: due.slice(0, 3).map((c) => (typeof c.text === "string" ? c.text : "")) };
}
