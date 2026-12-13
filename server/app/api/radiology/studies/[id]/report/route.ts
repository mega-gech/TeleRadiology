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
      status: true,
      modality: true,
      bodyPart: true,
      clinicalIndication: true,
      patient: {
        select: { fullName: true, medicalRecordNumber: true, dateOfBirth: true, sex: true },
      },
      report: {
        select: {
          id: true,
          status: true,
          technique: true,
          findings: true,
          impression: true,
          recommendations: true,
          updatedAt: true,
          finalizedAt: true,
          pdfStorageKey: true,
          revisions: {
            orderBy: { revisionNumber: "desc" },
            select: { revisionNumber: true, createdAt: true, changeNote: true },
          },
        },
      },
    },
  });
  if (!study) return fail("Study not found.", 404);

  const { report, ...studyData } = study;

  if (report) {
    const { ipAddress, userAgent } = await getRequestMeta();
    await prisma.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "VIEW",
        entityType: "Report",
        entityId: report.id,
        ipAddress,
        userAgent,
      },
    });
  }

  return NextResponse.json({
    study: studyData,
    report: report
      ? {
          id: report.id,
          status: report.status,
          technique: report.technique,
          findings: report.findings,
          impression: report.impression,
          recommendations: report.recommendations,
          updatedAt: report.updatedAt,
          finalizedAt: report.finalizedAt,
          hasPdf: report.pdfStorageKey !== null,
          revisions: report.revisions,
        }
      : null,
  });
}