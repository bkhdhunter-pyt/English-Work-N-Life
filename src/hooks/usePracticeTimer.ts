"use client";

import { useCallback, useEffect, useRef } from "react";
import { addPractice } from "@/lib/db";
import type { Activity } from "@/lib/stats";

const IDLE_MS = 60_000;
const FLUSH_EVERY = 15;

/** Counts seconds of real practice: the tab is visible and the learner interacted within the last minute. */
export function usePracticeTimer(activity: Activity) {
  const lastPing = useRef(0);
  const pending = useRef(0);

  const flush = useCallback(() => {
    const s = pending.current;
    pending.current = 0;
    if (s > 0) void addPractice(activity, s);
  }, [activity]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastPing.current < IDLE_MS) {
        pending.current += 1;
        if (pending.current >= FLUSH_EVERY) flush();
      }
    }, 1000);
    const onHide = () => flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pagehide", onHide);
      flush();
    };
  }, [flush]);

  return useCallback(() => {
    lastPing.current = Date.now();
  }, []);
}
