ALTER TABLE "Company" ADD COLUMN "ownerId" TEXT;
ALTER TABLE "Document" ADD COLUMN "indexStatus" TEXT NOT NULL DEFAULT 'not_indexed';
ALTER TABLE "Document" ADD COLUMN "indexError" TEXT;
ALTER TABLE "Document" ADD COLUMN "indexStartedAt" TIMESTAMP(3);
ALTER TABLE "Document" ADD COLUMN "indexCompletedAt" TIMESTAMP(3);
ALTER TABLE "Memo" ADD COLUMN "action" TEXT;
ALTER TABLE "Memo" ADD COLUMN "horizon" TEXT;
ALTER TABLE "Memo" ADD COLUMN "confidence" INTEGER;
ALTER TABLE "Memo" ADD COLUMN "thesis" TEXT;
ALTER TABLE "Memo" ADD COLUMN "catalysts" JSONB;
ALTER TABLE "Memo" ADD COLUMN "falsifiers" JSONB;

UPDATE "Company"
SET "ownerId" = (SELECT "id" FROM "User" ORDER BY "createdAt" ASC LIMIT 1)
WHERE "ownerId" IS NULL
  AND EXISTS (SELECT 1 FROM "User");

UPDATE "Document"
SET "indexStatus" = 'indexed', "indexCompletedAt" = "indexedAt"
WHERE "indexedAt" IS NOT NULL;

CREATE INDEX "Company_ownerId_idx" ON "Company"("ownerId");
ALTER TABLE "Company" ADD CONSTRAINT "Company_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
