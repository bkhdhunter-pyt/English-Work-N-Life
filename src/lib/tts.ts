"use client";

import { LruCache, ttsCacheKey, type TtsEngine } from "@/lib/tts-core";

/** Fired once per page session when Kokoro can't be used and the browser voice takes over. */
export const TTS_FALLBACK_EVENT = "ewl-tts-fallback";

const DOWN_RETRY_MS = 60_000;

let session = 0;
let audio: HTMLAudioElement | null = null;
let controller: AbortController | null = null;
let kokoroDownUntil = 0;
let announced = false;
let cache = new LruCache<string>(50, (url) => URL.revokeObjectURL(url));
let lastSource: "kokoro" | "browser" | null = null;

/** Which voice read the most recent sentence (for the Settings status line). */
export const lastTtsSource = () => lastSource;

function stopCurrent() {
  controller?.abort();
  controller = null;
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
  }
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

async function kokoroUrl(text: string, voice: string, speed: number, signal: AbortSignal): Promise<string> {
  const key = ttsCacheKey(text, voice, speed);
  const hit = cache.get(key);
  if (hit) return hit;
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice, speed }),
    signal,
  });
  if (!res.ok) throw new Error(`TTS ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  cache.set(key, url);
  return url;
}

function play(url: string, mine: number): Promise<void> {
  audio ??= new Audio();
  const el = audio;
  return new Promise<void>((resolve, reject) => {
    el.onended = () => resolve();
    el.onerror = () => reject(new Error("audio playback failed"));
    el.src = url;
    el.play().catch((e: unknown) => (mine === session ? reject(e) : resolve()));
  });
}

export interface SpeakOptions {
  voice: string;
  speed: number;
  /** Reads the text with the browser voice (speechSynthesis). */
  browser: () => Promise<void>;
}

/**
 * Speak with Kokoro (through /api/tts) or the browser voice. A new call cuts off the previous one.
 * Kokoro errors fall back to the browser voice; in auto mode Kokoro is skipped for a minute after a failure.
 */
export async function speakVia(engine: TtsEngine, text: string, opts: SpeakOptions): Promise<void> {
  const mine = ++session;
  stopCurrent();
  if (engine === "browser" || (engine === "auto" && Date.now() < kokoroDownUntil)) {
    lastSource = "browser";
    return opts.browser();
  }
  const ctrl = new AbortController();
  controller = ctrl;
  try {
    const url = await kokoroUrl(text, opts.voice, opts.speed, ctrl.signal);
    if (mine !== session) return;
    lastSource = "kokoro";
    await play(url, mine);
  } catch (e) {
    if (mine !== session || (e as Error)?.name === "AbortError") return;
    kokoroDownUntil = Date.now() + DOWN_RETRY_MS;
    if (!announced && typeof window !== "undefined") {
      announced = true;
      window.dispatchEvent(new CustomEvent(TTS_FALLBACK_EVENT, { detail: String((e as Error)?.message ?? e) }));
    }
    lastSource = "browser";
    return opts.browser();
  } finally {
    if (controller === ctrl) controller = null;
  }
}

/** Stop whatever is being read (Kokoro audio or browser voice). */
export function stopAll(): void {
  session++;
  stopCurrent();
}

/** Test helper: reset module state. */
export function __resetTts(): void {
  session = 0;
  audio = null;
  controller = null;
  kokoroDownUntil = 0;
  announced = false;
  lastSource = null;
  cache = new LruCache<string>(50, (url) => URL.revokeObjectURL(url));
}
