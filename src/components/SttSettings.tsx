"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Mic, Square, XCircle } from "lucide-react";
import { useRecorder, type RecordingResult } from "@/hooks/useRecorder";
import type { ServerStatus } from "@/lib/api";
import type { VoicePrefs } from "@/lib/speech";
import type { SttEngine } from "@/lib/stt-client";

const OPTIONS: { id: SttEngine; label: string; hint: string }[] = [
  { id: "auto", label: "Tự động", hint: "Nhận dạng của trình duyệt; mất mạng hoặc không nghe được thì dùng Whisper trên máy." },
  { id: "browser", label: "Trình duyệt", hint: "Chỉ dùng nhận dạng của Chrome/Edge (cần Internet)." },
  { id: "whisper", label: "Whisper trên máy", hint: "Luôn dùng Whisper trên laptop: không cần mạng, giữ cả “um/uh”, chậm hơn vài giây." },
];

/** Settings: which recognizer turns speech into text, local Whisper status, and a 5-second test. */
export default function SttSettings({ voice, onChange, status }: { voice: VoicePrefs; onChange: (v: Partial<VoicePrefs>) => void; status: ServerStatus | null }) {
  const engine = voice.sttEngine ?? "auto";
  const rec = useRecorder({ autoStop: false, maxSeconds: 5, stt: engine });
  const [result, setResult] = useState<RecordingResult | null>(null);
  const up = !!status?.stt?.up;

  const test = async () => {
    if (rec.recording) return rec.stop();
    setResult(null);
    setResult(await rec.start());
  };

  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-semibold">Nhận dạng giọng nói</h2>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <button key={o.id} className={`chip ${engine === o.id ? "chip-on" : ""}`} onClick={() => onChange({ sttEngine: o.id })}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{OPTIONS.find((o) => o.id === engine)?.hint}</p>
      {status && (
        <p className="flex items-center gap-2 text-sm">
          {up ? <CheckCircle2 size={16} className="text-good" /> : <XCircle size={16} className="text-muted" />}
          Whisper trên máy: {up ? `sẵn sàng · model ${status.stt?.model}` : "chưa cài (hoặc máy chủ giọng đọc đang tắt)"}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button className="chip" onClick={() => void test()} disabled={rec.transcribing}>
          {rec.recording ? <Square size={12} /> : <Mic size={12} />} {rec.recording ? `Dừng (${rec.elapsed}s/5s)` : "Thử 5 giây"}
        </button>
        {rec.transcribing && (
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <Loader2 size={14} className="animate-spin" /> Whisper đang nhận dạng…
          </span>
        )}
      </div>
      {result && (
        <p className="text-sm">
          <span className="text-muted">{result.source === "whisper" ? "Whisper" : "Trình duyệt"}:</span> {result.transcript || <i className="text-muted">(không nghe được gì)</i>}
        </p>
      )}
      {rec.error && <p className="text-sm text-bad">{rec.error}</p>}
      <details className="text-sm text-muted">
        <summary className="cursor-pointer text-text">Cài Whisper trên máy (một lần, chỉ bản chạy trên laptop)</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            Cần cài giọng Kokoro trước (mục Giọng đọc). Sau đó chạy:{" "}
            <code className="text-text">{"powershell -ExecutionPolicy Bypass -File scripts\tts\setup.ps1 -Whisper"}</code> (tải khoảng 570 MB).
          </li>
          <li>Đóng cửa sổ “English Work and Life - TTS” rồi mở lại app bằng biểu tượng trên Desktop.</li>
        </ol>
        <p className="mt-2">Whisper chạy bằng CPU, không cần mạng. Benchmark 2 phút luôn dùng Whisper khi có, để đếm “um/uh” và đo ngừng chính xác hơn.</p>
      </details>
    </section>
  );
}
