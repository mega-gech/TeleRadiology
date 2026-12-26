import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { appBaseUrl, getSmtpSettings } from "@/email/config";

export async function GET() {
  const auth = await requireApiRole("ADMIN");
  if (!auth.ok) return auth.response;

  const [grouped, recent] = await prisma.$transaction([
prisma.emailOutbox.groupBy({
  by: ["status"],
  orderBy: { status: "asc" },
  _count: { _all: true },
}),
    prisma.emailOutbox.findMany({
      where: { status: { in: ["FAILED", "PENDING", "SENDING"] } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        toEmail: true,
        subject: true,
        status: true,
        attempts: true,
        nextAttemptAt: true,
        lastError: true,
        createdAt: true,
      },
    }),
  ]);

  const counts: Record<string, number> = { PENDING: 0, SENDING: 0, SENT: 0, FAILED: 0 };
for (const row of grouped) {
  const count = row._count;

  if (count && typeof count === "object" && "_all" in count) {
    counts[row.status] = count._all ?? 0;
  }
}  const settings = getSmtpSettings();
  return NextResponse.json({
    configured: settings !== null,
    host: settings?.host ?? null,
    appUrlSet: appBaseUrl() !== null,
    counts,
    recent,
  });
}