import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import {
  MODALITY_LABELS,
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
  formatDateTime,
  type Modality,
  type Priority,
  type StudyStatus,
} from "@/lib/study-labels";

export const instant = false;

type Row = {
  id: string;
  studyNumber: number;
  modality: Modality;
  bodyPart: string;
  priority: Priority;
  status: StudyStatus;
  submittedAt: string | null;
  patient: { fullName: string; medicalRecordNumber: string; facility: { name: string } };
  _count: { files: number };
};

type ListResponse = { studies: Row[]; total: number; page: number; pageSize: number };

const TABS = [
  { label: "Open", status: "" },
  { label: "Reported", status: "REPORTED" },
  { label: "Returned", status: "RETURNED" },
] as const;

function listHref(options: { q: string; status: string; page: number }) {
  const params = new URLSearchParams();
  if (options.q) params.set("q", options.q);
  if (options.status) params.set("status", options.status);
  if (options.page > 1) params.set("page", String(options.page));
  const query = params.toString();
  return query ? `/radiologist/worklist?${query}` : "/radiologist/worklist";
}

export default async function WorklistPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; status?: string; returned?: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "RADIOLOGIST") redirect("/dashboard");

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const status = TABS.some((tab) => tab.status === sp.status) ? (sp.status ?? "") : "";
  const requestedPage = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const apiParams = new URLSearchParams();
  if (q) apiParams.set("q", q);
  if (status) apiParams.set("status", status);
  apiParams.set("page", String(requestedPage));

  const { status: httpStatus, data } = await getBackend<ListResponse>(
    `/api/radiology/studies?${apiParams.toString()}`,
  );
  if (httpStatus === 401) redirect("/login");
  if (httpStatus === 403) redirect("/dashboard");
  if (!data) throw new Error(`Could not load the worklist (status ${httpStatus})`);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Worklist</h1>
          <Link href="/dashboard" className="text-sm font-medium text-sky-700 underline">
            Back to dashboard
          </Link>
        </div>

        {sp.returned === "1" && (
          <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
            Study returned to the facility.
          </p>
        )}

        <section className="space-y-4 rounded-lg bg-white p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2 text-sm">
              {TABS.map((tab) => (
                <Link
                  key={tab.label}
                  href={listHref({ q, status: tab.status, page: 1 })}
                  className={`rounded-md px-3 py-1.5 font-medium ${
                    status === tab.status
                      ? "bg-sky-100 text-sky-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </div>

            <form action="/radiologist/worklist" method="get" className="flex gap-2">
              {status && <input type="hidden" name="status" value={status} />}
              <input
                name="q"
                defaultValue={q}
                placeholder="Search patient, record no., facility or study #"
                className="w-80 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
              />
              <button
                type="submit"
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Search
              </button>
            </form>
          </div>

          {data.studies.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              {q ? "No studies match your search." : "Nothing here right now."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Priority</th>
                    <th className="py-2 pr-4 font-medium">Study</th>
                    <th className="py-2 pr-4 font-medium">Facility</th>
                    <th className="py-2 pr-4 font-medium">Patient</th>
                    <th className="py-2 pr-4 font-medium">Examination</th>
                    <th className="py-2 pr-4 font-medium">Files</th>
                    <th className="py-2 pr-4 font-medium">Submitted</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.studies.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_STYLES[s.priority]}`}
                        >
                          {PRIORITY_LABELS[s.priority]}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-medium">
                        <Link href={`/radiologist/studies/${s.id}`} className="text-sky-700 underline">
                          #{s.studyNumber}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">{s.patient.facility.name}</td>
                      <td className="py-3 pr-4">
                        <div>{s.patient.fullName}</div>
                        <div className="text-slate-500">{s.patient.medicalRecordNumber}</div>
                      </td>
                      <td className="py-3 pr-4">
                        {MODALITY_LABELS[s.modality]} · {s.bodyPart}
                      </td>
                      <td className="py-3 pr-4">{s._count.files}</td>
                      <td className="py-3 pr-4 whitespace-nowrap">{formatDateTime(s.submittedAt)}</td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[s.status]}`}
                        >
                          {STATUS_LABELS[s.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-slate-500">
                Page {data.page} of {totalPages} · {data.total} studies
              </span>
              <div className="flex gap-2">
                {data.page > 1 && (
                  <Link
                    href={listHref({ q, status, page: data.page - 1 })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Previous
                  </Link>
                )}
                {data.page < totalPages && (
                  <Link
                    href={listHref({ q, status, page: data.page + 1 })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}