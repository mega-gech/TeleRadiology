import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { signUploadToken } from "@/auth/upload-token";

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
  if (!isUuid(id)) return fail("Study not found.", 404);

  // Only a study of the caller's own facility that still accepts files.
  const study = await prisma.study.findFirst({
    where: { id, patient: { facilityId }, status: { in: ["DRAFT", "RETURNED"] } },
    select: { id: true },
  });
  if (!study) return fail("Study not found or no longer accepts files.", 404);

  return NextResponse.json({ ok: true, token: await signUploadToken(auth.user.id, study.id) });
}