-- CreateEnum
CREATE TYPE "PracticeJobRunner" AS ENUM ('WORKER', 'CLAUDE_CODE');

-- AlterTable
ALTER TABLE "practice_job" ADD COLUMN "runner" "PracticeJobRunner" NOT NULL DEFAULT 'WORKER';
