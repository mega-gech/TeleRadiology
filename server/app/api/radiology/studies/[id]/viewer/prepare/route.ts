import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { importStoredFile } from "@/viewer/import";
import { ViewerUnavailableError } from "@/viewer/orthanc";

const BATCH = 100;
const VIEWABLE = ["SUBMITTED", "IN_REVIEW", "REPORTED"] as const;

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

  const study = await prisma.study.findFirst({
    where: { id, status: { in: [...VIEWABLE] } },
    select: { id: true },
  });
  if (!study) return fail("Study not found.", 404);

  const pendingWhere = {
    studyId: id,
    kind: "DICOM" as const,
    uploadedAt: { not: null },
    orthancInstanceId: null,
  };
  const pending = await prisma.studyFile.findMany({
    where: pendingWhere,
    orderBy: { createdAt: "asc" },
    take: BATCH,
    select: { id: true, storageKey: true },
  });

  let imported = 0;
  let failed = 0;
  let unavailable = false;

  for (const file of pending) {
    try {
      const result = await importStoredFile(file.storageKey);
      await prisma.studyFile.update({
        where: { id: file.id },
        data: { dicomStudyUid: result.studyUid, orthancInstanceId: result.instanceId },
      });
      imported += 1;
    } catch (error) {
      if (error instanceof ViewerUnavailableError) {
        unavailable = true;
        break;
      }
      // Not valid DICOM, or the stored file is missing. It stays pending and is counted.
      console.error("Could not prepare a file for the viewer:", error);
      failed += 1;
    }
  }

  const remaining = await prisma.studyFile.count({ where: pendingWhere });

  const { ipAddress, userAgent } = await getRequestMeta();
  await prisma.auditLog.create({
    data: {
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "Study",
      entityId: id,
      metadata: { action: "viewer_prepare", imported, failed },
      ipAddress,
      userAgent,
    },
  });

  return NextResponse.json({ ok: true, imported, failed, unavailable, remaining });
}