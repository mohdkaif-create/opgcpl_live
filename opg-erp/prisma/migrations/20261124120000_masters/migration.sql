-- Contractor master and the editable drop-down lists (Lookup).
CREATE TABLE "Contractor" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "gstin" TEXT,
    "pan" TEXT,
    "address" TEXT,
    "partyId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Contractor_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Contractor_code_key" ON "Contractor"("code");
CREATE UNIQUE INDEX "Contractor_name_key" ON "Contractor"("name");

CREATE TABLE "Lookup" (
    "id" TEXT NOT NULL,
    "list" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Lookup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Lookup_list_value_key" ON "Lookup"("list", "value");
CREATE INDEX "Lookup_list_active_idx" ON "Lookup"("list", "active");

ALTER TABLE "MeasurementEntry" ADD COLUMN "contractorId" TEXT;
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_contractorId_fkey"
  FOREIGN KEY ("contractorId") REFERENCES "Contractor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RaBill" ADD COLUMN "contractorRefId" TEXT;
ALTER TABLE "RaBill" ADD CONSTRAINT "RaBill_contractorRefId_fkey"
  FOREIGN KEY ("contractorRefId") REFERENCES "Contractor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
