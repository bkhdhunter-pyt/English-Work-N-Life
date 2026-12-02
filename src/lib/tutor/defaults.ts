import type { TutorProfile } from "./types";

/** Defaults for the project owner; editable in Settings → Hồ sơ E-Tutor. */
export const DEFAULT_PROFILE: TutorProfile = {
  name: "Tùng",
  role: "Operations Supervisor",
  workplace: "an offshore gas platform",
  level: "B2",
  goals_vi: "Nói tiếng Anh tự tin trong công việc offshore (họp, báo cáo, quản lý đội) và trong đời sống.",
  tutorName: "Alex",
  hitch: { startDate: "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" },
  modeOverride: null,
  strictness: "normal",
};
