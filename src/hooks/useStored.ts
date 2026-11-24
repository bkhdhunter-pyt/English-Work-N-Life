"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

const parsed = new Map<string, unknown>();
function parse<T>(raw: string, fallback: T): T {
  if (!parsed.has(raw)) {
    try {
      parsed.set(raw, JSON.parse(raw));
    } catch {
      parsed.set(raw, fallback);
    }
  }
  return parsed.get(raw) as T;
}

/** A JSON value persisted in localStorage; renders `fallback` on the server and first paint. */
export function useStored<T>(key: string, fallback: T): [T, (v: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key),
    () => null,
  );
  const value = raw === null ? fallback : parse(raw, fallback);
  const set = useCallback(
    (v: T) => {
      localStorage.setItem(key, JSON.stringify(v));
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}

const noop = () => () => {};

/** A browser-only primitive value (feature detection, clock-derived labels); `server` during SSR. */
export function useClientValue<T extends string | number | boolean>(get: () => T, server: T): T {
  return useSyncExternalStore(noop, get, () => server);
}
