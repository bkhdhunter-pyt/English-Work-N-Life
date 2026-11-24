import { describe, expect, it } from "vitest";
import { lastNDays, streak } from "@/lib/stats";

describe("streak", () => {
  it("counts consecutive days ending today", () => {
    expect(streak(["2026-11-22", "2026-11-23", "2026-11-24"], "2026-11-24")).toBe(3);
  });
  it("still counts a streak that ended yesterday", () => {
    expect(streak(["2026-11-22", "2026-11-23"], "2026-11-24")).toBe(2);
  });
  it("stops at a gap", () => {
    expect(streak(["2026-11-20", "2026-11-23", "2026-11-24"], "2026-11-24")).toBe(2);
  });
  it("is 0 when neither today nor yesterday was practiced", () => {
    expect(streak(["2026-11-20"], "2026-11-24")).toBe(0);
  });
  it("crosses month boundaries", () => {
    expect(streak(["2026-10-31", "2026-11-01"], "2026-11-01")).toBe(2);
  });
});

describe("lastNDays", () => {
  it("lists N day keys ending today, oldest first", () => {
    expect(lastNDays("2026-11-02", 3)).toEqual(["2026-10-31", "2026-11-01", "2026-11-02"]);
  });
});
