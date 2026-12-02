"use client";

import { decodeToMono16k, TARGET_RATE } from "./audio";
import { analyzeSignal, fluencyMetrics } from "./fluency";
import type { FluencyMetrics } from "./tutor/types";

/** Fluency of one recording, measured in the browser. Null if the audio can't be decoded or is too short. */
export async function measureFluency(blob: Blob, transcript: string): Promise<FluencyMetrics | null> {
  try {
    const pcm = await decodeToMono16k(blob);
    if (pcm.length < TARGET_RATE / 2) return null;
    return fluencyMetrics(analyzeSignal(pcm, TARGET_RATE), transcript);
  } catch {
    return null;
  }
}
