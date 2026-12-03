"use client";

import Link from "next/link";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Loader2, Mic, Play, Square, Timer, Trash2, Volume2 } from "lucide-react";
import { db, type Benchmark } from "@/lib/db";
import { playBlob } from "@/lib/audio";
import { speak, stopSpeaking } from "@/lib/speech";
import { useRecorder } from "@/hooks/useRecorder";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import { BENCHMARK_PROMPT, BENCHMARK_SECONDS } from "@/lib/tutor/benchmark";
import { benchmarkAudioKey, deleteBenchmark, saveBenchmark } from "@/lib/tutor/benchmark-store";
import FluencyStats from "@/components/tutor/FluencyStats";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const viDate = (b: Benchmark) => new Date(b.at).toLocaleDateString("vi-VN");

/** 2-minute speaking benchmark on a fixed prompt, recorded at the start of each hitch to track progress. */
export default function BenchmarkPage() {
  const list = useLiveQuery(() => db.benchmarks.orderBy("at").reverse().toArray(), []);
  const withAudio = useLiveQuery(async () => new Set((await db.recordings.where("key").startsWith("benchmark:").primaryKeys()) as string[]), []);
  // Local Whisper when available: exact transcript with "um/uh" and word timing; otherwise the browser recognizer.
  const rec = useRecorder({ autoStop: false, keepListening: true, maxSeconds: BENCHMARK_SECONDS, stt: "whisper" });
  const ping = usePracticeTimer("speaking");
  const [saving, setSaving] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  const record = async () => {
    ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    stopSpeaking();
    const r = await rec.start();
    ping();
    if (!r.blob && !r.transcript) return;
    setSaving(true);
    try {
      await saveBenchmark(r.blob, r.transcript, r.words);
    } finally {
      setSaving(false);
    }
  };

  const play = async (id: string) => {
    const row = await db.recordings.get(benchmarkAudioKey(id));
    if (!row) return;
    setPlaying(id);
    await playBlob(row.blob);
    setPlaying(null);
  };

  const measured = (list ?? []).filter((b) => b.fluency);
  const first = measured[measured.length - 1];
  const latest = measured[0];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 pt-16 md:pt-8">
      <header className="flex items-center gap-3">
        <Link href="/tutor" className="btn-icon" aria-label="Về E-Tutor">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Benchmark 2 phút</h1>
          <p className="text-sm text-muted">Cùng một đề mỗi lần, làm vào đầu mỗi hitch. So các lần với nhau để thấy mình nói trôi hơn bao nhiêu.</p>
        </div>
      </header>

      <section className="card space-y-4 p-5">
        <div className="flex items-start gap-3">
          <p className="flex-1 text-lg leading-relaxed">{BENCHMARK_PROMPT}</p>
          <button className="btn-icon shrink-0" onClick={() => void speak(BENCHMARK_PROMPT)} aria-label="Nghe đề">
            <Volume2 size={16} />
          </button>
        </div>
        <p className="text-sm text-muted">Nói liền khoảng 2 phút, như đang kể cho một người mới quen. Hết 2 phút sẽ tự dừng; nói xong sớm thì bấm Dừng.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button className={rec.recording ? "btn-ghost border-bad text-bad" : "btn-primary"} onClick={() => void record()} disabled={saving || !rec.supported.media}>
            {rec.recording ? <Square size={16} /> : <Mic size={16} />} {rec.recording ? "Dừng" : "Bắt đầu ghi"}
          </button>
          {rec.recording && (
            <span className="flex items-center gap-1.5 text-lg font-semibold tabular-nums text-bad">
              <Timer size={18} /> {clock(Math.max(0, BENCHMARK_SECONDS - rec.elapsed))}
            </span>
          )}
          {saving && (
            <span className="flex items-center gap-2 text-sm text-muted">
              <Loader2 size={14} className="animate-spin" /> Đang đo và lưu…
            </span>
          )}
        </div>
        {rec.recording && <p className="text-sm italic text-muted">“{rec.interim || "Đang nghe…"}”</p>}
        {rec.transcribing && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Loader2 size={14} className="animate-spin" /> Whisper trên máy đang nhận dạng (khoảng 10–20 giây)…
          </p>
        )}
        {rec.error && <p className="text-sm text-bad">{rec.error}</p>}
        {!rec.supported.media && <p className="text-sm text-warn">Trình duyệt này không ghi âm được.</p>}
        {rec.supported.media && !rec.supported.speech && <p className="text-sm text-warn">Trình duyệt không nhận dạng giọng nói nên sẽ thiếu transcript và tốc độ (dùng Chrome hoặc Edge).</p>}
      </section>

      {first && latest && first.id !== latest.id && (
        <section className="card space-y-2 p-5">
          <h2 className="font-semibold">
            Tiến bộ từ lần đầu ({viDate(first)} → {viDate(latest)})
          </h2>
          <FluencyStats value={latest.fluency!} compareTo={first.fluency} compareLabel="so với lần đầu" />
        </section>
      )}

      {list && list.length === 0 && <p className="text-muted">Chưa có lần nào. Ghi lần đầu để có mốc so sánh.</p>}
      <ul className="space-y-3">
        {(list ?? []).map((b, i) => {
          const previous = (list ?? []).slice(i + 1).find((x) => x.fluency);
          const hasAudio = withAudio?.has(benchmarkAudioKey(b.id));
          return (
            <li key={b.id} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">{viDate(b)}</span>
                <span className="text-sm text-muted">{clock(b.durationSec)}</span>
                <span className="ml-auto flex items-center gap-2">
                  {hasAudio ? (
                    <button className="btn-ghost" onClick={() => void play(b.id)} disabled={playing !== null}>
                      <Play size={14} /> {playing === b.id ? "Đang phát…" : "Nghe lại"}
                    </button>
                  ) : (
                    <span className="text-xs text-muted">Audio chỉ có trên máy đã ghi</span>
                  )}
                  <button
                    className="text-muted hover:text-bad"
                    aria-label="Xoá lần này"
                    onClick={() => {
                      if (confirm(`Xoá benchmark ngày ${viDate(b)}?`)) void deleteBenchmark(b.id);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
              {b.fluency ? <FluencyStats value={b.fluency} compareTo={previous?.fluency} /> : <p className="text-sm text-muted">Không đo được chỉ số cho lần này.</p>}
              {b.transcript && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted">Transcript ({b.transcript.split(/\s+/).length} từ)</summary>
                  <p className="mt-2 leading-relaxed">{b.transcript}</p>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
