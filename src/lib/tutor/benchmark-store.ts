"use client";

import { db, type Benchmark } from "@/lib/db";
import { decodeToMono16k, TARGET_RATE } from "@/lib/audio";
import { analyzeSignal, fluencyMetrics, summarizeFluency } from "@/lib/fluency";
import { dayKey } from "@/lib/stats";
import { BENCHMARK_PROMPT } from "./benchmark";

export const benchmarkAudioKey = (id: string) => `benchmark:${id}`;

/** Measure and store a benchmark recording (audio stays on this device). */
export async function saveBenchmark(blob: Blob | null, transcript: string): Promise<Benchmark> {
  let durationSec = 0;
  let fluency: Benchmark["fluency"] = null;
  if (blob) {
    try {
      const pcm = await decodeToMono16k(blob);
      durationSec = Math.round(pcm.length / TARGET_RATE);
      fluency = summarizeFluency([fluencyMetrics(analyzeSignal(pcm, TARGET_RATE), transcript)]);
    } catch {
      /* keep the transcript; metrics need decodable audio */
    }
  }
  const now = Date.now();
  const b: Benchmark = { id: crypto.randomUUID(), at: now, date: dayKey(new Date(now)), prompt: BENCHMARK_PROMPT, transcript, durationSec, fluency };
  await db.transaction("rw", db.benchmarks, db.recordings, async () => {
    await db.benchmarks.put(b);
    if (blob) await db.recordings.put({ key: benchmarkAudioKey(b.id), blob, at: now });
  });
  return b;
}

export async function deleteBenchmark(id: string): Promise<void> {
  await db.transaction("rw", db.benchmarks, db.recordings, async () => {
    await db.benchmarks.delete(id);
    await db.recordings.delete(benchmarkAudioKey(id));
  });
}
