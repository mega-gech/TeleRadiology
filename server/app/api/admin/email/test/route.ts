import { NextResponse } from "next/server";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { describeEmailError, sendPlainEmail, verifyMailServer } from "@/email/mailer";

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("ADMIN");
  if (!auth.ok) return auth.response;

  try {
    await verifyMailServer();
    await sendPlainEmail({
      to: auth.user.email,
      subject: "[TeleRadiology] Test email",
      text: "This is a test email from your TeleRadiology server.\n\nIf you can read this, email sending works.",
    });
  } catch (error) {
    const code = (error as { code?: string } | null)?.code ?? "ERROR";
    console.error("[email] test email failed:", code);
    return NextResponse.json({ ok: false, error: describeEmailError(error) }, { status: 424 });
  }
  return NextResponse.json({ ok: true, to: auth.user.email });
}