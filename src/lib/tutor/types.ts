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
}

export interface TutorSummary {
  score: number;
  overall_vi: string;
  strengths_vi: string[];
  recurring_mistakes: { pattern_vi: string; example: string; corrected: string }[];
  phrases: { en: string; vi: string }[];
  notes_suggested: string[];
}

export interface TutorSession {
  id: string;
  mode: TutorMode;
  topicId: string;
  engine: string;
  messages: TutorMessage[];
  summary?: TutorSummary;
  xpAwarded?: number;
  createdAt: number;
  updatedAt: number;
}
