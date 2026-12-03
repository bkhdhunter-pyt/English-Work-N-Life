"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useClientValue } from "./useStored";
import { loadVoicePrefs } from "@/lib/speech";
import { transcribeLocal, type SttEngine, type SttWord } from "@/lib/stt-client";

/* Web Speech API typings (not in lib.dom for all TS versions). */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const MAX_RECORD_SECONDS = 30;
const SILENCE_STOP_MS = 1800;

export interface RecordingResult {
  blob: Blob | null;
  transcript: string;
  /** Word timestamps (only when local Whisper produced the transcript). */
  words?: SttWord[];
  /** Which recognizer produced the transcript. */
  source?: "browser" | "whisper";
}

export interface RecorderOptions {
  /** Stop automatically after this much silence once speech was heard. Default true. */
  autoStop?: boolean;
  /** Hard stop after this many seconds (default 30). */
  maxSeconds?: number;
  /** Auto-stop after this much silence once speech was heard (default 1800 ms). */
  silenceMs?: number;
  lang?: string;
  /** Restart speech recognition when the browser ends it during a long pause, instead of stopping the recording. */
  keepListening?: boolean;
  /** Recognizer; default = the choice in Settings (auto). See SttEngine. */
  stt?: SttEngine;
  /** Hint for local Whisper (spelling of names, style). */
  sttPrompt?: string;
}

