export type TutorMode = "onshore" | "offshore";
export type Strictness = "light" | "normal" | "strict";
export type Register = "casual" | "professional" | "formal";

export interface HitchSchedule {
  /** First day of a known hitch, YYYY-MM-DD */
  startDate: string;
  onDays: number;
  offDays: number;
  /** Whether the hitch starting on startDate is at home (onshore) or on the platform (offshore) */
  firstIs: TutorMode;
}

export interface TutorProfile {
  name: string;
  role: string;
  workplace: string;
  level: "B1" | "B2" | "C1";
  goals_vi: string;
  tutorName: string;
  hitch: HitchSchedule | null;
  modeOverride: TutorMode | null;
  strictness: Strictness;
  /** News interests for the Current news topic */
  interests?: NewsTopic[];
}

export interface TutorTopic {
  id: string;
  mode: TutorMode;
  title: string;
  title_vi: string;
  /** What the conversation should explore */
  angle: string;
  register: Register;
  openers: string[];
  custom?: boolean;
  /** Rehearsal topics: the tutor plays the real audience */
  rehearsal?: { audience: string; goal: string };
}

export interface TurnFeedback {
  verdict: "great" | "good" | "fix";
  correction: { corrected: string; explanation_vi: string } | null;
  natural: string | null;
  concise: string | null;
  professional: string | null;
  tips_vi: string[];
  scores: { grammar: number; vocabulary: number; clarity: number; register: number };
  phrases: { en: string; vi: string }[];
}

export interface TutorMessage {
  id: string;
  role: "tutor" | "user";
  text: string;
  vi?: string;
  feedback?: TurnFeedback | null;
  feedbackState?: "loading" | "error";
  /** Best "Nói lại" accuracy for this message */
  retryBest?: number;
  retryRewarded?: boolean;
  /** Measured from the microphone recording (spoken turns only) */
  fluency?: FluencyMetrics;
}

/** Fluency of one spoken turn, measured on the device (no AI). */
export interface FluencyMetrics {
  words: number;
  /** From the first to the last voiced moment, in seconds */
  speechSeconds: number;
  wpm: number;
  /** Silences longer than 700 ms inside the speech */
  pauseCount: number;
  longestPause: number;
  fillers: number;
}

/** Fluency over several turns (a session or a benchmark). */
export interface FluencySummary {
  turns: number;
  words: number;
  speechSeconds: number;
  wpm: number;
  pausesPerMin: number;
  longestPause: number;
  fillers: number;
}

export interface TutorSummary {
  score: number;
  overall_vi: string;
  strengths_vi: string[];
  recurring_mistakes: { pattern_vi: string; example: string; corrected: string }[];
  phrases: { en: string; vi: string }[];
  notes_suggested: string[];
  /** Rehearsals only: a polished version of what he presented */
  model_answer?: string | null;
}

export interface TutorSession {
  id: string;
  mode: TutorMode;
  topicId: string;
  engine: string;
  messages: TutorMessage[];
  summary?: TutorSummary;
  /** Extra context for the tutor: chosen news story, rehearsal key points */
  context?: string;
  xpAwarded?: number;
  /** Fluency over the spoken turns, set when the session is finished */
  fluency?: FluencySummary | null;
  createdAt: number;
  updatedAt: number;
}

export type NewsTopic = "ai" | "football" | "vietnam" | "world" | "oilgas";

export interface WorkLogEntry {
  /** YYYY-MM-DD */
  date: string;
  done: string[];
  ongoing: string[];
  planned: string[];
  notes?: string;
  updatedAt: number;
}

export interface TutorNote {
  id: string;
  mode: TutorMode;
  text: string;
  createdAt: number;
  sessionId?: string;
}

export interface NewsItem {
  title: string;
  summary: string;
  link: string;
  source: string;
  /** epoch ms */
  published: number;
  topic: string;
}

export interface NewsDigest {
  date: string;
  items: { headline: string; summary: string; source: string; link: string; topic: string }[];
  /** true when the AI rewrite failed and items are the raw feed text */
  raw?: boolean;
}
