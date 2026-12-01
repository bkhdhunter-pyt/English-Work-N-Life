export const AUTH_COOKIE = "ewl_auth";

/** Cookie value proving the visitor knows the passcode (SHA-256, so the passcode itself is never stored). */
export async function passcodeToken(passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`english-work-life:${passcode}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type Access = "allow" | "deny" | "redirect";

const OPEN_PATHS = ["/unlock", "/api/unlock"];

/** Decide what to do with a request when APP_PASSCODE may be set. */
export async function accessDecision({ passcode, cookie, path }: { passcode?: string; cookie?: string; path: string }): Promise<Access> {
  if (!passcode) return "allow";
  if (OPEN_PATHS.includes(path)) return "allow";
  if (cookie && cookie === (await passcodeToken(passcode))) return "allow";
  return path.startsWith("/api/") ? "deny" : "redirect";
}
