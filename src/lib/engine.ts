"use client";

import { useStored } from "@/hooks/useStored";
import { isEngine, type Engine } from "@/lib/llm/types";

export const ENGINE_KEY = "ewl-engine";
export const DEFAULT_ENGINE: Engine = "auto";

/** The learner's engine choice (Local / Cloud / Auto), persisted in localStorage. */
export function useEngine(): [Engine, (e: Engine) => void] {
  return useStored<Engine>(ENGINE_KEY, DEFAULT_ENGINE);
}

/** Read the engine outside React (e.g. right before a fetch). */
export function currentEngine(): Engine {
  try {
    const v = JSON.parse(localStorage.getItem(ENGINE_KEY) ?? "null");
    return isEngine(v) ? v : DEFAULT_ENGINE;
  } catch {
    return DEFAULT_ENGINE;
  }
}
