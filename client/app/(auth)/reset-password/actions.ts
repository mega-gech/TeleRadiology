"use server";

import { redirect } from "next/navigation";
import { postBackend } from "@/lib/backend";

export type ResetState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  invalid?: boolean;
};

export async function resetPasswordAction(
  _previous: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password !== confirmPassword) {
    return { fieldErrors: { confirmPassword: "Passwords do not match" } };
  }

  const result = await postBackend<{
    ok?: boolean;
    error?: string;
    code?: string;
    fieldErrors?: Record<string, string>;
  }>("/api/auth/reset-password", { token, password });

  if (!result.ok) {
    if (result.code === "INVALID_TOKEN") return { invalid: true };
    return { error: result.error, fieldErrors: result.fieldErrors };
  }

  redirect("/reset-password/done");
}