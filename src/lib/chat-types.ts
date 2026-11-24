export interface Scenario {
  id: string;
  category: "work" | "life";
  level: "A2" | "B1" | "B2" | "C1";
  title: string;
  title_vi: string;
  partner: string;
  partnerRole: string;
  context: string;
  goal_vi: string;
  starter: string;
  hints: string[];
  custom?: boolean;
}

export interface Correction {
  original: string;
  corrected: string;
  explanation_vi: string;
}

export interface ChatMessage {
  role: "ai" | "user";
  text: string;
  vi?: string;
  correction?: Correction | null;
  better?: string | null;
}

export interface ChatTurn {
  reply: string;
  reply_vi: string;
  correction: Correction | null;
  better: string | null;
  suggestions: string[];
  shouldEnd: boolean;
}

export interface ChatSummary {
  overall_vi: string;
  score: number;
  strengths_vi: string[];
  mistakes: Correction[];
  phrases: { en: string; vi: string }[];
}
