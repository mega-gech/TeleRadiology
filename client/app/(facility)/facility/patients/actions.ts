"use server";

import { revalidatePath } from "next/cache";
import { postBackend, requireUser } from "@/lib/backend";

export type ArchiveActionState = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setPatientArchivedAction(
  _previous: ArchiveActionState,
  formData: FormData,
): Promise<ArchiveActionState> {
  const user = await requireUser();
  // UX only: the backend enforces role and facility independently.
  if (user.role !== "FACILITY_STAFF") return { error: "Not allowed." };

  const patientId = String(formData.get("patientId") ?? "");
  const action = String(formData.get("action") ?? "");
  if (!UUID.test(patientId) || (action !== "archive" && action !== "restore")) {
    return { error: "Invalid request." };
  }

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/patients/${patientId}/archive`,
    { action },
  );
  if (!result.ok) {
    return { error: result.error ?? "Could not update the patient." };
  }

  revalidatePath("/facility/patients");
  return {};
}