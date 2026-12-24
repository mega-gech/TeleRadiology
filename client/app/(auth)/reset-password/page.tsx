import type { Metadata } from "next";
import Link from "next/link";
import { getBackend } from "@/lib/backend";
import { ResetPasswordForm } from "./reset-password-form";

export const instant = false;

// The link contains a secret, so it must not leak through the Referer header or into search engines.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  // Read-only check. Opening the link never uses it up.
  let valid = false;
  if (token && TOKEN.test(token)) {
    const { data } = await getBackend<{ valid: boolean }>(
      `/api/auth/token-check?purpose=reset&token=${encodeURIComponent(token)}`,
    );
    valid = data?.valid === true;
  }

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Choose a new password</h1>
      {valid && token ? (
        <>
          <p className="mb-6 text-sm text-slate-600">
            You will be signed out everywhere after changing your password.
          </p>
          <ResetPasswordForm token={token} />
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            This link is no longer valid. It may have expired or already been used.
          </p>
          <Link href="/forgot-password" className="text-sm font-medium text-sky-700 underline">
            Request a new link
          </Link>
        </div>
      )}
    </>
  );
}