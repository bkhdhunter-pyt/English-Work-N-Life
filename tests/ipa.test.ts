import { describe, expect, it } from "vitest";
import { wordToIpa } from "@/lib/ipa";

describe("wordToIpa", () => {
  it("converts with primary stress before the stressed syllable onset", () => {
    expect(wordToIpa("today")).toBe("təˈdeɪ");
  });
  it("uses the maximal onset for consonant clusters", () => {
    expect(wordToIpa("explain")).toBe("ɪkˈspleɪn");
  });
  it("omits stress marks on one-syllable words", () => {
    expect(wordToIpa("bone")).toBe("boʊn");
  });
  it("ignores punctuation and curly apostrophes", () => {
    expect(wordToIpa("Hello,")).not.toBeNull();
    expect(wordToIpa("I’d")).toBe("aɪd");
  });
  it("returns null for unknown words", () => {
    expect(wordToIpa("xqzt")).toBeNull();
  });
});
