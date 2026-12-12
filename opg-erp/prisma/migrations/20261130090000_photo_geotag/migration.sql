-- A live photo now carries where it was taken. Uploaded files stay NULL on purpose:
-- a location is only trustworthy when the camera produced the image on the spot.
ALTER TABLE "FileObject" ADD COLUMN IF NOT EXISTS "source"     TEXT;
ALTER TABLE "FileObject" ADD COLUMN IF NOT EXISTS "lat"        DECIMAL(10,7);
ALTER TABLE "FileObject" ADD COLUMN IF NOT EXISTS "lng"        DECIMAL(10,7);
ALTER TABLE "FileObject" ADD COLUMN IF NOT EXISTS "accuracyM"  INTEGER;
ALTER TABLE "FileObject" ADD COLUMN IF NOT EXISTS "capturedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "FileObject_source_idx" ON "FileObject" ("source");
