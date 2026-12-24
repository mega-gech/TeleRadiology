"use server";

import { postBackend } from "@/lib/backend";

export type VerifyState = { done?: boolean; alreadyVerified?: boolean; invalid?: boolean; error?: string };

export async function verifyEmailAction(
  _previous: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const token = String(formData.get("token") ?? "");
  const result = await postBackend<{
    ok?: boolean;
    alreadyVerified?: boolean;
    error?: string;
    code?: string;
  }>("/api/auth/verify-email", { token });

  if (!result.ok) {
    if (result.code === "INVALID_TOKEN") return { invalid: true };
    return { error: result.error ?? "Could not confirm the address." };
  }
  return { done: true, alreadyVerified: result.alreadyVerified === true };
}