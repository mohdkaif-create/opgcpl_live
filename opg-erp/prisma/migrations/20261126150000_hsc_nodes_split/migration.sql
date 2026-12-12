-- Start node and end node kept separately on an HSC installation.
-- The old single "nodes" text stays for records entered before this change.
ALTER TABLE "HscInstallation" ADD COLUMN IF NOT EXISTS "startNode" TEXT;
ALTER TABLE "HscInstallation" ADD COLUMN IF NOT EXISTS "endNode"   TEXT;

-- Split anything already stored as "A - B", "A to B", "A / B" or "A → B".
UPDATE "HscInstallation"
   SET "startNode" = btrim(split_part(regexp_replace("nodes", '\s*(→|->|to|–|—|/|,)\s*', '|', 'gi'), '|', 1)),
       "endNode"   = btrim(split_part(regexp_replace("nodes", '\s*(→|->|to|–|—|/|,)\s*', '|', 'gi'), '|', 2))
 WHERE "nodes" IS NOT NULL AND "startNode" IS NULL;
