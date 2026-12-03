"use client";

import { useActionState } from "react";
import { registerAction, type RegisterState } from "./actions";
import { Field } from "../_components/field";

const initialState: RegisterState = {};

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, initialState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-8">
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-semibold">Facility</legend>
        <Field label="Facility name" name="facilityName" defaultValue={v.facilityName} error={e.facilityName} required />
        <div>
          <label htmlFor="facilityType" className="block text-sm font-medium text-slate-700">
            Facility type
          </label>
          <select
            id="facilityType"
            name="facilityType"
            defaultValue={v.facilityType ?? ""}
            required
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
          >
            <option value="" disabled>Select…</option>
            <option value="HOSPITAL">Hospital</option>
            <option value="CLINIC">Clinic</option>
            <option value="DIAGNOSTIC_CENTER">Diagnostic center</option>
          </select>
          {e.facilityType && <p className="mt-1 text-sm text-red-600">Choose a facility type</p>}
        </div>
        <Field label="License number (optional)" name="licenseNumber" defaultValue={v.licenseNumber} error={e.licenseNumber} />
        <Field label="Phone" name="phone" type="tel" autoComplete="tel" defaultValue={v.phone} error={e.phone} required />
        <Field label="Street address" name="addressLine" defaultValue={v.addressLine} error={e.addressLine} required />
        <div className="grid grid-cols-2 gap-4">
          <Field label="City" name="city" defaultValue={v.city} error={e.city} required />
          <Field label="Region (optional)" name="region" defaultValue={v.region} error={e.region} />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-semibold">Your account</legend>
        <Field label="Full name" name="fullName" autoComplete="name" defaultValue={v.fullName} error={e.fullName} required />
        <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={v.email} error={e.email} required />
        <Field label="Password (12+ characters)" name="password" type="password" autoComplete="new-password" error={e.password} required />
        <Field label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" error={e.confirmPassword} required />
      </fieldset>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Submitting…" : "Register facility"}
      </button>
    </form>
  );
}