import prisma from "@/lib/prisma";
import { issueAuthEmail } from "@/auth/issue";

const NEW_ACCOUNT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Sends the first verification email to newly registered, unverified facility staff.
 * Later links come from "resend verification".
 */
export async function issueMissingVerificationEmails(): Promise<number> {
  const users = await prisma.user.findMany({
    where: {
      role: "FACILITY_STAFF",
      isActive: true,
      emailVerifiedAt: null,
      createdAt: { gt: new Date(Date.now() - NEW_ACCOUNT_WINDOW_MS) },
      authTokens: { none: { purpose: "EMAIL_VERIFICATION" } },
    },
    orderBy: { createdAt: "asc" },
    take: 20,
    select: { id: true, email: true },
  });

  let issued = 0;
  for (const user of users) {
    const ok = await issueAuthEmail({
      userId: user.id,
      email: user.email,
      purpose: "EMAIL_VERIFICATION",
    });
    if (!ok) break; // no APP_URL: nothing can be issued, so stop quietly (the worker warns at startup)
    issued += 1;
  }
  return issued;
}