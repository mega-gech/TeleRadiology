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
      where: { studyId: id, status: "DRAFT", study: { status: "REPORTED" } },
      select: {
        id: true,
        revisions: {
          orderBy: { revisionNumber: "desc" },
          take: 1,
          select: {
            technique: true,
            findings: true,
            impression: true,
            recommendations: true,
          },
        },
      },
    });
    if (!report) return { kind: "not_found" } as const;

    const signed = report.revisions[0];
    // A report that was never signed has nothing to go back to.
    if (!signed) return { kind: "never_signed" } as const;

    const changed = await tx.report.updateMany({
      where: { id: report.id, status: "DRAFT" },
      data: {
        status: "FINALIZED",
        technique: signed.technique,
        findings: signed.findings,
        impression: signed.impression,
        recommendations: signed.recommendations,
      },
    });
    if (changed.count === 0) return { kind: "conflict" } as const;

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "UPDATE",
        entityType: "Report",
        entityId: report.id,
        metadata: { action: "cancel_amendment" },
        ipAddress,
        userAgent,
      },
    });
    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("No amendment is in progress.", 404);
  if (outcome.kind === "never_signed") {
    return fail("This report has never been signed, so there is nothing to restore.", 409);
  }
  if (outcome.kind === "conflict") return fail("Refresh and try again.", 409);
  return NextResponse.json({ ok: true });
}