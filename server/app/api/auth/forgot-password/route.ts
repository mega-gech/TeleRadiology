import { NextResponse } from "next/server";
import { z } from "zod";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { handleEmailRequest } from "@/auth/email-requests";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  }

  try {
    await handleEmailRequest(parsed.data.email, "PASSWORD_RESET");
  } catch (error) {
    console.error(
      "[auth] password reset request failed:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
  // The same answer whether or not an account exists, and even if something failed behind the scenes.
  return NextResponse.json({ ok: true });
}