/** Records the microphone (for playback) and runs browser speech recognition (for scoring) in parallel. */
export function useRecorder({
  autoStop = true,
  lang = "en-US",
  maxSeconds = MAX_RECORD_SECONDS,
  silenceMs = SILENCE_STOP_MS,
  keepListening = false,
  stt,
  sttPrompt,
}: RecorderOptions = {}) {
  const media = useClientValue(
    () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined",
    true,
  );
  const speech = useClientValue(() => !!getRecognitionCtor(), true);
  const supported = { media, speech };
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Local Whisper is turning the recording into text. */
  const [transcribing, setTranscribing] = useState(false);

  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const tickRef = useRef<number | null>(null);
  const silenceRef = useRef<number | null>(null);
  const resolverRef = useRef<((r: RecordingResult) => void) | null>(null);
  const pendingRef = useRef({ media: false, speech: false });
  const blobRef = useRef<Blob | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const sessionRef = useRef(0);
  const engineRef = useRef<SttEngine>("auto");
  /** Web Speech failed (usually no Internet): keep recording and let Whisper transcribe. */
  const speechFailedRef = useRef(false);

  const settle = useCallback(() => {
    if (pendingRef.current.media || pendingRef.current.speech) return;
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (!resolve) return;
    const blob = blobRef.current;
    const transcript = (finalRef.current + " " + interimRef.current).replace(/\s+/g, " ").trim();
    const engine = engineRef.current;
    const useWhisper = blob && (engine === "whisper" || (engine === "auto" && (speechFailedRef.current || !transcript)));
    if (!useWhisper) return resolve({ blob, transcript, source: "browser" });
    setTranscribing(true);
    void transcribeLocal(blob, sttPrompt).then((r) => {
      setTranscribing(false);
      if (r && r.text) resolve({ blob, transcript: r.text, words: r.words, source: "whisper" });
      else {
        if (speechFailedRef.current && !transcript) setError("Không nhận dạng được: cần Internet cho nhận dạng của trình duyệt, hoặc bật Whisper trên máy (Cài đặt).");
        resolve({ blob, transcript, source: "browser" });
      }
    });
  }, [sttPrompt]);

  const cleanupTimers = () => {
    if (tickRef.current) window.clearInterval(tickRef.current);
    if (silenceRef.current) window.clearTimeout(silenceRef.current);
    tickRef.current = null;
    silenceRef.current = null;
  };

  const stop = useCallback(() => {
    cleanupTimers();
    setRecording(false);
    if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
    else pendingRef.current.media = false;
    if (recogRef.current) {
      try {
        recogRef.current.stop();
      } catch {
        /* already stopped */
      }
      // Some browsers never fire onend after stop(); don't wait forever.
      const session = sessionRef.current;
      window.setTimeout(() => {
        if (session === sessionRef.current && pendingRef.current.speech) {
          pendingRef.current.speech = false;
          settle();
        }
      }, 2500);
    } else pendingRef.current.speech = false;
    settle();
  }, [settle]);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  /** Starts recording; the promise resolves with the audio + transcript once recording stops. */
  const start = useCallback(async (): Promise<RecordingResult> => {
    setError(null);
    setInterim("");
    finalRef.current = "";
    interimRef.current = "";
    blobRef.current = null;
    chunksRef.current = [];
    pendingRef.current = { media: false, speech: false };
    sessionRef.current += 1;
    engineRef.current = stt ?? loadVoicePrefs().sttEngine ?? "auto";
    speechFailedRef.current = false;

    const result = new Promise<RecordingResult>((resolve) => (resolverRef.current = resolve));

    try {
      if (media) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        streamRef.current = stream;
        const rec = new MediaRecorder(stream);
        mediaRef.current = rec;
        pendingRef.current.media = true;
        rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
        rec.onstop = () => {
          blobRef.current = chunksRef.current.length ? new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" }) : null;
          streamRef.current?.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          pendingRef.current.media = false;
          settle();
        };
        rec.start();
      }
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(
        name === "NotAllowedError"
          ? "Trình duyệt chưa cho phép dùng micro. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cho phép, rồi thử lại."
          : name === "NotFoundError"
            ? "Không tìm thấy micro trên máy."
            : `Không mở được micro (${name ?? e}).`,
      );
      resolverRef.current?.({ blob: null, transcript: "" });
      resolverRef.current = null;
      return result;
    }

    const Ctor = getRecognitionCtor();
    if (Ctor) {
      const recog = new Ctor();
      recogRef.current = recog;
      recog.lang = lang;
      recog.continuous = true;
      recog.interimResults = true;
      recog.maxAlternatives = 1;
      pendingRef.current.speech = true;
      recog.onresult = (e) => {
        let interimText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalRef.current += " " + r[0].transcript;
          else interimText += " " + r[0].transcript;
        }
        interimRef.current = interimText;
        setInterim((finalRef.current + " " + interimText).trim());
        if (autoStop) {
          if (silenceRef.current) window.clearTimeout(silenceRef.current);
          silenceRef.current = window.setTimeout(() => stopRef.current(), silenceMs);
        }
      };
      recog.onerror = (e) => {
        if (e.error === "not-allowed") setError("Trình duyệt chặn nhận dạng giọng nói. Hãy cho phép micro.");
        else if (e.error === "network") {
          if (engineRef.current === "browser") setError("Nhận dạng giọng nói cần kết nối Internet.");
          else speechFailedRef.current = true;
        }
      };
      recog.onend = () => {
        recogRef.current = null;
        if (speechFailedRef.current) {
          // No Internet: keep recording until the speaker presses stop (or the time limit); Whisper transcribes after.
          pendingRef.current.speech = false;
          return;
        }
        if (keepListening && pendingRef.current.speech && mediaRef.current?.state === "recording") {
          // Long pause: the browser gave up listening, but the speaker hasn't finished.
          // Keep words still pending as interim; the new recognition session starts from scratch.
          finalRef.current += " " + interimRef.current;
          interimRef.current = "";
          try {
            recog.start();
            recogRef.current = recog;
            return;
          } catch {
            /* fall through and stop */
          }
        }
        if (pendingRef.current.speech) {
          pendingRef.current.speech = false;
          // Recognition ended on its own (long silence): stop recording too.
          if (mediaRef.current && mediaRef.current.state !== "inactive") stopRef.current();
          settle();
        }
      };
      try {
        recog.start();
      } catch {
        pendingRef.current.speech = false;
      }
    }

    setRecording(true);
    setElapsed(0);
    const t0 = Date.now();
    tickRef.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setElapsed(s);
      if (s >= maxSeconds) stopRef.current();
    }, 250);

    return result;
  }, [autoStop, lang, settle, media, maxSeconds, silenceMs, keepListening, stt]);

  useEffect(
    () => () => {
      cleanupTimers();
      recogRef.current?.abort();
      if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return { supported, recording, elapsed, interim, error, transcribing, start, stop };
}
