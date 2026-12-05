"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { MOTIVATION_ENABLED_KEY, MOTIVATION_OPEN_EVENT } from "@/lib/motivation";
import { loadMotionPref, saveMotionPref, type MotionPref } from "@/lib/motion-pref";
import { useClientValue } from "@/hooks/useStored";

const MOTION_OPTIONS: { id: MotionPref; label: string }[] = [
  { id: "auto", label: "Theo Windows" },
  { id: "on", label: "Luôn bật" },
  { id: "off", label: "Tắt" },
];

/** Settings: turn the daily motivational quote on or off, and preview it. */
export default function MotivationSettings() {
  const [enabled, setEnabled] = useState(true);
  const stored = useClientValue<MotionPref>(loadMotionPref, "auto");
  const [motion, setMotion] = useState<MotionPref | null>(null);
  const motionPref = motion ?? stored;

  useEffect(() => {
    void db.cache.get(MOTIVATION_ENABLED_KEY).then((row) => setEnabled(row?.value !== false));
  }, []);

  const toggle = (on: boolean) => {
    setEnabled(on);
    void db.cache.put({ key: MOTIVATION_ENABLED_KEY, value: on, at: Date.now() });
  };

  return (
    <section className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles size={18} className="text-accent" /> Câu nói động lực &amp; hiệu ứng
      </h2>
      <p className="text-sm text-muted">Lần mở app đầu tiên mỗi ngày, một câu nói truyền động lực hiện lên và được đọc bằng giọng đọc bạn chọn bên dưới.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-brand)]" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
          Hiện câu động lực khi mở app
        </label>
        <button className="btn-ghost ml-auto" onClick={() => window.dispatchEvent(new Event(MOTIVATION_OPEN_EVENT))}>
          Xem thử ngay
        </button>
      </div>
      <div className="space-y-2 border-t border-line pt-3">
        <div className="text-sm font-medium">Hiệu ứng chuyển động</div>
        <div className="flex flex-wrap gap-2">
          {MOTION_OPTIONS.map((o) => (
            <button
              key={o.id}
              className={`chip ${motionPref === o.id ? "chip-on" : "hover:border-brand/60"}`}
              onClick={() => {
                saveMotionPref(o.id);
                setMotion(o.id);
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">
          “Theo Windows” sẽ tắt hiệu ứng khi Windows tắt Animation effects (Cài đặt → Trợ năng → Hiệu ứng hình ảnh).
        </p>
      </div>
    </section>
  );
}
