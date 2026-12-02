/** JSON Schemas for the E-Tutor LLM calls (shared by Gemini and local models). */

export const REPLY_SCHEMA = {
  type: "object",
  properties: { reply: { type: "string" }, reply_vi: { type: "string" } },
  required: ["reply", "reply_vi"],
};

const nullableString = { type: ["string", "null"] };
const phrase = { type: "object", properties: { en: { type: "string" }, vi: { type: "string" } }, required: ["en", "vi"] };
const score05 = { type: "integer", minimum: 0, maximum: 5 };

export const FEEDBACK_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["great", "good", "fix"] },
    correction: {
      type: ["object", "null"],
      properties: { corrected: { type: "string" }, explanation_vi: { type: "string" } },
      required: ["corrected", "explanation_vi"],
    },
    natural: nullableString,
    concise: nullableString,
    professional: nullableString,
    tips_vi: { type: "array", items: { type: "string" }, maxItems: 2 },
    scores: {
      type: "object",
      properties: { grammar: score05, vocabulary: score05, clarity: score05, register: score05 },
      required: ["grammar", "vocabulary", "clarity", "register"],
    },
    phrases: { type: "array", items: phrase, maxItems: 2 },
  },
  required: ["verdict", "correction", "natural", "concise", "professional", "tips_vi", "scores", "phrases"],
};

export const SUMMARY_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 0, maximum: 100 },
    overall_vi: { type: "string" },
    strengths_vi: { type: "array", items: { type: "string" } },
    recurring_mistakes: {
      type: "array",
      items: {
        type: "object",
        properties: { pattern_vi: { type: "string" }, example: { type: "string" }, corrected: { type: "string" } },
        required: ["pattern_vi", "example", "corrected"],
      },
      maxItems: 4,
    },
    phrases: { type: "array", items: phrase, maxItems: 6 },
    notes_suggested: { type: "array", items: { type: "string" }, maxItems: 5 },
    model_answer: { type: ["string", "null"] },
  },
  required: ["score", "overall_vi", "strengths_vi", "recurring_mistakes", "phrases", "notes_suggested"],
};
