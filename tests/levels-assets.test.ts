import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100];
const dir = join(process.cwd(), "public", "levels");

describe("optimized tree images", () => {
  it("has exactly one WebP per stage", () => {
    for (const n of STAGES) expect(existsSync(join(dir, `lv${n}.webp`)), `lv${n}.webp`).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(STAGES.map((n) => `lv${n}.webp`).sort());
  });
  it("stays under 3 MB in total", () => {
    const total = readdirSync(dir).reduce((s, f) => s + statSync(join(dir, f)).size, 0);
    expect(total).toBeLessThan(3 * 1024 * 1024);
  });
});
