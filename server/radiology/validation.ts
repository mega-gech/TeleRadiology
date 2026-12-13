import { z } from "zod";

export const worklistQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  // No status means "open work": submitted and in-review studies.
  status: z.enum(["REPORTED", "RETURNED"]).optional(),
});

export const returnStudySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Explain why the study is being returned (at least 10 characters).")
    .max(1000, "Use at most 1000 characters."),
});