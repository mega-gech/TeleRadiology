import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";

export async function GET() {
  const auth = await requireApiRole("ADMIN", "RADIOLOGIST", "FACILITY_STAFF");
  if (!auth.ok) return auth.response;

  const unread = await prisma.notification.count({
    where: { userId: auth.user.id, readAt: null },
  });
  return NextResponse.json({ unread });
}