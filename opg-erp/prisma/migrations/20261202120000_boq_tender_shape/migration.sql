-- A tender BOQ carries an item code and numbers its rows in two levels ("1" heading, "1.01" item).
-- Category stops being a list of our own and becomes the heading's own wording, so an imported
-- BOQ reads exactly as the department wrote it.
ALTER TABLE "BoqItem" ADD COLUMN IF NOT EXISTS "parentSrNo" TEXT;
ALTER TABLE "BoqItem" ADD COLUMN IF NOT EXISTS "itemCode"   TEXT;
ALTER TABLE "BoqItem" ALTER COLUMN "category" SET DEFAULT '';
CREATE INDEX IF NOT EXISTS "BoqItem_parentSrNo_idx" ON "BoqItem" ("schemeId", "parentSrNo");
