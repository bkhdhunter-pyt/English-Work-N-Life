import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, accessDecision } from "@/lib/passcode";

/** When APP_PASSCODE is set (e.g. on Vercel), every page and API requires the passcode once per browser. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const decision = await accessDecision({
    passcode: process.env.APP_PASSCODE?.trim(),
    cookie: request.cookies.get(AUTH_COOKIE)?.value,
    path,
  });
  if (decision === "allow") return NextResponse.next();
  if (decision === "deny") return NextResponse.json({ error: "Cần nhập mã truy cập." }, { status: 401 });
  const url = new URL("/unlock", request.url);
  url.searchParams.set("next", path + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
