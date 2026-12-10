export const MODALITY_LABELS = {
  XRAY: "X-ray",
  CT: "CT",
  MRI: "MRI",
  ULTRASOUND: "Ultrasound",
  MAMMOGRAPHY: "Mammography",
  OTHER: "Other",
} as const;

export const PRIORITY_LABELS = {
  ROUTINE: "Routine",
  URGENT: "Urgent",
  STAT: "STAT",
} as const;

export const STATUS_LABELS = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  IN_REVIEW: "In review",
  REPORTED: "Reported",
  CANCELLED: "Cancelled",
} as const;

export const STATUS_STYLES = {
  DRAFT: "bg-slate-100 text-slate-700",
  SUBMITTED: "bg-sky-100 text-sky-800",
  IN_REVIEW: "bg-amber-100 text-amber-800",
  REPORTED: "bg-green-100 text-green-800",
  CANCELLED: "bg-red-100 text-red-800",
} as const;

export const KIND_LABELS = {
  DICOM: "DICOM",
  IMAGE: "Image",
  DOCUMENT: "Document",
} as const;

export type Modality = keyof typeof MODALITY_LABELS;
export type Priority = keyof typeof PRIORITY_LABELS;
export type StudyStatus = keyof typeof STATUS_LABELS;
export type FileKind = keyof typeof KIND_LABELS;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}