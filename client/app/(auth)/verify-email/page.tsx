import type { Metadata } from "next";
import Link from "next/link";
import { getBackend } from "@/lib/backend";
import { VerifyEmailForm } from "./verify-email-form";

export const instant = false;

export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  let valid = false;
  if (token && TOKEN.test(token)) {
    const { data } = await getBackend<{ valid: boolean }>(
      `/api/auth/token-check?purpose=verify&token=${encodeURIComponent(token)}`,
    );
    valid = data?.valid === true;
  }

  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Confirm your email address</h1>
      {valid && token ? (
        <>
          <p className="mb-6 text-sm text-slate-600">Press the button to confirm this address.</p>
          <VerifyEmailForm token={token} />
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            This link is no longer valid. It may have expired, or the address may already be
            confirmed.
          </p>
          <div className="space-x-4 text-sm font-medium">
            <Link href="/resend-verification" className="text-sky-700 underline">
              Request a new link
            </Link>
            <Link href="/login" className="text-sky-700 underline">
              Sign in
            </Link>
          </div>
        </div>
      )}
    </>
  );
}