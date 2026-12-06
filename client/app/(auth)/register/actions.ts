"use server";

import { redirect } from "next/navigation";
import { postBackend } from "@/lib/backend";

export type RegisterState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

// Fields echoed back after an error. Passwords are never echoed.
export async function registerAction(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const result = await postBackend<RegisterState & { ok: boolean }>(
    "/api/auth/register",
    Object.fromEntries(formData),
  );
  if (!result.ok) {
    return {
      error: result.error,
      fieldErrors: result.fieldErrors,
      values: result.values,
    };
  }
  redirect("/login?registered=1");
}