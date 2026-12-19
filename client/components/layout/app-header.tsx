import Link from "next/link";
import { getBackend, getCurrentUser } from "@/lib/backend";

const ROLE_LABELS = {
  ADMIN: "Administrator",
  RADIOLOGIST: "Radiologist",
  FACILITY_STAFF: "Facility staff",
} as const;

export async function AppHeader() {
  const user = await getCurrentUser();
  if (!user) return null;

  // The bell must never take a page down with it.
  let unread = 0;
  try {
    const { data } = await getBackend<{ unread: number }>("/api/notifications/unread-count");
    unread = data?.unread ?? 0;
  } catch {
    unread = 0;
  }
  const badge = unread > 99 ? "99+" : String(unread);

  return (
    <header className="border-b border-slate-200 bg-white text-slate-900">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <Link href="/dashboard" className="font-semibold">
          TeleRadiology
        </Link>
        <div className="flex items-center gap-5 text-sm">
          <span className="hidden text-slate-600 sm:inline">
            {user.fullName} · {ROLE_LABELS[user.role]}
          </span>
          <Link
            href="/notifications"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            className="inline-flex items-center rounded-md px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
          >
            Notifications
            {unread > 0 && (
              <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                {badge}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}