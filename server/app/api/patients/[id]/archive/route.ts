import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { archiveSchema } from "@/patients/validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const { id } = await params;
  if (!UUID.test(id)) return fail("Patient not found.", 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const parsed = archiveSchema.safeParse(body);
  if (!parsed.success) return fail("Invalid request.", 400);

  const archiving = parsed.data.action === "archive";
  const { ipAddress, userAgent } = await getRequestMeta();

  const outcome = await prisma.$transaction(async (tx) => {
    // Both id AND facilityId are in the filter: another facility's patient
    // simply matches nothing, and we answer "not found".
    const changed = await tx.patient.updateMany({
      where: { id, facilityId, archivedAt: archiving ? null : { not: null } },
      data: { archivedAt: archiving ? new Date() : null },
    });

    if (changed.count === 0) {
      const mine = await tx.patient.findFirst({
        where: { id, facilityId },
        select: { id: true },
      });
      return mine ? ({ kind: "conflict" } as const) : ({ kind: "not_found" } as const);
    }

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "UPDATE",
        entityType: "Patient",
        entityId: id,
        metadata: { action: parsed.data.action },
        ipAddress,
        userAgent,
      },
    });

    return { kind: "ok" } as const;
  });

  if (outcome.kind === "not_found") return fail("Patient not found.", 404);
  if (outcome.kind === "conflict") {
    return fail("This patient was already updated. Refresh and try again.", 409);
  }
  return NextResponse.json({ ok: true });
}