import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callWithFallback, callWithHedge, classifyError, createModelHealth } from "@/lib/retry";

const noSleep = async () => {};
const overloaded = () => new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}');
const internal = () => new Error('{"error":{"code":500,"status":"INTERNAL"}}');
const quota = () => new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}');
const badRequest = () => new Error('{"error":{"code":400,"status":"INVALID_ARGUMENT"}}');
const notFound = () => new Error('{"error":{"code":404,"message":"This model models/x is no longer available to new users.","status":"NOT_FOUND"}}');
const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

describe("classifyError", () => {
  it("retries transient server errors, skips unavailable models, stops on request errors", () => {
    expect(classifyError(internal())).toBe("retry");
    expect(classifyError(new Error("fetch failed"))).toBe("retry");
    expect(classifyError(overloaded())).toBe("skip");
    expect(classifyError(quota())).toBe("skip");
    expect(classifyError(notFound())).toBe("skip");
    expect(classifyError(timeout())).toBe("skip");
    expect(classifyError(badRequest())).toBe("other");
  });
  it("uses bare HTTP status codes as whole numbers only", () => {
    expect(classifyError(new Error("got status 500"))).toBe("retry");
    expect(classifyError(new Error("got status 503"))).toBe("skip");
    expect(classifyError(new Error("got status 429"))).toBe("skip");
    expect(classifyError(new Error("got status 404"))).toBe("skip");
    expect(classifyError(new Error("bad schema at field 4290"))).toBe("other");
  });
});

describe("callWithFallback", () => {
  it("returns the first success without extra calls", async () => {
    const calls: string[] = [];
    const r = await callWithFallback(["a", "b"], async (m) => (calls.push(m), "ok"), { sleep: noSleep });
    expect(r).toBe("ok");
    expect(calls).toEqual(["a"]);
  });

  it("retries the same model once on a transient INTERNAL error", async () => {
    const calls: string[] = [];
    const r = await callWithFallback(
      ["a", "b"],
      async (m) => {
        calls.push(m);
        if (calls.length === 1) throw internal();
        return m;
      },
      { sleep: noSleep },
    );
    expect(r).toBe("a");
    expect(calls).toEqual(["a", "a"]);
  });

  it("moves straight to the next model when one is overloaded, missing, rate-limited or slow", async () => {
    const calls: string[] = [];
    const r = await callWithFallback(
      ["busy", "gone", "limited", "slow", "ok"],
      async (m) => {
        calls.push(m);
        if (m === "busy") throw overloaded();
        if (m === "gone") throw notFound();
        if (m === "limited") throw quota();
        if (m === "slow") throw timeout();
        return m;
      },
      { sleep: noSleep },
    );
    expect(r).toBe("ok");
    expect(calls).toEqual(["busy", "gone", "limited", "slow", "ok"]);
  });

  it("does not retry or fall back on request errors", async () => {
    const calls: string[] = [];
    await expect(
      callWithFallback(["a", "b"], async (m) => (calls.push(m), Promise.reject(badRequest())), { sleep: noSleep }),
    ).rejects.toThrow("INVALID_ARGUMENT");
    expect(calls).toEqual(["a"]);
  });

  it("throws the last error when every model fails", async () => {
    await expect(callWithFallback(["a", "b"], async () => Promise.reject(overloaded()), { sleep: noSleep })).rejects.toThrow("UNAVAILABLE");
  });

  it("skips duplicate model names", async () => {
    const calls: string[] = [];
    await expect(callWithFallback(["a", "a"], async (m) => (calls.push(m), Promise.reject(quota())), { sleep: noSleep })).rejects.toThrow();
    expect(calls).toEqual(["a"]);
  });
});

describe("model health (cool-down)", () => {
  it("skips a model that failed recently, and tries it again after the cool-down", async () => {
    let now = 0;
    const health = createModelHealth(() => now, 120_000);
    const calls: string[] = [];
    const call = async (m: string) => {
      calls.push(m);
      if (m === "a") throw overloaded();
      return m;
    };
    await callWithFallback(["a", "b"], call, { sleep: noSleep, health });
    await callWithFallback(["a", "b"], call, { sleep: noSleep, health });
    expect(calls).toEqual(["a", "b", "b"]);
    now = 120_001;
    await callWithFallback(["a", "b"], call, { sleep: noSleep, health });
    expect(calls).toEqual(["a", "b", "b", "a", "b"]);
  });

  it("still tries cooling models when every model is cooling", async () => {
    const health = createModelHealth(() => 0, 120_000);
    health.markBad("a");
    health.markBad("b");
    const calls: string[] = [];
    const r = await callWithFallback(["a", "b"], async (m) => (calls.push(m), m), { sleep: noSleep, health });
    expect(r).toBe("a");
    expect(calls).toEqual(["a"]);
  });
});

