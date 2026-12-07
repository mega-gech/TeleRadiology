"use client";

import { useActionState } from "react";
import { changeFacilityStatusAction, type StatusActionState } from "./actions";

const TONES = {
  primary: "bg-sky-700 text-white hover:bg-sky-800",
  danger: "bg-red-700 text-white hover:bg-red-800",
} as const;

export function FacilityActionButton({
  facilityId,
  action,
  label,
  confirmMessage,
  tone,
}: {
  facilityId: string;
  action: "approve" | "suspend" | "reactivate";
  label: string;
  confirmMessage: string;
  tone: keyof typeof TONES;
}) {
  const [state, formAction, pending] = useActionState<StatusActionState, FormData>(
    changeFacilityStatusAction,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <input type="hidden" name="facilityId" value={facilityId} />
      <input type="hidden" name="action" value={action} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${TONES[tone]}`}
      >
        {pending ? "Working…" : label}
      </button>
      {state.error && (
        <p role="alert" className="mt-1 max-w-xs text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}