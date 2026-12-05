import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import { wordToIpa } from "@/lib/ipa";
import { cleanEntry, isVietnamese } from "@/lib/dictionary";
import { buildDictionaryPrompt, DICTIONARY_SCHEMA } from "@/lib/dictionary-prompt";

const MAX_QUERY = 60;

/** "Tra từ": 1–4 common meanings of a word or phrase (English, or Vietnamese looked up in reverse), one example each. */
export async function POST(req: Request) {
  try {
    const { query, engine } = (await req.json().catch(() => ({}))) as { query?: unknown; engine?: unknown };
    const q = typeof query === "string" ? query.trim().replace(/\s+/g, " ") : "";
    if (!q) return Response.json({ error: "Nhập từ cần tra." }, { status: 400 });
    if (q.length > MAX_QUERY) return Response.json({ error: `Chỉ tra từ hoặc cụm từ ngắn (tối đa ${MAX_QUERY} ký tự).` }, { status: 400 });
    const { system, user } = buildDictionaryPrompt(q, isVietnamese(q));
    const { data, provider } = await generateJsonWith<unknown>(isEngine(engine) ? engine : "cloud", {
      tier: "fast",
      system,
      parts: [user],
      schema: DICTIONARY_SCHEMA,
      temperature: 0.2,
    });
    const entry = cleanEntry(data, q);
    if (!entry.not_found && !entry.headword.includes(" ")) entry.ipa = wordToIpa(entry.headword);
    return Response.json(entry, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
