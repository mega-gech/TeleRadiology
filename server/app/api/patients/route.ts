import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { isUniqueViolation } from "@/lib/db-errors";
import {
  createPatientSchema,
  listQuerySchema,
  parseDateOnly,
} from "@/patients/validation";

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
    archived: params.get("archived") ?? undefined,
  });
  if (!parsed.success) return fail("Invalid search.", 400);
  const { q, page, archived } = parsed.data;

  // facilityId always comes from the session, never from the request.
  const where = {
    facilityId,
    archivedAt: archived === "true" ? { not: null } : null,
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" as const } },
            { medicalRecordNumber: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, patients] = await prisma.$transaction([
    prisma.patient.count({ where }),
    prisma.patient.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        medicalRecordNumber: true,
        fullName: true,
        dateOfBirth: true,
        sex: true,
        phone: true,
        archivedAt: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({ patients, total, page, pageSize: PAGE_SIZE });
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

  const parsed = createPatientSchema.safeParse(body);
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

  const dateOfBirth = parseDateOnly(data.dateOfBirth);
  if (!dateOfBirth) return fail("Enter a valid date of birth.", 400);

  const duplicate = {
    ok: false,
    error: "Please correct the highlighted fields.",
    fieldErrors: {
      medicalRecordNumber: "This record number is already registered at your facility.",
    },
  };

  // Friendly pre-check; the database unique constraint below is the real guarantee.
  const existing = await prisma.patient.findUnique({
    where: {
      facilityId_medicalRecordNumber: {
        facilityId,
        medicalRecordNumber: data.medicalRecordNumber,
      },
    },
    select: { id: true },
  });
  if (existing) return NextResponse.json(duplicate, { status: 409 });

  const { ipAddress, userAgent } = await getRequestMeta();

  try {
    const patient = await prisma.$transaction(async (tx) => {
      const created = await tx.patient.create({
        data: {
          facilityId,
          medicalRecordNumber: data.medicalRecordNumber,
          fullName: data.fullName,
          dateOfBirth,
          sex: data.sex,
          phone: data.phone,
        },
        select: { id: true },
      });

      // The audit row holds the record id only, never the patient's personal data.
      await tx.auditLog.create({
        data: {
          userId: auth.user.id,
          action: "CREATE",
          entityType: "Patient",
          entityId: created.id,
          ipAddress,
          userAgent,
        },
      });

      return created;
    });

    return NextResponse.json({ ok: true, id: patient.id }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Two staff members submitted the same number at the same moment.
      return NextResponse.json(duplicate, { status: 409 });
    }
    throw error;
  }
}