import { sanitizeForTts } from "@/lib/tts-core";
import { TTS_BASE_URL, TTS_TIMEOUT_MS, ttsDown } from "@/lib/tts-server";

/** Proxy to the local Kokoro server so the browser never sees its URL. Returns audio/wav or 503 TTS_DOWN. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { text?: string; voice?: string; speed?: number };
  const text = sanitizeForTts(String(body.text ?? ""));
  if (!text) return Response.json({ error: "Không có nội dung để đọc." }, { status: 400 });
  const speed = Math.min(2, Math.max(0.5, Number(body.speed) || 1));
  let res: Response;
  try {
    res = await fetch(`${TTS_BASE_URL}/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "kokoro", input: text, voice: body.voice || "af_heart", speed, response_format: "wav" }),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return ttsDown();
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return Response.json({ error: `Kokoro lỗi ${res.status}: ${detail.slice(0, 160)}`, code: "TTS_FAILED" }, { status: 502 });
  }
  return new Response(res.body, {
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "audio/wav", "Cache-Control": "no-store" },
  });
}
