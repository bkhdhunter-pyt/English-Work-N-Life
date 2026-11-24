import type { Lesson, Sentence } from "@/lib/transcript/types";

/** The sentence (or merged sentences) currently being practiced. */
export interface ActiveSegment {
  indices: number[];
  start: number;
  end: number;
  text: string;
  ipa: (string | null)[];
  vi?: string;
}

export function makeSegment(sentences: Sentence[], from: number, merge: number): ActiveSegment {
  const list = sentences.slice(from, Math.min(sentences.length, from + merge + 1));
  return {
    indices: list.map((s) => s.index),
    start: list[0].start,
    end: list[list.length - 1].end,
    text: list.map((s) => s.text).join(" "),
    ipa: list.flatMap((s) => s.ipa ?? s.text.split(/\s+/).map(() => null)),
    vi: list.every((s) => s.vi) ? list.map((s) => s.vi).join(" ") : undefined,
  };
}

/** Player + navigation API the practice panels use. */
export interface PracticeContext {
  lesson: Lesson;
  segment: ActiveSegment;
  rate: number;
  setRate: (r: number) => void;
  /** Play the active segment once; resolves at its end. */
  playSegment: (opts?: { loop?: boolean }) => Promise<void>;
  pause: () => void;
  playing: boolean;
  next: () => void;
  prev: () => void;
  ping: () => void;
}

export const RATES = [0.5, 0.75, 1, 1.25, 1.5];
