"use server";

import { postBackend } from "@/lib/backend";
import type { EmailRequestState } from "../_components/email-request-form";

export async function forgotPasswordAction(
  _previous: EmailRequestState,
  formData: FormData,
): Promise<EmailRequestState> {
  const email = String(formData.get("email") ?? "").trim();
  const result = await postBackend<{ ok?: boolean; error?: string }>(
    "/api/auth/forgot-password",
    { email },  
  );
  if (!result.ok) return { error: result.error ?? "Please try again.", email };

  // The same message whether or not the address has an account.
  return {
    message:
      "If an account exists for that address, we have sent a link to reset the password. The email can take a minute or two to arrive, so check your spam folder too. The link expires in 30 minutes.",
    email,
  };
}