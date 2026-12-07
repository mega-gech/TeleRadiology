"use server";

import { revalidatePath } from "next/cache";
import { postBackend, requireUser } from "@/lib/backend";

export type StatusActionState = { error?: string };

const ACTIONS = new Set(["approve", "suspend", "reactivate"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function changeFacilityStatusAction(
  _previous: StatusActionState,
  formData: FormData,
): Promise<StatusActionState> {
  const user = await requireUser();
  // UX only: the backend enforces the ADMIN role independently.
  if (user.role !== "ADMIN") return { error: "Not allowed." };

  const facilityId = String(formData.get("facilityId") ?? "");
  const action = String(formData.get("action") ?? "");
  if (!UUID.test(facilityId) || !ACTIONS.has(action)) {
    return { error: "Invalid request." };
  }

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/admin/facilities/${facilityId}/status`,
    { action },
  );
  if (!result.ok) {
    return { error: result.error ?? "Could not update the facility." };
  }

  revalidatePath("/admin/facilities");
  return {};
}