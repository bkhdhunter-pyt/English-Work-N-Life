import { describe, expect, it } from "vitest";
import { analyzeSignal, analyzeWords, countFillers, fluencyMetrics, summarizeFluency, weeklyFluency, wordCount } from "@/lib/fluency";

const RATE = 16000;
const tone = (sec: number, amp = 0.3) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => amp * Math.sin((2 * Math.PI * 220 * i) / RATE));
const silence = (sec: number) => new Float32Array(Math.round(sec * RATE));
const concat = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

describe("analyzeSignal", () => {
  it("pure silence has no speech", () => {
    expect(analyzeSignal(silence(2), RATE)).toEqual({ speechSeconds: 0, pauseCount: 0, longestPause: 0, pauseSeconds: 0 });
  });

  it("leading and trailing silence are not speech or pauses", () => {
    const r = analyzeSignal(concat(silence(0.5), tone(2), silence(3)), RATE);
    expect(r.speechSeconds).toBeCloseTo(2, 1);
    expect(r.pauseCount).toBe(0);
  });

  it("a 1 s gap counts as one pause", () => {
    const r = analyzeSignal(concat(tone(1), silence(1), tone(1)), RATE);
    expect(r.speechSeconds).toBeCloseTo(3, 1);
    expect(r.pauseCount).toBe(1);
    expect(r.longestPause).toBeCloseTo(1, 1);
    expect(r.pauseSeconds).toBeCloseTo(1, 1);
  });

  it("a 0.5 s gap is not a pause (threshold 700 ms)", () => {
    expect(analyzeSignal(concat(tone(1), silence(0.5), tone(1)), RATE).pauseCount).toBe(0);
  });

  it("works over steady background noise", () => {
    const sig = concat(tone(1), silence(1), tone(1)).map((v, i) => v + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.004);
    const r = analyzeSignal(sig, RATE);
    expect(r.pauseCount).toBe(1);
    expect(r.speechSeconds).toBeCloseTo(3, 1);
  });

  it("empty input is safe", () => {
    expect(analyzeSignal(new Float32Array(0), RATE).speechSeconds).toBe(0);
  });
});

describe("transcript metrics", () => {
  it("counts fillers but not 'like'", () => {
    expect(countFillers("um I mean we uh restart, you know, the train")).toBe(4);
    expect(countFillers("I like football and I like Liverpool")).toBe(0);
    expect(countFillers("Ummm, hmm, er... erm")).toBe(4);
  });

  it("counts words with letters or digits only", () => {
    expect(wordCount("  Train B tripped at 03:00 — PSV-101 ok ")).toBe(7);
    expect(wordCount("")).toBe(0);
  });

  it("wpm from words and speech time", () => {
    const m = fluencyMetrics({ speechSeconds: 4, pauseCount: 0, longestPause: 0, pauseSeconds: 0 }, "I think we should restart Train B today");
    expect(m).toMatchObject({ words: 8, wpm: 120, speechSeconds: 4 });
  });

  it("wpm is 0 when under 1 s of speech", () => {
    expect(fluencyMetrics({ speechSeconds: 0.4, pauseCount: 0, longestPause: 0, pauseSeconds: 0 }, "yes sir").wpm).toBe(0);
  });
});

describe("summaries", () => {
  it("summary weights by speech time", () => {
    const s = summarizeFluency([
      { words: 20, speechSeconds: 10, wpm: 120, pauseCount: 1, longestPause: 0.9, fillers: 1 },
      { words: 10, speechSeconds: 10, wpm: 60, pauseCount: 3, longestPause: 2.1, fillers: 0 },
    ]);
    expect(s).toEqual({ turns: 2, words: 30, speechSeconds: 20, wpm: 90, pausesPerMin: 12, longestPause: 2.1, fillers: 1 });
    expect(summarizeFluency([])).toBeNull();
  });

  it("ignores turns with no speech", () => {
    expect(summarizeFluency([{ words: 2, speechSeconds: 0, wpm: 0, pauseCount: 0, longestPause: 0, fillers: 0 }])).toBeNull();
  });

  it("weekly buckets start on Monday and include empty weeks", () => {
    const sum = (wpm: number) => ({ turns: 1, words: wpm, speechSeconds: 60, wpm, pausesPerMin: 2, longestPause: 1, fillers: 0 });
    const w = weeklyFluency(
      [
        { date: "2026-12-01", summary: sum(100) },
        { date: "2026-12-02", summary: sum(140) },
        { date: "2026-11-20", summary: sum(90) },
      ],
      "2026-12-02",
      3,
    );
    expect(w.map((x) => x.weekStart)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(w[2]).toMatchObject({ wpm: 120, pausesPerMin: 2, count: 2 });
    expect(w[1]).toMatchObject({ wpm: null, pausesPerMin: null, count: 0 });
    expect(w[0]).toMatchObject({ wpm: 90, count: 1 });
  });
});

describe("analyzeWords (Whisper word timestamps)", () => {
  const w = (s: number, e: number) => ({ word: "x", start: s, end: e });
  it("speech runs from the first word to the last; gaps over 0.7 s are pauses", () => {
    expect(analyzeWords([w(0.5, 0.9), w(1.0, 1.4), w(2.5, 2.9), w(3.0, 3.3)])).toEqual({ speechSeconds: 2.8, pauseCount: 1, longestPause: 1.1, pauseSeconds: 1.1 });
  });
  it("no words means no speech", () => {
    expect(analyzeWords([])).toEqual({ speechSeconds: 0, pauseCount: 0, longestPause: 0, pauseSeconds: 0 });
  });
  it("tolerates overlapping or out-of-order timestamps", () => {
    expect(analyzeWords([w(1.0, 1.5), w(0.2, 0.6), w(1.4, 2.0)])).toEqual({ speechSeconds: 1.8, pauseCount: 0, longestPause: 0, pauseSeconds: 0 });
  });
});
