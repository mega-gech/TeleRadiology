export type SmtpSettings = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};

/** Returns null when email is not (fully) configured. */
export function getSmtpSettings(): SmtpSettings | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  // Google shows app passwords in groups separated by spaces.
  const password = process.env.SMTP_PASSWORD?.replace(/\s+/g, "");
  const from = process.env.SMTP_FROM?.trim();
  if (!host || !user || !password || !from) return null;

  const port = Number(process.env.SMTP_PORT ?? "587");
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  const secure = (process.env.SMTP_SECURE ?? "false").trim().toLowerCase() === "true";
  return { host, port, secure, user, password, from };
}

/** The site's origin (no path), used to build links in emails. Null if unset or invalid. */
export function appBaseUrl(): string | null {
  const value = process.env.APP_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Study priorities that trigger an email to the radiologist. */
export function radiologistAlertPriorities(): Set<string> {
  const raw = process.env.EMAIL_RADIOLOGIST_PRIORITIES ?? "URGENT,STAT";
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toUpperCase())
      .filter((item) => ["ROUTINE", "URGENT", "STAT"].includes(item)),
  );
}