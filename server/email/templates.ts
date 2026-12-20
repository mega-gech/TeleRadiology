const PRIORITY_LABELS: Record<string, string> = {
  ROUTINE: "Routine",
  URGENT: "Urgent",
  STAT: "STAT",
};

type Input = {
  type: string;
  studyNumber: number | null;
  priority: string | null;
  link: string | null;
};

const FOOTER = [
  "You are receiving this because of your TeleRadiology account.",
  "For privacy, this email contains no patient information. Sign in to see the details.",
];

/** Fixed wording only. Nothing typed by a user is ever copied into an email. */
export function renderNotificationEmail(input: Input): { subject: string; text: string } | null {
  const study = input.studyNumber !== null ? `#${input.studyNumber}` : "";
  let subject: string;
  let body: string;

  switch (input.type) {
    case "FACILITY_REGISTERED":
      subject = "New facility registration";
      body = "A new facility has registered and is waiting for your approval.";
      break;
    case "FACILITY_APPROVED":
      subject = "Your facility has been approved";
      body = "Your facility registration has been approved. You can now sign in, register patients and submit studies.";
      break;
    case "STUDY_SUBMITTED": {
      const label = PRIORITY_LABELS[input.priority ?? ""] ?? "";
      subject = `${label ? `${label}: ` : ""}study ${study} to review`.trim();
      body = `${label ? `A ${label} study` : "A study"} ${study ? `(${study}) ` : ""}is waiting for review.`;
      break;
    }
    case "STUDY_RETURNED":
      subject = `Study ${study} was returned`.replace("  ", " ");
      body = `Study ${study} was returned by the radiologist. Open the study to see why, then fix it and resubmit.`.replace("  ", " ");
      break;
    case "REPORT_READY":
      subject = `Report ready for study ${study}`.replace("  ", " ");
      body = `The report for study ${study} is ready. Open the study to download it.`.replace("  ", " ");
      break;
    case "REPORT_AMENDED":
      subject = `Report amended for study ${study}`.replace("  ", " ");
      body = `The report for study ${study} was amended. Open the study to download the latest version.`.replace("  ", " ");
      break;
    default:
      return null;
  }

  const lines = [body, ""];
  if (input.link) lines.push(`Open it here: ${input.link}`, "");
  lines.push(...FOOTER);
  return { subject: `[TeleRadiology] ${subject}`, text: lines.join("\n") };
}