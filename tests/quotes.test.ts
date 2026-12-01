import { describe, expect, it } from "vitest";
import { QUOTES, quoteOfDay, quoteFor } from "@/lib/quotes";

describe("quotes", () => {
  it("has all 100 quotes from Encouragement.docx in 5 groups", () => {
    expect(QUOTES).toHaveLength(100);
    expect(new Set(QUOTES.map((q) => q.group)).size).toBe(5);
  });
  it("has clean text (no HTML entities or broken characters)", () => {
    for (const q of QUOTES) {
      expect(q.text).not.toMatch(/&amp;|&quot;|\uFFFD/);
      expect(q.text.trim()).toBe(q.text);
    }
  });
  it("splits the author from famous quotes", () => {
    expect(QUOTES[0]).toEqual({
      text: "Education is the most powerful weapon which you can use to change the world.",
      author: "Nelson Mandela",
      group: "From Famous Thinkers & Leaders",
    });
  });
  it("picks a stable quote per day that changes the next day", () => {
    expect(quoteOfDay("2026-12-01")).toBe(quoteOfDay("2026-12-01"));
    expect(quoteOfDay("2026-12-01")).not.toBe(quoteOfDay("2026-12-02"));
  });
  it("picks a quote for any number", () => {
    expect(QUOTES).toContain(quoteFor(123456));
  });
});
