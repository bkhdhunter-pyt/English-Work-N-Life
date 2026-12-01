/** Find the first balanced {...} object in `text`, respecting strings and escapes. */
function firstObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/**
 * Pull a JSON object out of a local model's reply: drops <think> blocks and ``` fences, skips prose,
 * and checks the required top-level keys. Throws Error("BAD_JSON") when that fails.
 */
export function extractJson(text: string, required: string[]): Record<string, unknown> {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  const candidate = firstObject(cleaned);
  if (!candidate) throw new Error("BAD_JSON");
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw new Error("BAD_JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("BAD_JSON");
  const obj = parsed as Record<string, unknown>;
  if (required.some((k) => !(k in obj))) throw new Error("BAD_JSON");
  return obj;
}
