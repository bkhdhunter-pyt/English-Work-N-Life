import type { Register, Strictness, TutorMode, TutorProfile, TutorTopic } from "./types";

export interface HistoryLine {
  role: "tutor" | "user";
  text: string;
}

export const HISTORY_LIMIT = 12;
export const TECH_TERMS = ["PTW", "MoC", "PSV", "SCSSSV", "ESD", "TAR", "DOR", "CBTA", "HSE", "LOTO", "SIMOPS", "JSA", "POB"];

export function trimHistory<T extends HistoryLine>(msgs: T[], max = HISTORY_LIMIT): T[] {
  return msgs.slice(-max);
}

/** How the tutor addresses the learner for a register. */
export function addressRule(register: Register, name: string): string {
  return register === "casual"
    ? `Call him ${name}. Now and then you may use friendly terms like "buddy", "mate", "my friend" or "brother", like a close friend would; don't overdo it.`
    : `Call him ${name} only (no nicknames): this is a ${register} work conversation.`;
}

const ERROR_CHECKLIST =
  "Check for: articles (a/an/the), missing auxiliaries in questions (do/does/did), subject-verb agreement and verb forms after auxiliaries, tense, wrong word forms (e.g. allergy vs allergic), prepositions, word order, collocations.";

const TERMS_RULE = `Keep every technical term and acronym exactly as the learner wrote it (for example ${TECH_TERMS.join(", ")}); they must appear unchanged in any rewrite. Never change the meaning of what he said.`;

function profileLine(p: TutorProfile): string {
  return `${p.name} is a Vietnamese ${p.role} working on ${p.workplace} (rotation: 3 weeks offshore / 3 weeks onshore), English level CEFR ${p.level}. His goal: ${p.goals_vi}`;
}

function transcript(history: HistoryLine[], p: TutorProfile): string {
  return trimHistory(history)
    .map((m) => `${m.role === "tutor" ? p.tutorName : p.name}: ${m.text}`)
    .join("\n");
}

export function buildReplyPrompt(args: {
  profile: TutorProfile;
  topic: TutorTopic;
  mode: TutorMode;
  history: HistoryLine[];
  notes?: string[];
  context?: string;
}) {
  const { profile: p, topic, mode, history, notes, context } = args;
  const r = topic.rehearsal;
  const persona = r
    ? `You are ${r.audience}. ${p.name} is rehearsing ${r.goal}. Listen like the real audience: react briefly, then ask ONE realistic follow-up question at a time (numbers, timelines, risks, who/what/when, support needed). Keep it short, stay in role, never lecture or teach. Keep his technical terms and acronyms exactly as he uses them; never invent facts about the platform, ask instead.`
    : mode === "offshore"
      ? `You are ${p.tutorName}, an experienced offshore operations mentor and English coach. Help ${p.name} think through his real work: what was done, what is ongoing, what is next, people issues, reports. Ask clarifying questions and give practical, concise advice from general industry practice. Never invent facts about his platform, people or numbers; ask instead. Keep technical terms and acronyms exactly as he uses them.`
      : `You are ${p.tutorName}, a curious, well-read friend and English conversation partner. Talk like a real person: share your own view briefly, react to what he says, and keep the conversation flowing.`;
  const system = [
    persona,
    `Mode: ${mode} (${mode === "offshore" ? "he is on the platform, at work" : "he is at home, off work"}).`,
    profileLine(p),
    `Topic: ${topic.title} — ${topic.angle}`,
    addressRule(topic.register, p.name),
    notes?.length ? `Things you remember about ${p.name}: ${notes.join("; ")}` : "",
    context?.trim() ? `Context (use it naturally; do not read it out):\n${context.trim()}` : "",
    r
      ? "Reply in 1-3 short spoken sentences, in role."
      : "Reply in 2-4 short spoken sentences and end with ONE open question. Follow his lead if he changes direction.",
    "Never correct his English in your reply (feedback is handled separately). 'reply_vi' is a natural Vietnamese translation of your reply.",
  ]
    .filter(Boolean)
    .join("\n");
  return { system, user: `Conversation so far:\n${transcript(history, p)}\n\nRespond as ${p.tutorName}.` };
}

