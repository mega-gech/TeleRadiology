import { NextResponse, type NextRequest } from "next/server";
import { getBackendUrl, SESSION_COOKIE } from "@/lib/backend";

export async function proxy(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  if (!sessionToken) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const response = await fetch(getBackendUrl("/api/auth/session"), {
    headers: { cookie: `${SESSION_COOKIE}=${sessionToken}` },
    cache: "no-store",
  });
  if (response.status === 401) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!response.ok) {
    throw new Error(`Backend session check failed with status ${response.status}`);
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
}
