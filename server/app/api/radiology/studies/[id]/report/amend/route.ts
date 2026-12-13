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
    const report = await tx.report.findFirst({
      where: { studyId: id, status: "FINALIZED", study: { status: "REPORTED" } },
      select: { id: true },
    });
    if (!report) {
      const any = await tx.report.findFirst({ where: { studyId: id }, select: { id: true } });
      return any ? ({ kind: "conflict" } as const) : ({ kind: "not_found" } as const);
    }

    // The facility keeps downloading the last signed PDF until this is signed again.
    const changed = await tx.report.updateMany({
      where: { id: report.id, status: "FINALIZED" },
      data: { status: "DRAFT" },
    });
    if (changed.count === 0) return { kind: "conflict" } as const;

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "UPDATE",
        entityType: "Report",
        entityId: report.id,
        metadata: { action: "amend" },
        ipAddress,
        userAgent,
      },
    });
    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Report not found.", 404);
  if (outcome.kind === "conflict") {
    return fail("This report cannot be amended right now. Refresh and try again.", 409);
  }
  return NextResponse.json({ ok: true });
}