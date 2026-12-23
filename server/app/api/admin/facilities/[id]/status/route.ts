import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { getSmtpSettings } from "@/email/config";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bodySchema = z.object({
  action: z.enum(["approve", "suspend", "reactivate"]),
});

const TRANSITIONS = {
  approve: { from: "PENDING", to: "ACTIVE" },
  suspend: { from: "ACTIVE", to: "SUSPENDED" },
  reactivate: { from: "SUSPENDED", to: "ACTIVE" },
} as const;

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("ADMIN");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID.test(id)) return fail("Facility not found.", 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail("Invalid request.", 400);

  const action = parsed.data.action;
  const transition = TRANSITIONS[action];
  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    // While email is configured, a facility cannot be approved before its contact confirmed the address.
    if (action === "approve" && getSmtpSettings()) {
      const verified = await tx.user.count({
        where: {
          facilityId: id,
          role: "FACILITY_STAFF",
          isActive: true,
          emailVerifiedAt: { not: null },
        },
      });
      if (verified === 0) {
        const exists = await tx.facility.findUnique({ where: { id }, select: { id: true } });
        return exists ? ({ kind: "unverified" } as const) : ({ kind: "not_found" } as const);
      }
    }

    // Guarded update: succeeds only if the facility is still in the expected state.
    const changed = await tx.facility.updateMany({
      where: { id, status: transition.from },
      data: { status: transition.to },
    });

    if (changed.count === 0) {
      const current = await tx.facility.findUnique({
        where: { id },
        select: { status: true },
      });
      return current ? ({ kind: "conflict" } as const) : ({ kind: "not_found" } as const);
    }

    if (action === "approve") {
      const facility = await tx.facility.findUniqueOrThrow({
        where: { id },
        select: { name: true },
      });
      const staff = await tx.user.findMany({
        where: { facilityId: id, role: "FACILITY_STAFF", isActive: true },
        select: { id: true },
      });
      if (staff.length > 0) {
        await tx.notification.createMany({
          data: staff.map((member) => ({
            userId: member.id,
            type: "FACILITY_APPROVED" as const,
            title: "Facility approved",
            message: `${facility.name} has been approved. You can now register patients and submit studies.`,
            facilityId: id,
          })),
        });
      }
    }

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "UPDATE",
        entityType: "Facility",
        entityId: id,
        metadata: { action, from: transition.from, to: transition.to },
        ipAddress,
        userAgent,
      },
    });

    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Facility not found.", 404);
  if (outcome.kind === "unverified") {
    return fail(
      "The contact's email address has not been verified yet. They received a verification email after registering.",
      422,
    );
  }
  if (outcome.kind === "conflict") {
    return fail(
      "This facility's status changed since you loaded the page. Refresh and try again.",
      409,
    );
  }
  return NextResponse.json({ ok: true, status: transition.to });
}