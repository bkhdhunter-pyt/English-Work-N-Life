// Back-compat shim: the LLM layer now lives in src/lib/llm/. Routes that don't pick an engine use Gemini (cloud).
export { generateGeminiJson as generateJson, hasGemini, modelChain, modelName, type GeminiTier } from "./llm/gemini";
export { errorResponse } from "./llm";
export { LlmError as GeminiError, type JsonRequest } from "./llm/types";
