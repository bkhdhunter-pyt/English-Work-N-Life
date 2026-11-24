"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Clock, Link2, Loader2, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { postJson } from "@/lib/api";
import { CATEGORY_LABEL, SUGGESTED_VIDEOS } from "@/lib/suggestions";
import { parseVideoId } from "@/lib/youtube/url";
import type { Lesson } from "@/lib/transcript/types";

type Tab = "link" | "paste";

const thumb = (videoId?: string) => (videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : "");

export default function LibraryPage() {
  const router = useRouter();
  const lessons = useLiveQuery(() => db.lessons.orderBy("createdAt").reverse().toArray(), []);
  const progress = useLiveQuery(() => db.progress.toArray(), []);
  const [tab, setTab] = useState<Tab>("link");
  const [url, setUrl] = useState("");
  const [subs, setSubs] = useState("");
  const [category, setCategory] = useState("work");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [filter, setFilter] = useState<string>("all");

  const doneOf = (id: string) => {
    const p = progress?.filter((x) => x.lessonId === id) ?? [];
    return new Set(p.flatMap((x) => Object.keys(x.scores))).size;
  };

  async function importLesson(body: { url?: string; subtitleText?: string; category?: string; level?: string }) {
    setError(null);
    setWarnings([]);
    const vid = body.url ? parseVideoId(body.url) : null;
    if (vid && !body.subtitleText && (await db.lessons.get(vid))) {
      router.push(`/lesson/${vid}`);
      return;
    }
    setBusy("Đang lấy phụ đề, tách câu và dịch… (video dài có thể mất 20–60 giây)");
    try {
      const res = await postJson<{ lesson: Lesson; warnings: string[] }>("/api/import", body);
      await db.lessons.put(res.lesson);
      setWarnings(res.warnings);
      setUrl("");
      setSubs("");
      if (res.warnings.length === 0) router.push(`/lesson/${encodeURIComponent(res.lesson.id)}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const remove = async (l: Lesson) => {
    if (!confirm(`Xoá bài "${l.title}" và tiến độ của bài này?`)) return;
    await db.transaction("rw", db.lessons, db.progress, async () => {
      await db.lessons.delete(l.id);
      await db.progress.where("lessonId").equals(l.id).delete();
    });
  };

  const existing = new Set(lessons?.map((l) => l.id));
  const shown = lessons?.filter((l) => filter === "all" || (l.category ?? "other") === filter) ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-10 p-6 pt-16 md:pt-8">
      <header>
        <h1 className="text-2xl font-bold">Thư viện bài học</h1>
        <p className="mt-1 text-muted">Dán link YouTube bất kỳ có phụ đề tiếng Anh để luyện Shadowing và Dictation.</p>
      </header>

      <section className="card p-5">
        <div className="mb-4 flex gap-2">
          <button className={`chip ${tab === "link" ? "chip-on" : ""}`} onClick={() => setTab("link")}>
            <Link2 size={12} /> Link YouTube
          </button>
          <button className={`chip ${tab === "paste" ? "chip-on" : ""}`} onClick={() => setTab("paste")}>
            Dán phụ đề (SRT/VTT)
          </button>
        </div>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void importLesson({ url: url.trim() || undefined, subtitleText: tab === "paste" ? subs : undefined, category });
          }}
        >
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              className="input flex-1"
              placeholder="https://www.youtube.com/watch?v=…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <select className="input md:w-48" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="work">Công việc</option>
              <option value="life">Cuộc sống</option>
              <option value="news">Tin tức & ngữ pháp</option>
              <option value="other">Khác</option>
            </select>
            <button className="btn-primary" disabled={!!busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Thêm bài
            </button>
          </div>
          {tab === "paste" && (
            <textarea
              className="input h-40 font-mono text-xs"
              placeholder={"Dán nội dung file .srt hoặc .vtt có mốc thời gian, ví dụ:\n1\n00:00:01,000 --> 00:00:03,500\nHello there."}
              value={subs}
              onChange={(e) => setSubs(e.target.value)}
              required
            />
          )}
        </form>
        {busy && <p className="mt-3 text-sm text-brand">{busy}</p>}
        {error && <p className="mt-3 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
        {warnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
            <p className="mb-1 font-semibold">Đã thêm bài, kèm lưu ý:</p>
            <ul className="list-disc pl-5">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Bài của tôi ({lessons?.length ?? 0})</h2>
          {["all", "work", "life", "news", "other"].map((c) => (
            <button key={c} className={`chip ${filter === c ? "chip-on" : ""}`} onClick={() => setFilter(c)}>
              {c === "all" ? "Tất cả" : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        {lessons && lessons.length === 0 && <p className="text-muted">Chưa có bài nào. Thêm link ở trên hoặc chọn một video gợi ý bên dưới.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((l) => {
            const done = doneOf(l.id);
            const pct = Math.round((done / l.sentences.length) * 100);
            return (
              <div key={l.id} className="card group overflow-hidden">
                <button className="block w-full text-left" onClick={() => router.push(`/lesson/${encodeURIComponent(l.id)}`)}>
                  {l.videoId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb(l.videoId)} alt="" className="aspect-video w-full object-cover" />
                  )}
                  <div className="space-y-2 p-4">
                    <div className="line-clamp-2 font-medium">{l.title}</div>
                    <div className="flex items-center gap-3 text-xs text-muted">
                      <span>{l.sentences.length} câu</span>
                      <span className="flex items-center gap-1">
                        <Clock size={12} /> {Math.round(l.durationSec / 60)} phút
                      </span>
                      <span>{CATEGORY_LABEL[l.category ?? "other"]}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
                      <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-xs text-muted">Đã luyện {pct}%</div>
                  </div>
                </button>
                <div className="flex justify-end px-4 pb-3">
                  <button className="text-xs text-muted hover:text-bad" onClick={() => remove(l)}>
                    <Trash2 size={14} className="mr-1 inline" /> Xoá
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Video gợi ý</h2>
        <p className="mb-4 text-sm text-muted">Đã kiểm tra có phụ đề tiếng Anh. Bấm để thêm vào thư viện.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SUGGESTED_VIDEOS.map((v) => (
            <button
              key={v.id}
              disabled={!!busy}
              onClick={() => importLesson({ url: `https://youtu.be/${v.id}`, category: v.category, level: v.level })}
              className="card overflow-hidden text-left transition-colors hover:border-brand/60 disabled:opacity-60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumb(v.id)} alt="" className="aspect-video w-full object-cover" />
              <div className="space-y-1.5 p-3">
                <div className="line-clamp-2 text-sm font-medium">{v.title}</div>
                <div className="text-xs text-muted">{v.author}</div>
                <div className="flex gap-2 text-xs">
                  <span className="chip py-0.5">{v.level}</span>
                  <span className="chip py-0.5">{CATEGORY_LABEL[v.category]}</span>
                  <span className="chip py-0.5">{v.minutes}′</span>
                  {existing.has(v.id) && <span className="chip chip-on py-0.5">Đã thêm</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
