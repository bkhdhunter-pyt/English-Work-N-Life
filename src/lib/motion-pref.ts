/** "auto" follows Windows' "Animation effects" (prefers-reduced-motion); "on"/"off" override it for this app. */
export type MotionPref = "auto" | "on" | "off";

export const MOTION_PREF_KEY = "ewl-motion";
export const MOTION_PREF_EVENT = "ewl-motion-change";

export function parseMotionPref(v: string | null): MotionPref {
  return v === "on" || v === "off" ? v : "auto";
}

export function motionReduced(pref: MotionPref, osReduced: boolean): boolean {
  return pref === "auto" ? osReduced : pref === "off";
}

export function loadMotionPref(): MotionPref {
  try {
    return parseMotionPref(localStorage.getItem(MOTION_PREF_KEY));
  } catch {
    return "auto";
  }
}

export function saveMotionPref(p: MotionPref): void {
  localStorage.setItem(MOTION_PREF_KEY, p);
  window.dispatchEvent(new Event(MOTION_PREF_EVENT));
}
