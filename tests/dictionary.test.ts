import { describe, expect, it } from "vitest";
import { blankWord, cardDirection, checkAnswer, cleanEntry, isVietnamese, mergeSenses, normalizeQuery } from "@/lib/dictionary";
import { buildDictionaryPrompt } from "@/lib/dictionary-prompt";

describe("query helpers", () => {
  it("normalizes a query for caching", () => {
    expect(normalizeQuery("  Compressor! ")).toBe("compressor");
    expect(normalizeQuery("Hand   over’s")).toBe("hand over's");
    expect(normalizeQuery("…")).toBe("");
  });
  it("detects Vietnamese input by its diacritics", () => {
    expect(isVietnamese("máy nén")).toBe(true);
    expect(isVietnamese("đo")).toBe(true);
    expect(isVietnamese("compressor")).toBe(false);
  });
});

describe("cleanEntry", () => {
  const raw = {
    headword: "trip",
    senses: [
      { pos: "v", meaning_vi: "ngắt (máy)", example: "The pump tripped.", example_vi: "Bơm bị ngắt.", image_query: "" },
      { pos: "n", meaning_vi: "", example: "x", example_vi: "x", image_query: null },
      ...Array.from({ length: 5 }, (_, i) => ({ pos: "n", meaning_vi: `nghĩa ${i}`, example: `Ex ${i}.`, image_query: "trip" })),
    ],
  };
  it("keeps at most 4 complete senses and fills gaps", () => {
    const e = cleanEntry(raw, "trip");
    expect(e.headword).toBe("trip");
    expect(e.senses).toHaveLength(4);
    expect(e.senses[0].image_query).toBeNull();
    expect(e.senses[1].example_vi).toBe("");
    expect(e.not_found).toBeFalsy();
  });
  it("marks misspellings as not found with at most 3 suggestions", () => {
    expect(cleanEntry({ senses: [], suggestions: ["compressor", "compress", "a", "b"] }, "compresor")).toMatchObject({
      not_found: true,
      suggestions: ["compressor", "compress", "a"],
    });
  });
  it("survives garbage", () => {
    const e = cleanEntry("garbage", "x");
    expect(e.not_found).toBe(true);
    expect(e.senses).toEqual([]);
    expect(e.headword).toBe("x");
  });
  it("flags Vietnamese queries", () => {
    expect(cleanEntry({ headword: "compressor", senses: raw.senses.slice(0, 1) }, "máy nén").from_vi).toBe(true);
  });
});

describe("mergeSenses", () => {
  const s = (m: string, ex = "a") => ({ pos: "v", meaning_vi: m, example: ex, example_vi: "", image_query: null });
  it("adds new senses and skips ones with the same meaning", () => {
    expect(mergeSenses([s("Ngắt (máy)")], [s("ngắt (máy) ", "b"), s("chuyến đi", "c")])).toHaveLength(2);
    expect(mergeSenses(undefined, [s("bàn giao")])).toHaveLength(1);
  });
});

describe("flashcard direction", () => {
  it("alternates by review count when a Vietnamese meaning exists", () => {
    expect(cardDirection({ reps: 0, meaning: "máy nén", kind: "word" })).toBe("en-vi");
    expect(cardDirection({ reps: 1, meaning: "máy nén", kind: "word" })).toBe("vi-en");
    expect(cardDirection({ reps: 1, kind: "word" })).toBe("en-vi");
    expect(cardDirection({ reps: 1, meaning: "câu", kind: "sentence" })).toBe("en-vi");
  });
});

describe("blankWord", () => {
  it("hides the word and its inflections", () => {
    expect(blankWord("The pump tripped twice. Trip it again.", "trip")).toBe("The pump ____ twice. ____ it again.");
    expect(blankWord("She handed over the shift.", "hand over")).toBe("She ____ the shift.");
    expect(blankWord("Check both valves now.", "valve")).toBe("Check both ____ now.");
  });
});

describe("checkAnswer", () => {
  it("accepts case, inflections and phrases", () => {
    expect(checkAnswer("Compressor", "compressor")).toBe(true);
    expect(checkAnswer("valves", "valve")).toBe(true);
    expect(checkAnswer("tripping", "trip")).toBe(true);
    expect(checkAnswer("handed over", "hand over")).toBe(true);
    expect(checkAnswer("Hand over.", "hand over")).toBe(true);
  });
  it("allows one typo only in long words", () => {
    expect(checkAnswer("compresor", "compressor")).toBe(true);
    expect(checkAnswer("vale", "valve")).toBe(false);
  });
  it("rejects wrong or empty answers", () => {
    expect(checkAnswer("pump", "compressor")).toBe(false);
    expect(checkAnswer("", "compressor")).toBe(false);
    expect(checkAnswer("hand", "hand over")).toBe(false);
  });
});

describe("prompt", () => {
  it("asks for 1-4 common senses and marks Vietnamese lookups", () => {
    const p = buildDictionaryPrompt("máy nén", true);
    expect(p.system).toMatch(/1.?4/);
    expect(p.user).toContain("máy nén");
    expect(p.user).toMatch(/tiếng Việt/i);
  });
});
