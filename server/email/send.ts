import prisma from "@/lib/prisma";
import { getSmtpSettings } from "./config";
import { EmailNotConfiguredError, errorSummary, sendPlainEmail } from "./mailer";

type Due = {
  id: string;
  toEmail: string;
  subject: string;
  textBody: string;
  attempts: number;
  futureCreatedAt: boolean;
};

const MAX_ATTEMPTS = 6;
// Minutes to wait after the 1st, 2nd, ... failed attempt.
const BACKOFF_MINUTES = [1, 5, 15, 60, 240];
const CONFIG_RETRY_MINUTES = 10;

function codeOf(error: unknown): { code?: string; responseCode?: number } {
  const e = error as { code?: unknown; responseCode?: unknown } | null;
  return {
    code: typeof e?.code === "string" ? e.code : undefined,
    responseCode: typeof e?.responseCode === "number" ? e.responseCode : undefined,
  };
}

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);

export async function sendDueEmails(): Promise<{ sent: number; failed: number }> {
  if (!getSmtpSettings()) return { sent: 0, failed: 0 };

  // Claims rows safely even if two servers run. Rows stuck in SENDING (a crash) are picked up again.
  const due = await prisma.$queryRaw<Due[]>`
    UPDATE "email_outbox"
    SET "status" = 'SENDING', "lockedAt" = now(), "attempts" = "attempts" + 1
    WHERE "id" IN (
      SELECT "id" FROM "email_outbox"
      WHERE ("status" = 'PENDING' AND (
          "nextAttemptAt" <= now()
          -- All current producers queue mail for immediate delivery. If the
          -- database clock was corrected backwards, a never-attempted row can
          -- have both default timestamps stranded in the future indefinitely.
          OR ("attempts" = 0 AND "createdAt" > now())
        ))
         OR ("status" = 'SENDING' AND "lockedAt" < now() - interval '10 minutes')
      ORDER BY "createdAt"
      LIMIT 10
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "toEmail", "subject", "textBody", "attempts",
      ("createdAt" > now()) AS "futureCreatedAt"`;

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < due.length; i += 1) {
    const mail = due[i];
    if (mail.futureCreatedAt) {
      console.warn(`[email] claiming future-dated initial outbox row ${mail.id}; check database clock history.`);
    }
    try {
      await sendPlainEmail({ to: mail.toEmail, subject: mail.subject, text: mail.textBody });
      await prisma.emailOutbox.update({
        where: { id: mail.id },
        // The body is wiped once sent, so no links or text linger in the database.
        data: { status: "SENT", sentAt: new Date(), lockedAt: null, lastError: null, textBody: "" },
      });
      sent += 1;
    } catch (error) {
      const { code, responseCode } = codeOf(error);
      const summary = errorSummary(error);
      console.error(`[email] sending ${mail.id} failed: ${code ?? "ERROR"} ${responseCode ?? ""}`);

      // A wrong login or missing settings affects every email. Keep them for later
      // without using up their attempts, and stop this round.
      if (error instanceof EmailNotConfiguredError || code === "EAUTH") {
        await prisma.emailOutbox.update({
          where: { id: mail.id },
          data: {
            status: "PENDING",
            lockedAt: null,
            lastError: summary,
            attempts: { decrement: 1 },
            nextAttemptAt: minutesFromNow(CONFIG_RETRY_MINUTES),
          },
        });
        const rest = due.slice(i + 1).map((item) => item.id);
        if (rest.length > 0) {
          await prisma.emailOutbox.updateMany({
            where: { id: { in: rest } },
            data: { status: "PENDING", lockedAt: null, attempts: { decrement: 1 } },
          });
        }
        break;
      }

      const permanent =
        code === "EENVELOPE" || (responseCode !== undefined && responseCode >= 500 && responseCode < 600);
      if (permanent || mail.attempts >= MAX_ATTEMPTS) {
        await prisma.emailOutbox.update({
          where: { id: mail.id },
          data: { status: "FAILED", lockedAt: null, lastError: summary, textBody: "" },
        });
        failed += 1;
      } else {
        const wait = BACKOFF_MINUTES[Math.min(mail.attempts - 1, BACKOFF_MINUTES.length - 1)];
        await prisma.emailOutbox.update({
          where: { id: mail.id },
          data: {
            status: "PENDING",
            lockedAt: null,
            lastError: summary,
            nextAttemptAt: minutesFromNow(wait),
          },
        });
      }
    }
  }

  return { sent, failed };
}
