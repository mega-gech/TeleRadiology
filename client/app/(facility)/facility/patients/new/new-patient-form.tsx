"use client";

import { useActionState } from "react";
import { createPatientAction, type CreatePatientState } from "./actions";
import { Field } from "@/app/(auth)/_components/field";

const initialState: CreatePatientState = {};

export function NewPatientForm() {
  const [state, formAction, pending] = useActionState(createPatientAction, initialState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4">
      {state.error && !state.fieldErrors && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <Field
        label="Medical record number"
        name="medicalRecordNumber"
        defaultValue={v.medicalRecordNumber}
        error={e.medicalRecordNumber}
        required
      />
      <Field
        label="Full name"
        name="fullName"
        defaultValue={v.fullName}
        error={e.fullName}
        required
      />
      <Field
        label="Date of birth"
        name="dateOfBirth"
        type="date"
        defaultValue={v.dateOfBirth}
        error={e.dateOfBirth}
        required
      />

      <div>
        <label htmlFor="sex" className="block text-sm font-medium text-slate-700">
          Sex
        </label>
        <select
          id="sex"
          name="sex"
          defaultValue={v.sex ?? ""}
          required
          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
        >
          <option value="" disabled>
            Select…
          </option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
          <option value="OTHER">Other</option>
          <option value="UNKNOWN">Unknown</option>
        </select>
        {e.sex && <p className="mt-1 text-sm text-red-600">Choose a value</p>}
      </div>

      <Field
        label="Phone (optional)"
        name="phone"
        type="tel"
        defaultValue={v.phone}
        error={e.phone}
      />

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Register patient"}
      </button>
    </form>
  );
}