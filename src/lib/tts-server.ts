import { createLocalStatus } from "@/lib/llm/router";

/** OpenAI-compatible TTS server (scripts/tts/kokoro_server.py or Kokoro-FastAPI). Server-side only. */
export const TTS_BASE_URL = (process.env.LOCAL_TTS_BASE_URL?.trim() || "http://127.0.0.1:8880/v1").replace(/\/+$/, "");
export const TTS_TIMEOUT_MS = 8_000;

export async function fetchVoices(timeoutMs = 1_500): Promise<string[]> {
  const res = await fetch(`${TTS_BASE_URL}/audio/voices`, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as { voices?: (string | { name?: string; id?: string })[] };
  return (json.voices ?? []).map((v) => (typeof v === "string" ? v : (v.id ?? v.name ?? ""))).filter(Boolean);
}

/** Cached 30 s: is the TTS server up, and how many voices it offers. */
export const ttsStatus = createLocalStatus(async () => {
  try {
    const voices = await fetchVoices();
    return { up: true, models: voices };
  } catch {
    return { up: false };
  }
});

export function ttsDown(): Response {
  return Response.json(
    { error: "Chưa bật máy chủ giọng đọc Kokoro. App sẽ đọc bằng giọng trình duyệt.", code: "TTS_DOWN" },
    { status: 503 },
  );
}
