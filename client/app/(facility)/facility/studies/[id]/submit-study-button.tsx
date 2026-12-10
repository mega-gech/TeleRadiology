"use client";

import { useActionState } from "react";
import { submitStudyAction, type StudyActionState } from "./actions";

export function SubmitStudyButton({
  studyId,
  studyNumber,
  disabled,
}: {
  studyId: string;
  studyNumber: number;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState<StudyActionState, FormData>(
    submitStudyAction,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        const message = `Submit study #${studyNumber} to the radiologist? You will not be able to add or remove files afterwards.`;
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      <input type="hidden" name="studyId" value={studyId} />
      <button
        type="submit"
        disabled={disabled || pending}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Submitting…" : "Submit for reporting"}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}