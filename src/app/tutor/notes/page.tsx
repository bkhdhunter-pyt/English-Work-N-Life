"use client";

import Link from "next/link";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { useTutorProfile } from "@/lib/tutor/profile";
import { addTutorNote } from "@/lib/tutor/sessions";
import type { TutorMode, TutorNote } from "@/lib/tutor/types";

const MODE_LABEL: Record<TutorMode, string> = { onshore: "Onshore · đời sống", offshore: "Offshore · công việc" };

/** View, edit, delete and add the facts the tutor remembers (10 newest per mode go into each conversation). */
export default function TutorNotesPage() {
  const [profile] = useTutorProfile();
  const [mode, setMode] = useState<TutorMode>("onshore");
  const notes = (useLiveQuery(() => db.tutorNotes.toArray(), []) ?? []) as unknown as TutorNote[];
  const [text, setText] = useState("");
  const list = notes.filter((n) => n.mode === mode).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 pt-16 md:pt-8">
      <header className="flex items-center gap-3">
        <Link href="/tutor" className="btn-icon" aria-label="Về E-Tutor">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Ghi chú của {profile.tutorName}</h1>
          <p className="text-sm text-muted">Những điều tutor nhớ về bạn. 10 ghi chú mới nhất của mỗi chế độ được dùng trong hội thoại.</p>
        </div>
      </header>

      <div className="flex gap-2">
        {(["onshore", "offshore"] as const).map((m) => (
          <button key={m} className={`chip ${mode === m ? "chip-on" : ""}`} onClick={() => setMode(m)}>
            {MODE_LABEL[m]} ({notes.filter((n) => n.mode === m).length})
          </button>
        ))}
      </div>

      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          await addTutorNote(mode, text.trim());
          setText("");
        }}
      >
        <input className="input" placeholder="Thêm ghi chú (tiếng Anh), vd: Supports Liverpool; leads a team of 12 operators" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-primary" disabled={!text.trim()}>
          <Plus size={16} /> Thêm
        </button>
      </form>

      {list.length === 0 && <p className="text-muted">Chưa có ghi chú nào. Ghi chú được thêm khi bạn duyệt ở cuối mỗi buổi E-Tutor, hoặc thêm tay ở trên.</p>}
      <ul className="space-y-2">
        {list.map((n, i) => (
          <li key={n.id} className="card flex items-center gap-3 p-3">
            <span className={`w-6 shrink-0 text-xs ${i < 10 ? "text-good" : "text-muted"}`} title={i < 10 ? "Đang được dùng" : "Cũ, chưa dùng"}>
              {i + 1}
            </span>
            <input
              className="input flex-1 border-transparent bg-transparent px-2 py-1"
              defaultValue={n.text}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== n.text) void db.tutorNotes.update(n.id, { text: v });
              }}
            />
            <span className="hidden shrink-0 text-xs text-muted sm:inline">{new Date(n.createdAt).toLocaleDateString("vi-VN")}</span>
            <button
              className="text-muted hover:text-bad"
              aria-label="Xoá ghi chú"
              onClick={() => {
                if (confirm(`Xoá ghi chú: "${n.text}"?`)) void db.tutorNotes.delete(n.id);
              }}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
