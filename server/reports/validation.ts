import { z } from "zod";

const ISO_DATE = z
  .string()
  .refine((value) => !Number.isNaN(new Date(value).getTime()), "Invalid timestamp.");

// Windows line endings are normalized, and NUL characters (which PostgreSQL rejects) are removed.
function clean(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
}

function bounded(max: number) {
  return z.string().max(max, `Use at most ${max} characters.`).transform(clean);
}

export const saveReportSchema = z.object({
  technique: bounded(4000),
  findings: bounded(20000),
  impression: bounded(5000),
  recommendations: bounded(5000),
  expectedUpdatedAt: ISO_DATE,
});

export const finalizeReportSchema = z.object({
  expectedUpdatedAt: ISO_DATE,
  changeNote: z.string().max(1000, "Use at most 1000 characters.").transform(clean).optional(),
});