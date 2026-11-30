-- CreateEnum
CREATE TYPE "LessonEditStatus" AS ENUM ('PROPOSED', 'APPROVED', 'DISCARDED', 'UNDONE');

-- CreateTable
CREATE TABLE "lesson_edit" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "requestedBy" TEXT,
    "request" TEXT NOT NULL,
    "summary" TEXT,
    "changes" JSONB NOT NULL,
    "before" TEXT NOT NULL,
    "after" TEXT NOT NULL,
    "model" TEXT,
    "status" "LessonEditStatus" NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "lesson_edit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lesson_edit_lessonId_createdAt_idx" ON "lesson_edit"("lessonId", "createdAt");

-- AddForeignKey
ALTER TABLE "lesson_edit" ADD CONSTRAINT "lesson_edit_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
