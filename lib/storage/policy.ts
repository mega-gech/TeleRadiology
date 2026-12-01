export type DetectedFileKind = "DICOM" | "IMAGE" | "DOCUMENT";

export interface DetectedFile {
  kind: DetectedFileKind;
  mimeType: string;
}

// Limits are policy, so they live in one place and are easy to change.
export const MAX_FILE_BYTES = 500 * 1024 * 1024; // 500 MB per file
// A CT series is often hundreds of separate slice files, so this is generous.
export const MAX_FILES_PER_STUDY = 2000;
// Enough leading bytes to detect every supported type (DICOM needs 132).
export const HEADER_BYTES_NEEDED = 132;

/** Detects the real file type from its first bytes; returns null if unsupported. */
export function detectFile(header: Buffer): DetectedFile | null {
  if (header.length >= 132 && header.toString("latin1", 128, 132) === "DICM") {
    return { kind: "DICOM", mimeType: "application/dicom" };
  }
  if (
    header.length >= 3 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff
  ) {
    return { kind: "IMAGE", mimeType: "image/jpeg" };
  }
  if (
    header.length >= 8 &&
    header.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  ) {
    return { kind: "IMAGE", mimeType: "image/png" };
  }
  if (header.length >= 5 && header.toString("latin1", 0, 5) === "%PDF-") {
    return { kind: "DOCUMENT", mimeType: "application/pdf" };
  }
  return null;
}

/** Makes a user-supplied filename safe to store as metadata and show in the UI. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  return cleaned === "" || cleaned === "." || cleaned === ".." ? "unnamed" : cleaned;
}