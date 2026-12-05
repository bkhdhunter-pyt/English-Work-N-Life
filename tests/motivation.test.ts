import { describe, expect, it } from "vitest";
import { pickDailyQuote, revealSchedule, shouldShowMotivation } from "@/lib/motivation";

describe("shouldShowMotivation", () => {
  const base = { enabled: true, lastDate: "2026-12-04", today: "2026-12-05", path: "/" };
  it("shows once a day, when enabled, never on the unlock page", () => {
    expect(shouldShowMotivation(base)).toBe(true);
    expect(shouldShowMotivation({ ...base, lastDate: "2026-12-05" })).toBe(false);
    expect(shouldShowMotivation({ ...base, enabled: false })).toBe(false);
    expect(shouldShowMotivation({ ...base, path: "/unlock" })).toBe(false);
    expect(shouldShowMotivation({ ...base, lastDate: null })).toBe(true);
  });
});

describe("pickDailyQuote", () => {
  it("is stable for a day and skips recent quotes", () => {
    expect(pickDailyQuote("2026-12-05", [], 100)).toBe(pickDailyQuote("2026-12-05", [], 100));
    const recent = [0, 1, 2, 3, 4, 5, 6];
    for (let d = 1; d <= 28; d++) {
      const i = pickDailyQuote(`2026-12-${String(d).padStart(2, "0")}`, recent, 10);
      expect(i).toBeGreaterThanOrEqual(7);
      expect(i).toBeLessThan(10);
    }
  });
  it("survives a tiny list and broken cache data", () => {
    expect(pickDailyQuote("2026-12-05", [0], 1)).toBe(0);
    const i = pickDailyQuote("2026-12-05", "garbage", 100);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(100);
  });
  it("spreads days over the list", () => {
    const seen = new Set(Array.from({ length: 30 }, (_, d) => pickDailyQuote(`2027-01-${String(d + 1).padStart(2, "0")}`, [], 100)));
    expect(seen.size).toBeGreaterThan(15);
  });
});

describe("revealSchedule", () => {
  it("paces words and pauses after punctuation", () => {
    const s = revealSchedule("Learn. Grow, now", 1);
    expect(s).toHaveLength(3);
    expect(s[0]).toBe(0);
    expect(s[1]).toBeCloseTo(1000 / 3 + 350);
    expect(s[2]).toBeCloseTo(s[1] + 1000 / 3 + 150);
    expect(revealSchedule("Learn. Grow, now", 2)[2]).toBeCloseTo(s[2] / 2);
    expect(revealSchedule("   ", 1)).toEqual([]);
  });
});
