import { describe, expect, it } from "vitest";
import { createOpenAiCompatProvider } from "@/lib/llm/openai-compat";
import { LlmError } from "@/lib/llm/types";

const schema = { type: "object", properties: { reply: { type: "string" } }, required: ["reply"] };

interface Call {
  url: string;
  body?: Record<string, unknown>;
}

/** Fake fetch that answers chat calls with the given contents in order and records requests. */
function fakeFetch(contents: string[], opts: { models?: string[]; status?: number } = {}) {
  const calls: Call[] = [];
  let i = 0;
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/models")) {
      return new Response(JSON.stringify({ data: (opts.models ?? ["gemma4:12b"]).map((id) => ({ id })) }), { status: 200 });
    }
    if (opts.status && opts.status !== 200) return new Response(JSON.stringify({ error: { message: "model 'x' not found" } }), { status: opts.status });
    const content = contents[Math.min(i++, contents.length - 1)];
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const provider = (fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) =>
  createOpenAiCompatProvider({ baseUrl: "http://localhost:11434/v1", model: "gemma4:12b", fetchImpl, ...extra });

describe("openai-compatible provider (Ollama / LM Studio)", () => {
  it("sends model, json_schema response_format and reasoning_effort", async () => {
    const f = fakeFetch(['{"reply":"hi"}']);
    const out = await provider(f.impl, { reasoningEffort: "none" }).generateJson<{ reply: string }>({ system: "sys", parts: ["hello"], schema });
    expect(out).toEqual({ reply: "hi" });
    const body = f.calls[0].body!;
    expect(f.calls[0].url).toBe("http://localhost:11434/v1/chat/completions");
    expect(body.model).toBe("gemma4:12b");
    expect(body.reasoning_effort).toBe("none");
    expect((body.response_format as { json_schema: { schema: unknown } }).json_schema.schema).toEqual(schema);
    expect(body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "hello" },
    ]);
  });

  it("does not send reasoning_effort when it is not configured", async () => {
    const f = fakeFetch(['{"reply":"hi"}']);
    await provider(f.impl).generateJson({ parts: ["x"], schema });
    expect("reasoning_effort" in f.calls[0].body!).toBe(false);
  });

  it("reads an answer wrapped in a <think> block", async () => {
    const f = fakeFetch(['<think>hmm</think>{"reply":"ok"}']);
    expect(await provider(f.impl).generateJson({ parts: ["x"], schema })).toEqual({ reply: "ok" });
  });

  it("retries once with a reminder when the JSON is broken", async () => {
    const f = fakeFetch(["not json", '{"reply":"fixed"}']);
    expect(await provider(f.impl).generateJson({ parts: ["x"], schema })).toEqual({ reply: "fixed" });
    expect(f.calls).toHaveLength(2);
    const msgs = f.calls[1].body!.messages as { content: string }[];
    expect(msgs[msgs.length - 1].content).toMatch(/only valid JSON/i);
  });

  it("fails with FAILED when the JSON stays broken", async () => {
    const f = fakeFetch(["nope", "still nope"]);
    await expect(provider(f.impl).generateJson({ parts: ["x"], schema })).rejects.toMatchObject({ code: "FAILED" });
    expect(f.calls).toHaveLength(2);
  });

  it("reports LOCAL_DOWN when the server cannot be reached", async () => {
    const impl = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const err = (await provider(impl).generateJson({ parts: ["x"], schema }).catch((e: unknown) => e)) as LlmError;
    expect(err).toBeInstanceOf(LlmError);
    expect(err.code).toBe("LOCAL_DOWN");
  });

  it("reports LOCAL_DOWN when the model is not installed", async () => {
    const f = fakeFetch([], { status: 404 });
    await expect(provider(f.impl).generateJson({ parts: ["x"], schema })).rejects.toMatchObject({ code: "LOCAL_DOWN" });
  });

  it("picks the first chat model when none is configured", async () => {
    const f = fakeFetch(['{"reply":"hi"}'], { models: ["nomic-embed-text", "gemma4:12b"] });
    await createOpenAiCompatProvider({ baseUrl: "http://h/v1", fetchImpl: f.impl }).generateJson({ parts: ["x"], schema });
    expect(f.calls.find((c) => c.url.endsWith("/chat/completions"))!.body!.model).toBe("gemma4:12b");
  });

  it("refuses audio parts without calling the server", async () => {
    const f = fakeFetch(['{"reply":"hi"}']);
    await expect(
      provider(f.impl).generateJson({ parts: ["x", { inlineData: { mimeType: "audio/wav", data: "AAA" } }], schema }),
    ).rejects.toMatchObject({ code: "FAILED" });
    expect(f.calls).toHaveLength(0);
  });

  it("pings the model list", async () => {
    const f = fakeFetch([], { models: ["gemma4:12b", "gemma4:e4b"] });
    expect(await provider(f.impl).ping()).toEqual({ up: true, model: "gemma4:12b", models: ["gemma4:12b", "gemma4:e4b"] });
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await provider(down).ping()).toEqual({ up: false });
  });
});
