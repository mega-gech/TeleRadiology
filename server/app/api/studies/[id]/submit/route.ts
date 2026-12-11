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

  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    const study = await tx.study.findFirst({
      where: { id, patient: { facilityId } },
      select: { id: true, studyNumber: true, status: true },
    });
    if (!study) return { kind: "not_found" } as const;
    if (study.status !== "DRAFT" && study.status !== "RETURNED") {
      return { kind: "conflict" } as const;
    }
    const resubmitted = study.status === "RETURNED";

    // A study of PDFs alone gives the radiologist nothing to read.
    const readable = await tx.studyFile.count({
      where: { studyId: study.id, kind: { not: "DOCUMENT" } },
    });
    if (readable === 0) return { kind: "no_images" } as const;

    const changed = await tx.study.updateMany({
      where: { id: study.id, status: { in: ["DRAFT", "RETURNED"] } },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (changed.count === 0) return { kind: "conflict" } as const;

    const radiologists = await tx.user.findMany({
      where: { role: "RADIOLOGIST", isActive: true },
      select: { id: true },
    });
    if (radiologists.length > 0) {
      await tx.notification.createMany({
        data: radiologists.map((radiologist) => ({
          userId: radiologist.id,
          type: "STUDY_SUBMITTED" as const,
          title: resubmitted ? "Study resubmitted" : "New study to review",
          // Study number and facility only. No patient data in notifications.
          message: `Study #${study.studyNumber} from ${auth.user.facility?.name ?? "a facility"} ${resubmitted ? "was resubmitted and is" : "is"} ready for review.`,
          studyId: study.id,
          facilityId,
        })),
      });
    }

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "SUBMIT",
        entityType: "Study",
        entityId: study.id,
        ipAddress,
        userAgent,
      },
    });

    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Study not found.", 404);
  if (outcome.kind === "conflict") {
    return fail("This study was already submitted or changed. Refresh and try again.", 409);
  }
  if (outcome.kind === "no_images") {
    return fail("Upload at least one DICOM or image file before submitting.", 422);
  }
  return NextResponse.json({ ok: true });
}