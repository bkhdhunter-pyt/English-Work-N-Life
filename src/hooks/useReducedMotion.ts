"use client";

import { useSyncExternalStore } from "react";
import { loadMotionPref, MOTION_PREF_EVENT, motionReduced } from "@/lib/motion-pref";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  window.addEventListener(MOTION_PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
    window.removeEventListener(MOTION_PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** True when animations should be skipped: the app setting, or Windows' "Animation effects" when the setting is "auto". False on the server. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => motionReduced(loadMotionPref(), window.matchMedia(QUERY).matches), () => false);
}
