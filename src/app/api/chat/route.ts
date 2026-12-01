import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import type { ChatMessage, ChatTurn, Scenario } from "@/lib/chat-types";

export const maxDuration = 60;

const MAX_LEARNER_TURNS = 10;

const correctionSchema = {
  type: ["object", "null"],
  properties: {
    original: { type: "string" },
    corrected: { type: "string" },
    explanation_vi: { type: "string" },
  },
  required: ["original", "corrected", "explanation_vi"],
};

function systemPrompt(s: Scenario): string {
  return [
    `You are ${s.partner}, ${s.partnerRole}. Stay fully in character in a spoken English role-play with an English learner from Vietnam.`,
    `Situation: ${s.context}`,
    `Learner's goal (Vietnamese): ${s.goal_vi}`,
    `Learner level: CEFR ${s.level}. Use vocabulary and sentence length suitable for that level.`,
    "The learner's messages come from speech recognition or typing; you cannot hear them, so never comment on pronunciation.",
    "Rules for 'reply': 1-3 short, natural spoken sentences; usually end with a question that moves the situation forward; never lecture or switch roles.",
    "Rules for feedback on the learner's LAST message only:",
    "- 'correction': check the learner's last message for: articles (a/an/the), missing auxiliaries in questions (do/does/did), subject-verb agreement and verb forms after auxiliaries (does it HAVE), wrong word forms (allergy vs allergic), tense, prepositions, word order. If ANY of these errors exists, 'correction' MUST be an object with the whole corrected sentence. Ignore only capitalisation and punctuation (the text comes from speech recognition). null only if the sentence is grammatically correct.",
    "- 'better': a more natural way a native speaker would say the learner's last message, or null if it was already natural.",
    "- explanation_vi: short explanation in Vietnamese.",
    "'suggestions': 3 short English replies the learner could say next (different ideas, at the learner's level).",
    "'reply_vi': Vietnamese translation of your reply.",
    `'shouldEnd': true when the learner's goal is clearly complete or the conversation reached a natural end (around ${MAX_LEARNER_TURNS} learner turns). When ending, say a natural goodbye in 'reply'.`,
  ].join("\n");
}

export async function POST(req: Request) {
  try {
    const { scenario, history, engine } = (await req.json()) as { scenario: Scenario; history: ChatMessage[]; engine?: unknown };
    if (!scenario || !Array.isArray(history) || history.length === 0) {
      return Response.json({ error: "Thiếu kịch bản hoặc lịch sử hội thoại." }, { status: 400 });
    }
    const transcript = history.map((m) => `${m.role === "ai" ? scenario.partner : "Learner"}: ${m.text}`).join("\n");
    const learnerTurns = history.filter((m) => m.role === "user").length;
    const { data: turn, provider } = await generateJsonWith<ChatTurn>(isEngine(engine) ? engine : "cloud", {
      tier: "main",
      system: systemPrompt(scenario),
      parts: [`Conversation so far:\n${transcript}\n\n(Learner turns so far: ${learnerTurns}) Respond as ${scenario.partner}.`],
      schema: {
        type: "object",
        properties: {
          reply: { type: "string" },
          reply_vi: { type: "string" },
          correction: correctionSchema,
          better: { type: ["string", "null"] },
          suggestions: { type: "array", items: { type: "string" } },
          shouldEnd: { type: "boolean" },
        },
        required: ["reply", "reply_vi", "correction", "better", "suggestions", "shouldEnd"],
      },
      temperature: 0.8,
    });
    return Response.json(turn, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
