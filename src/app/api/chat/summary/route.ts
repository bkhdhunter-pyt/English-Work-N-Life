import { errorResponse, generateJsonWith, isEngine } from "@/lib/llm";
import type { ChatMessage, ChatSummary, Scenario } from "@/lib/chat-types";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { scenario, history, engine } = (await req.json()) as { scenario: Scenario; history: ChatMessage[]; engine?: unknown };
    if (!history?.some((m) => m.role === "user")) {
      return Response.json({ error: "Bạn chưa nói câu nào để tổng kết." }, { status: 400 });
    }
    const transcript = history.map((m) => `${m.role === "ai" ? scenario.partner : "Learner"}: ${m.text}`).join("\n");
    const { data: summary, provider } = await generateJsonWith<ChatSummary>(isEngine(engine) ? engine : "cloud", {
      tier: "main",
      system:
        "Bạn là giáo viên tiếng Anh giao tiếp cho người Việt. Tổng kết buổi luyện nói nhập vai: nhận xét chung ngắn gọn, động viên; " +
        "chấm điểm 0-100 theo mức hoàn thành mục tiêu, độ trôi chảy và độ chính xác; liệt kê điểm mạnh; tối đa 5 lỗi quan trọng nhất của người học (câu gốc, câu sửa, giải thích tiếng Việt) — bỏ qua lỗi viết hoa/dấu câu do nhận dạng giọng nói; " +
        "và 5 cụm từ tiếng Anh hữu ích cho tình huống này (kèm nghĩa tiếng Việt) để người học lưu lại. " +
        "CHỈ nhận xét dựa trên đoạn hội thoại: không nói người học đã làm phần nhiệm vụ nào nếu hội thoại chưa có; nêu rõ phần nhiệm vụ còn thiếu. " +
        "Lời người học là văn bản từ nhận dạng giọng nói, bạn không nghe được giọng nên KHÔNG nhận xét về phát âm.",
      parts: [`Scenario: ${scenario.title} — ${scenario.context}\nLearner goal: ${scenario.goal_vi}\nLevel: ${scenario.level}\n\n${transcript}`],
      schema: {
        type: "object",
        properties: {
          overall_vi: { type: "string" },
          score: { type: "integer" },
          strengths_vi: { type: "array", items: { type: "string" } },
          mistakes: {
            type: "array",
            items: {
              type: "object",
              properties: { original: { type: "string" }, corrected: { type: "string" }, explanation_vi: { type: "string" } },
              required: ["original", "corrected", "explanation_vi"],
            },
          },
          phrases: {
            type: "array",
            items: { type: "object", properties: { en: { type: "string" }, vi: { type: "string" } }, required: ["en", "vi"] },
          },
        },
        required: ["overall_vi", "score", "strengths_vi", "mistakes", "phrases"],
      },
      temperature: 0.3,
    });
    return Response.json(summary, { headers: { "X-LLM-Provider": provider } });
  } catch (e) {
    return errorResponse(e);
  }
}
