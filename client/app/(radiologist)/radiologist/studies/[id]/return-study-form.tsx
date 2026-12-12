"use client";

import { useActionState } from "react";
import { returnStudyAction, type ReturnStudyState } from "./actions";

export function ReturnStudyForm({
  studyId,
  studyNumber,
}: {
  studyId: string;
  studyNumber: number;
}) {
  const [state, formAction, pending] = useActionState<ReturnStudyState, FormData>(
    returnStudyAction,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(`Return study #${studyNumber} to the facility?`)) {
          event.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="studyId" value={studyId} />
      <label htmlFor="reason" className="block text-sm font-medium text-slate-700">
        Reason (the facility will see this)
      </label>
      <textarea
        id="reason"
        name="reason"
        rows={4}
        defaultValue={state.reason}
        required
        className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
      />
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-orange-700 px-4 py-2 text-sm font-medium text-white hover:bg-orange-800 disabled:opacity-60"
      >
        {pending ? "Returning…" : "Return to facility"}
      </button>
    </form>
  );
}