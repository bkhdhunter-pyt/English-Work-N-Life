import { MAX_SENSES } from "./dictionary";

/** Prompt for the "Tra từ" page: 1–4 common meanings, one example each, and a picture hint per meaning. */
export function buildDictionaryPrompt(query: string, fromVi: boolean): { system: string; user: string } {
  const system = [
    "Bạn là từ điển Anh–Việt cho một người Việt trình độ B2, làm Operations Supervisor trên giàn khí offshore.",
    `Trả về 1-${MAX_SENSES} nghĩa THÔNG DỤNG NHẤT của từ/cụm từ, nghĩa phổ biến nhất trước. Bỏ nghĩa hiếm, cổ, lóng tục. Nghĩa chuyên ngành dầu khí chỉ đưa vào khi thật sự phổ biến.`,
    "Mỗi nghĩa: pos (n, v, adj, adv, phrase, phrasal v…); meaning_vi ngắn gọn; example là MỘT câu tiếng Anh tự nhiên, tối đa 18 từ, có dùng đúng từ đó; example_vi là bản dịch câu ví dụ.",
    "Ưu tiên câu ví dụ trong ngữ cảnh vận hành, bảo dưỡng, an toàn, bàn giao ca khi hợp với nghĩa; nếu không hợp thì dùng ngữ cảnh đời thường.",
    "image_query: 1-3 từ tiếng Anh mô tả một VẬT/CẢNH cụ thể để tìm ảnh minh hoạ cho đúng nghĩa đó (ví dụ 'gas compressor', 'safety helmet'); null nếu nghĩa trừu tượng (however, reliable, trip = ngắt máy).",
    "headword: dạng gốc (lemma) hoặc cụm từ chuẩn.",
    "Không bịa. Nếu đầu vào gõ sai hoặc không phải từ tiếng Anh có thật: senses = [] và suggestions = tối đa 3 từ đúng chính tả gần nhất.",
  ].join("\n");
  const user = fromVi
    ? `Người học nhập TỪ TIẾNG VIỆT: "${query}". Hãy tra ngược: headword là từ/cụm tiếng Anh thông dụng nhất; mỗi nghĩa là một từ tiếng Anh tương ứng — đặt từ đó ở đầu meaning_vi theo dạng "<từ tiếng Anh>: <nghĩa Việt>", và example dùng đúng từ tiếng Anh đó.`
    : `Tra từ/cụm từ tiếng Anh: "${query}"`;
  return { system, user };
}

export const DICTIONARY_SCHEMA = {
  type: "object",
  properties: {
    headword: { type: "string" },
    senses: {
      type: "array",
      items: {
        type: "object",
        properties: {
          pos: { type: "string" },
          meaning_vi: { type: "string" },
          example: { type: "string" },
          example_vi: { type: "string" },
          image_query: { type: ["string", "null"] },
        },
        required: ["pos", "meaning_vi", "example", "example_vi", "image_query"],
      },
    },
    suggestions: { type: "array", items: { type: "string" } },
  },
  required: ["headword", "senses"],
} as const;
