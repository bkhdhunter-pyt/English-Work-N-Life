import { extractJson } from "./json";
import { LlmError, type JsonRequest, type LlmProvider, type PingResult } from "./types";

export interface OpenAiCompatOptions {
  /** e.g. http://localhost:11434/v1 (Ollama) or http://localhost:1234/v1 (LM Studio) */
  baseUrl: string;
  /** Model id; empty = first chat model the server lists */
  model?: string;
  /** "none" turns off hidden thinking (much faster on Gemma 4); empty = server default */
  reasoningEffort?: string;
  timeoutMs?: number;
  pingTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const REMINDER = "Return only valid JSON matching the schema. No explanations, no markdown.";

/** A local LLM server that speaks the OpenAI chat-completions API (Ollama, LM Studio). */
export function createOpenAiCompatProvider(opts: OpenAiCompatOptions): LlmProvider {
  const base = opts.baseUrl.replace(/\/+$/, "");
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  let resolvedModel = opts.model?.trim() || "";

  async function listModels(timeout: number): Promise<string[]> {
    const res = await doFetch(`${base}/models`, { signal: AbortSignal.timeout(timeout) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: { id: string }[] };
    return (json.data ?? []).map((m) => m.id);
  }

  async function model(): Promise<string> {
    if (resolvedModel) return resolvedModel;
    const ids = await listModels(5_000);
    const chat = ids.find((id) => !/embed/i.test(id));
    if (!chat) throw new LlmError("LOCAL_DOWN", "Máy chủ AI local chưa có model trò chuyện nào. Chạy: ollama pull gemma4:12b", "local");
    resolvedModel = chat;
    return chat;
  }

  async function complete(messages: { role: string; content: string }[], schema: object, temperature?: number): Promise<string> {
    const m = await model();
    let res: Response;
    try {
      res = await doFetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model: m,
          messages,
          ...(temperature !== undefined ? { temperature } : {}),
          response_format: { type: "json_schema", json_schema: { name: "result", schema, strict: true } },
          ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
        }),
      });
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === "TimeoutError" || name === "AbortError") {
        throw new LlmError("FAILED", `Model local (${m}) trả lời quá ${Math.round(timeoutMs / 1000)} giây.`, "local");
      }
      throw new LlmError("LOCAL_DOWN", `Không kết nối được máy chủ AI local ở ${base}. Hãy mở Ollama (hoặc LM Studio) rồi thử lại.`, "local");
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      if (res.status === 404 || /not found|no model|not loaded/i.test(text)) {
        throw new LlmError("LOCAL_DOWN", `Chưa có model "${m}" trên máy chủ AI local. Chạy: ollama pull ${m}`, "local");
      }
      throw new LlmError("FAILED", `Model local lỗi HTTP ${res.status}: ${text.slice(0, 160)}`, "local");
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content ?? "";
  }

  return {
    id: "local",

    async generateJson<T>({ system, parts, schema, temperature }: JsonRequest): Promise<T> {
      if (parts.some((p) => typeof p !== "string")) {
        throw new LlmError("FAILED", "Engine local chưa nhận được âm thanh; tính năng này dùng Gemini (Cloud).", "local");
      }
      const required = ((schema as { required?: string[] }).required ?? []).slice();
      const messages = [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: (parts as string[]).join("\n\n") }];
      const first = await complete(messages, schema, temperature);
      try {
        return extractJson(first, required) as T;
      } catch {
        const second = await complete([...messages, { role: "assistant", content: first }, { role: "user", content: REMINDER }], schema, temperature);
        try {
          return extractJson(second, required) as T;
        } catch {
          throw new LlmError("FAILED", "Model local trả về dữ liệu không đúng định dạng. Thử lại hoặc chuyển sang Cloud.", "local");
        }
      }
    },

    async ping(): Promise<PingResult> {
      try {
        const models = await listModels(opts.pingTimeoutMs ?? 1_500);
        const chosen = opts.model?.trim() || models.find((id) => !/embed/i.test(id));
        return { up: true, model: chosen, models };
      } catch {
        return { up: false };
      }
    },
  };
}
