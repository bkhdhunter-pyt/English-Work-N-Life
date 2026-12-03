import { connection } from "next/server";
import { hasGemini, LOCAL_BASE_URL, localStatus, modelName } from "@/lib/llm";
import { sttStatus, ttsStatus } from "@/lib/tts-server";

export async function GET(req: Request) {
  await connection();
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  const [local, tts, stt] = await Promise.all([localStatus(fresh), ttsStatus(fresh), sttStatus(fresh)]);
  return Response.json({
    gemini: hasGemini(),
    model: modelName("main"),
    fastModel: modelName("fast"),
    local: { up: local.up, model: local.model ?? null, models: local.models ?? [], baseUrl: LOCAL_BASE_URL },
    tts: { up: tts.up, voices: tts.models?.length ?? 0 },
    stt: { up: stt.up, model: stt.model ?? null },
  });
}
