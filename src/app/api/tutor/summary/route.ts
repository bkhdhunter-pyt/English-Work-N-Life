import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import { buildSummaryPrompt, type HistoryLine } from "@/lib/tutor/prompts";
import { SUMMARY_SCHEMA } from "@/lib/tutor/schemas";
import type { TutorMode, TutorProfile, TutorSummary, TutorTopic } from "@/lib/tutor/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { profile: TutorProfile; topic: TutorTopic; mode: TutorMode; history: HistoryLine[]; engine?: unknown };
    if (!b.profile || !b.topic || !b.history?.some((m) => m.role === "user")) {
      return Response.json({ error: "Bạn chưa nói câu nào để tổng kết." }, { status: 400 });
    }
    // Summaries look at the whole session, not only the last 12 lines.
    const { system, user } = buildSummaryPrompt({ profile: b.profile, topic: b.topic, mode: b.mode, history: b.history.slice(-40) });
    const { data, provider } = await generateJsonWith<TutorSummary>(isEngine(b.engine) ? b.engine : "cloud", {
      tier: "main",
      system,
      parts: [user],
      schema: SUMMARY_SCHEMA,
      temperature: 0.3,
    });
    return Response.json(data, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
