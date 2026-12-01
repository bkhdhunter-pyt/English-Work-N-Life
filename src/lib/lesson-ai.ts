import { generateJsonWith, type Engine } from "@/lib/llm";
import { mapLimit } from "@/lib/concurrency";

const PUNCTUATE_CHUNK = 400;
const TRANSLATE_CHUNK = 25;
const TRANSLATE_PARALLEL = 3;

/** Restore punctuation/capitalization of raw auto-caption words (same words, same order). */
export async function punctuateWords(words: string[], engine: Engine = "cloud"): Promise<string> {
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += PUNCTUATE_CHUNK) {
    const { data: res } = await generateJsonWith<{ text: string }>(engine, {
      tier: "fast",
      system:
        "You restore punctuation and capitalization in English speech transcripts. Never add, remove, reorder or change words; only add punctuation marks and fix capitalization.",
      parts: [words.slice(i, i + PUNCTUATE_CHUNK).join(" ")],
      schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      temperature: 0,
    });
    chunks.push(res.text);
  }
  return chunks.join(" ");
}

export interface TranslateResult {
  items: { index: number; vi: string }[];
  /** Number of sentences whose chunk failed. */
  failed: number;
  error?: string;
}

/** Translate sentences to Vietnamese in parallel chunks; a failed chunk doesn't lose the others. */
export async function translateSentences(
  sentences: { index: number; text: string }[],
  title: string,
  engine: Engine = "cloud",
): Promise<TranslateResult> {
  const out: TranslateResult = { items: [], failed: 0 };
  const batches: { index: number; text: string }[][] = [];
  for (let i = 0; i < sentences.length; i += TRANSLATE_CHUNK) batches.push(sentences.slice(i, i + TRANSLATE_CHUNK));
  await mapLimit(batches, TRANSLATE_PARALLEL, async (batch) => {
    try {
      const { data: res } = await generateJsonWith<{ items: { i: number; vi: string }[] }>(engine, {
        tier: "fast",
        system:
          "Bạn là biên dịch viên Anh–Việt. Dịch từng câu phụ đề sang tiếng Việt tự nhiên, sát nghĩa, giữ ngữ cảnh của cả đoạn. Trả về đúng chỉ số i của từng câu.",
        parts: [`Video: ${title}\n` + JSON.stringify(batch.map((s) => ({ i: s.index, text: s.text })))],
        schema: {
          type: "object",
          properties: {
            items: {
              type: "array",
              items: { type: "object", properties: { i: { type: "integer" }, vi: { type: "string" } }, required: ["i", "vi"] },
            },
          },
          required: ["items"],
        },
        temperature: 0.2,
      });
      const wanted = new Set(batch.map((s) => s.index));
      for (const x of res.items) if (wanted.has(x.i) && x.vi) out.items.push({ index: x.i, vi: x.vi });
      out.failed += batch.length - new Set(res.items.filter((x) => wanted.has(x.i) && x.vi).map((x) => x.i)).size;
    } catch (e) {
      out.failed += batch.length;
      out.error = (e as Error).message;
    }
  });
  out.items.sort((a, b) => a.index - b.index);
  return out;
}
