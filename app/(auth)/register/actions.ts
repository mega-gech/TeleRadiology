"use server";

import { redirect } from "next/navigation";
import  prisma  from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { getRequestMeta } from "@/lib/auth/audit";
import { registerSchema } from "@/lib/auth/validation";

export type RegisterState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

// Fields echoed back after an error. Passwords are never echoed.
const KEPT_FIELDS = [
  "facilityName", "facilityType", "licenseNumber", "phone",
  "addressLine", "city", "region", "fullName", "email",
] as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export async function registerAction(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const raw = Object.fromEntries(formData);
  const values: Record<string, string> = {};
  for (const key of KEPT_FIELDS) {
    const value = raw[key];
    values[key] = typeof value === "string" ? value : "";
  }

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { fieldErrors, values };
  }
  
  const data = parsed.data;

  const passwordHash = await hashPassword(data.password); // slow: done before the transaction
  const { ipAddress, userAgent } = await getRequestMeta();

  try {
    await prisma.$transaction(async (tx) => {
      const facility = await tx.facility.create({
        data: {
          name: data.facilityName,
          type: data.facilityType,
          // status defaults to PENDING
          licenseNumber: data.licenseNumber,
          phone: data.phone,
          addressLine: data.addressLine,
          city: data.city,
          region: data.region,
          users: {
            create: {
              role: "FACILITY_STAFF",
              fullName: data.fullName,
              email: data.email,
              passwordHash,
            },
          },
        },
        select: { id: true, users: { select: { id: true } } },
      });

      const admins = await tx.user.findMany({
        where: { role: "ADMIN", isActive: true },
        select: { id: true },
      });
      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            type: "FACILITY_REGISTERED" as const,
            title: "New facility registration",
            message: `${data.facilityName} has registered and is awaiting approval.`,
            facilityId: facility.id,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          userId: facility.users[0].id,
          action: "CREATE",
          entityType: "Facility",
          entityId: facility.id,
          ipAddress,
          userAgent,
        },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Deliberately vague: does not say whether the email or the license was taken.
      return {
        error:
          "Registration could not be completed with these details. If your facility or email is already registered, sign in or contact support.",
        values,
      };
    }
    throw error;
  }

  redirect("/login?registered=1");
}