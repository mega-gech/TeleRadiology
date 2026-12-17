import "server-only";
import prisma from "@/lib/prisma";
import { getStorage } from "@/storage";
import { deleteInstance, importDicomStream } from "./orthanc";

/** Reads a stored file back and imports it into the image service. */
export async function importStoredFile(storageKey: string) {
  const stream = await getStorage().get(storageKey);
  try {
    return await importDicomStream(stream);
  } finally {
    stream.destroy();
  }
}

/** Deletes an instance from the image service unless another file still uses it. */
export async function removeFromViewerIfUnused(orthancInstanceId: string): Promise<void> {
  const stillUsed = await prisma.studyFile.count({ where: { orthancInstanceId } });
  if (stillUsed > 0) return;
  await deleteInstance(orthancInstanceId);
}