import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";

const querySchema = z.object({
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]).optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiRole("ADMIN");
  if (!auth.ok) return auth.response;

  const parsed = querySchema.safeParse({
    status: new URL(request.url).searchParams.get("status") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status filter." }, { status: 400 });
  }

  const facilities = await prisma.facility.findMany({
    where: parsed.data.status ? { status: parsed.data.status } : undefined,
    orderBy: { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      name: true,
      type: true,
      status: true,
      licenseNumber: true,
      phone: true,
      city: true,
      region: true,
      createdAt: true,
      users: {
        where: { role: "FACILITY_STAFF" },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true, fullName: true, email: true, emailVerifiedAt: true },
      },
    },
  });

  return NextResponse.json({ facilities });
}