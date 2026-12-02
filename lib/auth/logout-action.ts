"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "./dal";
import { writeAudit } from "./audit";
import { destroySession } from "./session";

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    await writeAudit({
      action: "LOGOUT",
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  }
  await destroySession();
  redirect("/login");
}