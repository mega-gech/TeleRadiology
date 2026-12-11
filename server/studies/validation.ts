import { z } from "zod";
import { UUID_PATTERN } from "@/lib/uuid";

export const createStudySchema = z.object({
  patientId: z.string().regex(UUID_PATTERN, "Choose a patient"),
  modality: z.enum(["XRAY", "CT", "MRI", "ULTRASOUND", "MAMMOGRAPHY", "OTHER"]),
  bodyPart: z.string().trim().min(2, "Enter the body part").max(100, "Use at most 100 characters"),
  clinicalIndication: z
    .string()
    .trim()
    .min(3, "Enter the clinical indication")
    .max(1000, "Use at most 1000 characters"),
  referringPhysician: z
    .string()
    .trim()
    .max(150, "Use at most 150 characters")
    .optional()
    .transform((value) => (value === undefined || value === "" ? undefined : value)),
  priority: z.enum(["ROUTINE", "URGENT", "STAT"]).default("ROUTINE"),
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  status: z.enum(["DRAFT", "SUBMITTED", "IN_REVIEW", "REPORTED", "CANCELLED", "RETURNED"]).optional(),
});