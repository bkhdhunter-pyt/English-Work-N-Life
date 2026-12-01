"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, type XpEvent } from "@/lib/db";
import { dayKey } from "@/lib/stats";
import { grantAmount, levelFromXp, scoreRewards, streakWithFreeze, type LevelInfo, type XpSource } from "@/lib/xp";

export const XP_EVENT = "ewl-xp";

export interface XpAward {
  /** XP granted by this call, including any daily/streak bonus */
  amount: number;
  before: LevelInfo;
  after: LevelInfo;
}

const DAILY_FIRST = 5;
const STREAK_BONUS = 20;

/**
 * Grant XP for an achievement. Applies daily caps, adds the first-practice-of-the-day bonus and
 * the 7-day-streak bonus, stores events, and dispatches a window "ewl-xp" event with the result.
 */
export async function awardXp(source: XpSource, base: number, meta?: XpEvent["meta"], now: Date = new Date()): Promise<XpAward> {
  const date = dayKey(now);
  const result = await db.transaction("rw", db.xpEvents, async () => {
    const all = await db.xpEvents.toArray();
    const totalBefore = all.reduce((s, e) => s + e.amount, 0);
    const today = all.filter((e) => e.date === date);
    const pending: XpEvent[] = [];
    const add = (src: XpSource, amount: number, m?: XpEvent["meta"]) => {
      if (amount <= 0) return;
      pending.push({ id: crypto.randomUUID(), at: now.getTime(), date, source: src, amount, ...(m ? { meta: m } : {}) });
    };
    const soFar = () => [...today, ...pending];

    const main = grantAmount(soFar(), source, base);
    if (main > 0 && today.length === 0) {
      add("daily_first", grantAmount(soFar(), "daily_first", DAILY_FIRST));
      const dates = [...new Set([...all.map((e) => e.date), date])];
      const { days } = streakWithFreeze(dates, date);
      if (days > 0 && days % 7 === 0) add("streak_7", grantAmount(soFar(), "streak_7", STREAK_BONUS), { days });
    }
    add(source, grantAmount(soFar(), source, base), meta);

    if (pending.length) await db.xpEvents.bulkAdd(pending);
    const amount = pending.reduce((s, e) => s + e.amount, 0);
    return { amount, before: levelFromXp(totalBefore), after: levelFromXp(totalBefore + amount) };
  });
  if (result.amount > 0 && typeof window !== "undefined") window.dispatchEvent(new CustomEvent<XpAward>(XP_EVENT, { detail: result }));
  return result;
}

/** Award XP for a newly scored sentence (first mastery / beating your own record). */
export async function awardScore(mode: "shadowing" | "dictation", previous: number | undefined, score: number, firstTry: boolean, lessonId: string) {
  for (const r of scoreRewards(mode, previous, score, firstTry)) await awardXp(r.source, r.base, { lessonId });
}

export interface XpSummary {
  total: number;
  today: number;
  info: LevelInfo;
  /** Last day with any XP, YYYY-MM-DD */
  lastPracticeDate: string | null;
  byDate: Record<string, number>;
}

export function useXp(): XpSummary | undefined {
  return useLiveQuery(async () => {
    const all = await db.xpEvents.toArray();
    const byDate: Record<string, number> = {};
    for (const e of all) byDate[e.date] = (byDate[e.date] ?? 0) + e.amount;
    const total = all.reduce((s, e) => s + e.amount, 0);
    const dates = Object.keys(byDate).sort();
    return { total, today: byDate[dayKey()] ?? 0, info: levelFromXp(total), lastPracticeDate: dates[dates.length - 1] ?? null, byDate };
  }, []);
}
