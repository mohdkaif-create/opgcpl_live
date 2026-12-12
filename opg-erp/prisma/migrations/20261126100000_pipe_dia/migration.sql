-- Pipe diameter on the distribution design master.
ALTER TABLE "DesignPipe" ADD COLUMN IF NOT EXISTS "dia" TEXT;
