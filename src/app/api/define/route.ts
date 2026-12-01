import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import { wordToIpa } from "@/lib/ipa";

export interface Definition {
  word: string;
  lemma: string;
  pos: string;
  meaning_vi: string;
  explanation_vi: string;
  example: string;
  example_vi: string;
  ipa: string | null;
}

export async function POST(req: Request) {
  try {
    const { word, sentence, engine } = (await req.json()) as { word: string; sentence?: string; engine?: unknown };
    if (!word?.trim()) return Response.json({ error: "Thiếu từ cần tra." }, { status: 400 });
    const { data: d, provider } = await generateJsonWith<Omit<Definition, "ipa">>(isEngine(engine) ? engine : "cloud", {
      tier: "fast",
      system:
        "Bạn là từ điển Anh–Việt cho người học. Giải nghĩa từ hoặc cụm từ ĐÚNG THEO NGỮ CẢNH câu đã cho. " +
        "meaning_vi: nghĩa ngắn gọn; explanation_vi: 1-2 câu giải thích cách dùng; example: một câu ví dụ mới, đơn giản; lemma: dạng gốc; pos: từ loại viết tắt (n, v, adj, adv, phrase...).",
      parts: [`Word: "${word.trim()}"\nContext sentence: "${sentence ?? ""}"`],
      schema: {
        type: "object",
        properties: {
          word: { type: "string" },
          lemma: { type: "string" },
          pos: { type: "string" },
          meaning_vi: { type: "string" },
          explanation_vi: { type: "string" },
          example: { type: "string" },
          example_vi: { type: "string" },
        },
        required: ["word", "lemma", "pos", "meaning_vi", "explanation_vi", "example", "example_vi"],
      },
      temperature: 0.2,
    });
    return Response.json({ ...d, ipa: wordToIpa(word) ?? wordToIpa(d.lemma) }, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
