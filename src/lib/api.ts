"use client";

import { useEffect, useState } from "react";
import { currentEngine } from "@/lib/engine";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

/** POST JSON to one of our route handlers; throws ApiError with the server's Vietnamese message. */
export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra lại `npm run dev` còn chạy không.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Lỗi ${res.status}`, res.status, data.code);
  return data as T;
}

export interface ServerStatus {
  gemini: boolean;
  model: string;
  fastModel: string;
  local?: { up: boolean; model: string | null; models: string[]; baseUrl: string };
  tts?: { up: boolean; voices: number };
  /** Local Whisper speech-to-text (in the Kokoro server) */
  stt?: { up: boolean; model: string | null };
}

/** POST to an AI route, attaching the learner's engine choice. */
export function postAi<T>(url: string, body: Record<string, unknown>): Promise<T> {
  return postJson<T>(url, { ...body, engine: currentEngine() });
}

let statusPromise: Promise<ServerStatus> | null = null;

export function getStatus(): Promise<ServerStatus> {
  statusPromise ??= fetch("/api/status")
    .then((r) => r.json() as Promise<ServerStatus>)
    .catch(() => ({ gemini: false, model: "", fastModel: "" }));
  return statusPromise;
}

/** Fresh status (bypasses the server's 30 s cache), e.g. for the Settings "Check" button. */
export async function refreshStatus(): Promise<ServerStatus> {
  statusPromise = fetch("/api/status?fresh=1").then((r) => r.json() as Promise<ServerStatus>);
  return statusPromise;
}

/** True when the chosen engine can answer: Cloud needs a key, Local needs Ollama up, Auto needs either. null while loading. */
export function useAiReady(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    void getStatus().then((s) => {
      const e = currentEngine();
      const local = !!s.local?.up;
      setOk(e === "cloud" ? s.gemini : e === "local" ? local : s.gemini || local);
    });
  }, []);
  return ok;
}

/** null while loading. */
export function useGeminiReady(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    void getStatus().then((s) => setOk(s.gemini));
  }, []);
  return ok;
}

export const NO_GEMINI_HINT = "Tính năng này cần Gemini API key (Cloud). Xem hướng dẫn ở mục Cài đặt.";
export const NO_AI_HINT = "Chưa có engine AI: bật Ollama (Gemma trên máy) hoặc cấu hình Gemini API key. Xem mục Cài đặt → Engine AI.";
