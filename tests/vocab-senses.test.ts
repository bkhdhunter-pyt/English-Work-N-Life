import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, exportAll, saveSense } from "@/lib/db";

const s = (m: string) => ({ pos: "v", meaning_vi: m, example: `ex ${m}`, example_vi: "", image_query: null });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("saveSense", () => {
  it("creates a card, merges a new meaning and skips a known one", async () => {
    expect(await saveSense({ text: "Trip", ipa: "trɪp", sense: s("ngắt (máy)") })).toBe("created");
    expect(await saveSense({ text: "trip", sense: s("chuyến đi") })).toBe("merged");
    expect(await saveSense({ text: "trip", sense: s("Ngắt (máy)") })).toBe("exists");
    const c = await db.vocab.where("key").equals("trip").first();
    expect(c!.senses).toHaveLength(2);
    expect(c!.meaning).toBe("(v) ngắt (máy); (v) chuyến đi");
    expect(c!.example).toBe("ex ngắt (máy)");
    expect(c!.ipa).toBe("trɪp");
    expect(c!.kind).toBe("word");
    expect(c!.due).toBe(0);
  });

  it("stores the picture offline for a phrase, and not in the backup", async () => {
    await saveSense({
      text: "hand over",
      sense: s("bàn giao"),
      image: { hit: { url: "u", thumb: "t", credit: "Bob · CC BY · Openverse", landing: "l" }, blob: new Blob(["x"]) },
    });
    const h = await db.vocab.where("key").equals("hand over").first();
    expect(h!.kind).toBe("phrase");
    expect(h!.imageKey).toBe("vocab:hand over");
    expect(h!.imageCredit).toBe("Bob · CC BY · Openverse");
    expect(await db.images.get(h!.imageKey!)).toBeTruthy();
    expect(JSON.parse(await exportAll()).data.images).toBeUndefined();
  });

  it("saves without a picture when none could be downloaded", async () => {
    expect(await saveSense({ text: "reliable", sense: s("đáng tin cậy"), image: null })).toBe("created");
    const r = await db.vocab.where("key").equals("reliable").first();
    expect(r!.imageKey).toBeUndefined();
    expect(await db.images.count()).toBe(0);
  });

  it("adds senses to a card saved earlier from a lesson", async () => {
    await db.vocab.add({ key: "valve", text: "valve", kind: "word", meaning: "van", createdAt: 1, due: 5, interval: 3, ease: 2.5, reps: 2, lapses: 0 });
    expect(await saveSense({ text: "valve", sense: { ...s("van"), pos: "n" } })).toBe("merged");
    const v = await db.vocab.where("key").equals("valve").first();
    expect(v!.reps).toBe(2);
    expect(v!.due).toBe(5);
    expect(v!.senses).toHaveLength(1);
  });
});
