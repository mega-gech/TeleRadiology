import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser, type Role } from "./dal";

type SessionUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireApiRole(
  ...roles: Role[]
): Promise<
  { ok: true; user: SessionUser } | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not signed in." }, { status: 401 }),
    };
  }
  if (!roles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not allowed." }, { status: 403 }),
    };
  }
  return { ok: true, user };
}