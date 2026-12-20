const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where an emailed link should lead. Built from the recipient's role, never from user input. */
export function linkPath(role: string, type: string, studyId: string | null): string {
  const id = studyId && UUID.test(studyId) ? studyId : null;

  if (role === "ADMIN") return "/admin/facilities";
  if (role === "RADIOLOGIST") return id ? `/radiologist/studies/${id}` : "/radiologist/worklist";
  if (role === "FACILITY_STAFF") {
    if (type === "FACILITY_APPROVED") return "/facility/patients";
    return id ? `/facility/studies/${id}` : "/facility/studies";
  }
  return "/dashboard";
}