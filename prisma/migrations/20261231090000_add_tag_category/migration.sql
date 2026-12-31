-- CreateEnum
CREATE TYPE "TagCategory" AS ENUM ('GENRE', 'CREATOR', 'PLATFORM', 'YEAR', 'OTHER');

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN "category" "TagCategory" NOT NULL DEFAULT 'OTHER';
