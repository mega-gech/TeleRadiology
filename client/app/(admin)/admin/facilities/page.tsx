import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import { FacilityActionButton } from "./facility-action-button";

export const instant = false;

type Facility = {
  id: string;
  name: string;
  type: "HOSPITAL" | "CLINIC" | "DIAGNOSTIC_CENTER";
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  licenseNumber: string | null;
  phone: string;
  city: string;
  region: string | null;
  createdAt: string;
  users: { id: string; fullName: string; email: string; emailVerifiedAt: string | null }[];
};

const TYPE_LABELS = {
  HOSPITAL: "Hospital",
  CLINIC: "Clinic",
  DIAGNOSTIC_CENTER: "Diagnostic center",
} as const;

const STATUS_STYLES = {
  PENDING: "bg-amber-100 text-amber-800",
  ACTIVE: "bg-green-100 text-green-800",
  SUSPENDED: "bg-red-100 text-red-800",
} as const;

function FacilityTable({ rows, empty }: { rows: Facility[]; empty: string }) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr>
            <th className="py-2 pr-4 font-medium">Facility</th>
            <th className="py-2 pr-4 font-medium">Contact</th>
            <th className="py-2 pr-4 font-medium">Registered</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 font-medium">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => {
            const contact = f.users[0];
            return (
              <tr key={f.id} className="border-b border-slate-100 align-top">
                <td className="py-3 pr-4">
                  <div className="font-medium">{f.name}</div>
                  <div className="text-slate-500">
                    {TYPE_LABELS[f.type]} · {f.city}
                    {f.region ? `, ${f.region}` : ""}
                  </div>
                  {f.licenseNumber && (
                    <div className="text-slate-500">License: {f.licenseNumber}</div>
                  )}
                </td>
                <td className="py-3 pr-4">
                  {contact ? (
                    <>
                      <div>{contact.fullName}</div>
                      <div className="text-slate-500">{contact.email}</div>
                      <div
                        className={`text-xs ${contact.emailVerifiedAt ? "text-green-700" : "text-amber-700"}`}
                      >
                        {contact.emailVerifiedAt ? "Email verified" : "Email not verified"}
                      </div>
                    </>
                  ) : (
                    <span className="text-slate-500">No staff account</span>
                  )}
                  <div className="text-slate-500">{f.phone}</div>
                </td>
                <td className="py-3 pr-4 whitespace-nowrap">
                  {f.createdAt.slice(0, 10)}
                </td>
                <td className="py-3 pr-4">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[f.status]}`}
                  >
                    {f.status}
                  </span>
                </td>
                <td className="py-3">
                  {f.status === "PENDING" && (
                    <FacilityActionButton
                      facilityId={f.id}
                      action="approve"
                      label="Approve"
                      tone="primary"
                      confirmMessage={`Approve ${f.name}? Its staff will be able to sign in.`}
                    />
                  )}
                  {f.status === "ACTIVE" && (
                    <FacilityActionButton
                      facilityId={f.id}
                      action="suspend"
                      label="Suspend"
                      tone="danger"
                      confirmMessage={`Suspend ${f.name}? Its staff lose access immediately.`}
                    />
                  )}
                  {f.status === "SUSPENDED" && (
                    <FacilityActionButton
                      facilityId={f.id}
                      action="reactivate"
                      label="Reactivate"
                      tone="primary"
                      confirmMessage={`Reactivate ${f.name}?`}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminFacilitiesPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");

  const { status, data } = await getBackend<{ facilities: Facility[] }>(
    "/api/admin/facilities",
  );
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (!data) throw new Error(`Could not load facilities (status ${status})`);

  const pending = data.facilities.filter((f) => f.status === "PENDING");
  const reviewed = data.facilities.filter((f) => f.status !== "PENDING");

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Facilities</h1>
          <Link href="/dashboard" className="text-sm font-medium text-sky-700 underline">
            Back to dashboard
          </Link>
        </div>

        <section className="rounded-lg bg-white p-6 shadow">
          <h2 className="mb-4 text-lg font-semibold">
            Awaiting approval ({pending.length})
          </h2>
          <FacilityTable rows={pending} empty="No facilities are waiting for approval." />
        </section>

        <section className="rounded-lg bg-white p-6 shadow">
          <h2 className="mb-4 text-lg font-semibold">All other facilities</h2>
          <FacilityTable rows={reviewed} empty="No approved or suspended facilities yet." />
        </section>
      </div>
    </main>
  );
}