import { describe, expect, it } from "vitest";
import { buildSentences, sentencesFromManual, sentencesFromWords, splitLong } from "@/lib/transcript/segment";
import type { Sentence, TimedWord } from "@/lib/transcript/types";

describe("sentencesFromManual", () => {
  it("splits across events and interpolates times by character", () => {
    const s = sentencesFromManual([
      { startMs: 0, durMs: 2000, text: "Good morning. How are" },
      { startMs: 2000, durMs: 2000, text: "you? Fine." },
    ]);
    expect(s.map((x) => x.text)).toEqual(["Good morning.", "How are you?", "Fine."]);
    expect(s[0].start).toBe(0);
    expect(s[1].start).toBeCloseTo(1.333, 2);
    expect(s[1].end).toBeCloseTo(2.8, 2);
    expect(s[2].end).toBe(4);
  });

  it("does not split on titles, initials or decimals", () => {
    const s = sentencesFromManual([{ startMs: 0, durMs: 3000, text: "Mr. Smith from the U.S. arrived at 3.5 pm." }]);
    expect(s).toHaveLength(1);
  });

  it("drops sound tags like [Music] and (Applause)", () => {
    const s = sentencesFromManual([
      { startMs: 0, durMs: 1000, text: "[Music]" },
      { startMs: 1000, durMs: 2000, text: "(Applause) Thank you." },
    ]);
    expect(s.map((x) => x.text)).toEqual(["Thank you."]);
  });

  it("never lets a sentence end after the next one starts", () => {
    const s = sentencesFromManual([
      { startMs: 0, durMs: 5000, text: "First one." },
      { startMs: 2000, durMs: 1000, text: "Second one." },
    ]);
    expect(s[0].end).toBeLessThanOrEqual(s[1].start);
  });
});

describe("sentencesFromWords", () => {
  const words: TimedWord[] = [
    { text: "good", startMs: 0 },
    { text: "morning", startMs: 300 },
    { text: "everyone", startMs: 600 },
    { text: "how", startMs: 2000 },
    { text: "are", startMs: 2300 },
    { text: "you", startMs: 2500 },
  ];

  it("breaks on long pauses when no punctuation is available", () => {
    const s = sentencesFromWords(words, undefined, 3000);
    expect(s.map((x) => x.text)).toEqual(["good morning everyone", "how are you"]);
    expect(s[1].start).toBe(2);
    expect(s[1].end).toBe(3);
  });

  it("uses punctuated text to find sentence boundaries", () => {
    const s = sentencesFromWords(words.slice(0, 3).concat(words.slice(3)), "Good morning, everyone. How are you?", 3000);
    expect(s.map((x) => x.text)).toEqual(["Good morning, everyone.", "How are you?"]);
    expect(s[1].start).toBe(2);
    expect(s[0].end).toBe(2);
  });

  it("cuts very long unpunctuated runs at 18 words", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ text: `w${i}`, startMs: i * 200 }));
    const s = sentencesFromWords(many, undefined, 7000);
    expect(s[0].text.split(" ")).toHaveLength(18);
    expect(s).toHaveLength(2);
  });
});

describe("splitLong", () => {
  it("splits a 40-word sentence at the comma into parts of at most 25 words", () => {
    const first = Array.from({ length: 20 }, (_, i) => `a${i}`).join(" ") + ",";
    const second = Array.from({ length: 20 }, (_, i) => `b${i}`).join(" ") + ".";
    const s: Sentence = { index: 0, start: 0, end: 20, text: `${first} ${second}` };
    const parts = splitLong(s, 25);
    expect(parts).toHaveLength(2);
    expect(parts[0].text.endsWith("a19,")).toBe(true);
    expect(parts[0].start).toBe(0);
    expect(parts[0].end).toBe(parts[1].start);
    expect(parts[1].end).toBe(20);
    parts.forEach((p) => expect(p.text.split(" ").length).toBeLessThanOrEqual(25));
  });

  it("keeps short sentences untouched", () => {
    const s: Sentence = { index: 0, start: 1, end: 2, text: "Short one." };
    expect(splitLong(s)).toEqual([s]);
  });
});

describe("buildSentences", () => {
  it("numbers sentences from 0 in order", () => {
    const s = buildSentences({
      events: [{ startMs: 0, durMs: 2000, text: "One. Two. Three." }],
      source: "manual",
    });
    expect(s.map((x) => x.index)).toEqual([0, 1, 2]);
  });
});
