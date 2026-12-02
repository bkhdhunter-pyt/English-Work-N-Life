import { describe, expect, it } from "vitest";
import { BENCHMARK_PROMPT, BENCHMARK_SECONDS, benchmarkDue } from "@/lib/tutor/benchmark";
import { DEFAULT_PROFILE } from "@/lib/tutor/defaults";

const hitch = { startDate: "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" as const };

describe("benchmarkDue", () => {
  it("no schedule: due when never done or last is 21+ days ago", () => {
    const p = { ...DEFAULT_PROFILE, hitch: null };
    expect(benchmarkDue(p, "2026-12-02", [])).toBe(true);
    expect(benchmarkDue(p, "2026-12-02", ["2026-11-22"])).toBe(false);
    expect(benchmarkDue(p, "2026-12-02", ["2026-11-11"])).toBe(true);
  });

  it("with schedule: due in the first 3 days of a hitch until done", () => {
    const p = { ...DEFAULT_PROFILE, hitch };
    expect(benchmarkDue(p, "2026-12-10", ["2026-11-18"])).toBe(true); // offshore day 2
    expect(benchmarkDue(p, "2026-12-10", ["2026-12-09"])).toBe(false); // done on day 1
    expect(benchmarkDue(p, "2026-12-15", ["2026-11-18"])).toBe(false); // day 7: window passed
  });

  it("with schedule: never done at all is always due", () => {
    expect(benchmarkDue({ ...DEFAULT_PROFILE, hitch }, "2026-12-02", [])).toBe(true);
  });

  it("has a fixed 2-minute prompt", () => {
    expect(BENCHMARK_SECONDS).toBe(120);
    expect(BENCHMARK_PROMPT).toMatch(/^Introduce yourself and your job\./);
  });
});
