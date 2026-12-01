import { AUTH_COOKIE, passcodeToken } from "@/lib/passcode";

export async function POST(req: Request) {
  const passcode = process.env.APP_PASSCODE?.trim();
  if (!passcode) return Response.json({ ok: true });
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const [given, expected] = await Promise.all([passcodeToken(String(code ?? "").trim()), passcodeToken(passcode)]);
  if (given !== expected) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return Response.json({ error: "Sai mã truy cập." }, { status: 401 });
  }
  const res = Response.json({ ok: true });
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  res.headers.append("Set-Cookie", `${AUTH_COOKIE}=${expected}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${180 * 86400}${secure}`);
  return res;
}
