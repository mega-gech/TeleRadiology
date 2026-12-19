const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where clicking a notification should lead. The link is built here from the user's
 * role, the type and the study id. It is never taken from a request.
 */
export function notificationHref(
  role: string,
  type: string,
  studyId: string | null,
): string {
  const id = studyId && UUID.test(studyId) ? studyId : null;

  if (role === "ADMIN") return "/admin/facilities";
  if (role === "RADIOLOGIST") {
    return id ? `/radiologist/studies/${id}` : "/radiologist/worklist";
  }
  if (role === "FACILITY_STAFF") {
    if (type === "FACILITY_APPROVED") return "/facility/patients";
    return id ? `/facility/studies/${id}` : "/facility/studies";
  }
  return "/dashboard";
}