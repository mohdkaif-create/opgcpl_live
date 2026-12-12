-- Outgoing SMS. Rows are queued here first; a gateway picks them up once its credentials are configured.
CREATE TABLE IF NOT EXISTS "SmsMessage" (
  "id"         TEXT PRIMARY KEY,
  "phone"      TEXT NOT NULL,
  "body"       TEXT NOT NULL,
  "purpose"    TEXT NOT NULL,
  "entityType" TEXT,
  "entityId"   TEXT,
  "status"     TEXT NOT NULL DEFAULT 'QUEUED',
  "error"      TEXT,
  "sentAt"     TIMESTAMP(3),
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "SmsMessage_status_idx" ON "SmsMessage" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "SmsMessage_entity_idx" ON "SmsMessage" ("entityType", "entityId");
