-- Two rates on a measurement: the BOQ rate the department pays OPG stays on the BOQ item and
-- drives the department bill; poRate is what OPG pays the sub-contractor and drives the
-- contractor RA bill. Existing rows keep poRate NULL and fall back to the BOQ rate, so no bill
-- already raised changes.
ALTER TABLE "MeasurementEntry" ADD COLUMN IF NOT EXISTS "poId"   TEXT;
ALTER TABLE "MeasurementEntry" ADD COLUMN IF NOT EXISTS "poRate" DECIMAL(14,2);
CREATE INDEX IF NOT EXISTS "MeasurementEntry_poId_idx" ON "MeasurementEntry" ("poId");

-- RFP is a document type of its own: same lines as a quotation, but the rate column starts empty
-- because the invited party fills it in.
ALTER TYPE "DocType" ADD VALUE IF NOT EXISTS 'RFP' BEFORE 'SALE';

CREATE TABLE IF NOT EXISTS "RfpInvite" (
  "id"          TEXT NOT NULL,
  "documentId"  TEXT NOT NULL,
  "partyId"     TEXT,
  "name"        TEXT NOT NULL,
  "mobile"      TEXT NOT NULL,
  "token"       TEXT NOT NULL,
  "status"      TEXT NOT NULL DEFAULT 'DRAFT',
  "sentAt"      TIMESTAMP(3),
  "openedAt"    TIMESTAMP(3),
  "createdById" TEXT,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RfpInvite_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RfpInvite_token_key" ON "RfpInvite" ("token");
CREATE INDEX IF NOT EXISTS "RfpInvite_documentId_idx" ON "RfpInvite" ("documentId");

CREATE TABLE IF NOT EXISTS "RfpResponse" (
  "id"           TEXT NOT NULL,
  "inviteId"     TEXT NOT NULL,
  "revision"     INTEGER NOT NULL DEFAULT 1,
  "note"         TEXT,
  "validDays"    INTEGER,
  "deliveryDays" INTEGER,
  "total"        DECIMAL(16,2) NOT NULL DEFAULT 0,
  "submittedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RfpResponse_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RfpResponse_inviteId_revision_key" ON "RfpResponse" ("inviteId", "revision");

CREATE TABLE IF NOT EXISTS "RfpResponseLine" (
  "id"         TEXT NOT NULL,
  "responseId" TEXT NOT NULL,
  "lineId"     TEXT NOT NULL,
  "rate"       DECIMAL(14,2) NOT NULL,
  "remark"     TEXT,
  CONSTRAINT "RfpResponseLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RfpResponseLine_responseId_idx" ON "RfpResponseLine" ("responseId");

CREATE TABLE IF NOT EXISTS "WorkOrder" (
  "id"          TEXT NOT NULL,
  "woNo"        TEXT NOT NULL,
  "documentId"  TEXT,
  "partyId"     TEXT NOT NULL,
  "schemeId"    TEXT,
  "date"        DATE NOT NULL,
  "startDate"   DATE,
  "endDate"     DATE,
  "scope"       TEXT,
  "terms"       TEXT,
  "status"      TEXT NOT NULL DEFAULT 'ISSUED',
  "createdById" TEXT,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkOrder_woNo_key" ON "WorkOrder" ("woNo");
CREATE INDEX IF NOT EXISTS "WorkOrder_partyId_idx"  ON "WorkOrder" ("partyId");
CREATE INDEX IF NOT EXISTS "WorkOrder_schemeId_idx" ON "WorkOrder" ("schemeId");
