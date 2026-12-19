import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";

const PAGE_SIZE = 20;

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  unread: z.enum(["true", "false"]).default("false"),
});

export async function GET(request: Request) {
  const auth = await requireApiRole("ADMIN", "RADIOLOGIST", "FACILITY_STAFF");
  if (!auth.ok) return auth.response;

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    page: params.get("page") ?? undefined,
    unread: params.get("unread") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const { page, unread } = parsed.data;

  // userId always comes from the session, never from the request.
  const where = {
    userId: auth.user.id,
    ...(unread === "true" ? { readAt: null } : {}),
  };

  const [total, unreadCount, notifications] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: auth.user.id, readAt: null } }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        studyId: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({ notifications, total, unreadCount, page, pageSize: PAGE_SIZE });
}