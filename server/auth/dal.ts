import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import prisma  from "@/lib/prisma";
import { readSessionToken } from "./audit";
import { SESSION_COOKIE } from "./token";
export type Role = "ADMIN" | "RADIOLOGIST" | "FACILITY_STAFF";

/** The signed-in user, verified against the database, or null. Cached per request. */
export const getCurrentUser = cache(async () => {
  const store = await cookies();
    const session = await readSessionToken(store.get(SESSION_COOKIE)?.value);
  const userId = session?.userId;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      passwordChangedAt: true,
      facility: { select: { id: true, name: true, status: true } },
    },
  });

    if (!user || !user.isActive) return null;
  // A password reset signs out every session that was issued before it.
  if (user.passwordChangedAt && session) {
    const changedAt = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (session.issuedAt < changedAt) return null;
  }
  // A suspended facility loses access immediately, even with a valid cookie.
  if (user.role === "FACILITY_STAFF" && user.facility?.status !== "ACTIVE") {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    facility: user.facility
      ? { id: user.facility.id, name: user.facility.name }
      : null,
  };
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/dashboard");
  return user;
}