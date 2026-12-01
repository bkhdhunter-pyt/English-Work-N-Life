import { geminiProvider, hasGemini } from "./gemini";
import { createOpenAiCompatProvider } from "./openai-compat";
import { createLocalStatus, createRouter } from "./router";
import { LlmError, type Engine, type JsonRequest, type PingResult, type ProviderId } from "./types";

export const LOCAL_BASE_URL = (process.env.LOCAL_LLM_BASE_URL?.trim() || "http://localhost:11434/v1").replace(/\/+$/, "");

export const localProvider = createOpenAiCompatProvider({
  baseUrl: LOCAL_BASE_URL,
  model: process.env.LOCAL_LLM_MODEL?.trim() || "gemma4:12b",
  reasoningEffort: process.env.LOCAL_LLM_REASONING === undefined ? "none" : process.env.LOCAL_LLM_REASONING.trim(),
  timeoutMs: Number(process.env.LOCAL_LLM_TIMEOUT_MS) || 60_000,
});

/** Cached for 30 s; pass true to force a fresh check. */
export const localStatus = createLocalStatus(() => localProvider.ping());

const router = createRouter({
  local: localProvider,
  cloud: geminiProvider,
  hasCloud: hasGemini,
  localUp: async () => (await localStatus()).up,
});

/** Run a JSON request on the chosen engine; reports which provider answered. */
export function generateJsonWith<T>(engine: Engine, req: JsonRequest): Promise<{ data: T; provider: ProviderId }> {
  return router.generateJsonWith<T>(engine, req);
}

/** True when the engine can possibly answer (cloud key present, or local requested/up). */
export async function aiAvailable(engine: Engine): Promise<boolean> {
  if (engine === "cloud") return hasGemini();
  if (engine === "local") return true;
  return hasGemini() || (await localStatus()).up;
}

/** Ask the local server to load the model now so the first real answer is fast. */
export async function warmUpLocal(): Promise<PingResult> {
  const status = await localStatus(true);
  if (status.up) {
    void localProvider
      .generateJson({ parts: ['Reply with {"ok":true}'], schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } })
      .catch(() => undefined);
  }
  return status;
}

/** Standard JSON error response for route handlers. */
export function errorResponse(e: unknown, fallbackStatus = 500): Response {
  if (e instanceof LlmError) {
    const status = e.code === "NO_KEY" || e.code === "LOCAL_DOWN" ? 503 : e.code === "QUOTA" ? 429 : 502;
    return Response.json({ error: e.message, code: e.code }, { status });
  }
  const msg = e instanceof Error ? e.message : String(e);
  return Response.json({ error: msg }, { status: fallbackStatus });
}

export { hasGemini, modelName } from "./gemini";
export { isEngine, LlmError, type Engine, type JsonRequest, type ProviderId } from "./types";
