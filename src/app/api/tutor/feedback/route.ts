import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import { buildFeedbackPrompt } from "@/lib/tutor/prompts";
import { FEEDBACK_SCHEMA } from "@/lib/tutor/schemas";
import type { Strictness, TurnFeedback, TutorProfile, TutorTopic } from "@/lib/tutor/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as {
      profile: TutorProfile;
      topic: TutorTopic;
      utterance: string;
      previousTutorLine?: string;
      strictness?: Strictness;
      engine?: unknown;
    };
    if (!b.profile || !b.topic || !b.utterance?.trim()) return Response.json({ error: "Thiếu câu cần góp ý." }, { status: 400 });
    const { system, user } = buildFeedbackPrompt({
      profile: b.profile,
      topic: b.topic,
      utterance: b.utterance,
      previousTutorLine: b.previousTutorLine,
      strictness: b.strictness ?? "normal",
    });
    const { data, provider } = await generateJsonWith<TurnFeedback>(isEngine(b.engine) ? b.engine : "cloud", {
      tier: "main",
      system,
      parts: [user],
      schema: FEEDBACK_SCHEMA,
      temperature: 0.2,
    });
    return Response.json(data, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
