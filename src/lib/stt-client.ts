"use client";

import { blobToWav } from "./audio";

/**
 * Which recognizer turns speech into text.
 * browser = Web Speech API (needs Internet in Chrome/Edge); whisper = local Whisper on the laptop;
 * auto = Web Speech, and local Whisper when Web Speech fails (no Internet) or hears nothing.
 */
export type SttEngine = "browser" | "whisper" | "auto";

export interface SttWord {
  word: string;
  start: number;
  end: number;
}

export interface SttResult {
  text: string;
  duration: number;
  words: SttWord[];
}

const DOWN_RETRY_MS = 60_000;
let downUntil = 0;

/** Transcribe a recording with local Whisper (/api/stt). Null when Whisper is not available or fails. */
export async function transcribeLocal(blob: Blob, prompt?: string): Promise<SttResult | null> {
  if (Date.now() < downUntil) return null;
  try {
    const form = new FormData();
    form.append("file", await blobToWav(blob), "speech.wav");
    if (prompt) form.append("prompt", prompt);
    const res = await fetch("/api/stt", { method: "POST", body: form });
    if (res.status === 503) {
      downUntil = Date.now() + DOWN_RETRY_MS;
      return null;
    }
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<SttResult>;
    return { text: (json.text ?? "").trim(), duration: json.duration ?? 0, words: json.words ?? [] };
  } catch {
    return null;
  }
}
