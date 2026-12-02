"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Anchor, Briefcase, Gauge, Home as HomeIcon, Mic2, NotebookPen, Plus, RotateCcw, Ship, X } from "lucide-react";
import { db } from "@/lib/db";
import { useTutorProfile } from "@/lib/tutor/profile";
import { currentMode, hitchInfo } from "@/lib/tutor/mode";
import { DEFAULT_TOPICS, REHEARSAL_TOPICS, topicById } from "@/lib/tutor/topics";
import WorkLogPanel from "@/components/tutor/WorkLogPanel";
import type { Register, TutorMode, TutorSession, TutorTopic } from "@/lib/tutor/types";
import { useClientValue } from "@/hooks/useStored";
import { dayKey } from "@/lib/stats";
import { useEngine } from "@/lib/engine";
import { NO_AI_HINT, useAiReady } from "@/lib/api";
import TreeCard from "@/components/TreeCard";
import { createTutorSession } from "@/lib/tutor/sessions";
import { benchmarkDue } from "@/lib/tutor/benchmark";

const MODE_LABEL: Record<TutorMode, string> = { onshore: "Onshore · ở bờ", offshore: "Offshore · trên giàn" };
const ENGINE_LABEL = { auto: "Tự động", local: "Local (Gemma)", cloud: "Cloud (Gemini)" } as const;
const REGISTER_VI: Record<Register, string> = { casual: "thân mật", professional: "chuyên nghiệp", formal: "trang trọng" };
const fmtDay = (key: string) => key.split("-").reverse().slice(0, 2).join("/");

