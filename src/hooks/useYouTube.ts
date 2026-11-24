"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Minimal typings for the YouTube IFrame API we use. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  setPlaybackRate(rate: number): void;
  getPlayerState(): number;
  destroy(): void;
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: { onReady?: () => void; onStateChange?: (e: { data: number }) => void };
    },
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return apiPromise;
}

const PLAYING = 1;

export interface SegmentOptions {
  loop?: boolean;
}

/**
 * Controls a YouTube player mounted into `hostRef`. `playSegment` plays [start, end] and pauses at `end`;
 * the returned promise resolves when the segment finishes (or is interrupted).
 */
export function useYouTube(videoId: string | undefined) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const timerRef = useRef<number | null>(null);
  const segRef = useRef<{ start: number; end: number; loop: boolean; done: () => void } | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);

  const clearTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const finishSegment = useCallback(() => {
    clearTimer();
    const seg = segRef.current;
    segRef.current = null;
    seg?.done();
  }, []);

  useEffect(() => {
    if (!videoId || !hostRef.current) return;
    let cancelled = false;
    const mount = document.createElement("div");
    hostRef.current.innerHTML = "";
    hostRef.current.appendChild(mount);
    loadApi().then((YT) => {
      if (cancelled) return;
      playerRef.current = new YT.Player(mount, {
        videoId,
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, disablekb: 1 },
        events: {
          onReady: () => !cancelled && setReady(true),
          onStateChange: (e) => setPlaying(e.data === PLAYING),
        },
      });
    });
    return () => {
      cancelled = true;
      clearTimer();
      playerRef.current?.destroy();
      playerRef.current = null;
      setReady(false);
    };
  }, [videoId]);

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo();
    finishSegment();
  }, [finishSegment]);

  const playSegment = useCallback(
    (start: number, end: number, opts: SegmentOptions = {}): Promise<void> => {
      const p = playerRef.current;
      if (!p) return Promise.resolve();
      finishSegment();
      return new Promise<void>((resolve) => {
        segRef.current = { start, end, loop: Boolean(opts.loop), done: resolve };
        p.seekTo(Math.max(0, start - 0.05), true);
        p.playVideo();
        timerRef.current = window.setInterval(() => {
          const seg = segRef.current;
          if (!seg || !playerRef.current) return;
          const t = playerRef.current.getCurrentTime();
          if (t >= seg.end - 0.02) {
            if (seg.loop) {
              playerRef.current.seekTo(Math.max(0, seg.start - 0.05), true);
            } else {
              playerRef.current.pauseVideo();
              finishSegment();
            }
          }
        }, 40);
      });
    },
    [finishSegment],
  );

  const setRate = useCallback((rate: number) => playerRef.current?.setPlaybackRate(rate), []);
  const seek = useCallback((t: number) => playerRef.current?.seekTo(t, true), []);
  const currentTime = useCallback(() => playerRef.current?.getCurrentTime() ?? 0, []);

  return { hostRef, ready, playing, playSegment, pause, setRate, seek, currentTime };
}
