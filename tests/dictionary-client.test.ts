import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { lookupWord, pushRecent, recentLookups } from "@/lib/dictionary-client";

beforeEach(async () => {
  await db.delete();
  await db.open();
});
afterEach(() => vi.unstubAllGlobals());

describe("dictionary client cache", () => {
  it("keeps the recent list apart from a lookup of the word 'recent'", async () => {
    await pushRecent("trip");
    const entry = { query: "recent", headword: "recent", ipa: null, from_vi: false, senses: [{ pos: "adj", meaning_vi: "gần đây", example: "A recent change.", example_vi: "", image_query: null }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(entry), { status: 200 })));
    expect((await lookupWord("recent")).headword).toBe("recent");
    expect(await recentLookups()).toEqual(["trip"]);
  });

  it("puts the newest word first without duplicates", async () => {
    await pushRecent("trip");
    await pushRecent("valve");
    expect(await pushRecent("Trip ")).toEqual(["Trip", "valve"]);
  });
});
