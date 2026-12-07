import { NextResponse } from "next/server";

export function rejectUntrustedOrigin(request: Request) {
  const expectedOrigin = process.env.CLIENT_ORIGIN;
  if (!expectedOrigin) {
    throw new Error("CLIENT_ORIGIN is not configured");
  }

  if (request.headers.get("origin") !== expectedOrigin) {
        return NextResponse.json(
      { error: "Origin is not allowed.", code: "ORIGIN_NOT_ALLOWED" },
      { status: 403 },
    );
  }

  return null;
}
