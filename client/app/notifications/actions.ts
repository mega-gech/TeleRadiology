"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { postBackend, requireUser } from "@/lib/backend";
import { notificationHref } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function openNotificationAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const id = String(formData.get("notificationId") ?? "");
  if (!UUID.test(id)) redirect("/notifications");

  const result = await postBackend<{
    ok?: boolean;
    type?: string;
    studyId?: string | null;
  }>(`/api/notifications/${id}/read`, {});
  if (!result.ok || !result.type) redirect("/notifications");

  // The destination is built here from the server's answer, never from the form.
  redirect(notificationHref(user.role, result.type, result.studyId ?? null));
}

export async function markAllReadAction(): Promise<void> {
  await requireUser();
  await postBackend<{ ok?: boolean }>("/api/notifications/read-all", {});
  revalidatePath("/notifications");
}