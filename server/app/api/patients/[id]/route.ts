import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const { id } = await params;
  if (!isUuid(id)) return fail("Patient not found.", 404);

  // Both id AND facilityId in the filter: other facilities' patients simply do not exist for us.
  const patient = await prisma.patient.findFirst({
    where: { id, facilityId },
    select: {
      id: true,
      medicalRecordNumber: true,
      fullName: true,
      dateOfBirth: true,
      sex: true,
      archivedAt: true,
    },
  });
  if (!patient) return fail("Patient not found.", 404);

  return NextResponse.json({ patient });
}