"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ClipboardList } from "lucide-react";
import { db } from "@/lib/db";
import { workLogContext } from "@/lib/tutor/context";
import { saveWorkLog } from "@/lib/tutor/sessions";
import type { WorkLogEntry } from "@/lib/tutor/types";

const FIELDS: { key: "done" | "ongoing" | "planned"; label: string; hint: string }[] = [
  { key: "done", label: "Đã xong (Done)", hint: "Isolated PSV-101 for TAR" },
  { key: "ongoing", label: "Đang làm (Ongoing)", hint: "MoC for compressor bypass" },
  { key: "planned", label: "Sắp làm (Planned)", hint: "Issue PTW for hot work on deck" },
];

const lines = (t: string) =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function shift(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Quick daily log for offshore days; the tutor reads the last 3 days. Saved as you type. */
export default function WorkLogPanel({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const entry = useLiveQuery(async () => ((await db.workLog.get(date)) as unknown as WorkLogEntry | undefined) ?? null, [date]);
  const yesterday = useLiveQuery(async () => ((await db.workLog.get(shift(date, -1))) as unknown as WorkLogEntry | undefined) ?? null, [date]);
  const [draft, setDraft] = useState<{ date: string; text: Record<string, string> } | null>(null);

  const current = entry ?? { date, done: [], ongoing: [], planned: [], notes: "", updatedAt: 0 };
  const textOf = (k: "done" | "ongoing" | "planned" | "notes") =>
    draft?.date === date && draft.text[k] !== undefined ? draft.text[k] : k === "notes" ? (current.notes ?? "") : current[k].join("\n");

  const save = async (k: "done" | "ongoing" | "planned" | "notes", value: string) => {
    setDraft({ date, text: { ...(draft?.date === date ? draft.text : {}), [k]: value } });
    // Build from what every box shows right now, so quick edits in two boxes never overwrite each other.
    const val = (f: "done" | "ongoing" | "planned" | "notes") => (f === k ? value : textOf(f));
    const next: Omit<WorkLogEntry, "updatedAt"> = {
      date,
      done: lines(val("done")),
      ongoing: lines(val("ongoing")),
      planned: lines(val("planned")),
      notes: val("notes"),
    };
    await saveWorkLog(next);
  };

  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <ClipboardList size={18} className="text-brand" /> Nhật ký công việc
        </h2>
        <input className="input w-auto py-1.5" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
        <span className="text-xs text-muted">Mỗi dòng một mục. Tutor đọc 3 ngày gần nhất; tự lưu khi gõ.</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="space-y-1 text-sm">
            <span className="text-muted">{f.label}</span>
            <textarea className="input h-24 text-sm" placeholder={f.hint} value={textOf(f.key)} onChange={(e) => void save(f.key, e.target.value)} />
          </label>
        ))}
      </div>
      <input className="input text-sm" placeholder="Ghi chú thêm (tuỳ chọn)" value={textOf("notes")} onChange={(e) => void save("notes", e.target.value)} />
      {yesterday && (yesterday.done.length || yesterday.ongoing.length || yesterday.planned.length) ? (
        <p className="text-xs text-muted">Hôm trước: {workLogContext([yesterday]).replace(/^\S+ — /, "")}</p>
      ) : null}
    </section>
  );
}
