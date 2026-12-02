import type { TutorMode, TutorNote, WorkLogEntry } from "./types";

const isEmpty = (e: WorkLogEntry) => !e.done.length && !e.ongoing.length && !e.planned.length && !e.notes?.trim();

/** Work-log days up to `today` (no future days), newest first, empty days skipped. */
export function recentWorkLog(rows: WorkLogEntry[], today: string, days = 3): WorkLogEntry[] {
  return rows
    .filter((r) => r.date <= today && !isEmpty(r))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, days);
}

/** One line per day, acronyms kept as typed. */
export function workLogContext(rows: WorkLogEntry[]): string {
  return rows
    .map((r) => {
      const parts = [
        r.done.length ? `Done: ${r.done.join(", ")}` : "",
        r.ongoing.length ? `Ongoing: ${r.ongoing.join(", ")}` : "",
        r.planned.length ? `Planned: ${r.planned.join(", ")}` : "",
        r.notes?.trim() ? `Notes: ${r.notes.trim()}` : "",
      ].filter(Boolean);
      return `${r.date} — ${parts.join("; ")}`;
    })
    .join("\n");
}

/** Opening line for Daily operations: ask about yesterday's plan first, else the latest ongoing job. */
export function workLogOpener(rows: WorkLogEntry[], name: string, today: string): string | null {
  const recent = recentWorkLog(rows, today);
  const earlier = recent.find((r) => r.date < today && r.planned.length);
  if (earlier) {
    const item = earlier.planned[0];
    return `Morning, ${name}. Your plan said: "${item}". How did that go, and what's on today's list?`;
  }
  const ongoing = recent.find((r) => r.ongoing.length);
  if (ongoing) {
    return `Hi ${name}. Last I saw, "${ongoing.ongoing[0]}" was still ongoing. Where are we with it now?`;
  }
  return null;
}

/** Saved notes for this mode, newest first, at most `max`. */
export function notesForContext(notes: TutorNote[], mode: TutorMode, max = 10): string[] {
  return notes
    .filter((n) => n.mode === mode && n.text.trim())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max)
    .map((n) => n.text.trim());
}

/** Join context blocks (most important first) and cut at a line break to stay within `maxChars`. */
export function clampContext(parts: string[], maxChars = 1500): string {
  const joined = parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
  if (joined.length <= maxChars) return joined;
  const cut = joined.slice(0, maxChars);
  const lastBreak = cut.lastIndexOf("\n");
  return (lastBreak > 0 ? cut.slice(0, lastBreak) : cut).trimEnd();
}
