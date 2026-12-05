"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { XP_EVENT, type XpAward } from "@/lib/xp-store";
import { stageImage } from "@/lib/xp";
import { quoteFor } from "@/lib/quotes";
import Pop from "@/components/motion/Pop";
import { playLevelUpSound } from "@/lib/sounds";
import Burst from "@/components/motion/Burst";

interface Toast {
  id: number;
  text: string;
  sub?: string;
  big?: boolean;
}

/** Listens for XP awards: small "+N XP" toasts, a level-up toast with a quote, and a modal when the tree changes. */
export default function XpToaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [stage, setStage] = useState<{ stage: number; level: number } | null>(null);

  useEffect(() => {
    let seq = 0;
    const push = (t: Omit<Toast, "id">, ms: number) => {
      const id = ++seq;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), ms);
    };
    const onXp = (e: Event) => {
      const { amount, before, after } = (e as CustomEvent<XpAward>).detail;
      if (after.level > before.level) void playLevelUpSound();
      if (after.stage !== before.stage) {
        setStage({ stage: after.stage, level: after.level });
      } else if (after.level > before.level) {
        const q = quoteFor(after.level);
        push({ text: `Lên level ${after.level}! 🌱`, sub: `“${q.text}”${q.author ? ` — ${q.author}` : ""}`, big: true }, 6000);
      } else {
        push({ text: `+${amount} XP` }, 1800);
      }
    };
    window.addEventListener(XP_EVENT, onXp);
    return () => window.removeEventListener(XP_EVENT, onXp);
  }, []);

  const q = stage ? quoteFor(stage.level) : null;

  return (
    <>
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2" aria-live="polite">
        {toasts.map((t) =>
          t.big ? (
            <Pop key={t.id} className="relative max-w-sm rounded-xl border border-good/40 bg-panel p-4 shadow-xl">
              <Burst />
              <div data-pop-child className="font-bold text-good">
                {t.text}
              </div>
              {t.sub && (
                <div data-pop-child className="mt-1 text-xs italic text-muted">
                  {t.sub}
                </div>
              )}
            </Pop>
          ) : (
            <div key={t.id} className="animate-[toast-in_0.25s_ease-out] rounded-xl border border-good/30 bg-good/15 px-3 py-1.5 text-sm font-semibold text-good shadow-xl">
              {t.text}
            </div>
          ),
        )}
      </div>

      {stage && q && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={() => setStage(null)}>
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Cây đã lớn">
            <Pop className="card relative w-full p-6 text-center">
            <button className="btn-icon absolute right-3 top-3" onClick={() => setStage(null)} aria-label="Đóng">
              <X size={16} />
            </button>
            <Burst />
            <div data-pop-child className="text-xs uppercase tracking-wide text-good">Cây của bạn đã lớn!</div>
            <div data-pop-child className="mt-1 text-2xl font-bold">Level {stage.level}</div>
            <div className="tree-reveal mx-auto my-4 h-56 w-56">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stageImage(stage.stage)} alt={`Cây level ${stage.level}`} className="h-full w-full object-contain" />
            </div>
            <p className="text-sm italic text-muted">
              “{q.text}”{q.author && <span className="not-italic"> — {q.author}</span>}
            </p>
            <button data-pop-child className="btn-primary mt-5" onClick={() => setStage(null)}>
              Tiếp tục luyện
            </button>
            </Pop>
          </div>
        </div>
      )}
    </>
  );
}
