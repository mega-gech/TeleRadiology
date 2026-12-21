"use server";

import { postBackend, requireUser } from "@/lib/backend";

export type TestEmailState = { error?: string; message?: string };

export async function sendTestEmailAction(): Promise<TestEmailState> {
  const user = await requireUser();
  // UX only: the backend enforces the ADMIN role independently.
  if (user.role !== "ADMIN") return { error: "Not allowed." };

  const result = await postBackend<{ ok?: boolean; error?: string; to?: string }>(
    "/api/admin/email/test",
    {},
  );
  if (!result.ok) return { error: result.error ?? "The test email could not be sent." };
  return { message: `Test email sent to ${result.to ?? "your address"}. Check your inbox (and spam).` };
}