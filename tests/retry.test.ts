import { describe, expect, it } from "vitest";
import { callWithFallback, classifyError, createModelHealth } from "@/lib/retry";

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
