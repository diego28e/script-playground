-- AlterTable
ALTER TABLE "lesson" ADD COLUMN "levels" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "targetLevel" TEXT,
ADD COLUMN "difficulty" TEXT;
