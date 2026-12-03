import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, accessDecision, isLocalRequest } from "@/lib/passcode";

/**
 * When APP_PASSCODE is set (e.g. on Vercel), every page and API requires the passcode once per browser.
 * On the laptop without a passcode, only requests made on the laptop itself are served (phones via Tailscale need the passcode).
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const decision = await accessDecision({
    passcode: process.env.APP_PASSCODE?.trim(),
    cookie: request.cookies.get(AUTH_COOKIE)?.value,
    path,
    // On Vercel the passcode alone decides, as before.
    local: Boolean(process.env.VERCEL) || isLocalRequest(request.headers.get("host"), request.headers.get("x-forwarded-host")),
  });
  if (decision === "allow") return NextResponse.next();
  if (decision === "deny") return NextResponse.json({ error: "Cần nhập mã truy cập." }, { status: 401 });
  if (decision === "setup") return NextResponse.redirect(new URL("/unlock?remote=1", request.url));
  const url = new URL("/unlock", request.url);
  url.searchParams.set("next", path + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  // The install manifest and icons are fetched without cookies, so they stay open.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|apple-icon|icons/).*)"],
};
