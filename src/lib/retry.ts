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
  /** Skip `model` for `ms` (default: the cool-down given to createModelHealth). */
  markBad(model: string, ms?: number): void;
}

export function createModelHealth(now: () => number = Date.now, coolDownMs = 120_000): ModelHealth {
  const badUntil = new Map<string, number>();
  return {
    isCooling: (m) => (badUntil.get(m) ?? 0) > now(),
    markBad: (m, ms = coolDownMs) => void badUntil.set(m, Math.max(badUntil.get(m) ?? 0, now() + ms)),
  };
}

export interface RetryOptions {
  sleep?: (ms: number) => Promise<void>;
  /** Pause before retrying after a transient error. */
  retryDelayMs?: number;
  health?: ModelHealth;
}

/** Overloaded or hanging models usually stay that way for a while. */
export const OVERLOAD_COOLDOWN_MS = 600_000;

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function modelOrder(models: string[], health?: ModelHealth): string[] {
  const unique = [...new Set(models.filter(Boolean))];
  const healthy = health ? unique.filter((m) => !health.isCooling(m)) : unique;
  return healthy.length > 0 ? healthy : unique;
}

/** Try each model in order (healthy ones first), retrying transient errors once and skipping unavailable models. */
export async function callWithFallback<T>(models: string[], call: (model: string) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const delay = opts.retryDelayMs ?? 1000;
  const order = modelOrder(models, opts.health);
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

const MAX_PARALLEL = 3;

export interface HedgeOptions {
  /** Start the next model if no answer has arrived after this long. */
  hedgeMs: number;
  health?: ModelHealth;
}

/**
 * Like callWithFallback, but does not wait for a slow model: if no answer comes within `hedgeMs`,
 * another model starts in parallel every `hedgeMs` (at most three at once) and the first answer wins; the others are aborted.
 * Overloaded or timed-out models are skipped for 10 minutes; a model that lost the race for being slow, for the default cool-down.
 * A real request error ("other") stops at once.
 */
export function callWithHedge<T>(models: string[], call: (model: string, signal: AbortSignal) => Promise<T>, opts: HedgeOptions): Promise<T> {
  const order = modelOrder(models, opts.health);
  return new Promise<T>((resolve, reject) => {
    const running = new Map<string, AbortController>();
    let next = 0;
    let done = false;
    let last: unknown = new Error("No model configured");
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (settle: () => void) => {
      done = true;
      clearTimeout(timer);
      for (const ac of running.values()) ac.abort();
      running.clear();
      settle();
    };

    const start = () => {
      if (done) return;
      if (next >= order.length) {
        if (running.size === 0) finish(() => reject(last));
        return;
      }
      const model = order[next++];
      const ac = new AbortController();
      running.set(model, ac);
      clearTimeout(timer);
      if (next < order.length) timer = setTimeout(() => running.size < MAX_PARALLEL && start(), opts.hedgeMs);
      call(model, ac.signal).then(
        (value) => {
          if (done) return;
          running.delete(model);
          for (const slow of running.keys()) opts.health?.markBad(slow);
          finish(() => resolve(value));
        },
        (e) => {
          if (done) return;
          running.delete(model);
          last = e;
          const kind = classifyError(e);
          if (kind === "other") return finish(() => reject(e));
          if (kind === "skip") opts.health?.markBad(model, isOverloadError(e) || isTimeoutError(e) ? OVERLOAD_COOLDOWN_MS : undefined);
          start();
        },
      );
    };

    start();
  });
}
