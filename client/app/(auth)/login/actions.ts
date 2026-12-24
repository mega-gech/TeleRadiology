"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { postBackend } from "@/lib/backend";
import { NEXT_COOKIE, safeNextPath } from "@/lib/safe-next";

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
  const store = await cookies();
  const next = safeNextPath(store.get(NEXT_COOKIE)?.value);
  store.delete(NEXT_COOKIE);
  redirect(next ?? "/dashboard");
}