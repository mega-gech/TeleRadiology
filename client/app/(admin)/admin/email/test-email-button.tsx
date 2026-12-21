"use client";

import { useActionState } from "react";
import { sendTestEmailAction, type TestEmailState } from "./actions";

export function TestEmailButton() {
  const [state, formAction, pending] = useActionState<TestEmailState>(sendTestEmailAction, {});

  return (
    <form action={formAction} className="space-y-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send test email to me"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.message && <p className="text-sm text-green-700">{state.message}</p>}
    </form>
  );
}