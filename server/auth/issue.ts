import prisma from "@/lib/prisma";
import { appBaseUrl } from "@/email/config";
import { renderResetEmail, renderVerifyEmail } from "@/email/auth-templates";
import { generateToken, hashToken, RESET_TTL_MS, VERIFY_TTL_MS } from "./tokens";

export type AuthEmailPurpose = "PASSWORD_RESET" | "EMAIL_VERIFICATION";

/**
 * Creates a one-time link and queues the email in one transaction.
 * Returns false when no link can be built (APP_URL is not set).
 */
export async function issueAuthEmail(input: {
  userId: string;
  email: string;
  purpose: AuthEmailPurpose;
}): Promise<boolean> {
  const base = appBaseUrl();
  if (!base) return false;

  const reset = input.purpose === "PASSWORD_RESET";
  const token = generateToken();
  const link = `${base}/${reset ? "reset-password" : "verify-email"}?token=${token}`;
  const mail = reset ? renderResetEmail(link) : renderVerifyEmail(link);
  const now = Date.now();

  await prisma.$transaction(async (tx) => {
    // Only the newest link works.
    await tx.authToken.updateMany({
      where: {
        userId: input.userId,
        purpose: input.purpose,
        usedAt: null,
        expiresAt: { gt: new Date(now) },
      },
      data: { expiresAt: new Date(now) },
    });
    await tx.authToken.create({
      data: {
        userId: input.userId,
        purpose: input.purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(now + (reset ? RESET_TTL_MS : VERIFY_TTL_MS)),
      },
    });
    // The outbox wipes this body (and the link in it) once the email is sent.
    await tx.emailOutbox.create({
      data: { toEmail: input.email, subject: mail.subject, textBody: mail.text },
    });
  });
  return true;
}