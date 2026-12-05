"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Download, Loader2, RefreshCw, Trash2, Upload, Volume2, XCircle } from "lucide-react";
import { db, exportAll, importAll } from "@/lib/db";
import { getStatus, refreshStatus, type ServerStatus } from "@/lib/api";
import { useEngine } from "@/lib/engine";
import ProfileSettings from "@/components/tutor/ProfileSettings";
import AutoBackupSettings from "@/components/AutoBackupSettings";
import ReviewReminderSettings from "@/components/ReviewReminderSettings";
import SttSettings from "@/components/SttSettings";
import MotivationSettings from "@/components/MotivationSettings";
import type { Engine } from "@/lib/llm/types";

const ENGINE_OPTIONS: { id: Engine; label: string; desc: string }[] = [
  { id: "auto", label: "Tự động", desc: "Dùng Gemma trên máy nếu Ollama đang chạy, không thì Gemini. Hợp cho cả laptop lẫn điện thoại." },
  { id: "local", label: "Local (Gemma)", desc: "Chỉ dùng model trên máy: nhanh, miễn phí, không giới hạn lượt, dữ liệu không rời máy." },
  { id: "cloud", label: "Cloud (Gemini)", desc: "Chỉ dùng Gemini qua Internet. Gói miễn phí có giới hạn lượt mỗi phút/ngày." },
];
import { DEFAULT_VOICE, VOICE_KEY, pickVoice, speak, type VoicePrefs } from "@/lib/speech";
import { kokoroVoiceFor, type TtsEngine } from "@/lib/tts-core";
import { TTS_FALLBACK_EVENT } from "@/lib/tts";

const TTS_OPTIONS: { id: TtsEngine; label: string }[] = [
  { id: "auto", label: "Tự động" },
  { id: "kokoro", label: "Kokoro (trên máy)" },
  { id: "browser", label: "Giọng trình duyệt" },
];
const VOICE_GROUPS: [string, string][] = [
  ["af_", "Mỹ · nữ"],
  ["am_", "Mỹ · nam"],
  ["bf_", "Anh · nữ"],
  ["bm_", "Anh · nam"],
];
import { useClientValue, useStored } from "@/hooks/useStored";

const subscribeVoices = (cb: () => void) => {
  speechSynthesis.addEventListener?.("voiceschanged", cb);
  return () => speechSynthesis.removeEventListener?.("voiceschanged", cb);
};