const STRICTNESS: Record<Strictness, string> = {
  light: "Strictness: light — only flag clear grammar errors that hurt understanding.",
  normal: "Strictness: normal — flag real grammar and word-choice errors.",
  strict: "Strictness: strict — also flag unnatural collocations and register problems.",
};

export function buildFeedbackPrompt(args: {
  profile: TutorProfile;
  topic: TutorTopic;
  utterance: string;
  previousTutorLine?: string;
  strictness: Strictness;
}) {
  const { profile: p, topic, utterance, previousTutorLine, strictness } = args;
  const target = topic.register === "casual" ? "a polished professional" : `the ${topic.register}`;
  const system = [
    `You are an English coach for ${p.name}, a Vietnamese ${p.role} (CEFR ${p.level}). Evaluate ONLY his last utterance.`,
    "It comes from speech recognition: ignore punctuation and capitalisation, and treat likely mis-recognised words charitably.",
    TERMS_RULE,
    ERROR_CHECKLIST,
    `Target register for this topic: ${topic.register}. ${STRICTNESS[strictness]}`,
    "Fields:",
    "- verdict: 'great' (correct and natural), 'good' (correct but could be better), 'fix' (has real errors).",
    "- correction: if there is ANY real error, the whole corrected sentence + explanation_vi (Vietnamese); otherwise null. Acceptable alternatives (e.g. an adverb at the start of the sentence, British vs American spelling) are NOT errors: put such style improvements in 'natural' and use verdict 'good'.",
    "- natural: how a native speaker would say it, or null if already natural.",
    "- concise: a shorter version only if the original is longer than 12 words and can be cut by at least 20%; otherwise null.",
    `- professional: a version in ${target} register, or null if already right.`,
    "- tips_vi: at most 2 short tips in Vietnamese. scores: 0-5 for grammar, vocabulary, clarity, register. phrases: at most 2 useful English phrases from your suggestions with Vietnamese meaning.",
    "Return null for any field that would not genuinely improve the sentence.",
  ].join("\n");
  const user = `${previousTutorLine ? `${p.tutorName} had said: "${previousTutorLine}"\n` : ""}${p.name}'s last utterance: "${utterance}"`;
  return { system, user };
}

export function buildSummaryPrompt(args: { profile: TutorProfile; topic: TutorTopic; mode: TutorMode; history: HistoryLine[] }) {
  const { profile: p, topic, mode, history } = args;
  const system = [
    `You are ${p.tutorName}, ${p.name}'s English coach. Summarise this ${mode} conversation about "${topic.title}" for him.`,
    profileLine(p),
    "Judge only from the transcript; his lines come from speech recognition, so do not comment on pronunciation or punctuation.",
    TERMS_RULE,
    "Write overall_vi, strengths_vi and pattern_vi in Vietnamese. score 0-100 for fluency, accuracy and how well he expressed his ideas.",
    "recurring_mistakes: up to 4 error patterns with one real example from him and the corrected version.",
    "phrases: up to 6 useful English phrases for this topic with Vietnamese meaning.",
    topic.rehearsal
      ? `model_answer: a polished version of what ${p.name} presented, as one well-structured ${topic.register} spoken text he could say next time (keep all his facts, numbers and acronyms; add nothing new).`
      : "model_answer: null.",
    `notes_suggested: up to 5 short English facts worth remembering about ${p.name} or his work for future conversations (e.g. "Leads a team of 12 operators"). Only facts he actually said that are NOT already in the profile above (his job, workplace and rotation are known); empty if none.`,
  ].join("\n");
  return { system, user: transcript(history, p) };
}
