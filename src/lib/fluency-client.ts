"use client";

import { decodeToMono16k, TARGET_RATE } from "./audio";
import { analyzeSignal, analyzeWords, fluencyMetrics } from "./fluency";
import type { FluencyMetrics } from "./tutor/types";

/**
 * Fluency of one recording. With Whisper word timestamps, pauses come from the gaps between words;
 * otherwise from the loudness of the audio. Null if the audio can't be decoded or is too short.
 */
export async function measureFluency(blob: Blob, transcript: string, words?: { start: number; end: number }[]): Promise<FluencyMetrics | null> {
  if (words && words.length > 0) return fluencyMetrics(analyzeWords(words), transcript);
  try {
    const pcm = await decodeToMono16k(blob);
    if (pcm.length < TARGET_RATE / 2) return null;
    return fluencyMetrics(analyzeSignal(pcm, TARGET_RATE), transcript);
  } catch {
    return null;
  }
}
