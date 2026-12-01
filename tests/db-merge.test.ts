import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, exportAll, importAll, type VocabCard } from "@/lib/db";
import { newCard } from "@/lib/srs";

const card = (id: number, key: string, extra: Partial<VocabCard> = {}): VocabCard => ({
  ...newCard(new Date(0)),
  id,
  key,
  text: key,
  kind: "word",
  createdAt: 1,
  ...extra,
});

const backup = (data: Record<string, unknown[]>, version?: number) =>
  JSON.stringify({ app: "english-work-life", ...(version ? { version } : {}), data });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("importAll merges another device's backup", () => {
  it("keeps both vocab lists and the more-reviewed copy of a shared word", async () => {
    await db.vocab.add(card(1, "deadline", { reps: 1 }));
    await importAll(backup({ vocab: [card(1, "colleague"), card(2, "deadline", { reps: 5 })] }));
    const all = await db.vocab.toArray();
    expect(all.map((c) => c.key).sort()).toEqual(["colleague", "deadline"]);
    expect(all.find((c) => c.key === "deadline")!.reps).toBe(5);
  });

  it("does not double practice minutes or XP when the same file is restored twice", async () => {
    const file = backup(
      {
        practice: [{ date: "2026-12-01", activity: "shadowing", seconds: 600 }],
        xpEvents: [{ id: "a1", at: 1, date: "2026-12-01", source: "shadow_master", amount: 2 }],
      },
      2,
    );
    await importAll(file);
    await importAll(file);
    expect((await db.practice.get(["2026-12-01", "shadowing"]))!.seconds).toBe(600);
    expect(await db.xpEvents.count()).toBe(1);
  });

  it("merges lesson progress by best score per sentence", async () => {
    await db.progress.put({ lessonId: "L", mode: "shadowing", scores: { 0: 70, 1: 90 }, current: 3, updatedAt: 10 });
    await importAll(backup({ progress: [{ lessonId: "L", mode: "shadowing", scores: { 0: 85 }, current: 1, updatedAt: 5 }] }));
    const p = await db.progress.get(["L", "shadowing"]);
    expect(p!.scores).toEqual({ 0: 85, 1: 90 });
    expect(p!.current).toBe(3);
  });

  it("adds conversations from the other device without overwriting local ones", async () => {
    await db.conversations.add({ scenarioId: "restaurant", messages: [], createdAt: 1, updatedAt: 1 });
    const file = backup({ conversations: [{ id: 1, scenarioId: "airport", messages: [], createdAt: 2, updatedAt: 2 }] });
    await importAll(file);
    await importAll(file);
    expect((await db.conversations.toArray()).map((c) => c.scenarioId).sort()).toEqual(["airport", "restaurant"]);
  });

  it("imports a v1 backup that has no XP table", async () => {
    await importAll(backup({ vocab: [card(1, "hello")] }));
    expect(await db.xpEvents.count()).toBe(0);
    expect(await db.vocab.count()).toBe(1);
  });

  it("round-trips XP events through export and import", async () => {
    await db.xpEvents.put({ id: "x1", at: 1, date: "2026-12-01", source: "daily_first", amount: 5 });
    const file = await exportAll();
    await db.delete();
    await db.open();
    await importAll(file);
    expect((await db.xpEvents.toArray()).map((e) => e.amount)).toEqual([5]);
    expect(JSON.parse(file).version).toBe(2);
  });
});
