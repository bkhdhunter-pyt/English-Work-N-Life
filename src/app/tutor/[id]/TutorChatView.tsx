"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Cloud, Flag, Languages, Loader2, Mic, RotateCcw, Send, Sparkles, Square, Volume2 } from "lucide-react";
import { db } from "@/lib/db";
import { ApiError, postAi } from "@/lib/api";
import { currentEngine, useEngine } from "@/lib/engine";
import { speak, stopSpeaking } from "@/lib/speech";
import { useRecorder } from "@/hooks/useRecorder";
import { usePracticeTimer } from "@/hooks/usePracticeTimer";
import { awardXp } from "@/lib/xp-store";
import { tutorRetryXp, tutorSessionXp, tutorTurnXp } from "@/lib/xp";
import { useTutorProfile } from "@/lib/tutor/profile";
import { openerFor, topicById } from "@/lib/tutor/topics";
import { newMessageId, saveTutorSession } from "@/lib/tutor/sessions";
import type { TurnFeedback, TutorMessage, TutorSession, TutorSummary, TutorTopic } from "@/lib/tutor/types";
import { FeedbackChip, FeedbackPanel, PhraseList } from "@/components/tutor/FeedbackPanel";

const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

export default function TutorChatView({ sessionId }: { sessionId: string }) {
  const [profile] = useTutorProfile();
  const [, setEngine] = useEngine();
  const [session, setSession] = useState<TutorSession | null | undefined>(undefined);
  const [topic, setTopic] = useState<TutorTopic | null>(null);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; code?: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showVi, setShowVi] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<TutorSummary | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [sessionXp, setSessionXp] = useState<number | null>(null);
  const rec = useRecorder({ autoStop: true, maxSeconds: 60, silenceMs: 3000 });
  const ping = usePracticeTimer("speaking");
  const bottomRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // Load the session once (opener for a brand-new one).
  useEffect(() => {
    let alive = true;
    void (async () => {
      const s = (await db.tutorSessions.get(sessionId)) as unknown as TutorSession | undefined;
      if (!alive) return;
      if (!s) return setSession(null);
      const custom = (await db.tutorTopics.toArray()) as unknown as TutorTopic[];
      const t = topicById(s.topicId, custom) ?? null;
      setTopic(t);
      setSession(s);
      setSummary(s.summary ?? null);
      if (s.messages.length === 0 && t) {
        const opener: TutorMessage = { id: newMessageId(), role: "tutor", text: openerFor(t, profile.name, s.createdAt) };
        setMessages([opener]);
        window.setTimeout(() => void speak(opener.text), 250);
      } else {
        setMessages(s.messages);
      }
      loaded.current = true;
      if (currentEngine() !== "cloud") void fetch("/api/llm/warmup", { method: "POST" }).catch(() => undefined);
    })();
    return () => {
      alive = false;
    };
    // profile.name only matters for the opener of a new session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => () => stopSpeaking(), []);

  // Persist every change.
  useEffect(() => {
    if (!loaded.current || !session) return;
    void saveTutorSession({ ...session, messages, summary: summary ?? undefined });
  }, [messages, summary, session]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy, summary]);

  const history = (msgs: TutorMessage[]) => msgs.map(({ role, text }) => ({ role, text }));

  const askReply = useCallback(
    async (msgs: TutorMessage[]) => {
      if (!session || !topic) return;
      setBusy(true);
      setError(null);
      try {
        const r = await postAi<{ reply: string; reply_vi: string }>("/api/tutor/reply", { profile, topic, mode: session.mode, history: history(msgs) });
        const tutorMsg: TutorMessage = { id: newMessageId(), role: "tutor", text: r.reply, vi: r.reply_vi };
        setMessages((cur) => [...cur, tutorMsg]);
        void speak(r.reply);
      } catch (e) {
        setError({ text: (e as Error).message, code: e instanceof ApiError ? e.code : undefined });
      } finally {
        setBusy(false);
      }
    },
    [profile, session, topic],
  );

  const askFeedback = useCallback(
    async (msg: TutorMessage, previousTutorLine: string | undefined) => {
      if (!topic) return;
      const patch = (p: Partial<TutorMessage>) => setMessages((cur) => cur.map((m) => (m.id === msg.id ? { ...m, ...p } : m)));
      patch({ feedbackState: "loading" });
      try {
        const fb = await postAi<TurnFeedback>("/api/tutor/feedback", {
          profile,
          topic,
          utterance: msg.text,
          previousTutorLine,
          strictness: profile.strictness,
        });
        patch({ feedback: fb, feedbackState: undefined });
        const xp = tutorTurnXp(wordCount(msg.text), fb.verdict);
        if (xp > 0 && msg.feedback === undefined) void awardXp("tutor_turn", xp, { sessionId });
      } catch {
        patch({ feedbackState: "error" });
      }
    },
    [profile, topic, sessionId],
  );

  const send = (text: string) => {
    const t = text.trim();
    if (!t || busy || summary) return;
    ping();
    stopSpeaking();
    const userMsg: TutorMessage = { id: newMessageId(), role: "user", text: t, feedbackState: "loading" };
    const lastTutor = [...messages].reverse().find((m) => m.role === "tutor")?.text;
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    // Two independent calls: the reply never waits for (or fails with) the feedback.
    void askReply(next);
    void askFeedback(userMsg, lastTutor);
  };

  const onMic = async () => {
    ping();
    if (rec.recording) {
      rec.stop();
      return;
    }
    stopSpeaking();
    const r = await rec.start();
    if (r.transcript) send(r.transcript);
  };

  const onRetryScored = (msg: TutorMessage, accuracy: number) => {
    ping();
    const xp = tutorRetryXp(accuracy, !!msg.retryRewarded);
    setMessages((cur) =>
      cur.map((m) => (m.id === msg.id ? { ...m, retryBest: Math.max(m.retryBest ?? 0, accuracy), retryRewarded: m.retryRewarded || xp > 0 } : m)),
    );
    if (xp > 0) void awardXp("tutor_retry", xp, { sessionId });
  };

  const finish = async () => {
    if (!session || !topic) return;
    stopSpeaking();
    if (!messages.some((m) => m.role === "user")) return;
    setSummarizing(true);
    setError(null);
    try {
      const s = await postAi<TutorSummary>("/api/tutor/summary", { profile, topic, mode: session.mode, history: history(messages) });
      setSummary(s);
      const meaningful = messages.filter((m) => m.role === "user" && wordCount(m.text) >= 5).length;
      const bonus = tutorSessionXp(meaningful, s.score);
      if (bonus > 0) await awardXp("tutor_session", bonus, { sessionId, score: s.score });
      const events = await db.xpEvents.toArray();
      setSessionXp(events.filter((e) => e.meta?.sessionId === sessionId).reduce((a, e) => a + e.amount, 0));
    } catch (e) {
      setError({ text: (e as Error).message, code: e instanceof ApiError ? e.code : undefined });
    } finally {
      setSummarizing(false);
    }
  };

  if (session === undefined) return <div className="p-8 text-muted">Đang tải…</div>;
  if (session === null || !topic)
    return (
      <div className="p-8">
        Không tìm thấy phiên này.{" "}
        <Link className="text-brand" href="/tutor">
          Về E-Tutor
        </Link>
      </div>
    );

  const lastIsUser = messages[messages.length - 1]?.role === "user";

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-3 pl-14 md:pl-4">
        <Link href="/tutor" className="btn-icon" aria-label="Về E-Tutor">
          <ArrowLeft size={16} />
        </Link>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/20 font-bold text-brand">{profile.tutorName[0]}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">
            {profile.tutorName} · {topic.title}
          </div>
          <div className="truncate text-xs text-muted">
            {session.mode === "offshore" ? "Offshore · trên giàn" : "Onshore · ở bờ"} · {topic.title_vi}
          </div>
        </div>
        <button className="btn-ghost" onClick={finish} disabled={summarizing || !!summary || !messages.some((m) => m.role === "user")}>
          <Flag size={16} /> Kết thúc
        </button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
          {messages.map((m) =>
            m.role === "tutor" ? (
              <div key={m.id} className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-sm font-bold text-brand">{profile.tutorName[0]}</div>
                <div className="max-w-[85%]">
                  <div className="rounded-2xl rounded-tl-sm bg-panel-2 px-4 py-3">{m.text}</div>
                  {showVi.has(m.id) && m.vi && <div className="mt-1 px-1 text-sm text-muted">{m.vi}</div>}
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
                          if (n.has(m.id)) n.delete(m.id);
                          else n.add(m.id);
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
              <div key={m.id} className="flex flex-col items-end gap-1.5">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand-strong px-4 py-3 text-ink">{m.text}</div>
                <FeedbackChip
                  msg={m}
                  open={openId === m.id}
                  onToggle={() => setOpenId(openId === m.id ? null : m.id)}
                  onRetry={() => {
                    const idx = messages.findIndex((x) => x.id === m.id);
                    const prevTutor = [...messages.slice(0, idx)].reverse().find((x) => x.role === "tutor")?.text;
                    void askFeedback(m, prevTutor);
                  }}
                />
                {openId === m.id && m.feedback && <FeedbackPanel msg={m} onRetryScored={(acc) => onRetryScored(m, acc)} />}
              </div>
            ),
          )}

          {busy && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 size={14} className="animate-spin" /> {profile.tutorName} đang trả lời…
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">
              <span>{error.text}</span>
              <span className="flex shrink-0 gap-2">
                {error.code === "LOCAL_DOWN" && lastIsUser && !busy && (
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setEngine("cloud");
                      void askReply(messages);
                    }}
                  >
                    <Cloud size={14} /> Chuyển sang Cloud
                  </button>
                )}
                {lastIsUser && !busy && (
                  <button className="btn-ghost" onClick={() => askReply(messages)}>
                    <RotateCcw size={14} /> Thử lại
                  </button>
                )}
              </span>
            </div>
          )}

          {summarizing && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted">
              <Loader2 size={14} className="animate-spin" /> Đang tổng kết buổi nói…
            </div>
          )}
          {summary && <SummaryCard summary={summary} sessionXp={sessionXp} mode={session.mode} sessionId={sessionId} />}
          <div ref={bottomRef} />
        </div>
      </div>

      {!summary && (
        <footer className="border-t border-line bg-panel p-4">
          <div className="mx-auto max-w-3xl space-y-2">
            {rec.recording && <p className="text-sm italic text-muted">“{rec.interim || "Đang nghe…"}” · {rec.elapsed}s/60s</p>}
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
                title="Bấm để nói (tối đa 60 giây)"
              >
                {rec.recording ? <Square size={18} /> : <Mic size={20} />}
              </button>
              <input
                className="input"
                placeholder="Bấm micro để nói, hoặc gõ câu trả lời…"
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

function SummaryCard({ summary, sessionXp, mode, sessionId }: { summary: TutorSummary; sessionXp: number | null; mode: TutorSession["mode"]; sessionId: string }) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [savedNotes, setSavedNotes] = useState(false);
  const saveNotes = async () => {
    const now = Date.now();
    const rows = [...picked].map((i) => ({ id: crypto.randomUUID(), mode, text: summary.notes_suggested[i], createdAt: now, sessionId }));
    await db.tutorNotes.bulkPut(rows as never);
    setSavedNotes(true);
  };
  return (
    <div className="card space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Sparkles size={18} className="text-sun" /> Tổng kết buổi nói
        </h2>
        <span className={`text-3xl font-bold ${summary.score >= 80 ? "text-good" : summary.score >= 60 ? "text-warn" : "text-bad"}`}>{summary.score}/100</span>
      </div>
      {sessionXp !== null && <p className="text-sm text-good">+{sessionXp} XP trong buổi này</p>}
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
      {summary.recurring_mistakes.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-bad">Lỗi lặp lại</div>
          <ul className="space-y-2 text-sm">
            {summary.recurring_mistakes.map((m, i) => (
              <li key={i} className="rounded-lg bg-panel-2 p-2.5">
                <div className="font-medium">{m.pattern_vi}</div>
                <span className="text-bad line-through">{m.example}</span> → <span className="text-good">{m.corrected}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {summary.phrases.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-brand">Cụm nên học</div>
          <PhraseList phrases={summary.phrases} />
        </div>
      )}
      {summary.notes_suggested.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold">Ghi chú để tutor nhớ lần sau</div>
          <p className="mb-2 text-xs text-muted">Chỉ những ghi chú bạn chọn mới được lưu.</p>
          <ul className="space-y-1 text-sm">
            {summary.notes_suggested.map((n, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[var(--color-brand)]"
                    disabled={savedNotes}
                    checked={picked.has(i)}
                    onChange={(e) => {
                      const p = new Set(picked);
                      if (e.target.checked) p.add(i);
                      else p.delete(i);
                      setPicked(p);
                    }}
                  />
                  {n}
                </label>
              </li>
            ))}
          </ul>
          <button className="btn-ghost mt-2" disabled={picked.size === 0 || savedNotes} onClick={saveNotes}>
            {savedNotes ? <Check size={14} /> : null} {savedNotes ? "Đã lưu ghi chú" : `Lưu ${picked.size} ghi chú đã chọn`}
          </button>
        </div>
      )}
      <div className="flex justify-end">
        <Link href="/tutor" className="btn-primary">
          Chọn chủ đề khác
        </Link>
      </div>
    </div>
  );
}