function Row({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {ok ? <CheckCircle2 size={16} className="text-good" /> : <XCircle size={16} className="text-bad" />}
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [engine, setEngine] = useEngine();
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try {
      const s = await refreshStatus();
      setStatus(s);
      if (s.local?.up) await fetch("/api/llm/warmup", { method: "POST" }).catch(() => undefined);
    } finally {
      setChecking(false);
    }
  };
  const [voice, setVoice] = useStored<VoicePrefs>(VOICE_KEY, DEFAULT_VOICE);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const support = {
    speech: useClientValue(() => {
      const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
      return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
    }, false),
    media: useClientValue(() => !!navigator.mediaDevices?.getUserMedia, false),
  };
  const voiceName = useSyncExternalStore(
    subscribeVoices,
    () => pickVoice(voice)?.name ?? "(không có giọng tiếng Anh)",
    () => "",
  );

  useEffect(() => {
    void getStatus().then(setStatus);
  }, []);

  const updateVoice = (v: Partial<VoicePrefs>) => setVoice({ ...voice, ...v });
  const [kokoroVoices, setKokoroVoices] = useState<string[]>([]);
  const [ttsNote, setTtsNote] = useState<string | null>(null);
  const ttsUp = !!status?.tts?.up;

  useEffect(() => {
    if (!ttsUp) return;
    void fetch("/api/tts/voices")
      .then((r) => (r.ok ? r.json() : { voices: [] }))
      .then((j: { voices: string[] }) => setKokoroVoices(j.voices));
  }, [ttsUp]);

  useEffect(() => {
    const onFallback = (e: Event) => setTtsNote(`Kokoro không phản hồi nên đang đọc bằng giọng trình duyệt (${(e as CustomEvent<string>).detail}).`);
    window.addEventListener(TTS_FALLBACK_EVENT, onFallback);
    return () => window.removeEventListener(TTS_FALLBACK_EVENT, onFallback);
  }, []);

  const backup = async () => {
    const json = await exportAll();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = `english-work-life-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg("Đã tải file sao lưu.");
  };

  const restore = async (file: File) => {
    try {
      await importAll(await file.text());
      setMsg("Khôi phục xong. Dữ liệu trong file đã được gộp vào dữ liệu hiện có.");
    } catch (e) {
      setMsg(`Không khôi phục được: ${(e as Error).message}`);
    }
  };

  const wipe = async () => {
    if (!confirm("Xoá TOÀN BỘ bài học, tiến độ, từ vựng và thống kê trong trình duyệt này? Không thể hoàn tác. Hãy sao lưu trước.")) return;
    await db.delete();
    await db.open();
    setMsg("Đã xoá toàn bộ dữ liệu.");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 pt-16 md:pt-8">
      <h1 className="page-title">Cài đặt</h1>
      {msg && <p className="rounded-xl border border-brand/40 bg-brand/10 p-3 text-sm text-brand">{msg}</p>}

      <section className="card space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Engine AI</h2>
          <button className="btn-ghost" onClick={check} disabled={checking}>
            {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Kiểm tra
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {ENGINE_OPTIONS.map((o) => (
            <button
              key={o.id}
              onClick={() => setEngine(o.id)}
              className={`rounded-xl border p-3 text-left text-sm transition-colors ${engine === o.id ? "border-brand bg-brand/10" : "border-line hover:border-brand/50"}`}
            >
              <div className={`font-semibold ${engine === o.id ? "text-brand" : ""}`}>{o.label}</div>
              <div className="mt-1 text-xs text-muted">{o.desc}</div>
            </button>
          ))}
        </div>
        {status && (
          <div className="space-y-1.5">
            <Row ok={!!status.local?.up}>
              Local: {status.local?.up ? `đang chạy · model ${status.local.model ?? "?"}` : `chưa chạy (${status.local?.baseUrl ?? "http://localhost:11434/v1"})`}
            </Row>
            <Row ok={status.gemini}>Cloud: {status.gemini ? `có key · ${status.model}` : "chưa có GEMINI_API_KEY"}</Row>
          </div>
        )}
        <details className="text-sm text-muted">
          <summary className="cursor-pointer text-text">Cách bật Gemma trên máy (Ollama)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Mở ứng dụng <b className="text-text">Ollama</b> (biểu tượng lạc đà ở khay hệ thống). Ollama thường tự chạy khi bật máy.</li>
            <li>
              Lần đầu chạy lệnh <code className="text-text">ollama pull gemma4:12b</code> (máy bạn đã có sẵn model này).
            </li>
            <li>Bấm <b className="text-text">Kiểm tra</b> ở trên: đèn Local chuyển xanh là dùng được. Câu trả lời đầu tiên có thể chờ ~20 giây để nạp model.</li>
            <li>
              Đổi model hoặc dùng LM Studio: sửa <code className="text-text">LOCAL_LLM_MODEL</code> / <code className="text-text">LOCAL_LLM_BASE_URL</code> trong{" "}
              <code className="text-text">.env.local</code> rồi khởi động lại app.
            </li>
          </ol>
          <p className="mt-2">AI coach chấm phát âm luôn dùng Gemini vì cần nghe file ghi âm. Trên bản Vercel (điện thoại) chỉ có Cloud.</p>
        </details>
      </section>

      <ProfileSettings />

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Gemini AI (Cloud)</h2>
        {status && (
          <Row ok={status.gemini}>
            {status.gemini ? `Đã kết nối · model ${status.model} / ${status.fastModel}` : "Chưa có GEMINI_API_KEY"}
          </Row>
        )}
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted">
          <li>
            Vào{" "}
            <a className="text-brand underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
              aistudio.google.com/apikey
            </a>
            , đăng nhập Google và bấm <b className="text-text">Create API key</b> (miễn phí).
          </li>
          <li>
            Trong thư mục dự án, sao chép file <code className="text-text">.env.local.example</code> thành <code className="text-text">.env.local</code>.
          </li>
          <li>
            Dán key vào dòng <code className="text-text">GEMINI_API_KEY=</code> trong file <code className="text-text">.env.local</code> (không dán vào file
            .example, vì file đó có thể bị đưa lên Git), lưu file.
          </li>
          <li>
            Tắt rồi chạy lại <code className="text-text">npm run dev</code>.
          </li>
        </ol>
        <p className="text-xs text-muted">
          Khi model chính quá tải hoặc hết lượt, app tự chuyển sang model dự phòng (gemini-flash-latest, các bản lite) và tạm bỏ qua model lỗi trong 2 phút.
          Gói miễn phí giới hạn số lượt mỗi phút/ngày, và Google có thể dùng dữ liệu gửi lên (kể cả bản ghi giọng) để cải thiện sản phẩm.
        </p>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Trình duyệt</h2>
        <Row ok={support.media}>Ghi âm micro</Row>
        <Row ok={support.speech}>Nhận dạng giọng nói (chấm từng từ) — cần Chrome hoặc Edge và Internet</Row>
      </section>

      <SttSettings voice={voice} onChange={updateVoice} status={status} />

      <MotivationSettings />

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Giọng đọc của AI</h2>
        <div className="flex flex-wrap items-center gap-2">
          {TTS_OPTIONS.map((o) => (
            <button key={o.id} className={`chip ${(voice.ttsEngine ?? "auto") === o.id ? "chip-on" : ""}`} onClick={() => updateVoice({ ttsEngine: o.id })}>
              {o.label}
            </button>
          ))}
        </div>
        {status && (
          <Row ok={ttsUp}>
            Kokoro: {ttsUp ? `đang chạy · ${status.tts?.voices} giọng · dùng ${kokoroVoiceFor(voice)}` : "chưa chạy, app đọc bằng giọng trình duyệt"}
          </Row>
        )}
        {ttsUp && kokoroVoices.length > 0 && (voice.ttsEngine ?? "auto") !== "browser" && (
          <label className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Giọng Kokoro</span>
            <select className="input w-auto py-1.5" value={voice.kokoroVoice ?? ""} onChange={(e) => updateVoice({ kokoroVoice: e.target.value || undefined })}>
              <option value="">Theo lựa chọn bên dưới ({kokoroVoiceFor({ ...voice, kokoroVoice: undefined })})</option>
              {VOICE_GROUPS.map(([prefix, label]) => (
                <optgroup key={prefix} label={label}>
                  {kokoroVoices
                    .filter((v) => v.startsWith(prefix))
                    .map((v) => (
                      <option key={v} value={v}>
                        {v.slice(3)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {(["en-US", "en-GB"] as const).map((a) => (
            <button key={a} className={`chip ${voice.accent === a ? "chip-on" : ""}`} onClick={() => updateVoice({ accent: a })}>
              {a === "en-US" ? "Anh – Mỹ" : "Anh – Anh"}
            </button>
          ))}
          {(["female", "male"] as const).map((g) => (
            <button key={g} className={`chip ${voice.gender === g ? "chip-on" : ""}`} onClick={() => updateVoice({ gender: g })}>
              {g === "female" ? "Nữ" : "Nam"}
            </button>
          ))}
          {[0.8, 1, 1.15].map((r) => (
            <button key={r} className={`chip ${voice.rate === r ? "chip-on" : ""}`} onClick={() => updateVoice({ rate: r })}>
              {r === 0.8 ? "Chậm" : r === 1 ? "Vừa" : "Nhanh"}
            </button>
          ))}
          <button className="chip" onClick={() => speak("Hi! Nice to meet you. How was your day at work?", voice)}>
            <Volume2 size={12} /> Nghe thử
          </button>
        </div>
        <p className="text-xs text-muted">
          Giọng trình duyệt dự phòng: {voiceName}. Trên Windows, Edge có sẵn các giọng “Natural” nghe tự nhiên nhất.
        </p>
        {ttsNote && <p className="text-xs text-warn">{ttsNote}</p>}
        <details className="text-sm text-muted">
          <summary className="cursor-pointer text-text">Cài giọng đọc Kokoro trên máy (một lần)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Trong thư mục dự án, chạy: <code className="text-text">{"powershell -ExecutionPolicy Bypass -File scripts\\tts\\setup.ps1"}</code> (tải khoảng 150 MB).
            </li>
            <li>Mở app bằng biểu tượng trên Desktop: máy chủ Kokoro tự bật kèm (cửa sổ thu nhỏ “English Work and Life - TTS”).</li>
            <li>Bấm <b className="text-text">Kiểm tra</b> ở mục Engine AI: dòng Kokoro chuyển xanh là dùng được.</li>
          </ol>
          <p className="mt-2">Kokoro chạy bằng CPU, không cần mạng. Trên bản Vercel/điện thoại app tự đọc bằng giọng trình duyệt.</p>
        </details>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Dữ liệu</h2>
        <p className="text-sm text-muted">
          Mọi dữ liệu (bài học, tiến độ, từ vựng, thống kê) lưu trong trình duyệt này. Hãy sao lưu định kỳ; đổi máy hoặc xoá dữ liệu trình duyệt sẽ mất nếu không có file sao lưu.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={backup}>
            <Download size={16} /> Sao lưu (JSON)
          </button>
          <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> Khôi phục từ file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json,application/octet-stream,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void restore(f);
              e.target.value = "";
            }}
          />
          <button className="btn-ghost ml-auto text-bad hover:border-bad hover:text-bad" onClick={wipe}>
            <Trash2 size={16} /> Xoá toàn bộ
          </button>
        </div>
      </section>

      <AutoBackupSettings />
      <ReviewReminderSettings />
    </div>
  );
}
