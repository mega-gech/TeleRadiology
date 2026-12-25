import "server-only";
import { Readable } from "node:stream";
import { isDicomUid } from "./uid";

export class ViewerUnavailableError extends Error {}
export class InvalidDicomError extends Error {}

export function viewerConfigured(): boolean {
  return Boolean(
    process.env.ORTHANC_URL && process.env.ORTHANC_USER && process.env.ORTHANC_PASSWORD,
  );
}

function settings() {
  const baseUrl = process.env.ORTHANC_URL;
  const user = process.env.ORTHANC_USER;
  const password = process.env.ORTHANC_PASSWORD;
  if (!baseUrl || !user || !password) {
    throw new ViewerUnavailableError("The image service is not configured on this server.");
  }
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    auth: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
  };
}

/** Calls the image service. Network failures become ViewerUnavailableError. */
export async function orthancRequest(
  path: string,
  init: RequestInit & { duplex?: "half" } = {},
): Promise<Response> {
  const { baseUrl, auth } = settings();
  const headers = new Headers(init.headers);
  headers.set("authorization", auth);
  // Keeps lengths honest: Node would otherwise decompress and leave a stale Content-Length.
  headers.set("accept-encoding", "identity");
  try {
    return await fetch(`${baseUrl}${path}`, { ...init, headers, cache: "no-store" });
  } catch {
    throw new ViewerUnavailableError("The image service is unreachable.");
  }
}

export async function deleteInstance(instanceId: string): Promise<void> {
  try {
    const response = await orthancRequest(`/instances/${encodeURIComponent(instanceId)}`, {
      method: "DELETE",
    });
    await response.body?.cancel();
  } catch (error) {
    console.error("Could not delete an instance from the image service:", error);
  }
}

/** Sends one DICOM file to the image service and returns its ids. */
export async function importDicomStream(
  body: Readable,
): Promise<{ instanceId: string; studyUid: string }> {
  const response = await orthancRequest("/instances", {
    method: "POST",
    headers: { "content-type": "application/dicom" },
    body: Readable.toWeb(body) as unknown as ReadableStream,
    duplex: "half",
  });

  if (response.status === 400) {
    await response.body?.cancel();
    throw new InvalidDicomError("The file is not valid DICOM.");
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ViewerUnavailableError(`The image service answered ${response.status}.`);
  }

  const info = (await response.json()) as {
    ID?: string;
    ParentStudy?: string;
    Status?: string;
  };
  if (!info.ID || !info.ParentStudy) {
    throw new ViewerUnavailableError("Unexpected answer from the image service.");
  }

  const studyResponse = await orthancRequest(`/studies/${encodeURIComponent(info.ParentStudy)}`);
  if (!studyResponse.ok) {
    await studyResponse.body?.cancel();
    throw new ViewerUnavailableError(`The image service answered ${studyResponse.status}.`);
  }
  const study = (await studyResponse.json()) as {
    MainDicomTags?: { StudyInstanceUID?: string };
  };
  const studyUid = study.MainDicomTags?.StudyInstanceUID;

  if (!studyUid || !isDicomUid(studyUid)) {
    // Only remove what this call created, never an instance that already existed.
    if (info.Status === "Success") await deleteInstance(info.ID);
    throw new InvalidDicomError("The file has no valid study identifier.");
  }

  return { instanceId: info.ID, studyUid };
}