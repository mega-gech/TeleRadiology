"use client";

import { useActionState } from "react";
import { createStudyAction, type CreateStudyState } from "./actions";
import { Field } from "@/app/(auth)/_components/field";

const initialState: CreateStudyState = {};

const SELECT_CLASS =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600";

export function NewStudyForm({ patientId }: { patientId: string }) {
  const [state, formAction, pending] = useActionState(createStudyAction, initialState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4">
      {state.error && !state.fieldErrors && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <input type="hidden" name="patientId" value={patientId} />

      <div>
        <label htmlFor="modality" className="block text-sm font-medium text-slate-700">
          Modality
        </label>
        <select
          id="modality"
          name="modality"
          defaultValue={v.modality ?? ""}
          required
          className={SELECT_CLASS}
        >
          <option value="" disabled>
            Select…
          </option>
          <option value="XRAY">X-ray</option>
          <option value="CT">CT</option>
          <option value="MRI">MRI</option>
          <option value="ULTRASOUND">Ultrasound</option>
          <option value="MAMMOGRAPHY">Mammography</option>
          <option value="OTHER">Other</option>
        </select>
        {e.modality && <p className="mt-1 text-sm text-red-600">Choose a modality</p>}
      </div>

      <Field
        label="Body part (for example: Chest)"
        name="bodyPart"
        defaultValue={v.bodyPart}
        error={e.bodyPart}
        required
      />

      <div>
        <label htmlFor="clinicalIndication" className="block text-sm font-medium text-slate-700">
          Clinical indication
        </label>
        <textarea
          id="clinicalIndication"
          name="clinicalIndication"
          rows={4}
          defaultValue={v.clinicalIndication}
          required
          className={SELECT_CLASS}
        />
        {e.clinicalIndication && (
          <p className="mt-1 text-sm text-red-600">{e.clinicalIndication}</p>
        )}
      </div>

      <Field
        label="Referring physician (optional)"
        name="referringPhysician"
        defaultValue={v.referringPhysician}
        error={e.referringPhysician}
      />

      <div>
        <label htmlFor="priority" className="block text-sm font-medium text-slate-700">
          Priority
        </label>
        <select
          id="priority"
          name="priority"
          defaultValue={v.priority ?? "ROUTINE"}
          className={SELECT_CLASS}
        >
          <option value="ROUTINE">Routine</option>
          <option value="URGENT">Urgent</option>
          <option value="STAT">STAT</option>
        </select>
      </div>

      {e.patientId && <p className="text-sm text-red-600">{e.patientId}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create study and continue to upload"}
      </button>
    </form>
  );
}