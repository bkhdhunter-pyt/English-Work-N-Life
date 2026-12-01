import { LlmError, type Engine, type JsonRequest, type LlmProvider, type PingResult, type ProviderId } from "./types";

/** Order in which providers are tried for an engine choice. */
export function planProviders(engine: Engine, localUp: boolean, hasCloud: boolean): ProviderId[] {
  if (engine === "local") return ["local"];
  if (engine === "cloud") return ["cloud"];
  return localUp ? (hasCloud ? ["local", "cloud"] : ["local"]) : ["cloud"];
}

export interface RouterDeps {
  local: LlmProvider;
  cloud: LlmProvider;
  hasCloud: () => boolean;
  localUp: () => Promise<boolean>;
}

/**
 * Explicit local/cloud: use only that provider and surface its error.
 * auto: local when it is running, else cloud; a failing provider hands over to the other one
 * (cloud quota → local, even if local looked down a moment ago).
 */
export function createRouter(deps: RouterDeps) {
  const byId = { local: deps.local, cloud: deps.cloud };
  return {
    async generateJsonWith<T>(engine: Engine, req: JsonRequest): Promise<{ data: T; provider: ProviderId }> {
      const up = engine === "auto" ? await deps.localUp() : true;
      const order = planProviders(engine, up, deps.hasCloud());
      let last: unknown = new LlmError("FAILED", "Không có engine AI nào khả dụng.");
      for (const id of order) {
        try {
          return { data: await byId[id].generateJson<T>(req), provider: id };
        } catch (e) {
          if (engine !== "auto") throw e;
          last = e;
        }
      }
      if (engine === "auto" && !order.includes("local") && last instanceof LlmError && last.code === "QUOTA") {
        return { data: await deps.local.generateJson<T>(req), provider: "local" };
      }
      throw last;
    },
  };
}

/** Cached local-server ping (default 30 s) so pages don't hit the server on every request. */
export function createLocalStatus(ping: () => Promise<PingResult>, now: () => number = Date.now, ttlMs = 30_000) {
  let cached: { at: number; value: PingResult } | null = null;
  return async (fresh = false): Promise<PingResult> => {
    if (!fresh && cached && now() - cached.at <= ttlMs) return cached.value;
    const value = await ping();
    cached = { at: now(), value };
    return value;
  };
}
