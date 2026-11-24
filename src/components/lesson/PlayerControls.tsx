"use client";

import { Pause, Play, Repeat, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { RATES } from "./types";

interface Props {
  playing: boolean;
  loop: boolean;
  rate: number;
  onPrev: () => void;
  onNext: () => void;
  onReplay: () => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onRate: (r: number) => void;
}

export default function PlayerControls(p: Props) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button className="btn-icon" onClick={p.onPrev} title="Câu trước (←)">
        <SkipBack size={16} />
      </button>
      <button className="btn-icon" onClick={p.onReplay} title="Nghe lại câu">
        <RotateCcw size={16} />
      </button>
      <button
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-strong text-ink hover:bg-brand"
        onClick={p.onTogglePlay}
        title="Phát / dừng (Space)"
      >
        {p.playing ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
      </button>
      <button className={`btn-icon ${p.loop ? "border-brand text-brand" : ""}`} onClick={p.onToggleLoop} title="Lặp câu liên tục">
        <Repeat size={16} />
      </button>
      <button className="btn-icon" onClick={p.onNext} title="Câu sau (→)">
        <SkipForward size={16} />
      </button>
      <div className="ml-2 flex overflow-hidden rounded-xl border border-line">
        {RATES.map((r) => (
          <button
            key={r}
            onClick={() => p.onRate(r)}
            className={`px-2.5 py-1.5 text-xs ${p.rate === r ? "bg-brand/20 font-semibold text-brand" : "text-muted hover:text-text"}`}
          >
            {r}x
          </button>
        ))}
      </div>
    </div>
  );
}
