import { errorResponse, generateJson } from "@/lib/gemini";

export const maxDuration = 60;

export interface CoachFeedback {
  heard: string;
  score: number;
  summary_vi: string;
  tips: { word: string; issue_vi: string; fix_vi: string }[];
  intonation_vi: string;
}

export async function POST(req: Request) {
  try {
    const { reference, recognized, audio } = (await req.json()) as { reference: string; recognized?: string; audio?: string };
    if (!reference) return Response.json({ error: "Thiếu câu mẫu." }, { status: 400 });
    const parts: (string | { inlineData: { mimeType: string; data: string } })[] = [
      `Reference sentence the learner tried to say: "${reference}"\nBrowser speech recognizer heard: "${recognized || "(nothing)"}"\n` +
        (audio ? "The learner's recording is attached. Listen carefully." : "No audio available; judge from the recognizer text only."),
    ];
    if (audio) parts.push({ inlineData: { mimeType: "audio/wav", data: audio } });
    const fb = await generateJson<CoachFeedback>({
      tier: "main",
      system:
        "Bạn là giáo viên phát âm tiếng Anh cho người Việt, nhận xét ngắn gọn, cụ thể, thân thiện bằng tiếng Việt. " +
        "So sánh bản ghi với câu mẫu: chỉ ra tối đa 4 từ phát âm sai, thiếu âm cuối hoặc sai trọng âm (lỗi hay gặp của người Việt: âm cuối s/t/d/k, th, nối âm, trọng âm), " +
        "cách sửa dễ làm theo (có thể dùng IPA), và một câu về ngữ điệu, nhịp. 'heard' là những gì bạn thực sự nghe được (tiếng Anh). 'score' từ 0 đến 100.",
      parts,
      schema: {
        type: "object",
        properties: {
          heard: { type: "string" },
          score: { type: "integer" },
          summary_vi: { type: "string" },
          tips: {
            type: "array",
            items: {
              type: "object",
              properties: { word: { type: "string" }, issue_vi: { type: "string" }, fix_vi: { type: "string" } },
              required: ["word", "issue_vi", "fix_vi"],
            },
          },
          intonation_vi: { type: "string" },
        },
        required: ["heard", "score", "summary_vi", "tips", "intonation_vi"],
      },
      temperature: 0.3,
    });
    return Response.json(fb);
  } catch (e) {
    return errorResponse(e);
  }
}
