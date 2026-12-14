import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import {
  KIND_LABELS,
  MODALITY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  formatBytes,
  formatDateTime,
  type FileKind,
  type Modality,
  type Priority,
  type StudyStatus,
} from "@/lib/study-labels";
import { FileUploader } from "./file-uploader";
import { RemoveFileButton } from "./remove-file-button";
import { SubmitStudyButton } from "./submit-study-button";

export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LISTED_FILES = 100;

type StudyDetail = {
  id: string;
  studyNumber: number;
  modality: Modality;
  bodyPart: string;
  clinicalIndication: string;
  referringPhysician: string | null;
  priority: Priority;
  status: StudyStatus;
  createdAt: string;
  submittedAt: string | null;
  returnReason: string | null;
  returnedAt: string | null;
  report: { finalizedAt: string | null; version: number } | null;
  patient: {
    id: string;
    fullName: string;
    medicalRecordNumber: string;
    dateOfBirth: string;
    sex: string;
  };
  files: {
    id: string;
    kind: FileKind;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
  }[];
};

export default async function StudyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") redirect("/dashboard");

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { status, data } = await getBackend<{ study: StudyDetail }>(`/api/studies/${id}`);
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (status === 404 || !data) notFound();

  const study = data.study;
    // True while the hospital may still change files. The name is kept to limit edits.
  const isDraft = study.status === "DRAFT" || study.status === "RETURNED";
  const totalBytes = study.files.reduce((sum, file) => sum + file.sizeBytes, 0);
  const counts = { DICOM: 0, IMAGE: 0, DOCUMENT: 0 };
  for (const file of study.files) counts[file.kind] += 1;
  const canSubmit = counts.DICOM + counts.IMAGE > 0;
  const listed = study.files.slice(0, MAX_LISTED_FILES);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Study #{study.studyNumber}</h1>
          <Link href="/facility/studies" className="text-sm font-medium text-sky-700 underline">
            Back to studies
          </Link>
        </div>

        <section className="space-y-3 rounded-lg bg-white p-6 shadow">
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[study.status]}`}
            >
              {STATUS_LABELS[study.status]}
            </span>
            <span className="text-sm text-slate-600">
              {PRIORITY_LABELS[study.priority]} priority
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Patient</dt>
              <dd className="font-medium">{study.patient.fullName}</dd>
              <dd className="text-slate-600">
                Record no. {study.patient.medicalRecordNumber} · Born{" "}
                {study.patient.dateOfBirth.slice(0, 10)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Examination</dt>
              <dd className="font-medium">
                {MODALITY_LABELS[study.modality]} · {study.bodyPart}
              </dd>
              {study.referringPhysician && (
                <dd className="text-slate-600">Referred by {study.referringPhysician}</dd>
              )}
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Clinical indication</dt>
              <dd className="whitespace-pre-wrap">{study.clinicalIndication}</dd>
            </div>
          </dl>
        </section>

        {study.status === "RETURNED" && (
          <section className="space-y-2 rounded-lg border border-orange-300 bg-orange-50 p-6">
            <h2 className="text-lg font-semibold text-orange-900">Returned by the radiologist</h2>
            <p className="whitespace-pre-wrap text-sm text-orange-900">
              {study.returnReason ?? "No reason was given."}
            </p>
            <p className="text-xs text-orange-800">
              Fix the problem below (add or remove files), then resubmit.
            </p>
          </section>
        )}

        <section className="space-y-4 rounded-lg bg-white p-6 shadow">
          <h2 className="text-lg font-semibold">Files</h2>

          {isDraft && <FileUploader studyId={study.id} />}

          {study.files.length === 0 ? (
            <p className="text-sm text-slate-500">No files uploaded yet.</p>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                {counts.DICOM} DICOM · {counts.IMAGE} image(s) · {counts.DOCUMENT} document(s) ·{" "}
                {formatBytes(totalBytes)} in total
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">File</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Size</th>
                      {isDraft && <th className="py-2 font-medium">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {listed.map((file) => (
                      <tr key={file.id} className="border-b border-slate-100 align-top">
                        <td className="py-2 pr-4 break-all">{file.originalFileName}</td>
                        <td className="py-2 pr-4">{KIND_LABELS[file.kind]}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">
                          {formatBytes(file.sizeBytes)}
                        </td>
                        {isDraft && (
                          <td className="py-2">
                            <RemoveFileButton
                              studyId={study.id}
                              fileId={file.id}
                              fileName={file.originalFileName}
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {study.files.length > MAX_LISTED_FILES && (
                <p className="text-xs text-slate-500">
                  Showing the first {MAX_LISTED_FILES} of {study.files.length} files.
                </p>
              )}
            </>
          )}
        </section>
       
          {study.report && (
          <section className="space-y-3 rounded-lg border border-green-300 bg-green-50 p-6">
            <h2 className="text-lg font-semibold text-green-900">Radiology report</h2>
            <p className="text-sm text-green-900">
              {study.report.version > 1
                ? `Amended report (version ${study.report.version})`
                : "Report ready"}
              {" · signed "}
              {formatDateTime(study.report.finalizedAt)}
            </p>
            <a
              href={`/api/studies/${study.id}/report/pdf`}
              className="inline-block rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
            >
              Download report (PDF)
            </a>
          </section>
        )}

        <section className="rounded-lg bg-white p-6 shadow">
          {isDraft ? (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold">
                {study.status === "RETURNED" ? "Fix and resubmit" : "Submit"}
              </h2>
              {!canSubmit && (
                <p className="text-sm text-amber-700">
                  Upload at least one DICOM or image file before submitting. A PDF alone is not
                  enough for the radiologist to report on.
                </p>
              )}
              <SubmitStudyButton
                studyId={study.id}
                studyNumber={study.studyNumber}
                disabled={!canSubmit}
              />
            </div>
          ) : (
            <p className="text-sm text-slate-700">
              This study was submitted on {study.submittedAt?.slice(0, 10) ?? "—"}. Files can no
              longer be changed.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}