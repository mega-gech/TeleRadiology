import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import prisma from "../lib/prisma";

/** IP and user agent for audit rows. The IP is validated because the column is `inet`. */
export async function getRequestMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || h.get("x-real-ip")?.trim();
  const ipAddress = candidate && isIP(candidate) ? candidate : null;
  const userAgent = h.get("user-agent")?.slice(0, 300) ?? null;
  return { ipAddress, userAgent };
}

type AuditInput = {
  action: "LOGIN" | "LOGIN_FAILED" | "LOGOUT" | "CREATE";
  userId?: string | null;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
};

export async function writeAudit(input: AuditInput): Promise<void> {
  const { ipAddress, userAgent } = await getRequestMeta();
  await prisma.auditLog.create({
    data: {
      action: input.action,
      userId: input.userId ?? null,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata,
      ipAddress,
      userAgent,
    },
  });
}