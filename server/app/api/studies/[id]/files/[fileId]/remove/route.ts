import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { getStorage } from "@/storage";
import { removeFromViewerIfUnused } from "@/viewer/import";

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const { id, fileId } = await params;
  if (!isUuid(id) || !isUuid(fileId)) return fail("File not found.", 404);

  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    const study = await tx.study.findFirst({
      where: { id, patient: { facilityId } },
      select: { id: true, status: true },
    });
    if (!study) return { kind: "not_found" } as const;
    if (study.status !== "DRAFT" && study.status !== "RETURNED") {
      return { kind: "locked" } as const;
    }

    const file = await tx.studyFile.findFirst({
      where: { id: fileId, studyId: study.id },
      select: { id: true, storageKey: true, orthancInstanceId: true },
    });
    if (!file) return { kind: "not_found" } as const;

    await tx.studyFile.delete({ where: { id: file.id } });
    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "DELETE",
        entityType: "StudyFile",
        entityId: file.id,
        metadata: { studyId: study.id },
        ipAddress,
        userAgent,
      },
    });

    return {
      kind: "ok",
      storageKey: file.storageKey,
      orthancInstanceId: file.orthancInstanceId,
    } as const;
  });

  if (outcome.kind === "not_found") return fail("File not found.", 404);
  if (outcome.kind === "locked") {
    return fail("Files cannot be removed after the study has been submitted.", 409);
  }

  // After the database commit; a failure here leaves an orphan object, never a dangling row.
  await getStorage().delete(outcome.storageKey).catch(() => undefined);
  if (outcome.orthancInstanceId) await removeFromViewerIfUnused(outcome.orthancInstanceId);
  return NextResponse.json({ ok: true });
}