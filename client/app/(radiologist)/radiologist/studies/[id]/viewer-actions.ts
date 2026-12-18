"use server";

import { revalidatePath } from "next/cache";
import { postBackend, requireUser } from "@/lib/backend";

export type PrepareState = { error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function prepareViewerAction(
  _previous: PrepareState,
  formData: FormData,
): Promise<PrepareState> {
  const user = await requireUser();
  // UX only: the backend enforces the RADIOLOGIST role independently.
  if (user.role !== "RADIOLOGIST") return { error: "Not allowed." };

  const studyId = String(formData.get("studyId") ?? "");
  if (!UUID.test(studyId)) return { error: "Invalid request." };

  const result = await postBackend<{
    ok?: boolean;
    error?: string;
    imported?: number;
    failed?: number;
    unavailable?: boolean;
    remaining?: number;
  }>(`/api/radiology/studies/${studyId}/viewer/prepare`, {});

  if (!result.ok) return { error: result.error ?? "Could not prepare the viewer." };
  revalidatePath(`/radiologist/studies/${studyId}`);

  if (result.unavailable) {
    return { error: "The image service is not reachable. Try again in a moment." };
  }
  const failed = result.failed ?? 0;
  return {
    message:
      `${result.imported ?? 0} file(s) prepared.` +
      (failed > 0 ? ` ${failed} could not be read as DICOM.` : ""),
  };
}