import { STT_TIMEOUT_MS, sttDown, TTS_BASE_URL } from "@/lib/tts-server";

export const maxDuration = 120;

const MAX_BYTES = 8 * 1024 * 1024; // 16 kHz mono WAV: ~3.8 MB for 2 minutes

/** Proxy to local Whisper (multipart `file` = WAV, optional `prompt`). Returns {text, duration, words} or 503 STT_DOWN. */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Thiếu file ghi âm." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "Thiếu file ghi âm." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Bản ghi quá dài (tối đa khoảng 3 phút)." }, { status: 413 });

  const out = new FormData();
  out.append("file", file, "speech.wav");
  out.append("model", "whisper");
  out.append("language", "en");
  const prompt = form.get("prompt");
  if (typeof prompt === "string" && prompt.trim()) out.append("prompt", prompt.slice(0, 500));

  let res: Response;
  try {
    res = await fetch(`${TTS_BASE_URL}/audio/transcriptions`, { method: "POST", body: out, signal: AbortSignal.timeout(STT_TIMEOUT_MS), cache: "no-store" });
  } catch {
    return sttDown();
  }
  if (res.status === 503 || res.status === 404) return sttDown();
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return Response.json({ error: `Whisper lỗi ${res.status}: ${detail.slice(0, 160)}`, code: "STT_FAILED" }, { status: 502 });
  }
  return Response.json(await res.json(), { headers: { "Cache-Control": "no-store" } });
}
