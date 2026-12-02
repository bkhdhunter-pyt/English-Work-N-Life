/** Where an XP event came from. tutor_* are awarded by E-Tutor (Phase 4). */
export type XpSource =
  | "shadow_master"
  | "shadow_improve"
  | "dictation_master"
  | "dictation_first_try"
  | "vocab_review"
  | "speaking_complete"
  | "daily_first"
  | "streak_7"
  | "tutor_turn"
  | "tutor_retry"
  | "tutor_session";

/** Levels at which the tree image changes (files public/levels/lv{N}.webp). */
export const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100];
export const MAX_LEVEL = 100;

/** XP needed to go from level L to L+1. */
export const needForLevel = (level: number) => 50 + 10 * level;

/** Total XP at which `level` starts. */
export function totalForLevel(level: number): number {
  const n = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return 50 * n + 5 * n * (n + 1);
}

export function stageForLevel(level: number): number {
  let stage = STAGES[0];
  for (const s of STAGES) if (s <= level) stage = s;
  return stage;
}

export const stageImage = (stage: number) => `/levels/lv${stage}.webp`;

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level */
  intoLevel: number;
  /** XP the current level needs in total (0 at max level) */
  needed: number;
  total: number;
  stage: number;
  /** Level at which the next tree image appears, or null at the last image */
  nextStageLevel: number | null;
}

export function levelFromXp(total: number): LevelInfo {
  const xp = Math.max(0, Math.floor(total));
  let level = 1;
  while (level < MAX_LEVEL && totalForLevel(level + 1) <= xp) level++;
  const stage = stageForLevel(level);
  return {
    level,
    intoLevel: xp - totalForLevel(level),
    needed: level < MAX_LEVEL ? needForLevel(level) : 0,
    total: xp,
    stage,
    nextStageLevel: STAGES.find((s) => s > level) ?? null,
  };
}

/** Max XP per source per day (sources not listed have no own cap). */
export const DAILY_CAPS: Partial<Record<XpSource, number>> = {
  shadow_master: 40,
  shadow_improve: 20,
  dictation_master: 30,
  dictation_first_try: 15,
  vocab_review: 20,
  daily_first: 5,
  tutor_retry: 30,
};

const SOFT_CAP = 200;

/** XP actually granted for a new event, given today's earlier events (per-source caps, then half above 200/day). */
export function grantAmount(today: { source: XpSource; amount: number }[], source: XpSource, base: number): number {
  let amount = Math.max(0, Math.floor(base));
  const cap = DAILY_CAPS[source];
  if (cap !== undefined) {
    const used = today.filter((e) => e.source === source).reduce((s, e) => s + e.amount, 0);
    amount = Math.max(0, Math.min(amount, cap - used));
  }
  const dayTotal = today.reduce((s, e) => s + e.amount, 0);
  const below = Math.max(0, Math.min(amount, SOFT_CAP - dayTotal));
  return below + Math.floor((amount - below) / 2);
}

function shiftDay(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Monday of the ISO week containing `key`. */
function weekOf(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return shiftDay(key, -dow);
}

/**
 * Consecutive practice days ending today (or yesterday if today has no practice yet).
 * One missed day per week is forgiven ("freeze") when the day before it was practiced.
 */
export function streakWithFreeze(dates: string[], today: string): { days: number; frozeThisWeek: boolean } {
  const set = new Set(dates);
  const frozenWeeks = new Set<string>();
  let cursor = set.has(today) ? today : shiftDay(today, -1);
  let days = 0;
  for (;;) {
    if (set.has(cursor)) {
      days++;
    } else {
      const prev = shiftDay(cursor, -1);
      const week = weekOf(cursor);
      if (days === 0 || frozenWeeks.has(week) || !set.has(prev)) break;
      frozenWeeks.add(week);
    }
    cursor = shiftDay(cursor, -1);
  }
  return { days, frozeThisWeek: frozenWeeks.has(weekOf(today)) };
}

/**
 * XP for a scored sentence: only first-time mastery and beating your own record count,
 * so repeating an already-mastered sentence earns nothing.
 */
export function scoreRewards(
  mode: "shadowing" | "dictation",
  previous: number | undefined,
  score: number,
  firstTry: boolean,
): { source: XpSource; base: number }[] {
  const out: { source: XpSource; base: number }[] = [];
  if (mode === "shadowing") {
    if (score >= 80 && (previous === undefined || previous < 80)) out.push({ source: "shadow_master", base: 2 });
    if (previous !== undefined && score >= previous + 10) out.push({ source: "shadow_improve", base: 1 });
  } else if (score === 100 && (previous === undefined || previous < 100)) {
    out.push({ source: "dictation_master", base: 2 });
    if (firstTry) out.push({ source: "dictation_first_try", base: 1 });
  }
  return out;
}

/** XP for one E-Tutor turn: only meaningful turns (5+ words) count; a "great" turn earns 1 more. */
export function tutorTurnXp(words: number, verdict: "great" | "good" | "fix" | null): number {
  if (words < 5) return 0;
  return 2 + (verdict === "great" ? 1 : 0);
}

/** XP for "Nói lại": 85%+ and only the first success for that message. */
export function tutorRetryXp(accuracy: number, alreadyRewarded: boolean): number {
  return accuracy >= 85 && !alreadyRewarded ? 3 : 0;
}

/** XP for finishing an E-Tutor session with 6+ meaningful turns; 10 more for a summary score of 80+. */
export function tutorSessionXp(meaningfulTurns: number, score: number): number {
  if (meaningfulTurns < 6) return 0;
  return 15 + (score >= 80 ? 10 : 0);
}
