import type { FluencyMetrics, FluencySummary } from "./tutor/types";

export interface SignalStats {
  speechSeconds: number;
  pauseCount: number;
  longestPause: number;
  pauseSeconds: number;
}

const FRAME_SEC = 0.02;
const PAUSE_SEC = 0.7;
const MIN_VOICED_FRAMES = 3;
const NONE: SignalStats = { speechSeconds: 0, pauseCount: 0, longestPause: 0, pauseSeconds: 0 };

const round1 = (n: number) => Math.round(n * 10) / 10;

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))];
}

/** Speech time and pauses from mono PCM: 20 ms frames, adaptive loudness threshold, pauses > 700 ms. */
export function analyzeSignal(pcm: Float32Array, sampleRate: number): SignalStats {
  const frame = Math.max(1, Math.round(FRAME_SEC * sampleRate));
  const n = Math.floor(pcm.length / frame);
  if (n === 0) return NONE;

  const db = new Array<number>(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) sum += pcm[i] * pcm[i];
    db[f] = 20 * Math.log10(Math.sqrt(sum / frame) + 1e-9);
  }
  const sorted = [...db].sort((a, b) => a - b);
  const floor = percentile(sorted, 0.1);
  const peak = percentile(sorted, 0.95);
  if (peak - floor < 6 || peak < -60) return NONE;
  const threshold = Math.max(floor + 0.3 * (peak - floor), -55);

  const voiced = db.map((d) => d > threshold);
  // Drop voiced blips shorter than 3 frames (clicks, pops).
  for (let f = 0; f < n; ) {
    if (!voiced[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end < n && voiced[end]) end++;
    if (end - f < MIN_VOICED_FRAMES) for (let k = f; k < end; k++) voiced[k] = false;
    f = end;
  }

  const first = voiced.indexOf(true);
  if (first < 0) return NONE;
  const last = voiced.lastIndexOf(true);

  let pauseCount = 0;
  let longest = 0;
  let total = 0;
  for (let f = first; f <= last; ) {
    if (voiced[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end <= last && !voiced[end]) end++;
    const sec = (end - f) * FRAME_SEC;
    if (sec > PAUSE_SEC) {
      pauseCount++;
      total += sec;
      longest = Math.max(longest, sec);
    }
    f = end;
  }

  return { speechSeconds: round1((last - first + 1) * FRAME_SEC), pauseCount, longestPause: round1(longest), pauseSeconds: round1(total) };
}

/** Speech time and pauses from word timestamps (local Whisper): more exact than loudness, and ignores background noise. */
export function analyzeWords(words: { start: number; end: number }[]): SignalStats {
  const sorted = words.filter((w) => w.end >= w.start).sort((a, b) => a.start - b.start);
  if (sorted.length === 0) return NONE;
  let pauseCount = 0;
  let longest = 0;
  let total = 0;
  let reached = sorted[0].end;
  for (const w of sorted.slice(1)) {
    const gap = w.start - reached;
    if (gap > PAUSE_SEC) {
      pauseCount++;
      total += gap;
      longest = Math.max(longest, gap);
    }
    reached = Math.max(reached, w.end);
  }
  return { speechSeconds: round1(reached - sorted[0].start), pauseCount, longestPause: round1(longest), pauseSeconds: round1(total) };
}

const FILLERS = /\b(?:um+|uh+|erm|er|hmm+|you know|i mean)\b/gi;

/** Filler words in a transcript. "like" is left out: too often a real word ("I like football"). */
export function countFillers(transcript: string): number {
  return transcript.match(FILLERS)?.length ?? 0;
}

export function wordCount(transcript: string): number {
  return transcript.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

export function fluencyMetrics(signal: SignalStats, transcript: string): FluencyMetrics {
  const words = wordCount(transcript);
  return {
    words,
    speechSeconds: signal.speechSeconds,
    wpm: signal.speechSeconds >= 1 ? Math.round((words / signal.speechSeconds) * 60) : 0,
    pauseCount: signal.pauseCount,
    longestPause: signal.longestPause,
    fillers: countFillers(transcript),
  };
}

type Countable = { words: number; speechSeconds: number; pauses: number; longestPause: number; fillers: number; turns: number };

function combine(items: Countable[]): FluencySummary | null {
  const spoken = items.filter((i) => i.speechSeconds > 0);
  const seconds = spoken.reduce((s, i) => s + i.speechSeconds, 0);
  if (seconds <= 0) return null;
  const words = spoken.reduce((s, i) => s + i.words, 0);
  const pauses = spoken.reduce((s, i) => s + i.pauses, 0);
  return {
    turns: spoken.reduce((s, i) => s + i.turns, 0),
    words,
    speechSeconds: round1(seconds),
    wpm: Math.round((words / seconds) * 60),
    pausesPerMin: round1((pauses / seconds) * 60),
    longestPause: Math.max(...spoken.map((i) => i.longestPause)),
    fillers: spoken.reduce((s, i) => s + i.fillers, 0),
  };
}

/** Totals over several turns; rates are weighted by speech time. Null when nothing was spoken. */
export function summarizeFluency(items: FluencyMetrics[]): FluencySummary | null {
  return combine(items.map((m) => ({ ...m, pauses: m.pauseCount, turns: 1 })));
}

const DAY = 86_400_000;
const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);
const mondayOf = (key: string) => {
  const t = toUtc(key);
  return fromUtc(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
};

/** Fluency per week (Monday start) for the last `weeks` weeks, oldest first; empty weeks have nulls. */
export function weeklyFluency(
  points: { date: string; summary: FluencySummary }[],
  today: string,
  weeks = 8,
): { weekStart: string; wpm: number | null; pausesPerMin: number | null; count: number }[] {
  const thisWeek = toUtc(mondayOf(today));
  return Array.from({ length: weeks }, (_, i) => {
    const weekStart = fromUtc(thisWeek - (weeks - 1 - i) * 7 * DAY);
    const inWeek = points.filter((p) => mondayOf(p.date) === weekStart);
    const s = combine(
      inWeek.map(({ summary: x }) => ({ ...x, pauses: (x.pausesPerMin * x.speechSeconds) / 60 })),
    );
    return { weekStart, wpm: s?.wpm ?? null, pausesPerMin: s?.pausesPerMin ?? null, count: inWeek.length };
  });
}
