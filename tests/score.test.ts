import { describe, expect, it } from "vitest";
import { accuracy, alignWords, normalizeWord, splitWords } from "@/lib/score";

const statuses = (ref: string, hyp: string) => alignWords(splitWords(ref), splitWords(hyp)).map((r) => r.status);

describe("normalizeWord", () => {
  it("lowercases, strips punctuation and unifies apostrophes", () => {
    expect(normalizeWord("I’d,")).toBe("i'd");
    expect(normalizeWord('"Hello!"')).toBe("hello");
  });
  it("spells small numbers", () => {
    expect(normalizeWord("20")).toBe("twenty");
    expect(normalizeWord("42")).toBe("fortytwo");
  });
});

describe("alignWords", () => {
  it("treats curly and straight apostrophes the same", () => {
    const r = alignWords(splitWords("I’d like to look at bone,"), splitWords("I'd like to look at bone"));
    expect(r.every((x) => x.status === "correct")).toBe(true);
    expect(accuracy(r)).toBe(100);
  });

  it("an inserted word does not shift later words", () => {
    expect(statuses("I’d like to look at bone", "I like to look at the bone")).toEqual([
      "wrong", "correct", "correct", "correct", "correct", "correct",
    ]);
  });

  it("marks a skipped word as missing", () => {
    expect(statuses("a material possession", "a possession")).toEqual(["correct", "missing", "correct"]);
  });

  it("grades near misses as close and different words as wrong", () => {
    const r = alignWords(["milestone", "possession"], ["method", "possessance"]);
    expect(r.map((x) => x.status)).toEqual(["wrong", "close"]);
    expect(r[0].heard).toBe("method");
  });

  it("accepts digits for spelled numbers", () => {
    expect(statuses("twenty people", "20 people")).toEqual(["correct", "correct"]);
  });

  it("splits hyphenated words so recognizers that drop hyphens still match", () => {
    expect(statuses("a well-known fact", "a well known fact")).toEqual(["correct", "correct", "correct", "correct"]);
  });
});

describe("accuracy", () => {
  it("counts close as half", () => {
    expect(accuracy([{ word: "a", status: "correct" }, { word: "b", status: "close" }])).toBe(75);
  });
  it("is 0 for an empty list", () => {
    expect(accuracy([])).toBe(0);
  });
});
