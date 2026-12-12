"use server";

import { redirect } from "next/navigation";
import { postBackend, requireUser } from "@/lib/backend";

export type ReturnStudyState = { error?: string; reason?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function returnStudyAction(
  _previous: ReturnStudyState,
  formData: FormData,
): Promise<ReturnStudyState> {
  const user = await requireUser();
  // UX only: the backend enforces the RADIOLOGIST role independently.
  if (user.role !== "RADIOLOGIST") return { error: "Not allowed." };

  const studyId = String(formData.get("studyId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  if (!UUID.test(studyId)) return { error: "Invalid request.", reason };

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/radiology/studies/${studyId}/return`,
    { reason },
  );
  if (!result.ok) return { error: result.error ?? "Could not return the study.", reason };

  redirect("/radiologist/worklist?returned=1");
}