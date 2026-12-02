import { describe, expect, it } from "vitest";
import { currentMode, hitchInfo } from "@/lib/tutor/mode";
import type { TutorProfile } from "@/lib/tutor/types";

const base: TutorProfile = {
  name: "Tùng",
  role: "Operations Supervisor",
  workplace: "offshore gas platform",
  level: "B2",
  goals_vi: "",
  tutorName: "Alex",
  hitch: { startDate: "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" },
  modeOverride: null,
  strictness: "normal",
};

describe("currentMode (21/21 hitch starting onshore on 2026-11-18)", () => {
  it.each([
    ["2026-11-18", "onshore"],
    ["2026-12-02", "onshore"],
    ["2026-12-08", "onshore"],
    ["2026-12-09", "offshore"],
    ["2026-12-29", "offshore"],
    ["2026-12-30", "onshore"],
    ["2026-11-17", "offshore"],
  ] as const)("%s → %s", (day, mode) => {
    expect(currentMode(base, day)).toBe(mode);
  });

  it("lets a manual override win", () => {
    expect(currentMode({ ...base, modeOverride: "offshore" }, "2026-12-02")).toBe("offshore");
  });
  it("defaults to onshore with no schedule", () => {
    expect(currentMode({ ...base, hitch: null }, "2026-12-02")).toBe("onshore");
  });
  it("flips when the first hitch is offshore", () => {
    expect(currentMode({ ...base, hitch: { ...base.hitch!, firstIs: "offshore" } }, "2026-12-02")).toBe("offshore");
  });
});

describe("hitchInfo", () => {
  it("reports the day of the hitch and the next switch", () => {
    expect(hitchInfo(base, "2026-12-02")).toEqual({ mode: "onshore", dayOf: 15, length: 21, daysLeft: 7, nextSwitch: "2026-12-09" });
    expect(hitchInfo(base, "2026-12-09")).toMatchObject({ mode: "offshore", dayOf: 1, daysLeft: 21, nextSwitch: "2026-12-30" });
  });
  it("is null without a schedule", () => {
    expect(hitchInfo({ ...base, hitch: null }, "2026-12-02")).toBeNull();
  });
});
