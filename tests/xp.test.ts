import { describe, expect, it } from "vitest";
import { grantAmount, levelFromXp, scoreRewards, needForLevel, STAGES, stageForLevel, stageImage, streakWithFreeze } from "@/lib/xp";

describe("levels", () => {
  it("needs 50 + 10·L XP to go from level L to L+1", () => {
    expect(needForLevel(1)).toBe(60);
    expect(needForLevel(99)).toBe(1040);
  });
  it("crosses level boundaries exactly", () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(59).level).toBe(1);
    expect(levelFromXp(60).level).toBe(2);
    expect(levelFromXp(900).level).toBe(10);
    expect(levelFromXp(14_700).level).toBe(50);
    expect(levelFromXp(54_450).level).toBe(100);
  });
  it("reports progress inside the level", () => {
    expect(levelFromXp(70)).toMatchObject({ level: 2, intoLevel: 10, needed: 70 });
  });
  it("never goes past level 100", () => {
    const info = levelFromXp(10_000_000);
    expect(info.level).toBe(100);
    expect(info.needed).toBe(0);
    expect(info.nextStageLevel).toBeNull();
  });
  it("tells which level shows the next tree image", () => {
    expect(levelFromXp(0).nextStageLevel).toBe(2);
    expect(levelFromXp(levelFromXpTotal(12)).nextStageLevel).toBe(15);
  });
});

function levelFromXpTotal(level: number): number {
  let t = 0;
  for (let l = 1; l < level; l++) t += needForLevel(l);
  return t;
}

describe("tree stages", () => {
  it("maps every level 1…100 to an existing stage image", () => {
    for (let l = 1; l <= 100; l++) {
      expect(STAGES).toContain(stageForLevel(l));
      expect(stageForLevel(l)).toBeLessThanOrEqual(l);
    }
  });
  it("uses the largest threshold not above the level", () => {
    expect(stageForLevel(9)).toBe(9);
    expect(stageForLevel(14)).toBe(10);
    expect(stageForLevel(30)).toBe(30);
    expect(stageForLevel(64)).toBe(60);
    expect(stageForLevel(99)).toBe(90);
    expect(stageForLevel(100)).toBe(100);
    expect(stageImage(stageForLevel(65))).toBe("/levels/lv60.webp");
  });
});

describe("grantAmount (daily caps)", () => {
  it("applies the per-source daily cap", () => {
    expect(grantAmount([{ source: "shadow_master", amount: 39 }], "shadow_master", 2)).toBe(1);
    expect(grantAmount([{ source: "shadow_master", amount: 40 }], "shadow_master", 2)).toBe(0);
  });
  it("gives the first-practice bonus only once a day", () => {
    expect(grantAmount([], "daily_first", 5)).toBe(5);
    expect(grantAmount([{ source: "daily_first", amount: 5 }], "daily_first", 5)).toBe(0);
  });
  it("halves the part of a grant above 200 XP in a day", () => {
    expect(grantAmount([{ source: "speaking_complete", amount: 199 }], "speaking_complete", 10)).toBe(5);
    expect(grantAmount([{ source: "speaking_complete", amount: 250 }], "speaking_complete", 10)).toBe(5);
  });
  it("never returns a negative amount", () => {
    expect(grantAmount([], "shadow_master", 0)).toBe(0);
  });
});

describe("streakWithFreeze", () => {
  it("counts a plain streak ending today", () => {
    expect(streakWithFreeze(["2026-12-07", "2026-12-08", "2026-12-09"], "2026-12-09").days).toBe(3);
  });
  it("keeps the streak over one missed day per week", () => {
    const r = streakWithFreeze(["2026-12-07", "2026-12-08", "2026-12-10", "2026-12-11"], "2026-12-11");
    expect(r.days).toBe(4);
    expect(r.frozeThisWeek).toBe(true);
  });
  it("breaks on a second missed day in the same week", () => {
    expect(streakWithFreeze(["2026-12-07", "2026-12-09", "2026-12-11"], "2026-12-11").days).toBe(2);
  });
  it("gets a fresh freeze in the next week", () => {
    expect(streakWithFreeze(["2026-12-03", "2026-12-05", "2026-12-06", "2026-12-08"], "2026-12-08").days).toBe(4);
  });
  it("does not count today as missed before practicing", () => {
    expect(streakWithFreeze(["2026-12-07", "2026-12-08"], "2026-12-09")).toMatchObject({ days: 2, frozeThisWeek: false });
  });
  it("is 0 with no recent practice", () => {
    expect(streakWithFreeze(["2026-11-01"], "2026-12-09").days).toBe(0);
  });
});

describe("scoreRewards (achievement and real improvement only)", () => {
  it("rewards the first time a shadowing sentence reaches 80%", () => {
    expect(scoreRewards("shadowing", undefined, 82, false)).toEqual([{ source: "shadow_master", base: 2 }]);
    expect(scoreRewards("shadowing", 60, 85, false)).toEqual([
      { source: "shadow_master", base: 2 },
      { source: "shadow_improve", base: 1 },
    ]);
  });
  it("gives nothing for repeating a sentence already mastered without beating the record", () => {
    expect(scoreRewards("shadowing", 90, 92, false)).toEqual([]);
    expect(scoreRewards("shadowing", 90, 85, false)).toEqual([]);
  });
  it("rewards beating your own record by 10+ points", () => {
    expect(scoreRewards("shadowing", 40, 55, false)).toEqual([{ source: "shadow_improve", base: 1 }]);
    expect(scoreRewards("shadowing", 40, 49, false)).toEqual([]);
  });
  it("rewards dictation the first time a sentence is fully correct, plus first-try bonus", () => {
    expect(scoreRewards("dictation", undefined, 100, true)).toEqual([
      { source: "dictation_master", base: 2 },
      { source: "dictation_first_try", base: 1 },
    ]);
    expect(scoreRewards("dictation", 80, 100, false)).toEqual([{ source: "dictation_master", base: 2 }]);
    expect(scoreRewards("dictation", 100, 100, true)).toEqual([]);
    expect(scoreRewards("dictation", undefined, 95, true)).toEqual([]);
  });
});

describe("tutor XP", () => {
  it("rewards meaningful turns, more for great ones", async () => {
    const { tutorTurnXp } = await import("@/lib/xp");
    expect(tutorTurnXp(4, "great")).toBe(0);
    expect(tutorTurnXp(5, "good")).toBe(2);
    expect(tutorTurnXp(8, "great")).toBe(3);
    expect(tutorTurnXp(8, null)).toBe(2);
  });
  it("rewards a successful retry only once per message", async () => {
    const { tutorRetryXp } = await import("@/lib/xp");
    expect(tutorRetryXp(90, false)).toBe(3);
    expect(tutorRetryXp(90, true)).toBe(0);
    expect(tutorRetryXp(80, false)).toBe(0);
  });
  it("rewards finished sessions of 6+ turns, more for a high score", async () => {
    const { tutorSessionXp } = await import("@/lib/xp");
    expect(tutorSessionXp(5, 95)).toBe(0);
    expect(tutorSessionXp(6, 70)).toBe(15);
    expect(tutorSessionXp(6, 80)).toBe(25);
  });
});
