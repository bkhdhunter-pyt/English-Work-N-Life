"use client";

import { useTutorProfile } from "@/lib/tutor/profile";
import { hitchInfo } from "@/lib/tutor/mode";
import { useClientValue } from "@/hooks/useStored";
import { dayKey } from "@/lib/stats";
import type { NewsTopic, Strictness, TutorMode } from "@/lib/tutor/types";
import { NEWS_TOPICS } from "@/lib/tutor/rss";

const MODE_VI: Record<TutorMode, string> = { onshore: "Onshore (ở bờ)", offshore: "Offshore (trên giàn)" };
const fmt = (key: string) => {
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
};

/** Settings → "Hồ sơ E-Tutor": who the tutor talks to, and the hitch schedule that picks Onshore/Offshore. */
export default function ProfileSettings() {
  const [p, update] = useTutorProfile();
  const today = useClientValue(() => dayKey(), "");
  const info = today ? hitchInfo(p, today) : null;
  const hitch = p.hitch ?? { startDate: today || "2026-11-18", onDays: 21, offDays: 21, firstIs: "onshore" as TutorMode };

  return (
    <section className="card space-y-4 p-5">
      <h2 className="font-semibold">Hồ sơ E-Tutor</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-muted">Tên của bạn</span>
          <input className="input" value={p.name} onChange={(e) => update({ name: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Tên tutor</span>
          <input className="input" value={p.tutorName} onChange={(e) => update({ tutorName: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Vai trò (tiếng Anh)</span>
          <input className="input" value={p.role} onChange={(e) => update({ role: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Nơi làm việc (tiếng Anh)</span>
          <input className="input" value={p.workplace} onChange={(e) => update({ workplace: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Trình độ</span>
          <select className="input" value={p.level} onChange={(e) => update({ level: e.target.value as typeof p.level })}>
            {["B1", "B2", "C1"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Độ khắt khe khi góp ý</span>
          <select className="input" value={p.strictness} onChange={(e) => update({ strictness: e.target.value as Strictness })}>
            <option value="light">Nhẹ: chỉ lỗi nặng</option>
            <option value="normal">Vừa</option>
            <option value="strict">Khắt khe: soi cả collocation, văn phong</option>
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-muted">Mục tiêu học</span>
        <textarea className="input h-16" value={p.goals_vi} onChange={(e) => update({ goals_vi: e.target.value })} />
      </label>

      <div className="space-y-2 text-sm">
        <div className="text-muted">Sở thích tin tức (chủ đề Current news)</div>
        <div className="flex flex-wrap gap-2">
          {NEWS_TOPICS.map((t) => {
            const chosen: NewsTopic[] = p.interests ?? NEWS_TOPICS.map((x) => x.id);
            const on = chosen.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`chip ${on ? "chip-on" : ""}`}
                onClick={() => {
                  const next = on ? chosen.filter((x) => x !== t.id) : [...chosen, t.id];
                  update({ interests: next.length ? next : chosen });
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 rounded-xl bg-panel-2 p-3 text-sm">
        <div className="font-medium">Lịch hitch (tự đổi Onshore/Offshore)</div>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="space-y-1">
            <span className="text-xs text-muted">Ngày bắt đầu một hitch</span>
            <input className="input" type="date" value={hitch.startDate} onChange={(e) => update({ hitch: { ...hitch, startDate: e.target.value } })} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Hitch đó là</span>
            <select className="input" value={hitch.firstIs} onChange={(e) => update({ hitch: { ...hitch, firstIs: e.target.value as TutorMode } })}>
              <option value="onshore">Ở bờ</option>
              <option value="offshore">Trên giàn</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Số ngày hitch đó</span>
            <input className="input" type="number" min={1} value={hitch.onDays} onChange={(e) => update({ hitch: { ...hitch, onDays: Number(e.target.value) || 21 } })} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Số ngày hitch kế</span>
            <input className="input" type="number" min={1} value={hitch.offDays} onChange={(e) => update({ hitch: { ...hitch, offDays: Number(e.target.value) || 21 } })} />
          </label>
        </div>
        {info && (
          <p className="text-brand">
            Hôm nay: {MODE_VI[info.mode]} · ngày {info.dayOf}/{info.length} · còn {info.daysLeft} ngày đến {fmt(info.nextSwitch)} (
            {info.mode === "onshore" ? "ra giàn" : "về bờ"})
            {p.modeOverride && <span className="text-warn"> · đang đổi tay sang {MODE_VI[p.modeOverride]}</span>}
          </p>
        )}
      </div>
    </section>
  );
}
