import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/backend";
import { NewPatientForm } from "./new-patient-form";

export const instant = false;

export default async function NewPatientPage() {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") redirect("/dashboard");

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Register patient</h1>
          <Link href="/facility/patients" className="text-sm font-medium text-sky-700 underline">
            Back to patients
          </Link>
        </div>
        <div className="rounded-lg bg-white p-6 shadow">
          <NewPatientForm />
        </div>
      </div>
    </main>
  );
}