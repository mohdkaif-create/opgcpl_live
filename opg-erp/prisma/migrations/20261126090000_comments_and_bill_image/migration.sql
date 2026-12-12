-- Comments thread on any record (used on MB records first).
CREATE TABLE IF NOT EXISTS "Comment" (
  "id"          TEXT PRIMARY KEY,
  "entityType"  TEXT NOT NULL,
  "entityId"    TEXT NOT NULL,
  "body"        TEXT NOT NULL,
  "authorId"    TEXT,
  "authorEmail" TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "Comment_entity_idx" ON "Comment" ("entityType", "entityId", "createdAt");

-- Scan / photo of the signed RA bill, shown from the MB record it was billed in.
ALTER TABLE "RaBill" ADD COLUMN IF NOT EXISTS "imageId" TEXT;
