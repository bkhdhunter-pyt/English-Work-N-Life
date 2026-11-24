/** One caption cue from YouTube json3 or a pasted SRT/VTT file. Times in milliseconds. */
export interface CaptionEvent {
  startMs: number;
  durMs: number;
  text: string;
  /** Word-level timings (YouTube auto captions only). */
  words?: TimedWord[];
}

export interface TimedWord {
  text: string;
  startMs: number;
}

/** A practice sentence. Times in seconds. */
export interface Sentence {
  index: number;
  start: number;
  end: number;
  text: string;
  ipa?: (string | null)[];
  vi?: string;
}

export type LessonSource = "manual" | "asr" | "pasted";

export interface Lesson {
  id: string;
  videoId?: string;
  title: string;
  author: string;
  durationSec: number;
  source: LessonSource;
  sentences: Sentence[];
  createdAt: number;
  category?: string;
  level?: string;
}
