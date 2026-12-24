"use client";

import Link from "next/link";
import { useActionState } from "react";
import { verifyEmailAction, type VerifyState } from "./actions";

export function VerifyEmailForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<VerifyState, FormData>(verifyEmailAction, {});

  if (state.done) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
          {state.alreadyVerified
            ? "Your email address was already confirmed."
            : "Thank you. Your email address is confirmed."}{" "}
          Your facility can now be approved by the administrator.
        </p>
        <Link href="/login" className="text-sm font-medium text-sky-700 underline">
          Go to sign in
        </Link>
      </div>
    );
  }

  if (state.invalid) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          This link is no longer valid. It may have expired or already been used.
        </p>
        <Link href="/resend-verification" className="text-sm font-medium text-sky-700 underline">
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Confirming…" : "Confirm my email address"}
      </button>
    </form>
  );
}