import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { getRequestMeta } from "@/auth/audit";

const VISIBLE_STATUSES: ("SUBMITTED" | "IN_REVIEW" | "REPORTED" | "RETURNED")[] = [
  "SUBMITTED",
  "IN_REVIEW",
  "REPORTED",
  "RETURNED",
];

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  const study = await prisma.study.findFirst({
    where: { id, status: { in: VISIBLE_STATUSES } },
    select: {
      id: true,
      studyNumber: true,
      modality: true,
      bodyPart: true,
      clinicalIndication: true,
      referringPhysician: true,
      priority: true,
      status: true,
      submittedAt: true,
      returnReason: true,
      returnedAt: true,
      report: { select: { id: true, status: true } },
      patient: {
        select: {
          fullName: true,
          medicalRecordNumber: true,
          dateOfBirth: true,
          sex: true,
          facility: { select: { name: true, phone: true, city: true } },
        },
      },
      files: {
        orderBy: [{ createdAt: "asc" }, { originalFileName: "asc" }],
        select: {
          id: true,
          kind: true,
          originalFileName: true,
          mimeType: true,
          sizeBytes: true,
          dicomStudyUid: true,
          orthancInstanceId: true,
        },
      },
    },
  });
  if (!study) return fail("Study not found.", 404);

  // Reading patient data is an access event. The row holds ids only, never personal data.
  const { ipAddress, userAgent } = await getRequestMeta();
  await prisma.auditLog.create({
    data: {
      userId: auth.user.id,
      action: "VIEW",
      entityType: "Study",
      entityId: study.id,
      ipAddress,
      userAgent,
    },
  });

  const dicom = study.files.filter((file) => file.kind === "DICOM");
  const studyUids = [
    ...new Set(
      dicom.map((file) => file.dicomStudyUid).filter((uid): uid is string => uid !== null),
    ),
  ];
  const pendingFiles = dicom.filter((file) => file.orthancInstanceId === null).length;

  return NextResponse.json({
    study: {
      ...study,
      files: study.files.map((file) => ({
        id: file.id,
        kind: file.kind,
        originalFileName: file.originalFileName,
        mimeType: file.mimeType,
        sizeBytes: Number(file.sizeBytes),
      })),
      viewer: { studyUids, pendingFiles },
    },
  });
}