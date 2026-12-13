import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    const study = await tx.study.findFirst({
      where: { id, status: { in: ["SUBMITTED", "IN_REVIEW"] } },
      select: { id: true, status: true },
    });
    if (!study) {
      const other = await tx.study.findFirst({
        where: { id, status: { not: "DRAFT" } },
        select: { id: true },
      });
      return other ? ({ kind: "conflict" } as const) : ({ kind: "not_found" } as const);
    }

    if (study.status === "SUBMITTED") {
      const moved = await tx.study.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "IN_REVIEW" },
      });
      if (moved.count === 0) return { kind: "conflict" } as const;
    }

    const existing = await tx.report.findUnique({
      where: { studyId: id },
      select: { id: true },
    });
    if (existing) return { kind: "ok" } as const;

    const created = await tx.report.create({
      data: { studyId: id, authorId: auth.user.id },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "CREATE",
        entityType: "Report",
        entityId: created.id,
        metadata: { studyId: id },
        ipAddress,
        userAgent,
      },
    });
    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Study not found.", 404);
  if (outcome.kind === "conflict") {
    return fail("This study cannot be reported in its current state. Refresh and try again.", 409);
  }
  return NextResponse.json({ ok: true });
}