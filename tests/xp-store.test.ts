import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { awardXp } from "@/lib/xp-store";

const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("awardXp", () => {
  it("adds the first-practice-of-the-day bonus with the first event", async () => {
    const r = await awardXp("shadow_master", 2, undefined, at("2026-12-01T09:00:00"));
    expect(r.amount).toBe(7);
    const sources = (await db.xpEvents.toArray()).map((e) => e.source).sort();
    expect(sources).toEqual(["daily_first", "shadow_master"]);
    await awardXp("shadow_master", 2, undefined, at("2026-12-01T09:05:00"));
    expect(await db.xpEvents.where("source").equals("daily_first").count()).toBe(1);
  });

  it("files events under the local calendar day", async () => {
    await awardXp("vocab_review", 1, undefined, at("2026-12-01T23:59:00"));
    await awardXp("vocab_review", 1, undefined, at("2026-12-02T00:01:00"));
    const dates = [...new Set((await db.xpEvents.toArray()).map((e) => e.date))].sort();
    expect(dates).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("reports the level before and after a level-up", async () => {
    const r = await awardXp("speaking_complete", 60, undefined, at("2026-12-01T10:00:00"));
    expect(r.before.level).toBe(1);
    expect(r.after.level).toBe(2);
  });

  it("awards the 7-day streak bonus on the 7th consecutive day", async () => {
    for (let d = 1; d <= 7; d++) await awardXp("vocab_review", 1, undefined, at(`2026-12-0${d}T08:00:00`));
    expect(await db.xpEvents.where("source").equals("streak_7").count()).toBe(1);
  });

  it("records nothing when a capped source is exhausted and today already has the bonus", async () => {
    await awardXp("shadow_master", 40, undefined, at("2026-12-01T09:00:00"));
    const r = await awardXp("shadow_master", 2, undefined, at("2026-12-01T09:10:00"));
    expect(r.amount).toBe(0);
    expect(await db.xpEvents.where("source").equals("shadow_master").count()).toBe(1);
  });
});
