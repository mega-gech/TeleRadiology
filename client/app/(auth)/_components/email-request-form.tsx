"use client";

import { useActionState } from "react";
import { Field } from "./field";

export type EmailRequestState = { error?: string; message?: string; email?: string };

export function EmailRequestForm({
  action,
  submitLabel,
  pendingLabel,
}: {
  action: (previous: EmailRequestState, formData: FormData) => Promise<EmailRequestState>;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState<EmailRequestState, FormData>(action, {});

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{state.message}</p>
      )}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.email}
        required
      />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}