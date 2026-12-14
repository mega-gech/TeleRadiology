"use client";

import { useActionState } from "react";
import {
  amendReportAction,
  cancelAmendmentAction,
  startReportAction,
  type SimpleState,
} from "./actions";

const TONES = {
  primary: "bg-sky-700 text-white hover:bg-sky-800",
  neutral: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
} as const;

function ActionForm({
  action,
  studyId,
  label,
  pendingLabel,
  confirmMessage,
  tone,
}: {
  action: (previous: SimpleState, formData: FormData) => Promise<SimpleState>;
  studyId: string;
  label: string;
  pendingLabel: string;
  confirmMessage?: string;
  tone: keyof typeof TONES;
}) {
  const [state, formAction, pending] = useActionState<SimpleState, FormData>(action, {});

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <input type="hidden" name="studyId" value={studyId} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 ${TONES[tone]}`}
      >
        {pending ? pendingLabel : label}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function StartReportButton({ studyId }: { studyId: string }) {
  return (
    <ActionForm
      action={startReportAction}
      studyId={studyId}
      label="Start report"
      pendingLabel="Starting…"
      tone="primary"
    />
  );
}

export function AmendReportButton({ studyId }: { studyId: string }) {
  return (
    <ActionForm
      action={amendReportAction}
      studyId={studyId}
      label="Amend report"
      pendingLabel="Opening…"
      confirmMessage="Reopen this signed report for amendment? The facility keeps the current signed version until you sign the amendment."
      tone="neutral"
    />
  );
}

export function CancelAmendmentButton({ studyId }: { studyId: string }) {
  return (
    <ActionForm
      action={cancelAmendmentAction}
      studyId={studyId}
      label="Cancel amendment"
      pendingLabel="Restoring…"
      confirmMessage="Discard your amendment and restore the last signed text?"
      tone="neutral"
    />
  );
}