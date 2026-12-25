
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRequestMeta } from "@/auth/audit";
import { hashPassword } from "@/auth/password";
import { registerSchema } from "@/auth/validation";
import { rejectUntrustedOrigin } from "@/auth/origin";

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    const values: Record<string, string> = {};
    const input = typeof raw === "object" && raw !== null
      ? raw as Record<string, unknown>
      : {};
    for (const key of [
      "facilityName", "facilityType", "licenseNumber", "phone",
      "addressLine", "city", "region", "fullName", "email",
    ] as const) {
      values[key] = typeof input[key] === "string" ? input[key] : "";
    }

    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ ok: false, fieldErrors, values }, { status: 400 });
  }

  const data = parsed.data;
  const passwordHash = await hashPassword(data.password);
  const { ipAddress, userAgent } = await getRequestMeta();

  try {
    await prisma.$transaction(async (tx) => {
      const facility = await tx.facility.create({
        data: {
          name: data.facilityName,
          type: data.facilityType,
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
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const values = {
        facilityName: data.facilityName,
        facilityType: data.facilityType,
        licenseNumber: data.licenseNumber ?? "",
        phone: data.phone,
        addressLine: data.addressLine,
        city: data.city,
        region: data.region ?? "",
        fullName: data.fullName,
        email: data.email,
      };
      return NextResponse.json({
        ok: false,
        error:
          "Registration could not be completed with these details. If your facility or email is already registered, sign in or contact support.",
        values,
      });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
