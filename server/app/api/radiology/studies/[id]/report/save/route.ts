import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { saveReportSchema } from "@/reports/validation";

function fail(error: string, status: number, code?: string) {
  return NextResponse.json({ ok: false, error, ...(code ? { code } : {}) }, { status });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const parsed = saveReportSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.", 400);
  const data = parsed.data;
  const expected = new Date(data.expectedUpdatedAt);

  const outcome = await prisma.$transaction(async (tx) => {
    const report = await tx.report.findFirst({
      where: { studyId: id, study: { status: { in: ["IN_REVIEW", "REPORTED"] } } },
      select: { id: true, status: true },
    });
    if (!report) return { kind: "not_found" } as const;
    if (report.status !== "DRAFT") return { kind: "locked" } as const;

    // Succeeds only if nobody (another tab) changed the draft since the caller last saw it.
    const changed = await tx.report.updateMany({
      where: { id: report.id, status: "DRAFT", updatedAt: expected },
      data: {
        technique: data.technique.trim() || null,
        findings: data.findings.trim(),
        impression: data.impression.trim(),
        recommendations: data.recommendations.trim() || null,
      },
    });
    if (changed.count === 0) return { kind: "stale" } as const;

    const fresh = await tx.report.findUniqueOrThrow({
      where: { id: report.id },
      select: { updatedAt: true },
    });
    return { kind: "ok", updatedAt: fresh.updatedAt } as const;
  });

  if (outcome.kind === "not_found") return fail("Report not found.", 404);
  if (outcome.kind === "locked") {
    return fail("This report is no longer a draft. Reload the page.", 409, "LOCKED");
  }
  if (outcome.kind === "stale") {
    return fail(
      "This report was changed in another tab or window. Reload the page to continue.",
      409,
      "STALE",
    );
  }
  return NextResponse.json({ ok: true, updatedAt: outcome.updatedAt.toISOString() });
}