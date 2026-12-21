import { requireUser } from "@/lib/backend";
import { logoutAction } from "./actions";
import Link from "next/link";

export const instant = false;

const ROLE_LABELS = {
  ADMIN: "Administrator",
  RADIOLOGIST: "Radiologist",
  FACILITY_STAFF: "Facility staff",
} as const;

export default async function DashboardPage() {
  const user = await requireUser();

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-3xl rounded-lg bg-white p-8 shadow">
        <h1 className="text-2xl font-semibold">Welcome, {user.fullName}</h1>
        <p className="mt-2 text-slate-600">
          {ROLE_LABELS[user.role]}
          {user.facility ? ` · ${user.facility.name}` : ""}
        </p>
        <p className="mt-6 text-sm text-slate-500">
          Studies, reports, and notifications will appear here.
        </p>
                {user.role === "ADMIN" && (
          <Link
            href="/admin/facilities"
            className="mt-4 inline-block text-sm font-medium text-sky-700 underline"
          >
            Review facility registrations
          </Link>
          
        )}

                {user.role === "ADMIN" && (
          <Link
            href="/admin/email"
            className="mt-4 ml-6 inline-block text-sm font-medium text-sky-700 underline"
          >
            Email status
          </Link>
        )}

        {user.role === "FACILITY_STAFF" && (
          <Link
            href="/facility/patients"
            className="mt-4 inline-block text-sm font-medium text-sky-700 underline"
          >
            Patients
          </Link>
        )}

                {user.role === "FACILITY_STAFF" && (
          <Link
            href="/facility/studies"
            className="mt-4 ml-6 inline-block text-sm font-medium text-sky-700 underline"
          >
            Studies
          </Link>
        )}

          {user.role === "RADIOLOGIST" && (
          <Link
            href="/radiologist/worklist"
            className="mt-4 inline-block text-sm font-medium text-sky-700 underline"
          >
            Worklist
          </Link>
        )}
        <form action={logoutAction} className="mt-8">
          <button
            type="submit"
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}