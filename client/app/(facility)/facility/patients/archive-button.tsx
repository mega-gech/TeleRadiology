"use client";

import { useActionState } from "react";
import { setPatientArchivedAction, type ArchiveActionState } from "./actions";

export function ArchiveButton({
  patientId,
  action,
  patientName,
}: {
  patientId: string;
  action: "archive" | "restore";
  patientName: string;
}) {
  const [state, formAction, pending] = useActionState<ArchiveActionState, FormData>(
    setPatientArchivedAction,
    {},
  );
  const archiving = action === "archive";

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const message = archiving
          ? `Archive ${patientName}? They will be hidden from the active list.`
          : `Restore ${patientName} to the active list?`;
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="action" value={action} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {pending ? "Working…" : archiving ? "Archive" : "Restore"}
      </button>
      {state.error && (
        <p role="alert" className="mt-1 max-w-xs text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}