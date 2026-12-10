"use server";

import { redirect } from "next/navigation";
import { postBackend, requireUser } from "@/lib/backend";

export type CreateStudyState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

const FIELDS = [
  "patientId",
  "modality",
  "bodyPart",
  "clinicalIndication",
  "referringPhysician",
  "priority",
] as const;

export async function createStudyAction(
  _previous: CreateStudyState,
  formData: FormData,
): Promise<CreateStudyState> {
  const user = await requireUser();
  // UX only: the backend enforces role and facility ownership independently.
  if (user.role !== "FACILITY_STAFF") return { error: "Not allowed." };

  const values: Record<string, string> = {};
  for (const key of FIELDS) {
    const value = formData.get(key);
    values[key] = typeof value === "string" ? value : "";
  }

  const result = await postBackend<{
    ok?: boolean;
    id?: string;
    error?: string;
    fieldErrors?: Record<string, string>;
  }>("/api/studies", values);

  if (!result.ok || !result.id) {
    return { error: result.error, fieldErrors: result.fieldErrors, values };
  }

  redirect(`/facility/studies/${result.id}`);
}