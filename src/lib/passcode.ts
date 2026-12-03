export const AUTH_COOKIE = "ewl_auth";

/** Cookie value proving the visitor knows the passcode (SHA-256, so the passcode itself is never stored). */
export async function passcodeToken(passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`english-work-life:${passcode}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** setup: a page opened from another device while no passcode is set — show how to set one. */
export type Access = "allow" | "deny" | "redirect" | "setup";

const OPEN_PATHS = ["/unlock", "/api/unlock"];

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

const hostname = (h: string) => (h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : h.split(":")[0]).toLowerCase();

/** True when the request was made on this computer: the Host header and any X-Forwarded-Host both name it. */
export function isLocalRequest(host: string | null, forwardedHost: string | null): boolean {
  if (!host) return false;
  const hosts = [host, ...(forwardedHost ? forwardedHost.split(",") : [])].map((h) => hostname(h.trim()));
  return hosts.every((h) => LOCAL_HOSTS.has(h));
}

/**
 * Decide what to do with a request. With APP_PASSCODE set, everyone needs it once per browser.
 * Without it, only this computer (`local`) may use the app; other devices are blocked.
 */
export async function accessDecision({ passcode, cookie, path, local = true }: { passcode?: string; cookie?: string; path: string; local?: boolean }): Promise<Access> {
  if (OPEN_PATHS.includes(path)) return "allow";
  if (!passcode) return local ? "allow" : path.startsWith("/api/") ? "deny" : "setup";
  if (cookie && cookie === (await passcodeToken(passcode))) return "allow";
  return path.startsWith("/api/") ? "deny" : "redirect";
}
