"use server";

import { redirect } from "next/navigation";
import  prisma  from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { writeAudit } from "@/lib/auth/audit";
import { loginSchema } from "@/lib/auth/validation";

export type LoginState = { error?: string; email?: string };

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const GENERIC_ERROR = "Incorrect email or password.";

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: GENERIC_ERROR };
  const { email, password } = parsed.data;

  // Throttle: counts failures for this email whether or not the account exists.
  const recentFailures = await prisma.auditLog.count({
    where: {
      action: "LOGIN_FAILED",
      entityType: "LoginAttempt",
      entityId: email,
      createdAt: { gte: new Date(Date.now() - WINDOW_MS) },
    },
  });
  if (recentFailures >= MAX_FAILURES) {
    return { error: "Too many failed attempts. Try again in 15 minutes.", email };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      passwordHash: true,
      isActive: true,
      facility: { select: { status: true } },
    },
  });

  const passwordOk = await verifyPassword(password, user?.passwordHash ?? null);

  if (!user || !passwordOk || !user.isActive) {
    await writeAudit({
      action: "LOGIN_FAILED",
      entityType: "LoginAttempt",
      entityId: email,
      metadata: { reason: !user ? "unknown_email" : !passwordOk ? "bad_password" : "inactive" },
    });
    return { error: GENERIC_ERROR, email };
  }

  // The password is correct, so it is safe to tell this person why they cannot enter.
  if (user.role === "FACILITY_STAFF" && user.facility?.status !== "ACTIVE") {
    await writeAudit({
      action: "LOGIN_FAILED",
      userId: user.id,
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "facility_not_active" },
    });
    return {
      error:
        user.facility?.status === "PENDING"
          ? "Your facility registration is awaiting approval."
          : "Your facility's access is currently suspended. Contact support.",
      email,
    };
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
  redirect("/dashboard"); // outside any try/catch: redirect works by throwing
}