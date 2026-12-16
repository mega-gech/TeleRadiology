// A DICOM UID is digits separated by single dots, at most 64 characters.
export const UID_SOURCE = "[0-9]+(?:\\.[0-9]+)*";
const UID_REGEX = new RegExp(`^${UID_SOURCE}$`);

export function isDicomUid(value: string): boolean {
  return value.length > 0 && value.length <= 64 && UID_REGEX.test(value);
}