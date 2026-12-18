"use client";

import { useActionState } from "react";
import { prepareViewerAction, type PrepareState } from "./viewer-actions";

export function PrepareViewerButton({ studyId }: { studyId: string }) {
  const [state, formAction, pending] = useActionState<PrepareState, FormData>(
    prepareViewerAction,
    {},
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="studyId" value={studyId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {pending ? "Preparing…" : "Prepare viewer"}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.message && <p className="mt-2 text-sm text-green-700">{state.message}</p>}
    </form>
  );
}