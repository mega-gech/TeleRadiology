import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { getStorage } from "@/storage";
import { reportPdfKey } from "@/storage/keys";
import { buildReportPdf, PdfFontsMissingError } from "@/reports/pdf";
import { finalizeReportSchema } from "@/reports/validation";

function fail(error: string, status: number, code?: string) {
  return NextResponse.json({ ok: false, error, ...(code ? { code } : {}) }, { status });
}

const STALE_MESSAGE =
  "This report was changed in another tab or window. Reload the page before signing.";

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
  const parsed = finalizeReportSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.", 400);
  const expected = new Date(parsed.data.expectedUpdatedAt);
  const changeNote = (parsed.data.changeNote ?? "").trim();

  const report = await prisma.report.findFirst({
    where: { studyId: id, study: { status: { in: ["IN_REVIEW", "REPORTED"] } } },
    select: {
      id: true,
      status: true,
      updatedAt: true,
      technique: true,
      findings: true,
      impression: true,
      recommendations: true,
      revisions: {
        orderBy: { revisionNumber: "desc" },
        take: 1,
        select: { revisionNumber: true },
      },
      study: {
        select: {
          id: true,
          studyNumber: true,
          modality: true,
          bodyPart: true,
          clinicalIndication: true,
          referringPhysician: true,
          submittedAt: true,
          patient: {
            select: {
              fullName: true,
              medicalRecordNumber: true,
              dateOfBirth: true,
              sex: true,
              facilityId: true,
              facility: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!report) return fail("Report not found.", 404);
  if (report.status !== "DRAFT") {
    return fail("This report is already signed. Reload the page.", 409, "LOCKED");
  }
  // The text being signed must be exactly what the radiologist last saw.
  if (report.updatedAt.getTime() !== expected.getTime()) {
    return fail(STALE_MESSAGE, 409, "STALE");
  }
  if (!report.findings.trim() || !report.impression.trim()) {
    return fail("Findings and impression are required before signing.", 422);
  }

  const version = (report.revisions[0]?.revisionNumber ?? 0) + 1;
  const isAmendment = version > 1;
  if (isAmendment && changeNote.length < 5) {
    return fail("Explain why the report is being amended (at least 5 characters).", 422);
  }

  const radiologist = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { fullName: true, licenseNumber: true },
  });
  if (!radiologist?.licenseNumber?.trim()) {
    return fail(
      "Your license number is not on file, so the report cannot be signed. Ask an administrator to add it.",
      422,
    );
  }

  const signedAt = new Date();
  const patient = report.study.patient;

  let pdf: Buffer;
  try {
    pdf = await buildReportPdf({
      studyNumber: report.study.studyNumber,
      version,
      amendmentNote: isAmendment ? changeNote : null,
      facilityName: patient.facility.name,
      patientName: patient.fullName,
      medicalRecordNumber: patient.medicalRecordNumber,
      dateOfBirth: patient.dateOfBirth,
      sex: patient.sex,
      modality: report.study.modality,
      bodyPart: report.study.bodyPart,
      referringPhysician: report.study.referringPhysician,
      clinicalIndication: report.study.clinicalIndication,
      receivedAt: report.study.submittedAt,
      technique: report.technique,
      findings: report.findings,
      impression: report.impression,
      recommendations: report.recommendations,
      radiologistName: radiologist.fullName,
      licenseNumber: radiologist.licenseNumber.trim(),
      signedAt,
    });
  } catch (error) {
    if (error instanceof PdfFontsMissingError) {
      console.error(error.message);
      return fail(
        "PDF generation is not set up on the server (fonts missing). The report was not signed. Contact the administrator.",
        424,
      );
    }
    throw error;
  }

  // Store the PDF first. This version number is not committed anywhere yet,
  // so a leftover object from an earlier failed attempt is safe to replace.
  const storage = getStorage();
  const key = reportPdfKey(report.id, version);
  await storage.delete(key);
  await storage.put(key, pdf);

  const { ipAddress, userAgent } = await getRequestMeta();

  let outcome: { kind: "ok" } | { kind: "conflict" };
  try {
    outcome = await prisma.$transaction(async (tx) => {
      const changed = await tx.report.updateMany({
        where: { id: report.id, status: "DRAFT", updatedAt: report.updatedAt },
        data: { status: "FINALIZED", finalizedAt: signedAt, pdfStorageKey: key },
      });
      if (changed.count === 0) return { kind: "conflict" } as const;

      await tx.reportRevision.create({
        data: {
          reportId: report.id,
          revisionNumber: version,
          status: "FINALIZED",
          technique: report.technique,
          findings: report.findings,
          impression: report.impression,
          recommendations: report.recommendations,
          changeNote: isAmendment ? changeNote : null,
          createdById: auth.user.id,
        },
      });

      await tx.study.updateMany({
        where: { id: report.study.id, status: { in: ["IN_REVIEW", "REPORTED"] } },
        data: isAmendment
          ? { status: "REPORTED" }
          : { status: "REPORTED", completedAt: signedAt },
      });

      const staff = await tx.user.findMany({
        where: { facilityId: patient.facilityId, role: "FACILITY_STAFF", isActive: true },
        select: { id: true },
      });
      if (staff.length > 0) {
        await tx.notification.createMany({
          data: staff.map((member) => ({
            userId: member.id,
            type: isAmendment ? ("REPORT_AMENDED" as const) : ("REPORT_READY" as const),
            title: isAmendment ? "Report amended" : "Report ready",
            // Study number only. No patient data and no report text in notifications.
            message: isAmendment
              ? `The report for study #${report.study.studyNumber} was amended (version ${version}). Open the study to download the latest version.`
              : `The report for study #${report.study.studyNumber} is ready. Open the study to download it.`,
            studyId: report.study.id,
            facilityId: patient.facilityId,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          userId: auth.user.id,
          action: "FINALIZE",
          entityType: "Report",
          entityId: report.id,
          metadata: { studyId: report.study.id, version },
          ipAddress,
          userAgent,
        },
      });

      return { kind: "ok" } as const;
    });
  } catch (error) {
    await storage.delete(key).catch(() => undefined);
    throw error;
  }

  if (outcome.kind === "conflict") {
    await storage.delete(key).catch(() => undefined);
    return fail(STALE_MESSAGE, 409, "STALE");
  }
  return NextResponse.json({ ok: true, version });
}