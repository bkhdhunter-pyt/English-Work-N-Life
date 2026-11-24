/**
 * retry: transient server/network hiccup — try the same model once more.
 * skip:  model overloaded (503), rate-limited (429), missing (404) or too slow — go to the next model.
 * other: a real request error — stop.
 */
export type ErrorKind = "retry" | "skip" | "other";

const text = (e: unknown) => (e instanceof Error ? `${e.name} ${e.message}` : String(e));

export function isQuotaError(e: unknown): boolean {
  return /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(text(e));
}

export function isTimeoutError(e: unknown): boolean {
  return /TimeoutError|AbortError|timed? ?out|aborted/i.test(text(e));
}

export function isOverloadError(e: unknown): boolean {
  return /\b503\b|UNAVAILABLE|overloaded|high demand/i.test(text(e));
}

export function classifyError(e: unknown): ErrorKind {
  const msg = text(e);
  if (isQuotaError(e) || isTimeoutError(e) || isOverloadError(e) || /\b404\b|NOT_FOUND/i.test(msg)) return "skip";
  if (/\b50[024]\b|INTERNAL|fetch failed|ECONNRESET|ETIMEDOUT/i.test(msg)) return "retry";
  return "other";
}

/** Remembers models that failed recently so later calls go straight to a working one. */
export interface ModelHealth {
  isCooling(model: string): boolean;
  markBad(model: string): void;
}

export function createModelHealth(now: () => number = Date.now, coolDownMs = 120_000): ModelHealth {
  const badUntil = new Map<string, number>();
  return {
    isCooling: (m) => (badUntil.get(m) ?? 0) > now(),
    markBad: (m) => void badUntil.set(m, now() + coolDownMs),
  };
}

export interface RetryOptions {
  sleep?: (ms: number) => Promise<void>;
  /** Pause before retrying after a transient error. */
  retryDelayMs?: number;
  health?: ModelHealth;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Try each model in order (healthy ones first), retrying transient errors once and skipping unavailable models. */
export async function callWithFallback<T>(models: string[], call: (model: string) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const delay = opts.retryDelayMs ?? 1000;
  const unique = [...new Set(models.filter(Boolean))];
  const healthy = opts.health ? unique.filter((m) => !opts.health!.isCooling(m)) : unique;
  const order = healthy.length > 0 ? healthy : unique;
  let last: unknown = new Error("No model configured");
  for (const model of order) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await call(model);
      } catch (e) {
        last = e;
        const kind = classifyError(e);
        if (kind === "other") throw e;
        if (kind === "skip") {
          opts.health?.markBad(model);
          break;
        }
        if (attempt === 0) await sleep(delay);
      }
    }
  }
  throw last;
}
