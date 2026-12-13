import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { streamReportPdf } from "@/reports/serve";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 403 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ ok: false, error: "Report not found." }, { status: 404 });

  const study = await prisma.study.findFirst({
    where: {
      id,
      patient: { facilityId },
      status: "REPORTED",
      report: { pdfStorageKey: { not: null } },
    },
    select: { id: true, studyNumber: true, report: { select: { id: true, pdfStorageKey: true } } },
  });
  if (!study?.report?.pdfStorageKey) {
    return NextResponse.json({ ok: false, error: "Report not found." }, { status: 404 });
  }

  return streamReportPdf({
    userId: auth.user.id,
    reportId: study.report.id,
    studyId: study.id,
    studyNumber: study.studyNumber,
    storageKey: study.report.pdfStorageKey,
  });
}