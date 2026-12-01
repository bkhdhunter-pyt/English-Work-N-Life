"use client";

import { useState } from "react";
import { Lock, Loader2 } from "lucide-react";

export default function UnlockPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (res.ok) {
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      return;
    }
    setError((await res.json().catch(() => ({}))).error ?? "Không mở được.");
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-2 text-lg font-bold">
          <Lock size={18} className="text-brand" /> English, Work &amp; Life
        </div>
        <p className="text-sm text-muted">Nhập mã truy cập để vào web.</p>
        <input className="input" type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã truy cập" autoFocus required />
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Vào web
        </button>
      </form>
    </div>
  );
}
