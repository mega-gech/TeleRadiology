import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import {
  MODALITY_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  formatDateTime,
  type Modality,
  type StudyStatus,
} from "@/lib/study-labels";
import { AmendReportButton, CancelAmendmentButton, StartReportButton } from "./report-controls";
import { ReportEditor } from "./report-editor";

export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ReportData = {
  study: {
    id: string;
    studyNumber: number;
    status: StudyStatus;
    modality: Modality;
    bodyPart: string;
    clinicalIndication: string;
    patient: { fullName: string; medicalRecordNumber: string; dateOfBirth: string; sex: string };
  };
  report: null | {
    id: string;
    status: "DRAFT" | "FINALIZED";
    technique: string | null;
    findings: string;
    impression: string;
    recommendations: string | null;
    updatedAt: string;
    finalizedAt: string | null;
    hasPdf: boolean;
    revisions: { revisionNumber: number; createdAt: string; changeNote: string | null }[];
  };
};

function ReadOnlyReport({
  technique,
  findings,
  impression,
  recommendations,
}: {
  technique: string | null;
  findings: string;
  impression: string;
  recommendations: string | null;
}) {
  const blocks: [string, string | null][] = [
    ["Technique", technique],
    ["Findings", findings],
    ["Impression", impression],
    ["Recommendations", recommendations],
  ];
  return (
    <div className="space-y-4">
      {blocks
        .filter(([, text]) => text && text.trim() !== "")
        .map(([title, text]) => (
          <div key={title}>
            <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm">{text}</p>
          </div>
        ))}
    </div>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (user.role !== "RADIOLOGIST") redirect("/dashboard");

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { status, data } = await getBackend<ReportData>(`/api/radiology/studies/${id}/report`);
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (status === 404 || !data) notFound();

  const { study, report } = data;
  const editable = study.status === "IN_REVIEW" || study.status === "REPORTED";
  const canStart = !report && (study.status === "SUBMITTED" || study.status === "IN_REVIEW");
  const amending = report?.status === "DRAFT" && report.revisions.length > 0;
  const pdfUrl = `/api/radiology/studies/${study.id}/report/pdf`;

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Report · Study #{study.studyNumber}</h1>
          <div className="flex items-center gap-4 text-sm font-medium">
            <Link href={`/radiologist/studies/${study.id}`} className="text-sky-700 underline">
              Study and images
            </Link>
            <Link href="/radiologist/worklist" className="text-sky-700 underline">
              Worklist
            </Link>
          </div>
        </div>

        <section className="space-y-2 rounded-lg bg-white p-6 shadow">
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[study.status]}`}
            >
              {STATUS_LABELS[study.status]}
            </span>
            <span className="text-sm text-slate-600">
              {MODALITY_LABELS[study.modality]} · {study.bodyPart}
            </span>
          </div>
          <p className="text-sm">
            <span className="font-medium">{study.patient.fullName}</span> · Record no.{" "}
            {study.patient.medicalRecordNumber} · Born {study.patient.dateOfBirth.slice(0, 10)}
          </p>
          <div>
            <p className="text-xs text-slate-500">Clinical indication</p>
            <p className="whitespace-pre-wrap text-sm">{study.clinicalIndication}</p>
          </div>
        </section>

        {!report && (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow">
            {canStart ? (
              <>
                <p className="text-sm text-slate-600">
                  Starting the report moves the study to “In review” and creates a draft that is
                  saved automatically as you type.
                </p>
                <StartReportButton studyId={study.id} />
              </>
            ) : (
              <p className="text-sm text-slate-600">This study has no report.</p>
            )}
          </section>
        )}

        {report?.status === "DRAFT" && !editable && (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow">
            <p className="rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-900">
              This study was returned to the facility, so the draft is read-only until it is
              resubmitted.
            </p>
            <ReadOnlyReport {...report} />
          </section>
        )}

        {report?.status === "DRAFT" && editable && (
          <section className="space-y-4 rounded-lg bg-white p-6 shadow">
            {amending && (
              <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4">
                <p className="text-sm text-amber-900">
                  You are amending a signed report (last signed version{" "}
                  {report.revisions[0]?.revisionNumber}). The facility keeps seeing that version
                  until you sign this amendment.
                </p>
                <CancelAmendmentButton studyId={study.id} />
              </div>
            )}
            <ReportEditor
              studyId={study.id}
              studyNumber={study.studyNumber}
              initial={{
                technique: report.technique ?? "",
                findings: report.findings,
                impression: report.impression,
                recommendations: report.recommendations ?? "",
              }}
              initialUpdatedAt={report.updatedAt}
              isAmendment={amending}
            />
          </section>
        )}

        {report?.status === "FINALIZED" && (
          <>
            <section className="space-y-4 rounded-lg bg-white p-6 shadow">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-green-800">
                  Signed {formatDateTime(report.finalizedAt)}
                  {report.revisions.length > 1 ? ` · version ${report.revisions[0].revisionNumber}` : ""}
                </p>
                <div className="flex items-center gap-3">
                  {report.hasPdf && (
                    <a
                      href={pdfUrl}
                      className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
                    >
                      Download PDF
                    </a>
                  )}
                  {study.status === "REPORTED" && <AmendReportButton studyId={study.id} />}
                </div>
              </div>
              <ReadOnlyReport {...report} />
            </section>

            <section className="space-y-2 rounded-lg bg-white p-6 shadow">
              <h2 className="text-lg font-semibold">Version history</h2>
              <ul className="space-y-2 text-sm">
                {report.revisions.map((revision) => (
                  <li key={revision.revisionNumber} className="border-b border-slate-100 pb-2">
                    <span className="font-medium">Version {revision.revisionNumber}</span> ·{" "}
                    {formatDateTime(revision.createdAt)}
                    {revision.changeNote && (
                      <p className="mt-1 whitespace-pre-wrap text-slate-600">
                        Amendment reason: {revision.changeNote}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </main>
  );
}