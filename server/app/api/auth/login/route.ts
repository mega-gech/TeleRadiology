
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { writeAudit } from "@/auth/audit";
import { verifyPassword } from "@/auth/password";
import { createSession } from "@/auth/session";
import { loginSchema } from "@/auth/validation";
import { rejectUntrustedOrigin } from "@/auth/origin";

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Incorrect email or password." },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;
  const recentFailures = await prisma.auditLog.count({
    where: {
      action: "LOGIN_FAILED",
      entityType: "LoginAttempt",
      entityId: email,
      createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
    },
  });
  if (recentFailures >= 5) {
    return NextResponse.json({
      ok: false,
      error: "Too many failed attempts. Try again in 15 minutes.",
      email,
    });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      passwordHash: true,
      isActive: true,
      emailVerifiedAt: true,
      facility: { select: { status: true } },
    },
  });

  const passwordOk = await verifyPassword(password, user?.passwordHash ?? null);
  if (!user || !passwordOk || !user.isActive) {
    await writeAudit({
      action: "LOGIN_FAILED",
      entityType: "LoginAttempt",
      entityId: email,
      metadata: {
        reason: !user ? "unknown_email" : !passwordOk ? "bad_password" : "inactive",
      },
    });
    return NextResponse.json({
      ok: false,
      error: "Incorrect email or password.",
      email,
    });
  }

  if (user.role === "FACILITY_STAFF" && user.facility?.status !== "ACTIVE") {
    await writeAudit({
      action: "LOGIN_FAILED",
      userId: user.id,
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "facility_not_active" },
    });
    return NextResponse.json({
      ok: false,
      error:
        user.facility?.status === "PENDING"
            ? user.emailVerifiedAt
            ? "Your facility registration is awaiting approval."
            : "Your facility registration is awaiting approval. Please also confirm your email address using the link we emailed you, or request a new link at /resend-verification."
          
          : "Your facility's access is currently suspended. Contact support.",
      email,
    });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await writeAudit({
    action: "LOGIN",
    userId: user.id,
    entityType: "User",
    entityId: user.id,
  });
  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
