import { describe, expect, it } from "vitest";
import { addressRule, buildFeedbackPrompt, buildReplyPrompt, buildSummaryPrompt, trimHistory } from "@/lib/tutor/prompts";
import { DEFAULT_TOPICS, topicById } from "@/lib/tutor/topics";
import { DEFAULT_PROFILE } from "@/lib/tutor/defaults";

const football = topicById("football")!;
const reporting = topicById("reporting")!;
const history = [
  { role: "tutor" as const, text: "Hey Tùng! Did you catch the match last night?" },
  { role: "user" as const, text: "yes I watched it, it was crazy game" },
];

describe("DEFAULT_TOPICS", () => {
  it("has 6 onshore and 6 offshore topics with unique ids and openers", () => {
    expect(DEFAULT_TOPICS.filter((t) => t.mode === "onshore")).toHaveLength(6);
    expect(DEFAULT_TOPICS.filter((t) => t.mode === "offshore")).toHaveLength(6);
    expect(new Set(DEFAULT_TOPICS.map((t) => t.id)).size).toBe(12);
    for (const t of DEFAULT_TOPICS) expect(t.openers.length).toBeGreaterThan(0);
  });
});

describe("trimHistory", () => {
  it("keeps the last 12 messages", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ role: "user" as const, text: `m${i}` }));
    expect(trimHistory(many).map((m) => m.text)).toEqual(many.slice(8).map((m) => m.text));
  });
});

describe("addressRule", () => {
  it("allows friendly nicknames only in casual topics", () => {
    expect(addressRule("casual", "Tùng")).toMatch(/buddy/);
    expect(addressRule("formal", "Tùng")).not.toMatch(/buddy/);
    expect(addressRule("professional", "Tùng")).toMatch(/Tùng/);
  });
});

describe("buildReplyPrompt", () => {
  it("names the learner, the tutor, the topic and the mode", () => {
    const { system, user } = buildReplyPrompt({ profile: DEFAULT_PROFILE, topic: football, mode: "onshore", history });
    expect(system).toContain("Tùng");
    expect(system).toContain("Alex");
    expect(system).toContain(football.title);
    expect(system).toMatch(/onshore/i);
    expect(user).toContain("crazy game");
  });
  it("tells the offshore mentor never to invent facts and to keep acronyms", () => {
    const { system } = buildReplyPrompt({ profile: DEFAULT_PROFILE, topic: reporting, mode: "offshore", history });
    expect(system).toContain("Never invent facts");
    expect(system).toMatch(/acronyms/i);
  });
  it("includes saved notes when given", () => {
    const { system } = buildReplyPrompt({ profile: DEFAULT_PROFILE, topic: football, mode: "onshore", history, notes: ["Supports Liverpool"] });
    expect(system).toContain("Supports Liverpool");
  });
});

describe("buildFeedbackPrompt", () => {
  it("protects technical terms and states register and strictness", () => {
    const { system, user } = buildFeedbackPrompt({
      profile: DEFAULT_PROFILE,
      topic: reporting,
      utterance: "we was isolating the PSV for the TAR",
      previousTutorLine: "What happened yesterday?",
      strictness: "strict",
    });
    for (const term of ["PTW", "MoC", "PSV", "SCSSSV", "DOR", "TAR"]) expect(system).toContain(term);
    expect(system).toMatch(/unchanged/i);
    expect(system).toContain("formal");
    expect(system).toMatch(/strict/i);
    expect(system).toMatch(/articles/);
    expect(user).toContain("we was isolating");
  });
});

describe("buildSummaryPrompt", () => {
  it("asks for notes about the learner and Vietnamese feedback", () => {
    const { system } = buildSummaryPrompt({ profile: DEFAULT_PROFILE, topic: football, mode: "onshore", history });
    expect(system).toMatch(/notes_suggested/);
    expect(system).toMatch(/Vietnamese/);
  });
});
