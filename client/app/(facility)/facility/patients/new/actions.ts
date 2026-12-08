"use server";

import { redirect } from "next/navigation";
import { postBackend, requireUser } from "@/lib/backend";

export type CreatePatientState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const FIELDS = ["medicalRecordNumber", "fullName", "dateOfBirth", "sex", "phone"] as const;

export async function createPatientAction(
  _previous: CreatePatientState,
  formData: FormData,
): Promise<CreatePatientState> {
  const user = await requireUser();
  // UX only: the backend enforces role and facility independently.
  if (user.role !== "FACILITY_STAFF") return { error: "Not allowed." };

  // Copy only the known fields. The facility is never taken from the form.
  const values: Record<string, string> = {};
  for (const key of FIELDS) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }

  const result = await postBackend<{
    ok?: boolean;
    error?: string;
    fieldErrors?: Record<string, string>;
  }>("/api/patients", values);

  if (!result.ok) {
    return { error: result.error, fieldErrors: result.fieldErrors, values };
  }

  redirect("/facility/patients?created=1");
}