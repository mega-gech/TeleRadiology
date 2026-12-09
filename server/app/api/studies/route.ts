import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { createStudySchema, listQuerySchema } from "@/studies/validation";

const PAGE_SIZE = 20;

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(request: Request) {
  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  const params = new URL(request.url).searchParams;
  const parsed = listQuerySchema.safeParse({
    q: params.get("q") ?? undefined,
    page: params.get("page") ?? undefined,
    status: params.get("status") || undefined,
  });
  if (!parsed.success) return fail("Invalid search.", 400);
  const { q, page, status } = parsed.data;

  // A study belongs to a facility through its patient. facilityId comes from the session only.
  const where = {
    patient: {
      facilityId,
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" as const } },
              { medicalRecordNumber: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    ...(status ? { status } : {}),
  };

  const [total, studies] = await prisma.$transaction([
    prisma.study.count({ where }),
    prisma.study.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        studyNumber: true,
        modality: true,
        bodyPart: true,
        priority: true,
        status: true,
        createdAt: true,
        submittedAt: true,
        patient: { select: { fullName: true, medicalRecordNumber: true } },
        _count: { select: { files: true } },
      },
    }),
  ]);

  return NextResponse.json({ studies, total, page, pageSize: PAGE_SIZE });
}

export async function POST(request: Request) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("FACILITY_STAFF");
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }

  const parsed = createStudySchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json(
      { ok: false, error: "Please correct the highlighted fields.", fieldErrors },
      { status: 400 },
    );
  }
  const data = parsed.data;

  // The patient must belong to the caller's facility; otherwise it "does not exist".
  const patient = await prisma.patient.findFirst({
    where: { id: data.patientId, facilityId },
    select: { id: true, archivedAt: true },
  });
  if (!patient) return fail("Patient not found.", 404);
  if (patient.archivedAt) {
    return fail("This patient is archived. Restore the patient before creating a study.", 409);
  }

  const { ipAddress, userAgent } = await getRequestMeta();

  const study = await prisma.$transaction(async (tx) => {
    const created = await tx.study.create({
      data: {
        patientId: patient.id,
        createdById: auth.user.id,
        modality: data.modality,
        bodyPart: data.bodyPart,
        clinicalIndication: data.clinicalIndication,
        referringPhysician: data.referringPhysician,
        priority: data.priority,
        // status defaults to DRAFT; studyNumber is assigned by the database
      },
      select: { id: true },
    });

    await tx.auditLog.create({
      data: {
        userId: auth.user.id,
        action: "CREATE",
        entityType: "Study",
        entityId: created.id,
        ipAddress,
        userAgent,
      },
    });

    return created;
  });

  return NextResponse.json({ ok: true, id: study.id }, { status: 201 });
}