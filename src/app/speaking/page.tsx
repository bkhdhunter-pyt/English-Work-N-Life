"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Briefcase, Coffee, Play, Plus, Trash2, Volume2, X } from "lucide-react";
import { db } from "@/lib/db";
import { SCENARIOS } from "@/lib/scenarios";
import type { Scenario } from "@/lib/chat-types";
import { DEFAULT_VOICE, VOICE_KEY, speak, type VoicePrefs } from "@/lib/speech";
import { useStored } from "@/hooks/useStored";
import { NO_GEMINI_HINT, useGeminiReady } from "@/lib/api";

const LEVELS = ["A2", "B1", "B2", "C1"] as const;
const SPEEDS = [
  { label: "Chậm", rate: 0.8 },
  { label: "Vừa", rate: 1 },
  { label: "Nhanh", rate: 1.15 },
];

export default function SpeakingPage() {
  const router = useRouter();
  const gemini = useGeminiReady();
  const custom = useLiveQuery(() => db.scenarios.toArray(), []) ?? [];
  const convs = useLiveQuery(() => db.conversations.toArray(), []) ?? [];
  const [cat, setCat] = useState<"all" | "work" | "life">("all");
  const [level, setLevel] = useState<string>("all");
  const [picked, setPicked] = useState<Scenario | null>(null);
  const [creating, setCreating] = useState(false);
  const [voice, setVoice] = useStored<VoicePrefs>(VOICE_KEY, DEFAULT_VOICE);
  const updateVoice = (v: Partial<VoicePrefs>) => setVoice({ ...voice, ...v });

  const all = [...custom, ...SCENARIOS];
  const list = all.filter((s) => (cat === "all" || s.category === cat) && (level === "all" || s.level === level));
  const doneCount = (id: string) => convs.filter((c) => c.scenarioId === id && c.summary).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 pt-16 md:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Nói với AI</h1>
          <p className="mt-1 text-muted">Nhập vai trong tình huống công việc và đời sống. AI trả lời bằng giọng nói và sửa lỗi cho bạn sau mỗi câu.</p>
        </div>
        <button className="btn-ghost" onClick={() => setCreating(true)}>
          <Plus size={16} /> Tạo kịch bản riêng
        </button>
      </header>

      {gemini === false && <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">{NO_GEMINI_HINT}</p>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "Tất cả"],
            ["work", "Công việc"],
            ["life", "Cuộc sống"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`chip ${cat === k ? "chip-on" : ""}`} onClick={() => setCat(k)}>
            {l}
          </button>
        ))}
        <span className="mx-2 w-px bg-line" />
        {["all", ...LEVELS].map((l) => (
          <button key={l} className={`chip ${level === l ? "chip-on" : ""}`} onClick={() => setLevel(l)}>
            {l === "all" ? "Mọi cấp độ" : l}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((s) => (
          <button key={s.id} onClick={() => setPicked(s)} className="card flex flex-col gap-3 p-5 text-left transition-colors hover:border-brand/60">
            <div className="flex items-center gap-2">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.category === "work" ? "bg-brand/15 text-brand" : "bg-sun/15 text-sun"}`}>
                {s.category === "work" ? <Briefcase size={18} /> : <Coffee size={18} />}
              </span>
              <span className="chip py-0.5">{s.level}</span>
              {s.custom && <span className="chip py-0.5">Của tôi</span>}
              {doneCount(s.id) > 0 && <span className="chip chip-on ml-auto py-0.5">Đã luyện {doneCount(s.id)}×</span>}
            </div>
            <div>
              <div className="font-semibold">{s.title}</div>
              <div className="text-sm text-muted">{s.title_vi}</div>
            </div>
            <div className="text-xs text-muted">
              Bạn nói chuyện với <span className="text-text">{s.partner}</span> — {s.partnerRole}
            </div>
          </button>
        ))}
      </div>

      {picked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPicked(null)}>
          <div className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-wide text-brand">Kịch bản hội thoại · {picked.level}</div>
                <h2 className="text-xl font-bold">{picked.title}</h2>
                <div className="text-sm text-muted">{picked.title_vi}</div>
              </div>
              <button className="btn-icon" onClick={() => setPicked(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-panel-2 p-3">
                  <div className="mb-1 text-xs text-muted">Bối cảnh</div>
                  {picked.context}
                </div>
                <div className="rounded-xl bg-panel-2 p-3">
                  <div className="mb-1 text-xs text-muted">Đối tác hội thoại</div>
                  <b>{picked.partner}</b> — {picked.partnerRole}
                </div>
                <div className="rounded-xl border border-brand/30 bg-brand/5 p-3">
                  <div className="mb-1 text-xs text-brand">Nhiệm vụ của bạn</div>
                  {picked.goal_vi}
                </div>
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <div className="mb-2 text-xs text-muted">Giọng nói của AI</div>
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
                    <button className="chip" onClick={() => speak(picked.starter, voice)}>
                      <Volume2 size={12} /> Nghe thử
                    </button>
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs text-muted">Tốc độ</div>
                  <div className="flex gap-2">
                    {SPEEDS.map((sp) => (
                      <button key={sp.label} className={`chip ${voice.rate === sp.rate ? "chip-on" : ""}`} onClick={() => updateVoice({ rate: sp.rate })}>
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs text-muted">Cụm từ gợi ý</div>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    {picked.hints.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between gap-3">
              {picked.custom ? (
                <button
                  className="text-xs text-muted hover:text-bad"
                  onClick={async () => {
                    await db.scenarios.delete(picked.id);
                    setPicked(null);
                  }}
                >
                  <Trash2 size={14} className="mr-1 inline" /> Xoá kịch bản
                </button>
              ) : (
                <span />
              )}
              <button className="btn-primary" disabled={gemini === false} onClick={() => router.push(`/speaking/${picked.id}`)}>
                <Play size={16} /> Bắt đầu nói
              </button>
            </div>
          </div>
        </div>
      )}

      {creating && <CreateScenario onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateScenario({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({
    title: "",
    category: "work" as "work" | "life",
    level: "B1" as Scenario["level"],
    partner: "",
    partnerRole: "",
    context: "",
    goal_vi: "",
    starter: "",
  });
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const s: Scenario = {
      id: `custom-${Date.now()}`,
      title: f.title,
      title_vi: f.title,
      category: f.category,
      level: f.level,
      partner: f.partner || "Alex",
      partnerRole: f.partnerRole,
      context: f.context,
      goal_vi: f.goal_vi,
      starter: f.starter || "Hi! How can I help you?",
      hints: [],
      custom: true,
    };
    await db.scenarios.put(s);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form className="card max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto p-6" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2 className="text-lg font-bold">Tạo kịch bản riêng</h2>
        <p className="text-xs text-muted">Viết bối cảnh bằng tiếng Anh để AI nhập vai chính xác hơn. Nhiệm vụ có thể viết tiếng Việt.</p>
        <input className="input" placeholder="Tên kịch bản (vd: Presenting quarterly results)" value={f.title} onChange={(e) => set("title", e.target.value)} required />
        <div className="flex gap-2">
          <select className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
            <option value="work">Công việc</option>
            <option value="life">Cuộc sống</option>
          </select>
          <select className="input" value={f.level} onChange={(e) => set("level", e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <input className="input" placeholder="Tên nhân vật AI" value={f.partner} onChange={(e) => set("partner", e.target.value)} />
          <input className="input" placeholder="Vai trò (vd: my director)" value={f.partnerRole} onChange={(e) => set("partnerRole", e.target.value)} required />
        </div>
        <textarea className="input h-24" placeholder="Bối cảnh (tiếng Anh)" value={f.context} onChange={(e) => set("context", e.target.value)} required />
        <textarea className="input h-20" placeholder="Nhiệm vụ của bạn" value={f.goal_vi} onChange={(e) => set("goal_vi", e.target.value)} required />
        <input className="input" placeholder="Câu mở đầu của AI (tuỳ chọn)" value={f.starter} onChange={(e) => set("starter", e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn-primary">Lưu kịch bản</button>
        </div>
      </form>
    </div>
  );
}
