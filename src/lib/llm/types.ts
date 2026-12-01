import type { Part } from "@google/genai";

/** Which AI engine the learner chose. auto = local if it is running, otherwise cloud. */
export type Engine = "local" | "cloud" | "auto";
export type ProviderId = "local" | "cloud";
export type LlmTier = "main" | "fast";
export type LlmErrorCode = "NO_KEY" | "QUOTA" | "LOCAL_DOWN" | "FAILED";

export class LlmError extends Error {
  constructor(public code: LlmErrorCode, message: string, public provider?: ProviderId) {
    super(message);
  }
}

export interface JsonRequest {
  tier?: LlmTier;
  system?: string;
  parts: (string | Part)[];
  /** Plain JSON Schema describing the expected output. */
  schema: object;
  temperature?: number;
}

export interface PingResult {
  up: boolean;
  model?: string;
  models?: string[];
}

export interface LlmProvider {
  id: ProviderId;
  generateJson<T>(req: JsonRequest): Promise<T>;
  ping(): Promise<PingResult>;
}

export const ENGINES: Engine[] = ["local", "cloud", "auto"];
export const isEngine = (v: unknown): v is Engine => typeof v === "string" && (ENGINES as string[]).includes(v);
