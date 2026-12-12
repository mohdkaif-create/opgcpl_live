-- A description box under each item, and a stable line order that can be changed by drag and drop.
ALTER TABLE "DocumentLine" ADD COLUMN IF NOT EXISTS "details" TEXT;
ALTER TABLE "DocumentLine" ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0;

-- Existing documents keep the order their lines were stored in.
UPDATE "DocumentLine" dl SET "position" = r.rn
FROM (SELECT "id", (ROW_NUMBER() OVER (PARTITION BY "documentId" ORDER BY ctid) - 1)::int AS rn FROM "DocumentLine") r
WHERE dl."id" = r."id";

CREATE INDEX IF NOT EXISTS "DocumentLine_documentId_position_idx" ON "DocumentLine"("documentId", "position");
