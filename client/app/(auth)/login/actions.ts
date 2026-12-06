"use server";

import { redirect } from "next/navigation";
import { postBackend } from "@/lib/backend";

export type LoginState = { error?: string; email?: string };

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const result = await postBackend<LoginState & { ok: boolean }>(
    "/api/auth/login",
    Object.fromEntries(formData),
  );
  if (!result.ok) {
    return { error: result.error, email: result.email };
  }
  redirect("/dashboard");
}