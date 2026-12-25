import nodemailer, { type Transporter } from "nodemailer";
import { getSmtpSettings } from "./config";

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email is not configured on the server.");
  }
}

const globalForMail = globalThis as unknown as {
  mailTransport?: Transporter;
  mailTransportConfig?: string;
};

function getTransport(): { transport: Transporter; from: string } {
  const settings = getSmtpSettings();
  if (!settings) throw new EmailNotConfiguredError();

  const configKey = JSON.stringify([
    settings.host,
    settings.port,
    settings.secure,
    settings.user,
    settings.password,
  ]);
  if (!globalForMail.mailTransport || globalForMail.mailTransportConfig !== configKey) {
    globalForMail.mailTransport?.close();
    globalForMail.mailTransport = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      // On port 587 the connection must upgrade to TLS or fail. It never falls back to plain text.
      requireTLS: !settings.secure,
      auth: { user: settings.user, pass: settings.password },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    globalForMail.mailTransportConfig = configKey;
  }
  return { transport: globalForMail.mailTransport, from: settings.from };
}

/** Checks the connection and the login without sending anything. */
export async function verifyMailServer(): Promise<void> {
  await getTransport().transport.verify();
}

export async function sendPlainEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const { transport, from } = getTransport();
  await transport.sendMail({
    from,
    to: input.to,
    subject: input.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
    text: input.text,
  });
}

function errorFields(error: unknown): { code?: string; responseCode?: number; message?: string } {
  const e = error as { code?: unknown; responseCode?: unknown; message?: unknown } | null;
  return {
    code: typeof e?.code === "string" ? e.code : undefined,
    responseCode: typeof e?.responseCode === "number" ? e.responseCode : undefined,
    message: typeof e?.message === "string" ? e.message : undefined,
  };
}

/** Short technical text stored with a failed email. It never contains the password. */
export function errorSummary(error: unknown): string {
  const { code, responseCode, message } = errorFields(error);
  const head = [code ?? "ERROR", responseCode ? `(${responseCode})` : ""].filter(Boolean).join(" ");
  return `${head}: ${(message ?? "unknown error").slice(0, 300)}`;
}

/** Plain-language explanation for the administrator's test button. */
export function describeEmailError(error: unknown): string {
  if (error instanceof EmailNotConfiguredError) {
    return "Email is not configured. Set the SMTP_* values in server/.env and restart the server.";
  }
  const { code, responseCode } = errorFields(error);
  if (code === "EAUTH") {
    return "The mail server rejected the username or app password. Check SMTP_USER and SMTP_PASSWORD, and that 2-Step Verification and the app password are set up.";
  }
  if (code === "ECONNECTION" || code === "ETIMEDOUT" || code === "ESOCKET" || code === "EDNS") {
    return "Could not connect to the mail server. Check SMTP_HOST, SMTP_PORT, SMTP_SECURE and the internet connection.";
  }
  if (code === "EENVELOPE") return "The mail server rejected the recipient address.";
  return `The mail server reported an error${responseCode ? ` (${responseCode})` : ""}. See the server log for details.`;
}
