import { describe, expect, it } from "vitest";
import { newCard, review } from "@/lib/srs";

const DAY = 86_400_000;
const now = new Date("2026-11-24T08:00:00Z");

describe("review (SM-2)", () => {
  it("Good on a new card schedules 1 day, then 6 days", () => {
    const c1 = review(newCard(now), 2, now);
    expect(c1.interval).toBe(1);
    expect(c1.due).toBe(now.getTime() + DAY);
    const c2 = review(c1, 2, now);
    expect(c2.interval).toBe(6);
  });

  it("Again resets repetitions and brings the card back tomorrow", () => {
    const learned = review(review(newCard(now), 2, now), 2, now);
    const c = review(learned, 0, now);
    expect(c.reps).toBe(0);
    expect(c.due).toBe(now.getTime() + DAY);
    expect(c.lapses).toBe(1);
  });

  it("Hard also comes back tomorrow", () => {
    const c = review(review(review(newCard(now), 2, now), 2, now), 1, now);
    expect(c.due).toBe(now.getTime() + DAY);
  });

  it("ease never drops below 1.3", () => {
    let c = newCard(now);
    for (let i = 0; i < 20; i++) c = review(c, 0, now);
    expect(c.ease).toBe(1.3);
  });

  it("Easy grows the interval faster than Good", () => {
    const good = review(review(newCard(now), 2, now), 2, now);
    const easy = review(review(newCard(now), 3, now), 3, now);
    expect(easy.interval).toBeGreaterThan(good.interval);
  });
});
