import { errorResponse, hasGemini } from "@/lib/gemini";
import { translateSentences } from "@/lib/lesson-ai";

export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    if (!hasGemini()) return Response.json({ error: "Chưa cấu hình GEMINI_API_KEY.", code: "NO_KEY" }, { status: 503 });
    const { title, sentences } = (await req.json()) as { title?: string; sentences?: { index: number; text: string }[] };
    if (!Array.isArray(sentences) || sentences.length === 0) return Response.json({ error: "Không có câu nào để dịch." }, { status: 400 });
    const result = await translateSentences(sentences, title ?? "");
    if (result.items.length === 0) return Response.json({ error: result.error ?? "Không dịch được." }, { status: 502 });
    return Response.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
