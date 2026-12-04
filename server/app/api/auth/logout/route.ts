
import { NextResponse } from "next/server";
import { destroySession } from "@/auth/session";
import { getCurrentUser } from "@/auth/dal";
import { writeAudit } from "@/auth/audit";
import { rejectUntrustedOrigin } from "@/auth/origin";

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const user = await getCurrentUser();
  if (user) {
    await writeAudit({
      action: "LOGOUT",
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  }
  await destroySession();
  return NextResponse.json({ ok: true });
}
