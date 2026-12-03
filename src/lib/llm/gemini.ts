import { GoogleGenAI } from "@google/genai";
import { callWithHedge, createModelHealth, isOverloadError, isQuotaError, isTimeoutError } from "@/lib/retry";
import { LlmError, type JsonRequest, type LlmProvider, type LlmTier } from "./types";

const REQUEST_TIMEOUT_MS = 45_000;
/** No answer after this long → also ask the next model and take whichever answers first. */
const HEDGE_MS = { main: 6000, fast: 4000 } as const;
/** Shared across requests in this server process: models that just failed are skipped for a while (overloaded: 10 minutes). */
const health = createModelHealth();

export type GeminiTier = LlmTier;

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
  if (!hasGemini()) throw new LlmError("NO_KEY", "Chưa cấu hình GEMINI_API_KEY trong file .env.local", "cloud");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim(), httpOptions: { timeout: REQUEST_TIMEOUT_MS, apiVersion: "v1beta" } });
  return client;
}

/** Call Gemini and parse a JSON answer that follows `schema`. */
export async function generateGeminiJson<T>({ tier = "fast", system, parts, schema, temperature }: JsonRequest): Promise<T> {
  const ai = getClient();
  const contents = [{ role: "user", parts: parts.map((p) => (typeof p === "string" ? { text: p } : p)) }];
  try {
    return await callWithHedge(modelChain(tier), async (model, abortSignal) => {
      const t0 = Date.now();
      try {
        const res = await ai.models.generateContent({
          model,
          contents,
          config: { abortSignal, systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: schema, temperature },
        });
        const out = JSON.parse(res.text ?? "") as T;
        console.info(`[gemini] ${model} ok ${Date.now() - t0}ms`);
        return out;
      } catch (e) {
        if (abortSignal.aborted) throw e;
        console.warn(`[gemini] ${model} failed ${Date.now() - t0}ms: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
        throw e;
      }
    }, { health, hedgeMs: HEDGE_MS[tier] });
  } catch (e) {
    if (isQuotaError(e)) {
      throw new LlmError("QUOTA", "Gemini đã hết lượt miễn phí của các model (giới hạn theo phút/ngày). Thử lại sau ít phút.", "cloud");
    }
    if (isOverloadError(e) || isTimeoutError(e)) {
      throw new LlmError("FAILED", "Máy chủ Gemini đang quá tải. Thử lại sau ít phút.", "cloud");
    }
    const msg = e instanceof Error ? e.message : String(e);
    if (/fetch failed|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|network/i.test(msg)) {
      throw new LlmError("FAILED", "Không kết nối được tới Gemini (kiểm tra Internet). Có thể chọn engine Tự động hoặc Local để dùng Gemma trên máy.", "cloud");
    }
    throw new LlmError("FAILED", `Gemini lỗi: ${msg.slice(0, 200)}`, "cloud");
  }
}

export const geminiProvider: LlmProvider = {
  id: "cloud",
  generateJson: generateGeminiJson,
  async ping() {
    return { up: hasGemini(), model: modelName("main") };
  },
};
