import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  const study = await prisma.study.findFirst({
    where: { id, patient: { facilityId } },
    select: {
      id: true,
      studyNumber: true,
      modality: true,
      bodyPart: true,
      clinicalIndication: true,
      referringPhysician: true,
      priority: true,
      status: true,
      createdAt: true,
      submittedAt: true,
      returnReason: true,
      returnedAt: true,
      patient: {
        select: {
          id: true,
          fullName: true,
          medicalRecordNumber: true,
          dateOfBirth: true,
          sex: true,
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
          createdAt: true,
        },
      },
      report: {
        select: {
          finalizedAt: true,
          pdfStorageKey: true,
          revisions: {
            orderBy: { revisionNumber: "desc" },
            take: 1,
            select: { revisionNumber: true },
          },
        },
      },
    },
  });
  if (!study) return fail("Study not found.", 404);

  const { report, ...rest } = study;

  return NextResponse.json({
    study: {
      ...rest,
      files: study.files.map((file) => ({ ...file, sizeBytes: Number(file.sizeBytes) })),
      // Only a signed report with a PDF is visible to the facility.
      report: report?.pdfStorageKey
        ? {
            finalizedAt: report.finalizedAt,
            version: report.revisions[0]?.revisionNumber ?? 1,
          }
        : null,
    },
  });
}