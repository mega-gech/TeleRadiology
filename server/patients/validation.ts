import { z } from "zod";

const PHONE = /^\+?[0-9][0-9 ()-]{6,19}$/;
const MIN_BIRTH = Date.UTC(1900, 0, 1);
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Parses "YYYY-MM-DD" into a UTC-midnight Date, or null if it is not a real calendar date. */
export function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null; // e.g. 2024-02-31 rolls over into March
  }
  return date;
}

function isPlausibleBirthDate(value: string): boolean {
  const date = parseDateOnly(value);
  if (!date) return false;
  // One day of tolerance: Addis Ababa is ahead of UTC, so a newborn registered
  // just after local midnight is still "tomorrow" in UTC.
  return date.getTime() >= MIN_BIRTH && date.getTime() <= Date.now() + ONE_DAY_MS;
}

export const createPatientSchema = z.object({
  medicalRecordNumber: z
    .string()
    .trim()
    .min(1, "Enter the record number")
    .max(50, "Use at most 50 characters"),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the patient's full name")
    .max(150, "Use at most 150 characters"),
  dateOfBirth: z.string().refine(isPlausibleBirthDate, "Enter a valid date of birth"),
  sex: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]),
  phone: z
    .string()
    .trim()
    .max(30, "Use at most 30 characters")
    .optional()
    .transform((value) => (value === undefined || value === "" ? undefined : value))
    .refine((value) => value === undefined || PHONE.test(value), "Enter a valid phone number"),
});

export const archiveSchema = z.object({
  action: z.enum(["archive", "restore"]),
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  archived: z.enum(["true", "false"]).default("false"),
});