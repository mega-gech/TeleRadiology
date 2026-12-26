import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import {
  KIND_LABELS,
  MODALITY_LABELS,
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
  formatBytes,
  formatDateTime,
  type FileKind,
  type Modality,
  type Priority,
  type StudyStatus,
} from "@/lib/study-labels";
import { ReturnStudyForm } from "./return-study-form";
import { PrepareViewerButton } from "./prepare-viewer-button";

export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LISTED_FILES = 200;
const MAX_PREVIEWS = 6;

const SEX_LABELS: Record<string, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  UNKNOWN: "Unknown",
};

type StudyDetail = {
  id: string;
  studyNumber: number;
  modality: Modality;
  bodyPart: string;
  clinicalIndication: string;
  referringPhysician: string | null;
  priority: Priority;
  status: StudyStatus;
  submittedAt: string | null;
  returnReason: string | null;
  returnedAt: string | null;
  report: { id: string; status: "DRAFT" | "FINALIZED" } | null;
  viewer: { studyUids: string[]; pendingFiles: number };
  patient: {
    fullName: string;
    medicalRecordNumber: string;
    dateOfBirth: string;
    sex: string;
    facility: { name: string; phone: string; city: string };
  };
  files: {
    id: string;
    kind: FileKind;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
  }[];
};

export default async function RadiologistStudyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "RADIOLOGIST") redirect("/dashboard");

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { status, data } = await getBackend<{ study: StudyDetail }>(
    `/api/radiology/studies/${id}`,
  );
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (status === 404 || !data) notFound();

  const study = data.study;
  const isOpen = study.status === "SUBMITTED" || study.status === "IN_REVIEW";
  const fileUrl = (fileId: string) => `/api/radiology/studies/${study.id}/files/${fileId}`;

  const counts = { DICOM: 0, IMAGE: 0, DOCUMENT: 0 };
  for (const file of study.files) counts[file.kind] += 1;
  const totalBytes = study.files.reduce((sum, file) => sum + file.sizeBytes, 0);
  const previews = study.files.filter((file) => file.kind === "IMAGE").slice(0, MAX_PREVIEWS);
  const listed = study.files.slice(0, MAX_LISTED_FILES);

  const viewerBase = process.env.VIEWER_PUBLIC_URL?.replace(/\/+$/, "");
  const viewerUrl =
    viewerBase && study.status !== "RETURNED" && study.viewer.studyUids.length > 0
      ? `${viewerBase}/viewer?StudyInstanceUIDs=${study.viewer.studyUids
          .map(encodeURIComponent)
          .join(",")}`
      : null;

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Study #{study.studyNumber}</h1>
          <Link href="/radiologist/worklist" className="text-sm font-medium text-sky-700 underline">
            Back to worklist
          </Link>
        </div>

        <section className="space-y-3 rounded-lg bg-white p-6 shadow">
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[study.status]}`}
            >
              {STATUS_LABELS[study.status]}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_STYLES[study.priority]}`}
            >
              {PRIORITY_LABELS[study.priority]}
            </span>
            <span className="text-sm text-slate-600">
              Submitted {formatDateTime(study.submittedAt)}
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Patient</dt>
              <dd className="font-medium">{study.patient.fullName}</dd>
              <dd className="text-slate-600">
                Record no. {study.patient.medicalRecordNumber} · Born{" "}
                {study.patient.dateOfBirth.slice(0, 10)} ·{" "}
                {SEX_LABELS[study.patient.sex] ?? study.patient.sex}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Facility</dt>
              <dd className="font-medium">{study.patient.facility.name}</dd>
              <dd className="text-slate-600">
                {study.patient.facility.city} · {study.patient.facility.phone}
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
            <h2 className="text-lg font-semibold text-orange-900">Returned to the facility</h2>
            <p className="whitespace-pre-wrap text-sm text-orange-900">
              {study.returnReason ?? "No reason was recorded."}
            </p>
            <p className="text-xs text-orange-800">
              Returned {formatDateTime(study.returnedAt)}. It comes back to the worklist if the
              facility resubmits it.
            </p>
          </section>
        )}

          {viewerBase && counts.DICOM > 0 && study.status !== "RETURNED" && (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow">
            <h2 className="text-lg font-semibold">Image viewer</h2>
            {viewerUrl && (
              <a
                href={viewerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
              >
                Open in viewer
              </a>
            )}
            {!viewerBase && (
              <p className="text-sm text-amber-700">
                The viewer address is not configured (VIEWER_PUBLIC_URL).
              </p>
            )}
            {study.viewer.pendingFiles > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-amber-700">
                  {study.viewer.pendingFiles} DICOM file(s) are not ready for the viewer yet.
                </p>
                <PrepareViewerButton studyId={study.id} />
              </div>
            )}
          </section>
        )}

        {previews.length > 0 && (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow">
            <h2 className="text-lg font-semibold">Image preview</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {previews.map((file) => (
                <a
                  key={file.id}
                  href={fileUrl(file.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block overflow-hidden rounded-md border border-slate-200"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl(file.id)}
                    alt={file.originalFileName}
                    loading="lazy"
                    className="h-48 w-full bg-slate-100 object-contain"
                  />
                </a>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-4 rounded-lg bg-white p-6 shadow">
          <h2 className="text-lg font-semibold">Files</h2>
          <p className="text-sm text-slate-600">
            {counts.DICOM} DICOM · {counts.IMAGE} image(s) · {counts.DOCUMENT} document(s) ·{" "}
            {formatBytes(totalBytes)} in total
          </p>
          {counts.DICOM > 0 && (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              DICOM files can be downloaded now. Viewing them in the browser needs the image
              viewer, which is a later step.
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">File</th>
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 pr-4 font-medium">Size</th>
                  <th className="py-2 font-medium">Open</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((file) => (
                  <tr key={file.id} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-4 break-all">{file.originalFileName}</td>
                    <td className="py-2 pr-4">{KIND_LABELS[file.kind]}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{formatBytes(file.sizeBytes)}</td>
                    <td className="py-2 whitespace-nowrap">
                      {file.kind === "IMAGE" && (
                        <a
                          href={fileUrl(file.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mr-3 text-sky-700 underline"
                        >
                          View
                        </a>
                      )}
                      <a href={`${fileUrl(file.id)}?download=1`} className="text-sky-700 underline">
                        Download
                      </a>
                    </td>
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
        </section>

         {(isOpen || study.report) && (
          <section className="space-y-3 rounded-lg bg-white p-6 shadow">
            <h2 className="text-lg font-semibold">Report</h2>
            <Link
              href={`/radiologist/studies/${study.id}/report`}
              className="inline-block rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
            >
              {!study.report
                ? "Write report"
                : study.report.status === "DRAFT"
                  ? "Continue report"
                  : "View report"}
            </Link>
          </section>
        )}

        {isOpen && (
          <section className="space-y-4 rounded-lg bg-white p-6 shadow">
            <h2 className="text-lg font-semibold">Return to facility</h2>
            <p className="text-sm text-slate-600">
              Use this when the study cannot be reported: wrong patient, damaged files, or the
              wrong body part. The facility is notified, sees your reason, and can fix the files
              and resubmit.
            </p>
            <ReturnStudyForm studyId={study.id} studyNumber={study.studyNumber} />
            <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
              Use “Write report” above to report on this study instead.    </p>
          </section>
        )}
      </div>
    </main>
  );
}