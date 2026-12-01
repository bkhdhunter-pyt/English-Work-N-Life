import { describe, expect, it } from "vitest";
import { createLocalStatus, createRouter, planProviders } from "@/lib/llm/router";
import { LlmError, type LlmProvider, type LlmErrorCode } from "@/lib/llm/types";

const req = { parts: ["x"], schema: { type: "object" } };

function fake(id: "local" | "cloud", behaviour: "ok" | LlmErrorCode) {
  const calls: number[] = [];
  const p: LlmProvider = {
    id,
    async generateJson<T>() {
      calls.push(1);
      if (behaviour !== "ok") throw new LlmError(behaviour, `${id} ${behaviour}`, id);
      return { from: id } as T;
    },
    async ping() {
      return { up: behaviour !== "LOCAL_DOWN" };
    },
  };
  return { p, calls };
}

const router = (local: LlmProvider, cloud: LlmProvider, localUp = true, hasCloud = true) =>
  createRouter({ local, cloud, hasCloud: () => hasCloud, localUp: async () => localUp });

describe("planProviders", () => {
  it.each([
    ["local", true, true, ["local"]],
    ["local", false, true, ["local"]],
    ["cloud", true, true, ["cloud"]],
    ["auto", true, true, ["local", "cloud"]],
    ["auto", true, false, ["local"]],
    ["auto", false, true, ["cloud"]],
  ] as const)("%s (local up=%s, cloud=%s) → %j", (engine, up, cloud, expected) => {
    expect(planProviders(engine, up, cloud)).toEqual(expected);
  });
});

describe("router.generateJsonWith", () => {
  it("auto falls back to cloud when local is down", async () => {
    const local = fake("local", "LOCAL_DOWN");
    const cloud = fake("cloud", "ok");
    const r = await router(local.p, cloud.p).generateJsonWith("auto", req);
    expect(r).toEqual({ data: { from: "cloud" }, provider: "cloud" });
  });

  it("auto also falls back to cloud when local returns bad output", async () => {
    const r = await router(fake("local", "FAILED").p, fake("cloud", "ok").p).generateJsonWith("auto", req);
    expect(r.provider).toBe("cloud");
  });

  it("explicit local never calls cloud", async () => {
    const cloud = fake("cloud", "ok");
    await expect(router(fake("local", "LOCAL_DOWN").p, cloud.p).generateJsonWith("local", req)).rejects.toMatchObject({ code: "LOCAL_DOWN" });
    expect(cloud.calls).toHaveLength(0);
  });

  it("explicit cloud keeps its quota error", async () => {
    const local = fake("local", "ok");
    await expect(router(local.p, fake("cloud", "QUOTA").p).generateJsonWith("cloud", req)).rejects.toMatchObject({ code: "QUOTA" });
    expect(local.calls).toHaveLength(0);
  });

  it("auto tries local after a cloud quota error when local is up but listed later", async () => {
    // local up but failing first is covered above; here cloud is tried first because local was reported down,
    // then local comes back for the retry pass.
    const r = await router(fake("local", "ok").p, fake("cloud", "QUOTA").p, false).generateJsonWith("auto", req);
    expect(r.provider).toBe("local");
  });

  it("prefers local in auto mode when it is up", async () => {
    const cloud = fake("cloud", "ok");
    const r = await router(fake("local", "ok").p, cloud.p).generateJsonWith("auto", req);
    expect(r.provider).toBe("local");
    expect(cloud.calls).toHaveLength(0);
  });
});

describe("createLocalStatus (cache)", () => {
  it("pings at most once per 30 s unless asked for a fresh check", async () => {
    let now = 0;
    let pings = 0;
    const status = createLocalStatus(async () => (pings++, { up: true, model: "m" }), () => now, 30_000);
    await status();
    await status();
    expect(pings).toBe(1);
    now = 30_001;
    await status();
    expect(pings).toBe(2);
    await status(true);
    expect(pings).toBe(3);
  });
});
