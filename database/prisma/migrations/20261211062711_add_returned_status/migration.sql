-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'STUDY_RETURNED';

-- AlterEnum
ALTER TYPE "StudyStatus" ADD VALUE 'RETURNED';

-- AlterTable
ALTER TABLE "studies" ADD COLUMN     "returnReason" TEXT,
ADD COLUMN     "returnedAt" TIMESTAMPTZ(3);
