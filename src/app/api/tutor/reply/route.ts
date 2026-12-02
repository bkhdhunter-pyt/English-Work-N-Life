import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import { buildReplyPrompt, type HistoryLine } from "@/lib/tutor/prompts";
import { REPLY_SCHEMA } from "@/lib/tutor/schemas";
import type { TutorMode, TutorProfile, TutorTopic } from "@/lib/tutor/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { profile: TutorProfile; topic: TutorTopic; mode: TutorMode; history: HistoryLine[]; notes?: string[]; context?: string; engine?: unknown };
    if (!b.profile || !b.topic || !Array.isArray(b.history)) return Response.json({ error: "Thiếu hồ sơ, chủ đề hoặc lịch sử." }, { status: 400 });
    const { system, user } = buildReplyPrompt({ profile: b.profile, topic: b.topic, mode: b.mode, history: b.history, notes: b.notes?.slice(0, 10), context: b.context?.slice(0, 2000) });
    const { data, provider } = await generateJsonWith<{ reply: string; reply_vi: string }>(isEngine(b.engine) ? b.engine : "cloud", {
      tier: "main",
      system,
      parts: [user],
      schema: REPLY_SCHEMA,
      temperature: 0.8,
    });
    return Response.json(data, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
