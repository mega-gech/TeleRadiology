"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "../_components/field";
import { resetPasswordAction, type ResetState } from "./actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<ResetState, FormData>(
    resetPasswordAction,
    {},
  );
  const e = state.fieldErrors ?? {};

  if (state.invalid) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          This link is no longer valid. It may have expired or already been used.
        </p>
        <Link href="/forgot-password" className="text-sm font-medium text-sky-700 underline">
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.error && !state.fieldErrors && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <Field
        label="New password (12+ characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        error={e.password}
        required
      />
      <Field
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        error={e.confirmPassword}
        required
      />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}