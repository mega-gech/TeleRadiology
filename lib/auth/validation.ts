import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

// bcrypt only uses the first 72 bytes, so longer passwords are rejected, not truncated.
const newPassword = z
  .string()
  .min(6, "Use at least 6 characters")
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password is too long (72 bytes maximum)",
  );

// Blank optional inputs arrive as "" and must become undefined (NULL in the database).
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .transform((value) => (value === "" ? undefined : value));
}

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const registerSchema = z
  .object({
    facilityName: z.string().trim().min(2, "Enter the facility name").max(150),
    facilityType: z.enum(["HOSPITAL", "CLINIC", "DIAGNOSTIC_CENTER"]),
    licenseNumber: optionalText(100),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, "Enter a valid phone number"),
    addressLine: z.string().trim().min(2, "Enter the street address").max(200),
    city: z.string().trim().min(2, "Enter the city").max(100),
    region: optionalText(100),
    fullName: z.string().trim().min(2, "Enter your full name").max(150),
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });