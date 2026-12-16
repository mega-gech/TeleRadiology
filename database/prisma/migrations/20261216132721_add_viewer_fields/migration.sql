-- AlterTable
ALTER TABLE "study_files" ADD COLUMN     "dicomStudyUid" TEXT,
ADD COLUMN     "orthancInstanceId" TEXT;

-- CreateIndex
CREATE INDEX "study_files_dicomStudyUid_idx" ON "study_files"("dicomStudyUid");

-- CreateIndex
CREATE INDEX "study_files_orthancInstanceId_idx" ON "study_files"("orthancInstanceId");
