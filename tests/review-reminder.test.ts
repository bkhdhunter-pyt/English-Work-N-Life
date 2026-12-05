import { describe, expect, it } from "vitest";
import { countDueInBackup, shouldNotify } from "@/lib/review-reminder";

describe("shouldNotify", () => {
  const base = { enabled: true, permission: "granted" as const, due: 3, lastDate: "2026-12-04", today: "2026-12-05" };
  it("notifies at most once a day, only when enabled, allowed and something is due", () => {
    expect(shouldNotify(base)).toBe(true);
    expect(shouldNotify({ ...base, lastDate: "2026-12-05" })).toBe(false);
    expect(shouldNotify({ ...base, due: 0 })).toBe(false);
    expect(shouldNotify({ ...base, enabled: false })).toBe(false);
    expect(shouldNotify({ ...base, permission: "default" })).toBe(false);
    expect(shouldNotify({ ...base, permission: "unsupported" })).toBe(false);
    expect(shouldNotify({ ...base, lastDate: null })).toBe(true);
  });
});

describe("countDueInBackup", () => {
  const now = Date.UTC(2026, 11, 5, 0, 30);
  it("counts due cards and lists the 3 most overdue", () => {
    const backup = JSON.stringify({
      app: "english-work-life",
      version: 3,
      data: {
        vocab: [
          { text: "valve", due: now - 1000 },
          { text: "trip", due: 0 },
          { text: "later", due: now + 86_400_000 },
          { text: "compressor", due: now - 5000 },
          { text: "hand over", due: now - 9000 },
        ],
      },
    });
    expect(countDueInBackup(backup, now)).toEqual({ count: 4, words: ["trip", "hand over", "compressor"] });
  });
  it("returns nothing for a broken or empty backup", () => {
    expect(countDueInBackup("{oops", now)).toEqual({ count: 0, words: [] });
    expect(countDueInBackup(JSON.stringify({ data: {} }), now)).toEqual({ count: 0, words: [] });
    expect(countDueInBackup(JSON.stringify({ data: { vocab: [{ text: "x" }, null, { due: 1 }] } }), now)).toEqual({ count: 1, words: [""] });
  });
});
