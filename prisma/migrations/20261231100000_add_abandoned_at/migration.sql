-- AlterTable
ALTER TABLE "MediaItem" ADD COLUMN     "abandonedAt" TIMESTAMP(3);

-- Backfill: dla juz porzuconych pozycji data porzucenia = ostatnia zmiana (updatedAt),
-- dokladniejszej daty nie ma. Pozostale pozycje maja abandonedAt NULL.
UPDATE "MediaItem" SET "abandonedAt" = "updatedAt" WHERE "status" = 'ABANDONED';
