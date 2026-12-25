import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { authenticateUpload } from "@/auth/upload-token";
import { rejectUntrustedOrigin } from "@/auth/origin";
import { getRequestMeta } from "@/auth/audit";
import { getStorage } from "@/storage";
import { importStoredFile, removeFromViewerIfUnused } from "@/viewer/import";
import { InvalidDicomError, ViewerUnavailableError, viewerConfigured } from "@/viewer/orthanc";
import { newFileId, studyFileKey } from "@/storage/keys";
import {
  HEADER_BYTES_NEEDED,
  MAX_FILE_BYTES,
  MAX_FILES_PER_STUDY,
  detectFile,
  sanitizeFileName,
  type DetectedFile,
} from "@/storage/policy";

class UploadRejected extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

function requireSupported(header: Buffer): DetectedFile {
  const detected = detectFile(header);
  if (!detected) {
    throw new UploadRejected(415, "Unsupported file type. Upload DICOM, JPEG, PNG or PDF files.");
  }
  return detected;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rejected = rejectUntrustedOrigin(request);
  if (rejected) return rejected;

   const { id } = await params;
  if (!isUuid(id)) return fail("Study not found.", 404);

  const auth = await authenticateUpload(request, id);
  if (!auth.ok) return auth.response;
  const facilityId = auth.user.facility?.id;
  if (!facilityId) return fail("Not allowed.", 403);

  // Cheap early rejection; the streaming limit below is the real guarantee.
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) {
    return fail("The file is larger than the 500 MB limit.", 413);
  }
  if (!request.body) return fail("No file received.", 400);

  const study = await prisma.study.findFirst({
    where: { id, patient: { facilityId } },
    select: { id: true, status: true, _count: { select: { files: true } } },
  });
  if (!study) return fail("Study not found.", 404);
  if (study.status !== "DRAFT" && study.status !== "RETURNED") {
    return fail("This study no longer accepts files.", 409);
  }  
  if (study._count.files >= MAX_FILES_PER_STUDY) {
    return fail(`A study can hold at most ${MAX_FILES_PER_STUDY} files.`, 409);
  }

  let rawName = request.headers.get("x-file-name") ?? "";
  try {
    rawName = decodeURIComponent(rawName);
  } catch {
    // keep the raw value
  }
  const originalFileName = sanitizeFileName(rawName);

  // The key uses ids only. Never the filename, never patient data.
  const fileId = newFileId();
  const storageKey = studyFileKey(study.id, fileId);
  const storage = getStorage();

  const state = {
    size: 0,
    header: Buffer.alloc(0),
    detected: null as DetectedFile | null,
    hash: createHash("sha256"),
  };

  // Passes bytes through while counting, hashing and checking the type.
  async function* inspect(source: AsyncIterable<Uint8Array>) {
    for await (const chunk of source) {
      const buf = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      state.size += buf.length;
      if (state.size > MAX_FILE_BYTES) {
        throw new UploadRejected(413, "The file is larger than the 500 MB limit.");
      }
      if (!state.detected) {
        const need = HEADER_BYTES_NEEDED - state.header.length;
        state.header = Buffer.concat([state.header, buf.subarray(0, need)]);
        if (state.header.length >= HEADER_BYTES_NEEDED) {
          state.detected = requireSupported(state.header);
        }
      }
      state.hash.update(buf);
      yield buf;
    }
    // Files shorter than the header (or empty files) are decided at the end.
    if (!state.detected) state.detected = requireSupported(state.header);
  }

  const body = Readable.fromWeb(request.body as unknown as NodeWebReadableStream);

  let info: { sizeBytes: number };
  try {
    // LocalStorage.put writes to a temp file and renames on success,
    // and removes the temp file if anything fails.
    info = await storage.put(storageKey, Readable.from(inspect(body), { objectMode: false }));
  } catch (error) {
    if (error instanceof UploadRejected) return fail(error.message, error.status);
    throw error;
  }

  const detected = state.detected;
  if (!detected || info.sizeBytes !== state.size) {
    await storage.delete(storageKey).catch(() => undefined);
    return fail("The upload could not be verified. Please try again.", 500);
  }
    const checksum = state.hash.digest("hex");

  // DICOM files also go to the image service so the radiologist can open them in the viewer.
  // A file the image service refuses is not valid DICOM and is rejected. If the service is only
  // unavailable the file is kept and prepared later ("Prepare viewer" on the study page).
  let viewer: { instanceId: string; studyUid: string } | null = null;
    if (detected.kind === "DICOM" && viewerConfigured())  {
    try {
      viewer = await importStoredFile(storageKey);
    } catch (error) {
      if (error instanceof InvalidDicomError) {
        await storage.delete(storageKey).catch(() => undefined);
        return fail("This file is not a valid DICOM file.", 422);
      }
      if (!(error instanceof ViewerUnavailableError)) {
        await storage.delete(storageKey).catch(() => undefined);
        throw error;
      }
      console.error("The image service was unavailable during an upload:", error.message);
    }
  }

  const { ipAddress, userAgent } = await getRequestMeta();

  try {
    await prisma.$transaction(async (tx) => {
      // The study may have been submitted while this file was uploading.
      const stillDraft = await tx.study.findFirst({
        where: { id: study.id, status: { in: ["DRAFT", "RETURNED"] }, patient: { facilityId } },
        select: { id: true },
      });
      if (!stillDraft) throw new UploadRejected(409, "This study no longer accepts files.");

      await tx.studyFile.create({
        data: {
          id: fileId,
          studyId: study.id,
          kind: detected.kind,
          originalFileName,
          mimeType: detected.mimeType,
          sizeBytes: BigInt(state.size),
          storageKey,
          checksumSha256: checksum,
          dicomStudyUid: viewer?.studyUid ?? null,
          orthancInstanceId: viewer?.instanceId ?? null,
          uploadedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: auth.user.id,
          action: "CREATE",
          entityType: "StudyFile",
          entityId: fileId,
          metadata: { studyId: study.id, kind: detected.kind },
          ipAddress,
          userAgent,
        },
      });
    });
  } catch (error) {
    // The row was not recorded, so the stored object must not stay behind.
    await storage.delete(storageKey).catch(() => undefined);
    if (viewer) await removeFromViewerIfUnused(viewer.instanceId);
    if (error instanceof UploadRejected) return fail(error.message, error.status);
    throw error;
  }

  return NextResponse.json(
    {
      ok: true,
      file: { id: fileId, kind: detected.kind, originalFileName, sizeBytes: state.size },
    },
    { status: 201 },
  );
}


export async function OPTIONS() {
  return new Response(null, { status: 204 });
}