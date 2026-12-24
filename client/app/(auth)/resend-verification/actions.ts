"use server";

import { postBackend } from "@/lib/backend";
import type { EmailRequestState } from "../_components/email-request-form";

export async function resendVerificationAction(
  _previous: EmailRequestState,
  formData: FormData,
): Promise<EmailRequestState> {
  const email = String(formData.get("email") ?? "").trim();
  const result = await postBackend<{ ok?: boolean; error?: string }>(
    "/api/auth/resend-verification",
    { email },
  );
  if (!result.ok) return { error: result.error ?? "Please try again.", email };

  return {
    message:
      "If that address belongs to an account that still needs confirming, we have sent a new link. It can take a minute or two to arrive, so check your spam folder too.",
    email,
  };
}