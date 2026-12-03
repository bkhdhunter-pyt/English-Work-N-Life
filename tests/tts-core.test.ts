import { describe, expect, it } from "vitest";
import { kokoroVoiceFor, LruCache, sanitizeForTts, splitSentences, ttsCacheKey } from "@/lib/tts-core";

describe("kokoroVoiceFor", () => {
  it.each([
    ["en-US", "female", "af_heart"],
    ["en-US", "male", "am_michael"],
    ["en-GB", "female", "bf_emma"],
    ["en-GB", "male", "bm_george"],
  ] as const)("%s %s → %s", (accent, gender, voice) => {
    expect(kokoroVoiceFor({ accent, gender })).toBe(voice);
  });
  it("uses an explicitly chosen voice", () => {
    expect(kokoroVoiceFor({ accent: "en-US", gender: "female", kokoroVoice: "af_bella" })).toBe("af_bella");
  });
});

describe("ttsCacheKey", () => {
  it("ignores extra whitespace but not speed or voice", () => {
    expect(ttsCacheKey(" Hello   there ", "af_heart", 1)).toBe(ttsCacheKey("Hello there", "af_heart", 1));
    expect(ttsCacheKey("Hello", "af_heart", 1)).not.toBe(ttsCacheKey("Hello", "af_heart", 0.75));
    expect(ttsCacheKey("Hello", "af_heart", 1)).not.toBe(ttsCacheKey("Hello", "bf_emma", 1));
  });
});

describe("sanitizeForTts", () => {
  it("drops emoji and control characters and collapses spaces", () => {
    expect(sanitizeForTts("Great   job! 🎉🎉\u0007")).toBe("Great job!");
  });
  it("cuts long text at a sentence boundary within the limit", () => {
    const long = Array.from({ length: 60 }, (_, i) => `This is sentence number ${i}.`).join(" ");
    const out = sanitizeForTts(long, 600);
    expect(out.length).toBeLessThanOrEqual(600);
    expect(out.endsWith(".")).toBe(true);
  });
  it("returns an empty string for emoji-only text", () => {
    expect(sanitizeForTts("🙂👍")).toBe("");
  });
});

describe("LruCache", () => {
  it("evicts the least recently used entry and reports it", () => {
    const evicted: string[] = [];
    const c = new LruCache<string>(2, (v) => evicted.push(v));
    c.set("a", "A");
    c.set("b", "B");
    expect(c.get("a")).toBe("A"); // a is now most recent
    c.set("c", "C");
    expect(evicted).toEqual(["B"]);
    expect(c.get("b")).toBeUndefined();
    c.clear();
    expect(evicted.sort()).toEqual(["A", "B", "C"]);
  });
});

describe("splitSentences", () => {
  it("splits on sentence ends", () => {
    expect(splitSentences("Liverpool is a great choice. Did Salah score twice?")).toEqual(["Liverpool is a great choice.", "Did Salah score twice?"]);
  });
  it("does not split decimals, e.g. or abbreviations, and merges short pieces backwards", () => {
    expect(splitSentences("Pressure was 3.5 bar, e.g. normal. OK.")).toEqual(["Pressure was 3.5 bar, e.g. normal. OK."]);
    expect(splitSentences("Mr. Smith flew to the U.K. last week. He loved the food there.")).toEqual(["Mr. Smith flew to the U.K. last week.", "He loved the food there."]);
  });
  it("merges a short first piece into the next one", () => {
    expect(splitSentences("Nice! What happened next?")).toEqual(["Nice! What happened next?"]);
  });
  it("keeps closing quotes with their sentence", () => {
    expect(splitSentences('He said "stop the pump now." Then we waited for the call.')).toEqual(['He said "stop the pump now."', "Then we waited for the call."]);
  });
  it("handles empty text and text without punctuation", () => {
    expect(splitSentences("  ")).toEqual([]);
    expect(splitSentences("no punctuation here at all")).toEqual(["no punctuation here at all"]);
  });
});
