import { GoogleGenAI, type Part } from "@google/genai";
import { callWithFallback, createModelHealth, isOverloadError, isQuotaError, isTimeoutError } from "@/lib/retry";

const REQUEST_TIMEOUT_MS = 45_000;
/** Shared across requests in this server process: models that just failed are skipped for 2 minutes. */
const health = createModelHealth();

export type GeminiTier = "main" | "fast";

export class GeminiError extends Error {
  constructor(public code: "NO_KEY" | "QUOTA" | "FAILED", message: string) {
    super(message);
  }
}

export function hasGemini(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function modelName(tier: GeminiTier): string {
  return tier === "main"
    ? process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest"
    : process.env.GEMINI_FAST_MODEL?.trim() || "gemini-flash-lite-latest";
}

/**
 * Models to try in order. Light tasks (fast tier) prefer quick "lite" models before the main model;
 * conversation/coaching (main tier) prefers the main model, then any flash model, then lite ones.
 */
export function modelChain(tier: GeminiTier): string[] {
  const lite = (process.env.GEMINI_FALLBACK_MODELS || "gemini-flash-lite-latest,gemini-3.1-flash-lite")
    .split(",")
    .map((m) => m.trim());
  const chain =
    tier === "fast"
      ? [modelName("fast"), ...lite, "gemini-flash-latest", modelName("main")]
      : [modelName("main"), "gemini-flash-latest", modelName("fast"), ...lite];
  return [...new Set(chain.filter(Boolean))];
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!hasGemini()) throw new GeminiError("NO_KEY", "Chưa cấu hình GEMINI_API_KEY trong file .env.local");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim(), httpOptions: { timeout: REQUEST_TIMEOUT_MS, apiVersion: "v1beta" } });
  return client;
}

export interface JsonRequest {
  tier?: GeminiTier;
  system?: string;
  parts: (string | Part)[];
  /** Plain JSON Schema describing the expected output. */
  schema: object;
  temperature?: number;
}

/** Call Gemini and parse a JSON answer that follows `schema`. */
export async function generateJson<T>({ tier = "fast", system, parts, schema, temperature }: JsonRequest): Promise<T> {
  const ai = getClient();
  const contents = [{ role: "user", parts: parts.map((p) => (typeof p === "string" ? { text: p } : p)) }];
  try {
    return await callWithFallback(modelChain(tier), async (model) => {
      const t0 = Date.now();
      try {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: schema, temperature },
        });
        const out = JSON.parse(res.text ?? "") as T;
        console.info(`[gemini] ${model} ok ${Date.now() - t0}ms`);
        return out;
      } catch (e) {
        console.warn(`[gemini] ${model} failed ${Date.now() - t0}ms: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
        throw e;
      }
    }, { health });
  } catch (e) {
    if (isQuotaError(e)) {
      throw new GeminiError("QUOTA", "Gemini đã hết lượt miễn phí của các model (giới hạn theo phút/ngày). Thử lại sau ít phút.");
    }
    if (isOverloadError(e) || isTimeoutError(e)) {
      throw new GeminiError("FAILED", "Máy chủ Gemini đang quá tải. Thử lại sau ít phút.");
    }
    const msg = e instanceof Error ? e.message : String(e);
    throw new GeminiError("FAILED", `Gemini lỗi: ${msg.slice(0, 200)}`);
  }
}

/** Standard JSON error response for route handlers. */
export function errorResponse(e: unknown, fallbackStatus = 500): Response {
  if (e instanceof GeminiError) {
    const status = e.code === "NO_KEY" ? 503 : e.code === "QUOTA" ? 429 : 502;
    return Response.json({ error: e.message, code: e.code }, { status });
  }
  const msg = e instanceof Error ? e.message : String(e);
  return Response.json({ error: msg }, { status: fallbackStatus });
}
