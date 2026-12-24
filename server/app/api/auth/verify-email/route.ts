import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { hashToken, TOKEN_PATTERN } from "@/auth/tokens";

const schema = z.object({ token: z.string().regex(TOKEN_PATTERN) });

function invalid() {
  return NextResponse.json(
    { ok: false, error: "This link is no longer valid.", code: "INVALID_TOKEN" },
    { status: 400 },
  );
}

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
  if (!parsed.success) return invalid();

  const row = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(parsed.data.token) },
    select: {
      id: true,
      userId: true,
      purpose: true,
      usedAt: true,
      expiresAt: true,
      user: { select: { isActive: true, emailVerifiedAt: true } },
    },
  });
  if (!row || row.purpose !== "EMAIL_VERIFICATION" || !row.user.isActive) return invalid();

  // A second click on the same link: confirmed already, so say so instead of showing an error.
  if (row.usedAt) {
    return row.user.emailVerifiedAt
      ? NextResponse.json({ ok: true, alreadyVerified: true })
      : invalid();
  }

  const now = new Date();
  if (row.expiresAt <= now) return invalid();
  const { ipAddress, userAgent } = await getRequestMeta();

  const done = await prisma.$transaction(async (tx) => {
    const claimed = await tx.authToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return false;

    await tx.user.updateMany({
      where: { id: row.userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    await tx.auditLog.create({
      data: {
        userId: row.userId,
        action: "UPDATE",
        entityType: "User",
        entityId: row.userId,
        metadata: { action: "email_verified" },
        ipAddress,
        userAgent,
      },
    });
    return true;
  });

  if (!done) return invalid();
  return NextResponse.json({ ok: true });
}