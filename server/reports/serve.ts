import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRequestMeta } from "@/auth/audit";
import { getStorage } from "@/storage";

export async function streamReportPdf(input: {
  userId: string;
  reportId: string;
  studyId: string;
  studyNumber: number;
  storageKey: string;
}): Promise<Response> {
  const storage = getStorage();
  const info = await storage.head(input.storageKey);
  if (!info) {
    return NextResponse.json(
      { ok: false, error: "The report file is missing. Contact support." },
      { status: 410 },
    );
  }
  const stream = await storage.get(input.storageKey);

  try {
    const { ipAddress, userAgent } = await getRequestMeta();
    await prisma.auditLog.create({
      data: {
        userId: input.userId,
        action: "DOWNLOAD",
        entityType: "Report",
        entityId: input.reportId,
        metadata: { studyId: input.studyId },
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    stream.destroy();
    throw error;
  }

  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(info.sizeBytes),
      "Content-Disposition": `attachment; filename="report-study-${input.studyNumber}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}