import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiRole } from "@/auth/api";
import { worklistQuerySchema } from "@/radiology/validation";

const PAGE_SIZE = 25;
const OPEN_STATUSES: ("SUBMITTED" | "IN_REVIEW")[] = ["SUBMITTED", "IN_REVIEW"];

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(request: Request) {
  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const params = new URL(request.url).searchParams;
  const parsed = worklistQuerySchema.safeParse({
    q: params.get("q") ?? undefined,
    page: params.get("page") ?? undefined,
    status: params.get("status") || undefined,
  });
  if (!parsed.success) return fail("Invalid search.", 400);
  const { q, page, status } = parsed.data;

  // Drafts never appear: only these statuses can ever match.
  const search = q
    ? {
        OR: [
          { patient: { fullName: { contains: q, mode: "insensitive" as const } } },
          { patient: { medicalRecordNumber: { contains: q, mode: "insensitive" as const } } },
          { patient: { facility: { name: { contains: q, mode: "insensitive" as const } } } },
          ...(/^\d{1,9}$/.test(q) ? [{ studyNumber: Number(q) }] : []),
        ],
      }
    : {};

  const where = {
    status: status === undefined ? { in: OPEN_STATUSES } : status,
    ...search,
  };

  // Open work: STAT first, then oldest first. Other tabs: newest first.
  const orderBy =
    status === undefined
      ? [{ priority: "desc" as const }, { submittedAt: "asc" as const }]
      : [{ submittedAt: "desc" as const }];

  const [total, studies] = await prisma.$transaction([
    prisma.study.count({ where }),
    prisma.study.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        studyNumber: true,
        modality: true,
        bodyPart: true,
        priority: true,
        status: true,
        submittedAt: true,
        patient: {
          select: {
            fullName: true,
            medicalRecordNumber: true,
            facility: { select: { name: true } },
          },
        },
        _count: { select: { files: true } },
      },
    }),
  ]);

  return NextResponse.json({ studies, total, page, pageSize: PAGE_SIZE });
}