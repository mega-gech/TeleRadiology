import { z } from "zod";

// The same rules as registration. bcrypt only reads the first 72 bytes, so longer
// passwords are rejected instead of being silently truncated.
export const newPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password is too long (72 bytes maximum)",
  );