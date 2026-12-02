"use client";

import { useStored } from "@/hooks/useStored";
import type { TutorProfile } from "./types";
import { DEFAULT_PROFILE } from "./defaults";

export { DEFAULT_PROFILE };

export const PROFILE_KEY = "ewl-tutor-profile";

export function useTutorProfile(): [TutorProfile, (patch: Partial<TutorProfile>) => void] {
  const [stored, setStored] = useStored<TutorProfile>(PROFILE_KEY, DEFAULT_PROFILE);
  const profile = { ...DEFAULT_PROFILE, ...stored };
  return [profile, (patch) => setStored({ ...profile, ...patch })];
}
