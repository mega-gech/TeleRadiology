import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { requireApiRole } from "@/auth/api";
import { getRequestMeta } from "@/auth/audit";
import { getStorage } from "@/storage";

// Only these can be shown inside the browser. DICOM and PDF always download.
const INLINE_TYPES = new Set(["image/jpeg", "image/png"]);
const SERVABLE_STATUSES: ("SUBMITTED" | "IN_REVIEW" | "REPORTED")[] = [
  "SUBMITTED",
  "IN_REVIEW",
  "REPORTED",
];

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

// RFC 5987 encoding so any filename is safe inside a header.
function encodeFileName(name: string): string {
  return encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const auth = await requireApiRole("RADIOLOGIST");
  if (!auth.ok) return auth.response;

  const { id, fileId } = await params;
  if (!isUuid(id) || !isUuid(fileId)) return fail("File not found.", 404);

  // The file must belong to THIS study, be fully uploaded, and the study must be visible.
  const file = await prisma.studyFile.findFirst({
    where: {
      id: fileId,
      studyId: id,
      uploadedAt: { not: null },
      study: { status: { in: SERVABLE_STATUSES } },
    },
    select: {
      id: true,
      originalFileName: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
    },
  });
  if (!file) return fail("File not found.", 404);

  const wantsDownload = new URL(request.url).searchParams.get("download") === "1";
  const inline = INLINE_TYPES.has(file.mimeType) && !wantsDownload;

  let stream: Readable;
  try {
    stream = await getStorage().get(file.storageKey);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return fail("The stored file is missing. Contact support.", 410);
    }
    throw error;
  }

  try {
    const { ipAddress, userAgent } = await getRequestMeta();
    await prisma.auditLog.create({
      data: {
        userId: auth.user.id,
        action: inline ? "VIEW" : "DOWNLOAD",
        entityType: "StudyFile",
        entityId: file.id,
        metadata: { studyId: id },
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
      "Content-Type": file.mimeType,
      "Content-Length": String(file.sizeBytes),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeFileName(file.originalFileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}