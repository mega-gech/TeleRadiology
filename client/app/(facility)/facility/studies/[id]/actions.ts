"use server";

import { revalidatePath } from "next/cache";
import { postBackend, requireUser } from "@/lib/backend";

export type StudyActionState = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function submitStudyAction(
  _previous: StudyActionState,
  formData: FormData,
): Promise<StudyActionState> {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") return { error: "Not allowed." };

  const studyId = String(formData.get("studyId") ?? "");
  if (!UUID.test(studyId)) return { error: "Invalid request." };

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/studies/${studyId}/submit`,
    {},
  );
  if (!result.ok) return { error: result.error ?? "Could not submit the study." };

  revalidatePath(`/facility/studies/${studyId}`);
  revalidatePath("/facility/studies");
  return {};
}

export async function removeFileAction(
  _previous: StudyActionState,
  formData: FormData,
): Promise<StudyActionState> {
  const user = await requireUser();
  if (user.role !== "FACILITY_STAFF") return { error: "Not allowed." };

  const studyId = String(formData.get("studyId") ?? "");
  const fileId = String(formData.get("fileId") ?? "");
  if (!UUID.test(studyId) || !UUID.test(fileId)) return { error: "Invalid request." };

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/studies/${studyId}/files/${fileId}/remove`,
    {},
  );
  if (!result.ok) return { error: result.error ?? "Could not remove the file." };

  revalidatePath(`/facility/studies/${studyId}`);
  return {};
}