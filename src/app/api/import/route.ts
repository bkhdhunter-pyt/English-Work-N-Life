import { parseVideoId } from "@/lib/youtube/url";
import { fetchCaptionEvents, fetchVideoInfo, pickEnglishTrack, YouTubeError, type VideoInfo } from "@/lib/youtube/innertube";
import { parseSubtitleText } from "@/lib/transcript/subtitles";
import { buildSentences } from "@/lib/transcript/segment";
import type { CaptionEvent, Lesson, LessonSource } from "@/lib/transcript/types";
import { sentenceIpa } from "@/lib/ipa";
import { aiAvailable, isEngine } from "@/lib/llm";
import { punctuateWords, translateSentences } from "@/lib/lesson-ai";

export const maxDuration = 120;

interface ImportBody {
  engine?: unknown;
  url?: string;
  subtitleText?: string;
  title?: string;
  category?: string;
  level?: string;
}

const YT_MESSAGES: Record<string, string> = {
  VIDEO_UNAVAILABLE: "Video không xem được (riêng tư, bị chặn hoặc đã xoá).",
  BLOCKED:
    "YouTube đang chặn máy chủ này (thường gặp khi chạy trên Vercel/cloud), không phải do video. Hãy thêm bài ở bản chạy trên máy rồi chuyển sang bằng Cài đặt → Sao lưu / Khôi phục, hoặc dán phụ đề SRT/VTT.",
  NO_CAPTIONS: "Video này không có phụ đề tiếng Anh. Hãy dán phụ đề thủ công (SRT/VTT) ở tab bên cạnh.",
  FETCH_FAILED: "Không tải được dữ liệu từ YouTube. Kiểm tra mạng rồi thử lại, hoặc dán phụ đề thủ công.",
};

export async function POST(req: Request) {
  let body: ImportBody;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }
  const warnings: string[] = [];
  const engine = isEngine(body.engine) ? body.engine : "cloud";
  const hasAi = await aiAvailable(engine);
  const videoId = body.url ? parseVideoId(body.url) : null;
  if (body.url && !videoId) {
    return Response.json({ error: "Link YouTube không hợp lệ." }, { status: 400 });
  }
  if (!videoId && !body.subtitleText) {
    return Response.json({ error: "Hãy dán link YouTube hoặc phụ đề." }, { status: 400 });
  }

  let info: VideoInfo | null = null;
  let events: CaptionEvent[];
  let source: LessonSource;
  try {
    if (videoId) {
      try {
        info = await fetchVideoInfo(videoId);
      } catch (e) {
        if (!body.subtitleText) throw e;
        warnings.push("Không lấy được thông tin video từ YouTube.");
      }
    }
    if (body.subtitleText) {
      try {
        events = parseSubtitleText(body.subtitleText);
      } catch {
        return Response.json({ error: "Phụ đề phải có mốc thời gian (định dạng SRT hoặc VTT)." }, { status: 400 });
      }
      source = "pasted";
    } else {
      const track = pickEnglishTrack(info!.tracks);
      if (!track) throw new YouTubeError("NO_CAPTIONS");
      events = await fetchCaptionEvents(track);
      if (events.length === 0) throw new YouTubeError("NO_CAPTIONS");
      source = track.kind === "asr" ? "asr" : "manual";
    }
  } catch (e) {
    if (e instanceof YouTubeError) {
      return Response.json({ error: YT_MESSAGES[e.code], code: e.code, detail: e.message }, { status: 422 });
    }
    return Response.json({ error: String(e) }, { status: 500 });
  }

  let punctuated: string | undefined;
  if (source === "asr") {
    if (hasAi) {
      try {
        punctuated = await punctuateWords(events.flatMap((e) => e.words ?? []).map((w) => w.text), engine);
      } catch (e) {
        warnings.push(`Không thêm được dấu câu (${(e as Error).message}); câu được tách theo khoảng lặng.`);
      }
    } else {
      warnings.push("Video chỉ có phụ đề tự động và chưa có engine AI (Gemini key hoặc Ollama), nên câu được tách theo khoảng lặng.");
    }
  }

  const sentences = buildSentences({ events, source, punctuated });
  if (sentences.length === 0) {
    return Response.json({ error: "Phụ đề trống, không tạo được câu nào." }, { status: 422 });
  }
  sentences.forEach((s) => (s.ipa = sentenceIpa(s.text)));

  const title = body.title?.trim() || info?.title || "Bài học tự thêm";
  if (hasAi) {
    const tr = await translateSentences(sentences, title, engine);
    const vi = new Map(tr.items.map((x) => [x.index, x.vi]));
    sentences.forEach((s) => {
      const t = vi.get(s.index);
      if (t) s.vi = t;
    });
    if (tr.failed > 0) {
      warnings.push(
        `Chưa dịch được ${tr.failed}/${sentences.length} câu${tr.error ? ` (${tr.error})` : ""}. Mở bài học và bấm "Dịch cả bài" để dịch tiếp.`,
      );
    }
  } else {
    warnings.push("Chưa có engine AI (Gemini key hoặc Ollama) nên chưa có bản dịch tiếng Việt.");
  }

  const last = sentences[sentences.length - 1];
  const lesson: Lesson = {
    id: videoId ?? `pasted-${Date.now()}`,
    videoId: videoId ?? undefined,
    title,
    author: info?.author ?? "",
    durationSec: info?.lengthSeconds || Math.ceil(last.end),
    source,
    sentences,
    createdAt: Date.now(),
    category: body.category,
    level: body.level,
  };
  return Response.json({ lesson, warnings });
}
