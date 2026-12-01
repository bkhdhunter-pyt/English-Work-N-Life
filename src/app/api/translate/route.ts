import { aiAvailable, errorResponse, isEngine } from "@/lib/llm";
import { translateSentences } from "@/lib/lesson-ai";

export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { title?: string; sentences?: { index: number; text: string }[]; engine?: unknown };
    const { title, sentences } = body;
    const engine = isEngine(body.engine) ? body.engine : "cloud";
    if (!(await aiAvailable(engine))) return Response.json({ error: "Chưa có engine AI: cấu hình GEMINI_API_KEY hoặc bật Ollama.", code: "NO_KEY" }, { status: 503 });
    if (!Array.isArray(sentences) || sentences.length === 0) return Response.json({ error: "Không có câu nào để dịch." }, { status: 400 });
    const result = await translateSentences(sentences, title ?? "", engine);
    if (result.items.length === 0) return Response.json({ error: result.error ?? "Không dịch được." }, { status: 502 });
    return Response.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
