import { NextResponse, type NextRequest } from "next/server";
import { getBackendUrl, SESSION_COOKIE } from "@/lib/backend";
import { NEXT_COOKIE, safeNextPath } from "@/lib/safe-next";

function toLogin(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  const next = safeNextPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  if (next) {
    response.cookies.set(NEXT_COOKIE, next, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600, // ten minutes
    });
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  if (!sessionToken) return toLogin(request);

  const check = await fetch(getBackendUrl("/api/auth/session"), {
    headers: { cookie: `${SESSION_COOKIE}=${sessionToken}` },
    cache: "no-store",
  });
  if (check.status === 401) return toLogin(request);
  if (!check.ok) {
    throw new Error(`Backend session check failed with status ${check.status}`);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
    "/facility/:path*",
    "/radiologist/:path*",
    "/notifications/:path*",
  ],
};