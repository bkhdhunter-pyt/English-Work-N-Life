"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, BookmarkPlus, Check, Flag, Languages, Loader2, Mic, RotateCcw, Send, Sparkles, Square, Volume2, Cloud } from "lucide-react";
import { addVocab, db } from "@/lib/db";
import { findScenario } from "@/lib/scenarios";
import { ApiError, postAi } from "@/lib/api";
import { currentEngine, useEngine } from "@/lib/engine";
import { speak, stopSpeaking } from "@/lib/speech";
import { useRecorder } from "@/hooks/useRecorder";
import { awardXp } from "@/lib/xp-store";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import type { ChatMessage, ChatSummary, ChatTurn, Scenario } from "@/lib/chat-types";

export default function ChatView({ scenarioId }: { scenarioId: string }) {
  const custom = useLiveQuery(() => db.scenarios.toArray(), []);
  const scenario: Scenario | undefined | null = custom === undefined ? undefined : (findScenario(scenarioId, custom) ?? null);
  const rec = useRecorder({ autoStop: true });
  const ping = usePracticeTimer("speaking");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [, setEngine] = useEngine();
  const [ended, setEnded] = useState(false);
  const [summary, setSummary] = useState<ChatSummary | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [showVi, setShowVi] = useState<Set<number>>(new Set());
  const [savedPhrases, setSavedPhrases] = useState<Set<string>>(new Set());
  const convId = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const persist = useCallback(async (msgs: ChatMessage[], sum?: ChatSummary) => {
    if (convId.current == null) return;
    await db.conversations.update(convId.current, { messages: msgs, updatedAt: Date.now(), ...(sum ? { summary: sum } : {}) });
  }, []);

  // Start: AI says the opening line.
  useEffect(() => {
    if (!scenario || started.current) return;
    started.current = true;
    const first: ChatMessage[] = [{ role: "ai", text: scenario.starter }];
    setMessages(first);
    setSuggestions(scenario.hints);
    void db.conversations
      .add({ scenarioId: scenario.id, messages: first, createdAt: Date.now(), updatedAt: Date.now() })
      .then((id) => (convId.current = id as number));
    // Delay so React's dev double-mount cleanup below doesn't cancel the first line.
    window.setTimeout(() => void speak(scenario.starter), 200);
  }, [scenario]);

  useEffect(() => () => stopSpeaking(), []);

  // Load the local model in the background so the first answer is quick.
  useEffect(() => {
    if (currentEngine() !== "cloud") void fetch("/api/llm/warmup", { method: "POST" }).catch(() => undefined);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, summary]);

  const askAI = useCallback(
    async (history: ChatMessage[]) => {
      if (!scenario) return;
      setBusy(true);
      setError(null);
      setErrorCode(null);
      try {
        const turn = await postAi<ChatTurn>("/api/chat", { scenario, history: history.map(({ role, text }) => ({ role, text })) });
        const updated = [...history];
        const lastUser = updated.length - 1;
        updated[lastUser] = { ...updated[lastUser], correction: turn.correction, better: turn.better };
        updated.push({ role: "ai", text: turn.reply, vi: turn.reply_vi });
        setMessages(updated);
        setSuggestions(turn.suggestions);
        void persist(updated);
        if (turn.shouldEnd) setEnded(true);
        void speak(turn.reply);
      } catch (e) {
        setError((e as Error).message);
        setErrorCode(e instanceof ApiError ? (e.code ?? null) : null);
      } finally {
        setBusy(false);
      }
    },
    [scenario, persist],
  );

  const send = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t || busy || ended) return;
      ping();
      stopSpeaking();
      const history: ChatMessage[] = [...messages, { role: "user", text: t }];
      setMessages(history);
      setInput("");
      setSuggestions([]);
      void askAI(history);
    },
    [busy, ended, messages, askAI, ping],
  );

  const onMic = async () => {
    ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    stopSpeaking();
    const r = await rec.start();
    if (r.transcript) send(r.transcript);
    else if (!rec.error) setError("Chưa nghe rõ. Bấm micro và nói lại, hoặc gõ câu trả lời.");
  };

  const finish = async () => {
    if (!scenario) return;
    setEnded(true);
    stopSpeaking();
    if (!messages.some((m) => m.role === "user")) return;
    setSummarizing(true);
    setError(null);
    try {
      const s = await postAi<ChatSummary>("/api/chat/summary", { scenario, history: messages.map(({ role, text }) => ({ role, text })) });
      setSummary(s);
      void persist(messages, s);
      const turns = Math.min(10, messages.filter((m) => m.role === "user").length);
      void awardXp("speaking_complete", 10 + turns + (s.score >= 80 ? 5 : 0), { scenario: scenario.id, score: s.score });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSummarizing(false);
    }
  };

  const savePhrase = async (en: string, vi: string) => {
    await addVocab({ text: en, kind: "phrase", meaning: vi, sourceTitle: scenario?.title });
    setSavedPhrases(new Set(savedPhrases).add(en));
  };

  if (scenario === undefined) return <div className="p-8 text-muted">Đang tải…</div>;
  if (scenario === null)
    return (
      <div className="p-8">
        Không tìm thấy kịch bản.{" "}
        <Link className="text-brand" href="/speaking">
          Quay lại
        </Link>
      </div>
    );

  const lastUserIdx = messages.map((m) => m.role).lastIndexOf("user");

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-3 pl-14 md:pl-4">
        <Link href="/speaking" className="btn-icon" aria-label="Quay lại">
          <ArrowLeft size={16} />
        </Link>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/20 font-bold text-brand">{scenario.partner[0]}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{scenario.partner}</div>
          <div className="truncate text-xs text-muted">
            {scenario.level} · {scenario.title}
          </div>
        </div>
        <button className="btn-ghost" onClick={finish} disabled={summarizing || !!summary}>
          <Flag size={16} /> Kết thúc
        </button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
          <div className="card mx-auto max-w-xl p-4 text-center text-sm">
            <div className="text-xs uppercase tracking-wide text-muted">Nhiệm vụ</div>
            <p className="mt-1">{scenario.goal_vi}</p>
          </div>

          {messages.map((m, i) =>
            m.role === "ai" ? (
              <div key={i} className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-sm font-bold text-brand">{scenario.partner[0]}</div>
                <div className="max-w-[85%]">
                  <div className="rounded-2xl rounded-tl-sm bg-panel-2 px-4 py-3">{m.text}</div>
                  {showVi.has(i) && m.vi && <div className="mt-1 px-1 text-sm text-muted">{m.vi}</div>}
                  <div className="mt-1 flex gap-3 px-1 text-xs text-muted">
                    <button className="flex items-center gap-1 hover:text-brand" onClick={() => speak(m.text)}>
                      <Volume2 size={12} /> Nghe lại
                    </button>
                    <button className="flex items-center gap-1 hover:text-brand" onClick={() => speak(m.text, undefined, 0.75)}>
                      <Volume2 size={12} /> Chậm
                    </button>
                    {m.vi && (
                      <button
                        className="flex items-center gap-1 hover:text-brand"
                        onClick={() => {
                          const n = new Set(showVi);
                          if (n.has(i)) n.delete(i);
                          else n.add(i);
                          setShowVi(n);
                        }}
                      >
                        <Languages size={12} /> Dịch
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div key={i} className="flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-strong px-4 py-3 text-ink">{m.text}</div>
                {m.correction && (
                  <div className="mt-2 max-w-[85%] rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm">
                    <div className="text-bad line-through decoration-bad/60">{m.correction.original}</div>
                    <div className="flex items-center gap-1 text-good">
                      <Check size={14} /> {m.correction.corrected}
                    </div>
                    <div className="mt-1 text-muted">{m.correction.explanation_vi}</div>
                  </div>
                )}
                {m.better && (
                  <div className="mt-2 max-w-[85%] rounded-xl border border-brand/30 bg-brand/5 p-3 text-sm">
                    <span className="text-xs text-brand">Cách nói tự nhiên hơn: </span>
                    {m.better}
                    <button className="ml-2 align-middle text-muted hover:text-brand" onClick={() => m.better && speak(m.better)} aria-label="Nghe">
                      <Volume2 size={12} />
                    </button>
                  </div>
                )}
                {i === lastUserIdx && busy && <div className="mt-1 text-xs text-muted">Đang chấm câu…</div>}
              </div>
            ),
          )}

          {busy && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 size={14} className="animate-spin" /> {scenario.partner} đang trả lời…
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">
              <span>{error}</span>
              <span className="flex shrink-0 gap-2">
                {errorCode === "LOCAL_DOWN" && messages[messages.length - 1]?.role === "user" && !busy && (
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setEngine("cloud");
                      setErrorCode(null);
                      // currentEngine() reads localStorage, already updated by setEngine
                      void askAI(messages);
                    }}
                  >
                    <Cloud size={14} /> Chuyển sang Cloud
                  </button>
                )}
                {messages[messages.length - 1]?.role === "user" && !busy && (
                  <button className="btn-ghost" onClick={() => askAI(messages)}>
                    <RotateCcw size={14} /> Thử lại
                  </button>
                )}
              </span>
            </div>
          )}

          {ended && !summary && !summarizing && messages.some((m) => m.role === "user") && (
            <div className="text-center">
              <button className="btn-primary" onClick={finish}>
                <Sparkles size={16} /> Xem tổng kết buổi nói
              </button>
            </div>
          )}
          {summarizing && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted">
              <Loader2 size={14} className="animate-spin" /> Đang tổng kết…
            </div>
          )}

          {summary && (
            <div className="card space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Tổng kết</h2>
                <span className={`text-3xl font-bold ${summary.score >= 80 ? "text-good" : summary.score >= 60 ? "text-warn" : "text-bad"}`}>
                  {summary.score}/100
                </span>
              </div>
              <p>{summary.overall_vi}</p>
              {summary.strengths_vi.length > 0 && (
                <div>
                  <div className="mb-1 text-sm font-semibold text-good">Điểm mạnh</div>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {summary.strengths_vi.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {summary.mistakes.length > 0 && (
                <div>
                  <div className="mb-1 text-sm font-semibold text-bad">Lỗi cần sửa</div>
                  <ul className="space-y-2 text-sm">
                    {summary.mistakes.map((m, i) => (
                      <li key={i} className="rounded-lg bg-panel-2 p-2.5">
                        <span className="text-bad line-through">{m.original}</span> → <span className="text-good">{m.corrected}</span>
                        <div className="text-muted">{m.explanation_vi}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {summary.phrases.length > 0 && (
                <div>
                  <div className="mb-1 text-sm font-semibold text-brand">Cụm từ nên học</div>
                  <ul className="space-y-2 text-sm">
                    {summary.phrases.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-panel-2 p-2.5">
                        <span>
                          {p.en} <span className="text-muted">— {p.vi}</span>
                        </span>
                        <button className="btn-icon" onClick={() => savePhrase(p.en, p.vi)} disabled={savedPhrases.has(p.en)} title="Lưu vào từ vựng">
                          {savedPhrases.has(p.en) ? <Check size={14} /> : <BookmarkPlus size={14} />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Link href="/speaking" className="btn-ghost">
                  Chọn kịch bản khác
                </Link>
                <button className="btn-primary" onClick={() => window.location.reload()}>
                  <RotateCcw size={16} /> Luyện lại
                </button>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {!ended && (
        <footer className="border-t border-line bg-panel p-4">
          <div className="mx-auto max-w-3xl space-y-3">
            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs text-muted">Gợi ý:</span>
                {suggestions.map((s) => (
                  <button key={s} className="chip hover:border-brand hover:text-brand" onClick={() => setInput(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {rec.recording && <p className="text-sm italic text-muted">“{rec.interim || "Đang nghe…"}”</p>}
            {rec.transcribing && <p className="text-sm italic text-muted">Đang nhận dạng bằng Whisper trên máy…</p>}
            {rec.error && <p className="text-sm text-bad">{rec.error}</p>}
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <button
                type="button"
                onClick={onMic}
                disabled={busy}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${rec.recording ? "animate-pulse bg-bad text-white" : "bg-brand-strong text-ink hover:bg-brand"} disabled:opacity-50`}
                title="Bấm để nói"
              >
                {rec.recording ? <Square size={18} /> : <Mic size={20} />}
              </button>
              <input
                className="input"
                placeholder={rec.supported.speech ? "Bấm micro để nói, hoặc gõ câu trả lời…" : "Gõ câu trả lời (trình duyệt không hỗ trợ nhận dạng giọng nói)…"}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
              />
              <button className="btn-icon h-12 w-12" disabled={busy || !input.trim()} aria-label="Gửi">
                <Send size={18} />
              </button>
            </form>
          </div>
        </footer>
      )}
    </div>
  );
}
