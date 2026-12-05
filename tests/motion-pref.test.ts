import { describe, expect, it } from "vitest";
import { motionReduced, parseMotionPref } from "@/lib/motion-pref";

describe("motion preference", () => {
  it("follows Windows unless the learner chose on or off", () => {
    expect(motionReduced("auto", true)).toBe(true);
    expect(motionReduced("auto", false)).toBe(false);
    expect(motionReduced("on", true)).toBe(false);
    expect(motionReduced("off", false)).toBe(true);
  });
  it("reads unknown stored values as auto", () => {
    expect(parseMotionPref("on")).toBe("on");
    expect(parseMotionPref(null)).toBe("auto");
    expect(parseMotionPref("weird")).toBe("auto");
  });
});
