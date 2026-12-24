import prisma from "@/lib/prisma";
import { getRequestMeta } from "./audit";
import { issueAuthEmail, type AuthEmailPurpose } from "./issue";

const WINDOW_MS = 60 * 60 * 1000;
const PER_ADDRESS = 3;
const PER_IP = 10;
const GLOBAL = 100;

/**
 * Handles "forgot password" and "resend verification". It never reveals whether an
 * account exists: callers always give the same answer, and every request is recorded
 * so the limits also count requests for unknown addresses.
 */
export async function handleEmailRequest(
  email: string,
  purpose: AuthEmailPurpose,
): Promise<void> {
  const { ipAddress, userAgent } = await getRequestMeta();
  const since = new Date(Date.now() - WINDOW_MS);

  const globalCount = await prisma.auditLog.count({
    where: { entityType: "AuthEmailRequest", createdAt: { gt: since } },
  });

  let ipCount = 0;
  if (ipAddress) {
    const rows = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*)::bigint AS n FROM "audit_logs"
      WHERE "entityType" = 'AuthEmailRequest'
        AND "createdAt" > ${since}
        AND "ipAddress" = ${ipAddress}::inet`;
    ipCount = Number(rows[0]?.n ?? 0);
  }

  // The request is recorded without the address, so the audit log holds no email addresses.
  await prisma.auditLog.create({
    data: {
      action: "CREATE",
      entityType: "AuthEmailRequest",
      metadata: { purpose },
      ipAddress,
      userAgent,
    },
  });

  if (globalCount >= GLOBAL || ipCount >= PER_IP) return;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, isActive: true, emailVerifiedAt: true },
  });
  if (!user || !user.isActive) return;
  if (purpose === "EMAIL_VERIFICATION" && user.emailVerifiedAt) return;

  const recent = await prisma.authToken.count({
    where: { userId: user.id, purpose, createdAt: { gt: since } },
  });
  if (recent >= PER_ADDRESS) return;

  const issued = await issueAuthEmail({ userId: user.id, email: user.email, purpose });
  if (!issued) console.error("[auth] APP_URL is not set, so no email link could be created.");
}