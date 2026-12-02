import { describe, expect, it } from "vitest";
import { clampContext, notesForContext, recentWorkLog, workLogContext, workLogOpener } from "@/lib/tutor/context";
import type { TutorNote, WorkLogEntry } from "@/lib/tutor/types";

const entry = (date: string, p: Partial<WorkLogEntry> = {}): WorkLogEntry => ({ date, done: [], ongoing: [], planned: [], updatedAt: 1, ...p });

describe("recentWorkLog", () => {
  const rows = [
    entry("2026-12-08", { done: ["A"] }),
    entry("2026-12-09", { done: ["B"] }),
    entry("2026-12-10", { ongoing: ["C"] }),
    entry("2026-12-11", { planned: ["D"] }),
    entry("2026-12-12", { planned: ["future"] }),
    entry("2026-12-07", {}),
  ];
  it("keeps the last 3 days up to today, newest first", () => {
    expect(recentWorkLog(rows, "2026-12-11").map((r) => r.date)).toEqual(["2026-12-11", "2026-12-10", "2026-12-09"]);
  });
  it("drops empty entries", () => {
    expect(recentWorkLog([entry("2026-12-11"), entry("2026-12-10", { done: ["x"] })], "2026-12-11").map((r) => r.date)).toEqual(["2026-12-10"]);
  });
});

describe("workLogContext", () => {
  it("formats each day and keeps acronyms", () => {
    const text = workLogContext([entry("2026-12-10", { done: ["Isolated PSV-101"], ongoing: ["MoC for TAR"], planned: ["Issue PTW"] })]);
    expect(text).toBe("2026-12-10 — Done: Isolated PSV-101; Ongoing: MoC for TAR; Planned: Issue PTW");
  });
});

describe("workLogOpener", () => {
  it("asks about yesterday's planned items first", () => {
    const rows = [entry("2026-12-10", { planned: ["Issue PTW for PSV-101"], ongoing: ["MoC for TAR"] })];
    const o = workLogOpener(rows, "Tùng", "2026-12-11")!;
    expect(o).toContain("Tùng");
    expect(o).toContain("Issue PTW for PSV-101");
  });
  it("falls back to the latest ongoing item", () => {
    const o = workLogOpener([entry("2026-12-11", { ongoing: ["Compressor overhaul"] })], "Tùng", "2026-12-11")!;
    expect(o).toContain("Compressor overhaul");
  });
  it("returns null with nothing to ask about", () => {
    expect(workLogOpener([], "Tùng", "2026-12-11")).toBeNull();
    expect(workLogOpener([entry("2026-12-11", { done: ["x"] })], "Tùng", "2026-12-11")).toBeNull();
  });
});

describe("notesForContext", () => {
  const notes: TutorNote[] = Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, mode: i % 2 ? "offshore" : "onshore", text: `note ${i}`, createdAt: i }));
  it("keeps the same mode, newest first, at most 10", () => {
    const on = notesForContext(notes, "onshore");
    expect(on).toEqual(["note 12", "note 10", "note 8", "note 6", "note 4", "note 2", "note 0"]);
    const many = notesForContext(
      Array.from({ length: 20 }, (_, i) => ({ id: `${i}`, mode: "offshore" as const, text: `n${i}`, createdAt: i })),
      "offshore",
    );
    expect(many).toHaveLength(10);
    expect(many[0]).toBe("n19");
  });
});

describe("clampContext", () => {
  it("joins blocks and stays within the limit, cutting at a line break", () => {
    const a = "A".repeat(600);
    const b = Array.from({ length: 20 }, (_, i) => `line ${i} ${"b".repeat(60)}`).join("\n");
    const c = "C".repeat(800);
    const out = clampContext([a, b, c], 1500);
    expect(out.length).toBeLessThanOrEqual(1500);
    expect(out.startsWith(a)).toBe(true);
    expect(out.endsWith("\n")).toBe(false);
  });
  it("skips empty blocks", () => {
    expect(clampContext(["", "x", "  "])).toBe("x");
  });
});
