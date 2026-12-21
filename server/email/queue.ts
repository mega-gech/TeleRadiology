import prisma from "@/lib/prisma";
import { appBaseUrl, radiologistAlertPriorities } from "./config";
import { linkPath } from "./links";
import { renderNotificationEmail } from "./templates";

type Claimed = {
  id: string;
  userId: string;
  type: string;
  studyId: string | null;
  createdAt: Date;
};

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Turns new notifications into outbox rows. Claiming the notifications and creating the
 * rows happen in one transaction, so a crash can never mark a notification as handled
 * without its email having been queued.
 */
export async function queueNotificationEmails(): Promise<number> {
  const base = appBaseUrl();
  const alertPriorities = radiologistAlertPriorities();

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.$queryRaw<Claimed[]>`
      UPDATE "notifications"
      SET "emailQueuedAt" = now()
      WHERE "id" IN (
        SELECT "id" FROM "notifications"
        WHERE "emailQueuedAt" IS NULL
        ORDER BY "createdAt"
        LIMIT 50
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "id", "userId", "type"::text AS "type", "studyId", "createdAt"`;
    if (claimed.length === 0) return 0;

    const userIds = [...new Set(claimed.map((n) => n.userId))];
    const studyIds = [
      ...new Set(claimed.map((n) => n.studyId).filter((id): id is string => id !== null)),
    ];

    const users = await tx.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        facility: { select: { status: true } },
      },
    });
    const studies =
      studyIds.length > 0
        ? await tx.study.findMany({
            where: { id: { in: studyIds } },
            select: { id: true, studyNumber: true, priority: true },
          })
        : [];
    const userById = new Map(users.map((user) => [user.id, user]));
    const studyById = new Map(studies.map((study) => [study.id, study]));

    const rows: { toEmail: string; subject: string; textBody: string }[] = [];
    for (const n of claimed) {
      // Old notifications are never emailed (for example after email was switched on late).
      if (Date.now() - new Date(n.createdAt).getTime() > MAX_AGE_MS) continue;

      const user = userById.get(n.userId);
      if (!user || !user.isActive) continue;
      if (user.role === "FACILITY_STAFF" && user.facility?.status !== "ACTIVE") continue;

      const study = n.studyId ? studyById.get(n.studyId) : undefined;
      if (n.type === "STUDY_SUBMITTED" && (!study || !alertPriorities.has(study.priority))) {
        continue;
      }

      const path = linkPath(user.role, n.type, n.studyId);
      const email = renderNotificationEmail({
        type: n.type,
        studyNumber: study?.studyNumber ?? null,
        priority: study?.priority ?? null,
        link: base ? `${base}${path}` : null,
      });
      if (!email) continue;

      rows.push({ toEmail: user.email, subject: email.subject, textBody: email.text });
    }

    if (rows.length > 0) await tx.emailOutbox.createMany({ data: rows });
    return rows.length;
  });
}