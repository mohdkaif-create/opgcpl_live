-- A duplicate survey is no longer saved and flagged; it is refused, and can only be taken as a
-- deliberate override that supersedes the earlier record. The old row stays for the record.
ALTER TABLE "SurveyRecord" ADD COLUMN IF NOT EXISTS "supersededById" TEXT;
ALTER TABLE "SurveyRecord" ADD COLUMN IF NOT EXISTS "overriddenBy"   TEXT;
ALTER TABLE "SurveyRecord" ADD COLUMN IF NOT EXISTS "overrideReason" TEXT;
CREATE INDEX IF NOT EXISTS "SurveyRecord_supersededById_idx" ON "SurveyRecord" ("supersededById");
