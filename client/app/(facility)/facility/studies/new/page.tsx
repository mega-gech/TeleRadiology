import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import { NewStudyForm } from "./new-study-form";

export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PatientSummary = {
  id: string;
  medicalRecordNumber: string;
  fullName: string;
  dateOfBirth: string;
  sex: "MALE" | "FEMALE" | "OTHER" | "UNKNOWN";
  archivedAt: string | null;
};

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-lg bg-white p-6 shadow">
      <p className="text-sm text-slate-700">{children}</p>
      <Link href="/facility/patients" className="text-sm font-medium text-sky-700 underline">
        Go to the patient list
      </Link>
    </div>
  );
}

export default async function NewStudyPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") redirect("/dashboard");

  const { patientId } = await searchParams;

  let body: React.ReactNode;
  if (!patientId || !UUID.test(patientId)) {
    body = <Notice>Choose a patient first, then use “New study” on their row.</Notice>;
  } else {
    const { status, data } = await getBackend<{ patient: PatientSummary }>(
      `/api/patients/${patientId}`,
    );
    if (status === 401) redirect("/login");
    if (status === 403) redirect("/dashboard");

    if (status === 404 || !data) {
      body = <Notice>That patient could not be found.</Notice>;
    } else if (data.patient.archivedAt) {
      body = <Notice>This patient is archived. Restore the patient before creating a study.</Notice>;
    } else {
      const patient = data.patient;
      body = (
        <div className="space-y-6">
          <div className="rounded-lg bg-white p-6 shadow">
            <p className="text-sm text-slate-500">Patient</p>
            <p className="text-lg font-semibold">{patient.fullName}</p>
            <p className="text-sm text-slate-600">
              Record no. {patient.medicalRecordNumber} · Born {patient.dateOfBirth.slice(0, 10)}
            </p>
          </div>
          <div className="rounded-lg bg-white p-6 shadow">
            <NewStudyForm patientId={patient.id} />
          </div>
        </div>
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">New study</h1>
          <Link href="/facility/patients" className="text-sm font-medium text-sky-700 underline">
            Back to patients
          </Link>
        </div>
        {body}
      </div>
    </main>
  );
}