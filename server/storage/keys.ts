import { randomUUID } from "node:crypto";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Every valid key looks like  studies/<uuid>/<name>  or  reports/<uuid>/<name>.
// The last segment must start with a letter or digit, so ".." can never match.
export const STORAGE_KEY_PATTERN = /^(studies|reports)\/[0-9a-f-]{36}\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

function assertUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`${label} must be a lowercase UUID`);
  }
}

/** Use this as the explicit `id` when creating the StudyFile row. */
export function newFileId(): string {
  return randomUUID();
}

export function studyFileKey(studyId: string, fileId: string): string {
  assertUuid(studyId, "studyId");
  assertUuid(fileId, "fileId");
  return `studies/${studyId}/${fileId}`;
}

export function reportPdfKey(reportId: string, revisionNumber: number): string {
  assertUuid(reportId, "reportId");
  if (!Number.isInteger(revisionNumber) || revisionNumber < 1) {
    throw new Error("revisionNumber must be a positive integer");
  }
  // Each finalization attempt owns a distinct object. A losing concurrent
  // request can then clean up its own file without deleting the winner's PDF.
  return `reports/${reportId}/v${revisionNumber}-${randomUUID()}.pdf`;
}
