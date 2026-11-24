import { describe, expect, it } from "vitest";
import { parseVideoId } from "@/lib/youtube/url";

describe("parseVideoId", () => {
  const ID = "iG9CE55wbtY";
  it.each([
    [`https://www.youtube.com/watch?v=${ID}&t=30s`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://m.youtube.com/watch?list=PL1&v=${ID}`],
    [`  ${ID}  `],
    [`youtube.com/watch?v=${ID}`],
  ])("extracts the id from %s", (input) => {
    expect(parseVideoId(input)).toBe(ID);
  });

  it.each([["hello"], [""], ["https://example.com/watch?v=abc"]])("returns null for %s", (input) => {
    expect(parseVideoId(input)).toBeNull();
  });
});
