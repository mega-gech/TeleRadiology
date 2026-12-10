import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import { ArchiveButton } from "./archive-button";

export const instant = false;

type Patient = {
  id: string;
  medicalRecordNumber: string;
  fullName: string;
  dateOfBirth: string;
  sex: "MALE" | "FEMALE" | "OTHER" | "UNKNOWN";
  phone: string | null;
  archivedAt: string | null;
  createdAt: string;
};

type ListResponse = {
  patients: Patient[];
  total: number;
  page: number;
  pageSize: number;
};

const SEX_LABELS = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  UNKNOWN: "Unknown",
} as const;

function listHref(options: { q: string; archived: boolean; page: number }) {
  const params = new URLSearchParams();
  if (options.q) params.set("q", options.q);
  if (options.archived) params.set("archived", "true");
  if (options.page > 1) params.set("page", String(options.page));
  const query = params.toString();
  return query ? `/facility/patients?${query}` : "/facility/patients";
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; archived?: string; created?: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") redirect("/dashboard");

  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const archived = sp.archived === "true";
  const requestedPage = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const apiParams = new URLSearchParams();
  if (q) apiParams.set("q", q);
  if (archived) apiParams.set("archived", "true");
  apiParams.set("page", String(requestedPage));

  const { status, data } = await getBackend<ListResponse>(
    `/api/patients?${apiParams.toString()}`,
  );
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (!data) throw new Error(`Could not load patients (status ${status})`);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Patients</h1>
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="text-sm font-medium text-sky-700 underline">
              Back to dashboard
            </Link>
            <Link
              href="/facility/patients/new"
              className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
            >
              Register patient
            </Link>
          </div>
        </div>

        {sp.created === "1" && (
          <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
            Patient registered.
          </p>
        )}

        <section className="space-y-4 rounded-lg bg-white p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2 text-sm">
              <Link
                href={listHref({ q, archived: false, page: 1 })}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  !archived ? "bg-sky-100 text-sky-800" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Active
              </Link>
              <Link
                href={listHref({ q, archived: true, page: 1 })}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  archived ? "bg-sky-100 text-sky-800" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Archived
              </Link>
            </div>

            <form action="/facility/patients" method="get" className="flex gap-2">
              {archived && <input type="hidden" name="archived" value="true" />}
              <input
                name="q"
                defaultValue={q}
                placeholder="Search name or record number"
                className="w-64 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
              />
              <button
                type="submit"
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Search
              </button>
            </form>
          </div>

          {data.patients.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              {q
                ? "No patients match your search."
                : archived
                  ? "No archived patients."
                  : "No patients yet. Use “Register patient” to add the first one."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Record no.</th>
                    <th className="py-2 pr-4 font-medium">Name</th>
                    <th className="py-2 pr-4 font-medium">Date of birth</th>
                    <th className="py-2 pr-4 font-medium">Sex</th>
                    <th className="py-2 pr-4 font-medium">Phone</th>
                    <th className="py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.patients.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-4 font-medium">{p.medicalRecordNumber}</td>
                      <td className="py-3 pr-4">{p.fullName}</td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {p.dateOfBirth.slice(0, 10)}
                      </td>
                      <td className="py-3 pr-4">{SEX_LABELS[p.sex]}</td>
                      <td className="py-3 pr-4">{p.phone ?? "—"}</td>
                        <td className="py-3">
                        <div className="flex items-start gap-2">
                          {!archived && (
                            <Link
                              href={`/facility/studies/new?patientId=${p.id}`}
                              className="rounded-md bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800"
                            >
                              New study
                            </Link>
                          )}
                          <ArchiveButton
                            patientId={p.id}
                            action={archived ? "restore" : "archive"}
                            patientName={p.fullName}
                          />
                        </div>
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
                Page {data.page} of {totalPages} · {data.total} patients
              </span>
              <div className="flex gap-2">
                {data.page > 1 && (
                  <Link
                    href={listHref({ q, archived, page: data.page - 1 })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Previous
                  </Link>
                )}
                {data.page < totalPages && (
                  <Link
                    href={listHref({ q, archived, page: data.page + 1 })}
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