import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("ADMIN", "RADIOLOGIST", "FACILITY_STAFF");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail("Notification not found.", 404);

  // Both id AND userId in the filter: someone else's notification simply does not exist for us.
  const notification = await prisma.notification.findFirst({
    where: { id, userId: auth.user.id },
    select: { id: true, type: true, studyId: true, readAt: true },
  });
  if (!notification) return fail("Notification not found.", 404);

  if (!notification.readAt) {
    await prisma.notification.updateMany({
      where: { id, userId: auth.user.id, readAt: null },
      data: { readAt: new Date() },
    });
  }

  return NextResponse.json({
    ok: true,
    type: notification.type,
    studyId: notification.studyId,
  });
}