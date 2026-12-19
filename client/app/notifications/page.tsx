import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import { formatDateTime } from "@/lib/study-labels";
import { markAllReadAction, openNotificationAction } from "./actions";

export const instant = false;

type Item = {
  id: string;
  type: string;
  title: string;
  message: string;
  studyId: string | null;
  readAt: string | null;
  createdAt: string;
};

type ListResponse = {
  notifications: Item[];
  total: number;
  unreadCount: number;
  page: number;
  pageSize: number;
};

function listHref(options: { unread: boolean; page: number }) {
  const params = new URLSearchParams();
  if (options.unread) params.set("unread", "true");
  if (options.page > 1) params.set("page", String(options.page));
  const query = params.toString();
  return query ? `/notifications?${query}` : "/notifications";
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ unread?: string; page?: string }>;
}) {
  await requireUser();

  const sp = await searchParams;
  const unreadOnly = sp.unread === "true";
  const requestedPage = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const apiParams = new URLSearchParams();
  if (unreadOnly) apiParams.set("unread", "true");
  apiParams.set("page", String(requestedPage));

  const { status, data } = await getBackend<ListResponse>(
    `/api/notifications?${apiParams.toString()}`,
  );
  if (status === 401) redirect("/login");
  if (!data) throw new Error(`Could not load notifications (status ${status})`);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <Link href="/dashboard" className="text-sm font-medium text-sky-700 underline">
            Back to dashboard
          </Link>
        </div>

        <section className="space-y-4 rounded-lg bg-white p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-2 text-sm">
              <Link
                href={listHref({ unread: false, page: 1 })}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  !unreadOnly ? "bg-sky-100 text-sky-800" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                All
              </Link>
              <Link
                href={listHref({ unread: true, page: 1 })}
                className={`rounded-md px-3 py-1.5 font-medium ${
                  unreadOnly ? "bg-sky-100 text-sky-800" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Unread ({data.unreadCount})
              </Link>
            </div>

            {data.unreadCount > 0 && (
              <form action={markAllReadAction}>
                <button
                  type="submit"
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Mark all as read
                </button>
              </form>
            )}
          </div>

          {data.notifications.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              {unreadOnly ? "You have no unread notifications." : "You have no notifications yet."}
            </p>
          ) : (
            <ul className="space-y-2">
              {data.notifications.map((n) => (
                <li key={n.id}>
                  <form action={openNotificationAction}>
                    <input type="hidden" name="notificationId" value={n.id} />
                    <button
                      type="submit"
                      className={`flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left hover:bg-slate-50 ${
                        n.readAt ? "border-slate-200 bg-white" : "border-sky-200 bg-sky-50"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                          n.readAt ? "bg-transparent" : "bg-sky-600"
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm ${n.readAt ? "font-medium" : "font-semibold"}`}
                        >
                          {n.title}
                          {!n.readAt && <span className="sr-only"> (unread)</span>}
                        </span>
                        <span className="mt-0.5 block text-sm text-slate-600">{n.message}</span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {formatDateTime(n.createdAt)}
                        </span>
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-slate-500">
                Page {data.page} of {totalPages} · {data.total} notifications
              </span>
              <div className="flex gap-2">
                {data.page > 1 && (
                  <Link
                    href={listHref({ unread: unreadOnly, page: data.page - 1 })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Previous
                  </Link>
                )}
                {data.page < totalPages && (
                  <Link
                    href={listHref({ unread: unreadOnly, page: data.page + 1 })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}