describe("callWithHedge", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** A model that answers (or fails) after `ms`, and records whether it was aborted. */
  const after = (ms: number, result: string | (() => Error), log: { calls: string[]; aborted: string[] }) =>
    (model: string, signal: AbortSignal) => {
      log.calls.push(model);
      signal.addEventListener("abort", () => log.aborted.push(model));
      return new Promise<string>((resolve, reject) =>
        setTimeout(() => (typeof result === "function" ? reject(result()) : resolve(result)), ms),
      );
    };

  it("one call when the first model answers before hedgeMs", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const p = callWithHedge(["m1", "m2"], after(2000, "ok", log), { hedgeMs: 6000 });
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(p).resolves.toBe("ok");
    expect(log.calls).toEqual(["m1"]);
  });

  it("starts the next model after hedgeMs and takes the first answer", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const health = createModelHealth(() => 0);
    const call = (m: string, s: AbortSignal) => (m === "m1" ? after(40_000, "slow", log)(m, s) : after(1000, "fast", log)(m, s));
    let settled = false;
    const p = callWithHedge(["m1", "m2"], call, { hedgeMs: 6000, health }).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(6500);
    expect(settled).toBe(false);
    expect(log.calls).toEqual(["m1", "m2"]);
    await vi.advanceTimersByTimeAsync(600);
    await expect(p).resolves.toBe("fast");
    expect(log.aborted).toEqual(["m1"]);
    expect(health.isCooling("m1")).toBe(true);
  });

  it("moves on immediately when a model is overloaded", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const call = (m: string, s: AbortSignal) => (m === "m1" ? after(0, overloaded, log)(m, s) : after(1000, "m2", log)(m, s));
    const p = callWithHedge(["m1", "m2"], call, { hedgeMs: 6000 });
    await vi.advanceTimersByTimeAsync(1100);
    await expect(p).resolves.toBe("m2");
  });

  it("stops on a real request error", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const p = callWithHedge(["m1", "m2"], after(0, badRequest, log), { hedgeMs: 6000 });
    p.catch(() => {});
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(p).rejects.toThrow("INVALID_ARGUMENT");
    expect(log.calls).toEqual(["m1"]);
  });

  it("throws the last error when every model fails", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const p = callWithHedge(["m1", "m2"], after(10, overloaded, log), { hedgeMs: 6000 });
    p.catch(() => {});
    await vi.advanceTimersByTimeAsync(100);
    await expect(p).rejects.toThrow("UNAVAILABLE");
    expect(log.calls).toEqual(["m1", "m2"]);
  });

  it("adds a model every hedgeMs while all hang, never more than three at once", async () => {
    const log = { calls: [] as string[], aborted: [] as string[] };
    const p = callWithHedge(["m1", "m2", "m3", "m4"], after(60_000, "late", log), { hedgeMs: 6000 });
    await vi.advanceTimersByTimeAsync(7000);
    expect(log.calls).toEqual(["m1", "m2"]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(log.calls).toEqual(["m1", "m2", "m3"]);
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(p).resolves.toBe("late");
  });

  it("skips models cooling for 10 minutes after overload", async () => {
    let now = 0;
    const health = createModelHealth(() => now);
    const log = { calls: [] as string[], aborted: [] as string[] };
    const call = (m: string, s: AbortSignal) => (m === "m1" ? after(0, overloaded, log)(m, s) : after(10, "ok", log)(m, s));
    const run = async () => {
      const p = callWithHedge(["m1", "m2"], call, { hedgeMs: 6000, health });
      await vi.advanceTimersByTimeAsync(50);
      return p;
    };
    await run();
    now = 5 * 60_000;
    await run();
    expect(log.calls).toEqual(["m1", "m2", "m2"]);
    now = 10 * 60_000 + 1;
    await run();
    expect(log.calls).toEqual(["m1", "m2", "m2", "m1", "m2"]);
  });
});
