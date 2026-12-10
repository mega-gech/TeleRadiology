"use client";

import { useActionState } from "react";
import { removeFileAction, type StudyActionState } from "./actions";

export function RemoveFileButton({
  studyId,
  fileId,
  fileName,
}: {
  studyId: string;
  fileId: string;
  fileName: string;
}) {
  const [state, formAction, pending] = useActionState<StudyActionState, FormData>(
    removeFileAction,
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(`Remove ${fileName} from this study?`)) event.preventDefault();
      }}
    >
      <input type="hidden" name="studyId" value={studyId} />
      <input type="hidden" name="fileId" value={fileId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {pending ? "…" : "Remove"}
      </button>
      {state.error && <p className="mt-1 max-w-xs text-xs text-red-600">{state.error}</p>}
    </form>
  );
}