import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("ADMIN", "RADIOLOGIST", "FACILITY_STAFF");
  if (!auth.ok) return auth.response;

  const result = await prisma.notification.updateMany({
    where: { userId: auth.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ ok: true, marked: result.count });
}