export default function TutorPage() {
  const router = useRouter();
  const [profile, updateProfile] = useTutorProfile();
  const [engine] = useEngine();
  const ready = useAiReady();
  const today = useClientValue(() => dayKey(), "");
  const mode = today ? currentMode(profile, today) : "onshore";
  const info = today ? hitchInfo(profile, today) : null;
  const custom = (useLiveQuery(() => db.tutorTopics.toArray(), []) ?? []) as unknown as TutorTopic[];
  const noteCount = useLiveQuery(() => db.tutorNotes.count(), []) ?? 0;
  const benchDates = useLiveQuery(async () => (await db.benchmarks.toArray()).map((b) => b.date), []);
  const benchDue = !!today && !!benchDates && benchmarkDue(profile, today, benchDates);
  const sessions = (useLiveQuery(() => db.tutorSessions.orderBy("updatedAt").reverse().limit(8).toArray(), []) ?? []) as unknown as TutorSession[];
  const [creating, setCreating] = useState(false);

  const topics = [...DEFAULT_TOPICS, ...custom].filter((t) => t.mode === mode);

  const start = async (topic: TutorTopic) => {
    router.push(`/tutor/${await createTutorSession(mode, topic.id, engine)}`);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 pt-16 md:pt-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">E-Tutor</h1>
          <p className="mt-1 text-muted">
            Trò chuyện tự do với {profile.tutorName}. Mỗi câu bạn nói được góp ý: sửa lỗi, cách nói tự nhiên, ngắn gọn, chuyên nghiệp.
          </p>
        </div>
        <div className="w-60">
          <TreeCard variant="mini" />
        </div>
      </header>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="flex overflow-hidden rounded-xl border border-line">
          {(["onshore", "offshore"] as const).map((m) => (
            <button
              key={m}
              onClick={() => updateProfile({ modeOverride: info && info.mode === m ? null : m })}
              className={`flex items-center gap-2 px-4 py-2 text-sm ${mode === m ? "bg-brand/20 font-semibold text-brand" : "text-muted hover:text-text"}`}
            >
              {m === "onshore" ? <HomeIcon size={16} /> : <Ship size={16} />} {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="text-sm text-muted">
          {profile.modeOverride ? (
            <span>
              Đang đổi tay.{" "}
              <button className="text-brand underline" onClick={() => updateProfile({ modeOverride: null })}>
                <RotateCcw size={12} className="mr-1 inline" />
                Về tự động theo hitch
              </button>
            </span>
          ) : info ? (
            <span>
              Tự động theo hitch: ngày {info.dayOf}/{info.length}, còn {info.daysLeft} ngày đến {fmtDay(info.nextSwitch)} ({info.mode === "onshore" ? "ra giàn" : "về bờ"}).
            </span>
          ) : (
            <span>Chưa đặt lịch hitch (Cài đặt → Hồ sơ E-Tutor).</span>
          )}
        </div>
        <Link href="/settings" className="chip ml-auto hover:border-brand hover:text-brand">
          Engine: {ENGINE_LABEL[engine]}
        </Link>
      </section>

      {ready === false && <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">{NO_AI_HINT}</p>}

      {benchDue && (
        <Link href="/tutor/benchmark" className="flex items-center gap-3 rounded-xl border border-sun/40 bg-sun/10 p-3 text-sm hover:border-sun">
          <Gauge size={18} className="shrink-0 text-sun" />
          <span className="flex-1">
            {benchDates?.length ? "Đầu hitch rồi — ghi Benchmark 2 phút để đo tiến bộ." : "Ghi Benchmark 2 phút đầu tiên để có mốc đo tiến bộ."}
          </span>
          <span className="font-semibold text-sun">Ghi ngay →</span>
        </Link>
      )}

      {mode === "offshore" && today && <WorkLogPanel today={today} />}

      {mode === "offshore" && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <Mic2 size={18} className="text-sun" /> Diễn tập trước ca
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {REHEARSAL_TOPICS.map((t) => (
              <button key={t.id} disabled={ready === false} onClick={() => start(t)} className="card space-y-1.5 p-4 text-left transition-colors hover:border-sun/60 disabled:opacity-60">
                <div className="font-semibold">{t.title_vi.replace("Diễn tập: ", "").replace(/^./, (c) => c.toUpperCase())}</div>
                <div className="text-xs text-muted">Người nghe: {t.rehearsal?.audience.replace(/^the /, "")}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {mode === "offshore" ? <Briefcase size={18} className="text-brand" /> : <Anchor size={18} className="text-sun" />} Chủ đề {mode === "offshore" ? "công việc" : "đời sống"}
          </h2>
          <button className="btn-ghost" onClick={() => setCreating(true)}>
            <Plus size={16} /> Tạo chủ đề
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => (
            <button key={t.id} disabled={ready === false} onClick={() => start(t)} className="card space-y-1.5 p-4 text-left transition-colors hover:border-brand/60 disabled:opacity-60">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{t.title}</span>
                {t.custom && <span className="chip py-0 text-[10px]">Của tôi</span>}
              </div>
              <div className="text-sm text-muted">{t.title_vi}</div>
              <div className="text-xs text-muted/80">Văn phong: {REGISTER_VI[t.register]}</div>
            </button>
          ))}
        </div>
      </section>

      <Link href="/tutor/notes" className="card flex items-center gap-3 p-4 hover:border-brand/60">
        <NotebookPen size={18} className="text-brand" />
        <span className="flex-1">
          Ghi chú của {profile.tutorName} <span className="text-muted">({noteCount})</span>
        </span>
        <span className="text-xs text-muted">Xem, sửa, thêm những điều tutor nhớ về bạn →</span>
      </Link>

      <Link href="/tutor/benchmark" className="card flex items-center gap-3 p-4 hover:border-brand/60">
        <Gauge size={18} className="text-sun" />
        <span className="flex-1">
          Benchmark 2 phút <span className="text-muted">({benchDates?.length ?? 0} lần)</span>
        </span>
        <span className="text-xs text-muted">Nói 2 phút cùng một đề, so tiến bộ qua từng hitch →</span>
      </Link>

      {sessions.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Phiên gần đây</h2>
          <div className="space-y-2">
            {sessions.map((s) => {
              const t = topicById(s.topicId, custom);
              const turns = s.messages.filter((m) => m.role === "user").length;
              return (
                <Link key={s.id} href={`/tutor/${s.id}`} className="card flex items-center justify-between gap-3 p-3 hover:border-brand/60">
                  <span className="min-w-0">
                    <span className="font-medium">{t?.title ?? s.topicId}</span>
                    <span className="ml-2 text-xs text-muted">
                      {MODE_LABEL[s.mode]} · {new Date(s.updatedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })} · {turns} lượt
                    </span>
                  </span>
                  {s.summary ? <span className="chip chip-on">{s.summary.score}/100</span> : <span className="text-xs text-muted">Chưa tổng kết</span>}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {creating && <CreateTopic mode={mode} onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateTopic({ mode, onClose }: { mode: TutorMode; onClose: () => void }) {
  const [f, setF] = useState({ title: "", title_vi: "", angle: "", register: (mode === "offshore" ? "professional" : "casual") as Register });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const t: TutorTopic = {
      id: `custom-${crypto.randomUUID()}`,
      mode,
      title: f.title.trim(),
      title_vi: f.title_vi.trim() || f.title.trim(),
      angle: f.angle.trim() || f.title.trim(),
      register: f.register,
      openers: [`Hi {name}! Let's talk about ${f.title.trim()}. Where would you like to start?`],
      custom: true,
    };
    await db.tutorTopics.put(t as never);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form className="card w-full max-w-md space-y-3 p-6" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Tạo chủ đề ({MODE_LABEL[mode]})</h2>
          <button type="button" className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <input className="input" placeholder="Tên chủ đề (tiếng Anh), vd: Compressor overhaul" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required autoFocus />
        <input className="input" placeholder="Tên tiếng Việt (tuỳ chọn)" value={f.title_vi} onChange={(e) => setF({ ...f, title_vi: e.target.value })} />
        <textarea className="input h-20" placeholder="Muốn bàn về điều gì? (tiếng Anh, tuỳ chọn)" value={f.angle} onChange={(e) => setF({ ...f, angle: e.target.value })} />
        <select className="input" value={f.register} onChange={(e) => setF({ ...f, register: e.target.value as Register })}>
          <option value="casual">Thân mật</option>
          <option value="professional">Chuyên nghiệp</option>
          <option value="formal">Trang trọng</option>
        </select>
        <div className="flex justify-end">
          <button className="btn-primary">Lưu chủ đề</button>
        </div>
      </form>
    </div>
  );
}
