import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { returnStudySchema } from "@/radiology/validation";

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const parsed = returnStudySchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid request.", 400);
  }
  const { reason } = parsed.data;

  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    const study = await tx.study.findFirst({
      where: { id, status: { in: ["SUBMITTED", "IN_REVIEW"] } },
      select: { id: true, studyNumber: true, patient: { select: { facilityId: true } } },
    });

    if (!study) {
      // Drafts do not exist for the radiologist; any other status means someone already acted.
      const other = await tx.study.findFirst({
        where: { id, status: { not: "DRAFT" } },
        select: { id: true },
      });
      return other ? ({ kind: "conflict" } as const) : ({ kind: "not_found" } as const);
    }

    // Guarded update, as in facility approval: only succeeds from an open status.
    const changed = await tx.study.updateMany({
      where: { id: study.id, status: { in: ["SUBMITTED", "IN_REVIEW"] } },
      data: { status: "RETURNED", returnReason: reason, returnedAt: new Date() },
    });
    if (changed.count === 0) return { kind: "conflict" } as const;

    const staff = await tx.user.findMany({
      where: { facilityId: study.patient.facilityId, role: "FACILITY_STAFF", isActive: true },
      select: { id: true },
    });
    if (staff.length > 0) {
      await tx.notification.createMany({
        data: staff.map((member) => ({
          userId: member.id,
          type: "STUDY_RETURNED" as const,
          title: "Study returned",
          // The reason lives on the study page; notifications carry no free text.
          message: `Study #${study.studyNumber} was returned by the radiologist. Open the study to see why.`,
          studyId: study.id,
          facilityId: study.patient.facilityId,
        })),
      });
    }

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "UPDATE",
        entityType: "Study",
        entityId: study.id,
        metadata: { action: "return" },
        ipAddress,
        userAgent,
      },
    });

    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Study not found.", 404);
  if (outcome.kind === "conflict") {
    return fail("This study was already updated. Refresh and try again.", 409);
  }
  return NextResponse.json({ ok: true });
}