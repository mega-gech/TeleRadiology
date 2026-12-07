"use server";

import { redirect } from "next/navigation";
import { postBackend } from "@/lib/backend";

export async function logoutAction(): Promise<void> {
  await postBackend<{ ok: boolean }>("/api/auth/logout", {});
  redirect("/login");
}
