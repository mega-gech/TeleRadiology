import Link from "next/link";
import { redirect } from "next/navigation";
import { getBackend, requireUser } from "@/lib/backend";
import { formatDateTime } from "@/lib/study-labels";
import { TestEmailButton } from "./test-email-button";

export const instant = false;

type Overview = {
  configured: boolean;
  host: string | null;
  appUrlSet: boolean;
  counts: Record<string, number>;
  recent: {
    id: string;
    toEmail: string;
    subject: string;
    status: "PENDING" | "SENDING" | "SENT" | "FAILED";
    attempts: number;
    nextAttemptAt: string;
    lastError: string | null;
    createdAt: string;
  }[];
};

const COUNT_LABELS = [
  ["SENT", "Sent"],
  ["PENDING", "Waiting"],
  ["SENDING", "Sending"],
  ["FAILED", "Failed"],
] as const;

export default async function AdminEmailPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");

  const { status, data } = await getBackend<Overview>("/api/admin/email");
  if (status === 401) redirect("/login");
  if (status === 403) redirect("/dashboard");
  if (!data) throw new Error(`Could not load email status (status ${status})`);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Email</h1>
          <Link href="/dashboard" className="text-sm font-medium text-sky-700 underline">
            Back to dashboard
          </Link>
        </div>

        <section className="space-y-3 rounded-lg bg-white p-6 shadow">
          {data.configured ? (
            <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
              Email is configured (server: {data.host}).
            </p>
          ) : (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              Email is not configured. Set the SMTP_* values in server/.env and restart the server.
            </p>
          )}
          {!data.appUrlSet && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              APP_URL is not set, so emails will not contain links.
            </p>
          )}
          {data.configured && <TestEmailButton />}
        </section>

        <section className="space-y-3 rounded-lg bg-white p-6 shadow">
          <h2 className="text-lg font-semibold">Delivery</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COUNT_LABELS.map(([key, label]) => (
              <div key={key} className="rounded-md border border-slate-200 px-4 py-3">
                <p className="text-2xl font-semibold">{data.counts[key] ?? 0}</p>
                <p className="text-sm text-slate-600">{label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-lg bg-white p-6 shadow">
          <h2 className="text-lg font-semibold">Problems and waiting emails</h2>
          {data.recent.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing is waiting and nothing has failed.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">To</th>
                    <th className="py-2 pr-4 font-medium">Subject</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Tries</th>
                    <th className="py-2 font-medium">Last error</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((mail) => (
                    <tr key={mail.id} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-4 break-all">{mail.toEmail}</td>
                      <td className="py-2 pr-4">{mail.subject}</td>
                      <td className="py-2 pr-4">
                        {mail.status}
                        {mail.status === "PENDING" && (
                          <span className="block text-xs text-slate-500">
                            next try {formatDateTime(mail.nextAttemptAt)}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-4">{mail.attempts}</td>
                      <td className="py-2 break-words text-xs text-slate-600">
                        {mail.lastError ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}