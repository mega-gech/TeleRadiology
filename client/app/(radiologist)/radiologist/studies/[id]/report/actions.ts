"use server";

import { revalidatePath } from "next/cache";
import { postBackend, requireUser } from "@/lib/backend";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SimpleState = { error?: string };

export type SaveDraftInput = {
  studyId: string;
  technique: string;
  findings: string;
  impression: string;
  recommendations: string;
  expectedUpdatedAt: string;
};
export type SaveDraftResult =
  | { ok: true; updatedAt: string }
  | { ok: false; error: string; blocked?: boolean };

export type FinalizeInput = { studyId: string; expectedUpdatedAt: string; changeNote: string };
export type FinalizeResult = { ok: true } | { ok: false; error: string; blocked?: boolean };

async function simple(studyId: string, path: string): Promise<SimpleState> {
  const user = await requireUser();
  // UX only: the backend enforces the RADIOLOGIST role independently.
  if (user.role !== "RADIOLOGIST") return { error: "Not allowed." };
  if (!UUID.test(studyId)) return { error: "Invalid request." };

  const result = await postBackend<{ ok?: boolean; error?: string }>(
    `/api/radiology/studies/${studyId}/report/${path}`,
    {},
  );
  if (!result.ok) return { error: result.error ?? "Something went wrong." };

  revalidatePath(`/radiologist/studies/${studyId}/report`);
  revalidatePath(`/radiologist/studies/${studyId}`);
  revalidatePath("/radiologist/worklist");
  return {};
}

export async function startReportAction(_prev: SimpleState, formData: FormData) {
  return simple(String(formData.get("studyId") ?? ""), "start");
}

export async function amendReportAction(_prev: SimpleState, formData: FormData) {
  return simple(String(formData.get("studyId") ?? ""), "amend");
}

export async function cancelAmendmentAction(_prev: SimpleState, formData: FormData) {
  return simple(String(formData.get("studyId") ?? ""), "cancel-amendment");
}

export async function saveDraftAction(input: SaveDraftInput): Promise<SaveDraftResult> {
  const user = await requireUser();
  if (user.role !== "RADIOLOGIST") return { ok: false, error: "Not allowed." };
  if (!UUID.test(input.studyId)) return { ok: false, error: "Invalid request." };

  const result = await postBackend<{
    ok?: boolean;
    error?: string;
    code?: string;
    updatedAt?: string;
  }>(`/api/radiology/studies/${input.studyId}/report/save`, {
    technique: input.technique,
    findings: input.findings,
    impression: input.impression,
    recommendations: input.recommendations,
    expectedUpdatedAt: input.expectedUpdatedAt,
  });

  if (!result.ok || !result.updatedAt) {
    return {
      ok: false,
      error: result.error ?? "Could not save the draft.",
      blocked: result.code === "STALE" || result.code === "LOCKED",
    };
  }
  return { ok: true, updatedAt: result.updatedAt };
}

export async function finalizeReportAction(input: FinalizeInput): Promise<FinalizeResult> {
  const user = await requireUser();
  if (user.role !== "RADIOLOGIST") return { ok: false, error: "Not allowed." };
  if (!UUID.test(input.studyId)) return { ok: false, error: "Invalid request." };

  const result = await postBackend<{ ok?: boolean; error?: string; code?: string }>(
    `/api/radiology/studies/${input.studyId}/report/finalize`,
    { expectedUpdatedAt: input.expectedUpdatedAt, changeNote: input.changeNote },
  );
  if (!result.ok) {
    return {
      ok: false,
      error: result.error ?? "Could not sign the report.",
      blocked: result.code === "STALE" || result.code === "LOCKED",
    };
  }

  revalidatePath(`/radiologist/studies/${input.studyId}/report`);
  revalidatePath(`/radiologist/studies/${input.studyId}`);
  revalidatePath("/radiologist/worklist");
  return { ok: true };
}