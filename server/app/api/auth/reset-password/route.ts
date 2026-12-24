import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { hashPassword, verifyPassword } from "@/auth/password";
import { newPasswordSchema } from "@/auth/password-policy";
import { hashToken, TOKEN_PATTERN } from "@/auth/tokens";
import { renderPasswordChangedEmail } from "@/email/auth-templates";

const schema = z.object({
  token: z.string().regex(TOKEN_PATTERN),
  password: newPasswordSchema,
});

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
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => issue.path[0] === "token")) return invalid();
    return NextResponse.json(
      {
        ok: false,
        error: "Please choose a different password.",
        fieldErrors: { password: parsed.error.issues[0]?.message ?? "Invalid password." },
      },
      { status: 400 },
    );
  }
  const { token, password } = parsed.data;

  const row = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      userId: true,
      purpose: true,
      usedAt: true,
      expiresAt: true,
      user: {
        select: { email: true, isActive: true, passwordHash: true, emailVerifiedAt: true },
      },
    },
  });
  if (
    !row ||
    row.purpose !== "PASSWORD_RESET" ||
    row.usedAt !== null ||
    row.expiresAt <= new Date() ||
    !row.user.isActive
  ) {
    return invalid();
  }

  if (await verifyPassword(password, row.user.passwordHash)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please choose a different password.",
        fieldErrors: { password: "This is your current password. Choose a different one." },
      },
      { status: 400 },
    );
  }

  const passwordHash = await hashPassword(password); // slow, so done before the transaction
  const now = new Date();
  const { ipAddress, userAgent } = await getRequestMeta();
  const changed = renderPasswordChangedEmail();

  const done = await prisma.$transaction(async (tx) => {
    // Guarded claim: a link can only be used once, even if it is submitted twice at the same moment.
    const claimed = await tx.authToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return false;

    await tx.user.update({
      where: { id: row.userId },
      data: {
        passwordHash,
        passwordChangedAt: now, // signs out every older session
        // Only the mailbox owner could have used this link, so the address is confirmed too.
        emailVerifiedAt: row.user.emailVerifiedAt ?? now,
      },
    });
    // Any other unused reset links stop working.
    await tx.authToken.updateMany({
      where: { userId: row.userId, purpose: "PASSWORD_RESET", usedAt: null },
      data: { expiresAt: now },
    });
    await tx.emailOutbox.create({
      data: { toEmail: row.user.email, subject: changed.subject, textBody: changed.text },
    });
    await tx.auditLog.create({
      data: {
        userId: row.userId,
        action: "UPDATE",
        entityType: "User",
        entityId: row.userId,
        metadata: { action: "password_reset" },
        ipAddress,
        userAgent,
      },
    });
    return true;
  });

  if (!done) return invalid();
  return NextResponse.json({ ok: true });
}